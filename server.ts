import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  analyzeThreatInput,
  defangUrl,
  extractUrls,
  normalizeUrlForGrouping,
} from './shared/scanner.ts';
import {
  AuthUser,
  ReportStatus,
  SCAM_CATEGORIES,
  STUDENT_YEARS,
  StateCode,
  UserRole,
  Verdict,
  VerificationMode,
} from './shared/types.ts';
import { db, getSetting, hasAnyAdmin, initDatabase, setSetting, UPLOAD_DIR, writeAuditLog } from './server/db.ts';
import {
  checkRateLimit,
  generateId,
  generateSessionToken,
  generateTrackingCode,
  hashPassword,
  hashToken,
  resolveSafeUploadPath,
  saveEvidenceFile,
  sha256Hex,
  verifyPassword,
} from './server/security.ts';

initDatabase();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Baseline security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

app.use(express.json({ limit: '4mb' }));

interface AuthedRequest extends Request {
  authUser?: AuthUser;
  authTokenHash?: string;
}

function mapUserRow(row: Record<string, unknown>): AuthUser {
  return {
    id: String(row.id),
    email: String(row.email),
    studentId: row.student_id ? String(row.student_id) : null,
    fullName: String(row.full_name),
    role: String(row.role) as UserRole,
    stateCode: row.state_code ? (String(row.state_code) as StateCode) : null,
    campusId: row.campus_id ? String(row.campus_id) : null,
    campusName: row.campus_name ? String(row.campus_name) : null,
    branchId: row.branch_id ? String(row.branch_id) : null,
    branchName: row.branch_name ? String(row.branch_name) : null,
    studentYear: row.student_year ? String(row.student_year) : null,
    verificationMethod: String(row.verification_method || ''),
    active: Number(row.active) === 1,
    createdAt: String(row.created_at),
    lastLoginAt: row.last_login_at ? String(row.last_login_at) : null,
  };
}

function getUserById(userId: string): AuthUser | null {
  const row = db
    .prepare(
      `SELECT u.*, c.name AS campus_name, b.name AS branch_name
       FROM users u
       LEFT JOIN campuses c ON c.id = u.campus_id
       LEFT JOIN branches b ON b.id = u.branch_id
       WHERE u.id = ?`
    )
    .get(userId);
  return row ? mapUserRow(row) : null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const rawToken = header.slice(7).trim();
  if (rawToken.length < 32) {
    res.status(401).json({ error: 'Invalid session token.' });
    return;
  }
  const tokenHash = hashToken(rawToken);
  const session = db
    .prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?')
    .get(tokenHash);
  if (!session) {
    res.status(401).json({ error: 'Session expired or revoked. Please sign in again.' });
    return;
  }
  if (new Date(String(session.expires_at)).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }
  const user = getUserById(String(session.user_id));
  if (!user || !user.active) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    res.status(403).json({ error: 'Account is disabled or unavailable.' });
    return;
  }
  req.authUser = user;
  req.authTokenHash = tokenHash;
  next();
}

function requireRole(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}

function createSession(userId: string): string {
  const token = generateSessionToken();
  const now = new Date();
  const expires = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
  ).run(hashToken(token), userId, now.toISOString(), expires.toISOString());
  return token;
}

function getClientKey(req: Request, scope: string): string {
  return `${scope}:${req.ip || req.socket.remoteAddress || 'unknown'}`;
}

function getEvidenceForReport(reportId: string) {
  const rows = db
    .prepare(
      `SELECT id, report_id, original_name, mime_type, size_bytes, sha256_hex, uploaded_at
       FROM report_evidence WHERE report_id = ? ORDER BY uploaded_at ASC`
    )
    .all(reportId);
  return rows.map((e) => ({
    id: String(e.id),
    reportId: String(e.report_id),
    originalName: String(e.original_name),
    mimeType: String(e.mime_type),
    sizeBytes: Number(e.size_bytes),
    sha256Hex: String(e.sha256_hex),
    uploadedAt: String(e.uploaded_at),
  }));
}

function mapReportRow(row: Record<string, unknown>, includeReporterPii = false) {
  let parsedFindings = [];
  try {
    parsedFindings = JSON.parse(String(row.preliminary_summary || '[]'));
  } catch {
    parsedFindings = [];
  }
  const rawUrl = String(row.submitted_url || '');
  const base = {
    id: String(row.id),
    trackingCode: String(row.tracking_code),
    stateCode: String(row.state_code) as StateCode,
    stateName: row.state_name ? String(row.state_name) : undefined,
    campusId: String(row.campus_id),
    campusName: row.campus_name ? String(row.campus_name) : undefined,
    branchId: String(row.branch_id),
    branchName: row.branch_name ? String(row.branch_name) : undefined,
    studentYear: row.student_year ? String(row.student_year) : null,
    scamCategory: String(row.scam_category),
    defangedUrl: rawUrl ? defangUrl(rawUrl) : '',
    urlHash: String(row.url_hash || ''),
    messageText: String(row.message_text || ''),
    senderInfo: String(row.sender_info || ''),
    preliminaryScore: Number(row.preliminary_score || 0),
    preliminaryLevel: String(row.preliminary_level || 'Low Risk'),
    preliminaryFindings: parsedFindings,
    status: String(row.status) as ReportStatus,
    verdict: row.verdict ? (String(row.verdict) as Verdict) : null,
    reviewerExplanation: String(row.reviewer_explanation || ''),
    reviewedAt: row.reviewed_at ? String(row.reviewed_at) : null,
    duplicateCount: row.duplicate_count !== undefined ? Number(row.duplicate_count) : undefined,
    evidence: getEvidenceForReport(String(row.id)),
    linkedAlertId: row.linked_alert_id ? String(row.linked_alert_id) : null,
    linkedAlertStatus: row.linked_alert_status ? String(row.linked_alert_status) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };

  if (includeReporterPii) {
    return {
      ...base,
      reporterName: row.reporter_name ? String(row.reporter_name) : undefined,
      reporterEmail: row.reporter_email ? String(row.reporter_email) : undefined,
      reporterStudentId: row.reporter_student_id ? String(row.reporter_student_id) : null,
    };
  }
  return base;
}

// ============================================================
// PUBLIC CONFIGURATION
// ============================================================
app.get('/api/config/public', (_req, res) => {
  const states = db
    .prepare('SELECT code, name FROM states ORDER BY name ASC')
    .all()
    .map((r) => ({ code: String(r.code), name: String(r.name) }));

  const campuses = db
    .prepare(
      `SELECT c.id, c.state_code, s.name AS state_name, c.name, c.code, c.district, c.active, c.created_at
       FROM campuses c
       JOIN states s ON s.code = c.state_code
       WHERE c.active = 1
       ORDER BY s.name ASC, c.name ASC`
    )
    .all()
    .map((r) => ({
      id: String(r.id),
      stateCode: String(r.state_code),
      stateName: String(r.state_name),
      name: String(r.name),
      code: String(r.code),
      district: String(r.district),
      active: Number(r.active) === 1,
      createdAt: String(r.created_at),
    }));

  const branches = db
    .prepare(
      `SELECT id, name, code, duration_years, active, created_at
       FROM branches WHERE active = 1 ORDER BY name ASC`
    )
    .all()
    .map((r) => ({
      id: String(r.id),
      name: String(r.name),
      code: String(r.code),
      durationYears: Number(r.duration_years),
      active: Number(r.active) === 1,
      createdAt: String(r.created_at),
    }));

  res.json({
    needsAdminSetup: !hasAnyAdmin(),
    states,
    campuses,
    branches,
    studentYears: [...STUDENT_YEARS],
    scamCategories: [...SCAM_CATEGORIES],
    verificationMode: getSetting('verification_mode', VerificationMode.EITHER),
    allowSelfRegistration: getSetting('allow_self_registration', 'true') === 'true',
  });
});

app.get('/api/public/overview', (_req, res) => {
  const count = (sql: string) => Number(db.prepare(sql).get()?.cnt ?? 0);
  const recentAlertRows = db
    .prepare(
      `SELECT a.*, s.name AS state_name, c.name AS campus_name, b.name AS branch_name,
        (SELECT COUNT(*) FROM threat_reports tr WHERE (a.url_hash != '' AND tr.url_hash = a.url_hash) OR tr.id = a.source_report_id) AS report_count
       FROM campus_alerts a
       JOIN states s ON s.code = a.state_code
       LEFT JOIN campuses c ON c.id = a.campus_id
       LEFT JOIN branches b ON b.id = a.branch_id
       WHERE a.status = 'published'
       ORDER BY a.published_at DESC
       LIMIT 4`
    )
    .all();

  const tips = db
    .prepare('SELECT id, category, title, body, sort_order FROM safety_tips ORDER BY sort_order ASC LIMIT 6')
    .all()
    .map((r) => ({
      id: String(r.id),
      category: String(r.category),
      title: String(r.title),
      body: String(r.body),
      sortOrder: Number(r.sort_order),
    }));

  res.json({
    stats: {
      activeCampuses: count('SELECT COUNT(*) as cnt FROM campuses WHERE active = 1'),
      activeBranches: count('SELECT COUNT(*) as cnt FROM branches WHERE active = 1'),
      confirmedAlerts: count("SELECT COUNT(*) as cnt FROM campus_alerts WHERE status = 'published'"),
      totalReports: count('SELECT COUNT(*) as cnt FROM threat_reports'),
    },
    recentAlerts: recentAlertRows.map(mapAlertRow),
    safetyTips: tips,
  });
});

// ============================================================
// AUTHENTICATION
// ============================================================
const bootstrapAdminSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  password: z.string().min(10, 'Password must be at least 10 characters').max(128),
});

app.post('/api/auth/bootstrap-admin', (req, res) => {
  if (!checkRateLimit(getClientKey(req, 'bootstrap'), 5, 15 * 60 * 1000)) {
    res.status(429).json({ error: 'Too many attempts. Please try again later.' });
    return;
  }
  if (hasAnyAdmin() || (process.env.ADMIN_BOOTSTRAP_PASSWORD || '').trim().length > 0) {
    res.status(403).json({ error: 'Initial administrator setup is already completed.' });
    return;
  }
  const parsed = bootstrapAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid administrator details.' });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  const id = generateId('usr');
  const now = new Date().toISOString();

  try {
    db.prepare(
      `INSERT INTO users (id, email, student_id, full_name, role, password_hash, verification_method, active, created_at, last_login_at)
       VALUES (?, ?, NULL, ?, 'admin', ?, 'first_run_claim', 1, ?, ?)`
    ).run(id, email, parsed.data.fullName, hashPassword(parsed.data.password), now, now);
  } catch {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  writeAuditLog(id, UserRole.ADMIN, 'admin.first_run_setup', 'user', id, 'Initial administrator account claimed via first-run setup.');
  const token = createSession(id);
  const user = getUserById(id);
  res.status(201).json({ token, user });
});

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  studentId: z.string().trim().max(60).optional().default(''),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  stateCode: z.enum(['AP', 'TS']),
  campusId: z.string().trim().min(1),
  branchId: z.string().trim().min(1),
  studentYear: z.string().trim().min(1).max(40),
});

app.post('/api/auth/register', (req, res) => {
  if (!checkRateLimit(getClientKey(req, 'register'), 10, 15 * 60 * 1000)) {
    res.status(429).json({ error: 'Too many registration attempts. Please try again shortly.' });
    return;
  }
  if (getSetting('allow_self_registration', 'true') !== 'true') {
    res.status(403).json({ error: 'Self-registration is currently disabled by the administrator.' });
    return;
  }
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please complete all required fields.' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const emailDomain = email.split('@')[1] || '';
  const studentId = parsed.data.studentId.trim().toUpperCase();

  // Validate campus & branch exist and are active
  const campus = db
    .prepare('SELECT id, state_code, name FROM campuses WHERE id = ? AND active = 1')
    .get(parsed.data.campusId);
  if (!campus || String(campus.state_code) !== parsed.data.stateCode) {
    res.status(400).json({ error: 'Selected campus is invalid or inactive for the chosen state.' });
    return;
  }
  const branch = db
    .prepare('SELECT id, name FROM branches WHERE id = ? AND active = 1')
    .get(parsed.data.branchId);
  if (!branch) {
    res.status(400).json({ error: 'Selected degree branch is invalid or inactive.' });
    return;
  }

  // Enforce college email domain OR approved student ID verification
  const mode = getSetting('verification_mode', VerificationMode.EITHER) as VerificationMode;
  const domainMatch = db
    .prepare('SELECT id, campus_id FROM approved_domains WHERE lower(domain) = ?')
    .get(emailDomain);
  const domainAllowed =
    Boolean(domainMatch) &&
    (!domainMatch?.campus_id || String(domainMatch.campus_id) === parsed.data.campusId);

  const studentIdRow = studentId
    ? db
        .prepare('SELECT id, campus_id, claimed_by_user_id FROM approved_student_ids WHERE upper(student_id) = ?')
        .get(studentId)
    : undefined;
  const idAllowed =
    Boolean(studentIdRow) &&
    !studentIdRow?.claimed_by_user_id &&
    (!studentIdRow?.campus_id || String(studentIdRow.campus_id) === parsed.data.campusId);

  const configuredDomains = Number(db.prepare('SELECT COUNT(*) as cnt FROM approved_domains').get()?.cnt ?? 0);
  const configuredIds = Number(db.prepare('SELECT COUNT(*) as cnt FROM approved_student_ids').get()?.cnt ?? 0);

  let verificationMethod = '';
  if (mode === VerificationMode.EMAIL_DOMAIN) {
    if (!domainAllowed) {
      res.status(403).json({
        error:
          configuredDomains === 0
            ? 'No approved college email domains are configured yet. Ask your administrator to add your college domain in Admin Console.'
            : `Email domain "${emailDomain}" is not on the approved list for this campus.`,
      });
      return;
    }
    verificationMethod = 'email_domain';
  } else if (mode === VerificationMode.STUDENT_ID) {
    if (!studentId) {
      res.status(400).json({ error: 'An approved Student ID is required to register.' });
      return;
    }
    if (!idAllowed) {
      res.status(403).json({
        error:
          configuredIds === 0
            ? 'No approved Student IDs are configured yet. Ask your administrator to upload the approved Student ID list.'
            : studentIdRow?.claimed_by_user_id
              ? 'This Student ID has already been registered.'
              : 'This Student ID is not approved for the selected campus.',
      });
      return;
    }
    verificationMethod = 'student_id';
  } else {
    // EITHER mode
    if (domainAllowed && idAllowed) verificationMethod = 'email_and_student_id';
    else if (domainAllowed) verificationMethod = 'email_domain';
    else if (idAllowed) verificationMethod = 'student_id';
    else {
      res.status(403).json({
        error:
          configuredDomains === 0 && configuredIds === 0
            ? 'Verification lists are not configured yet. Ask your campus administrator to add an approved email domain or Student ID.'
            : studentIdRow?.claimed_by_user_id
              ? 'That Student ID is already registered. Use an approved college email or contact your administrator.'
              : 'Provide an approved college email domain or an approved unclaimed Student ID for this campus.',
      });
      return;
    }
  }

  const userId = generateId('usr');
  const now = new Date().toISOString();

  try {
    db.prepare(
      `INSERT INTO users
       (id, email, student_id, full_name, role, password_hash, state_code, campus_id, branch_id, student_year, verification_method, active, created_at, last_login_at)
       VALUES (?, ?, ?, ?, 'student', ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    ).run(
      userId,
      email,
      studentId || null,
      parsed.data.fullName,
      hashPassword(parsed.data.password),
      parsed.data.stateCode,
      parsed.data.campusId,
      parsed.data.branchId,
      parsed.data.studentYear,
      verificationMethod,
      now,
      now
    );

    if (idAllowed && studentIdRow) {
      db.prepare('UPDATE approved_student_ids SET claimed_by_user_id = ? WHERE id = ?').run(
        userId,
        String(studentIdRow.id)
      );
    }
  } catch {
    res.status(409).json({ error: 'An account with this email or Student ID already exists.' });
    return;
  }

  writeAuditLog(
    userId,
    UserRole.STUDENT,
    'auth.register',
    'user',
    userId,
    `Student registered via ${verificationMethod} for campus ${String(campus.name)}.`
  );

  const token = createSession(userId);
  res.status(201).json({ token, user: getUserById(userId) });
});

const loginSchema = z.object({
  identifier: z.string().trim().min(3).max(160),
  password: z.string().min(1).max(128),
  expectedRole: z.enum(['student', 'reviewer', 'admin']).optional(),
});

app.post('/api/auth/login', (req, res) => {
  if (!checkRateLimit(getClientKey(req, 'login'), 15, 10 * 60 * 1000)) {
    res.status(429).json({ error: 'Too many sign-in attempts. Please wait a few minutes.' });
    return;
  }
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter your college email (or Student ID) and password.' });
    return;
  }

  const identifier = parsed.data.identifier.trim();
  const row = identifier.includes('@')
    ? db.prepare('SELECT * FROM users WHERE lower(email) = ?').get(identifier.toLowerCase())
    : db.prepare('SELECT * FROM users WHERE upper(student_id) = ?').get(identifier.toUpperCase());

  if (!row || !verifyPassword(parsed.data.password, String(row.password_hash))) {
    res.status(401).json({ error: 'Invalid credentials. Please check your email/ID and password.' });
    return;
  }
  if (Number(row.active) !== 1) {
    res.status(403).json({ error: 'This account has been deactivated. Contact your campus administrator.' });
    return;
  }

  const actualRole = String(row.role) as UserRole;
  if (parsed.data.expectedRole && parsed.data.expectedRole !== actualRole) {
    // Allow admins signing into reviewer tab? Better to keep explicit clarity
    if (!(parsed.data.expectedRole === 'reviewer' && actualRole === 'admin')) {
      res.status(403).json({
        error: `This account is registered under the "${actualRole}" role. Please choose the matching sign-in tab.`,
      });
      return;
    }
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(now, String(row.id));
  const token = createSession(String(row.id));

  writeAuditLog(
    String(row.id),
    actualRole,
    'auth.login',
    'user',
    String(row.id),
    `Signed in as ${actualRole}.`
  );

  res.json({ token, user: getUserById(String(row.id)) });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.authTokenHash) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.authTokenHash);
  }
  if (req.authUser) {
    writeAuditLog(req.authUser.id, req.authUser.role, 'auth.logout', 'user', req.authUser.id, 'User signed out.');
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.authUser });
});

// ============================================================
// DASHBOARD & SAFETY TIPS
// ============================================================
app.get('/api/tips', requireAuth, (_req, res) => {
  const tips = db
    .prepare('SELECT id, category, title, body, sort_order FROM safety_tips ORDER BY sort_order ASC')
    .all()
    .map((r) => ({
      id: String(r.id),
      category: String(r.category),
      title: String(r.title),
      body: String(r.body),
      sortOrder: Number(r.sort_order),
    }));
  res.json({ tips });
});

app.get('/api/dashboard/summary', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const isStaff = user.role === UserRole.REVIEWER || user.role === UserRole.ADMIN;

  const mySubmitted = Number(
    db.prepare('SELECT COUNT(*) as cnt FROM threat_reports WHERE reporter_user_id = ?').get(user.id)?.cnt ?? 0
  );
  const myUnderReview = Number(
    db
      .prepare(
        "SELECT COUNT(*) as cnt FROM threat_reports WHERE reporter_user_id = ? AND status IN ('Submitted', 'Under Review')"
      )
      .get(user.id)?.cnt ?? 0
  );
  const confirmedAlerts = Number(
    db.prepare("SELECT COUNT(*) as cnt FROM campus_alerts WHERE status = 'published'").get()?.cnt ?? 0
  );
  const clusteredThreats = Number(
    db
      .prepare("SELECT COUNT(DISTINCT url_hash) as cnt FROM threat_reports WHERE url_hash != ''")
      .get()?.cnt ?? 0
  );
  const pendingQueueCount = isStaff
    ? Number(
        db
          .prepare("SELECT COUNT(*) as cnt FROM threat_reports WHERE status IN ('Submitted', 'Under Review')")
          .get()?.cnt ?? 0
      )
    : undefined;

  // Build 14-day series
  const days: Array<{ date: string; label: string; reports: number; alerts: number }> = [];
  const today = new Date();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    days.push({ date: iso, label, reports: 0, alerts: 0 });
  }

  const startIso = `${days[0].date}T00:00:00.000Z`;
  const reportDates = db
    .prepare('SELECT substr(created_at, 1, 10) AS day, COUNT(*) as cnt FROM threat_reports WHERE created_at >= ? GROUP BY day')
    .all(startIso);
  const alertDates = db
    .prepare("SELECT substr(published_at, 1, 10) AS day, COUNT(*) as cnt FROM campus_alerts WHERE status = 'published' AND published_at >= ? GROUP BY day")
    .all(startIso);

  const dayMap = new Map(days.map((d) => [d.date, d]));
  for (const r of reportDates) {
    const entry = dayMap.get(String(r.day));
    if (entry) entry.reports = Number(r.cnt);
  }
  for (const a of alertDates) {
    const entry = dayMap.get(String(a.day));
    if (entry) entry.alerts = Number(a.cnt);
  }

  const categoryRows = db
    .prepare(
      `SELECT scam_category, COUNT(*) as cnt FROM threat_reports
       GROUP BY scam_category ORDER BY cnt DESC LIMIT 6`
    )
    .all();

  const categoryBreakdown = categoryRows.map((r) => {
    const cat = String(r.scam_category);
    return {
      category: cat,
      shortName: cat.split('/')[0].trim().slice(0, 20),
      count: Number(r.cnt),
    };
  });

  const recentAlertRows = db
    .prepare(
      `SELECT a.*, s.name AS state_name, c.name AS campus_name, b.name AS branch_name,
        (SELECT COUNT(*) FROM threat_reports tr WHERE (a.url_hash != '' AND tr.url_hash = a.url_hash) OR tr.id = a.source_report_id) AS report_count
       FROM campus_alerts a
       JOIN states s ON s.code = a.state_code
       LEFT JOIN campuses c ON c.id = a.campus_id
       LEFT JOIN branches b ON b.id = a.branch_id
       WHERE a.status = 'published'
       ORDER BY a.published_at DESC
       LIMIT 5`
    )
    .all();

  const recentAlerts = recentAlertRows.map(mapAlertRow);

  const tips = db
    .prepare('SELECT id, category, title, body, sort_order FROM safety_tips ORDER BY sort_order ASC')
    .all()
    .map((r) => ({
      id: String(r.id),
      category: String(r.category),
      title: String(r.title),
      body: String(r.body),
      sortOrder: Number(r.sort_order),
    }));

  res.json({
    stats: {
      mySubmitted,
      myUnderReview,
      confirmedAlerts,
      clusteredThreats,
      pendingQueueCount,
    },
    trend: days,
    categoryBreakdown,
    recentAlerts,
    safetyTips: tips,
  });
});

// ============================================================
// SMART PHISHING SCANNER (LOCAL ANALYSIS ONLY — NEVER OPENS LINKS)
// ============================================================
const scanSchema = z.object({
  url: z.string().max(1000).optional().default(''),
  message: z.string().max(5000).optional().default(''),
  saveHistory: z.boolean().optional().default(true),
});

app.post('/api/scanner/analyze', requireAuth, (req: AuthedRequest, res) => {
  const parsed = scanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Input is too long or invalid.' });
    return;
  }
  const url = parsed.data.url.trim();
  const message = parsed.data.message.trim();
  if (!url && !message) {
    res.status(400).json({ error: 'Paste a suspicious URL or message text to analyze.' });
    return;
  }

  const result = analyzeThreatInput(url, message);

  if (parsed.data.saveHistory) {
    const inputType = url && message ? 'combined' : url ? 'url' : 'message';
    const preview = url
      ? defangUrl(url).slice(0, 110)
      : message.replace(/\s+/g, ' ').slice(0, 110);
    db.prepare(
      `INSERT INTO scan_history (id, user_id, input_type, defanged_preview, risk_score, risk_level, finding_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      generateId('scn'),
      req.authUser!.id,
      inputType,
      preview,
      result.score,
      result.riskLevel,
      result.findings.length,
      new Date().toISOString()
    );
  }

  res.json({ result });
});

app.get('/api/scanner/history', requireAuth, (req: AuthedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT id, input_type, defanged_preview, risk_score, risk_level, finding_count, created_at
       FROM scan_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 15`
    )
    .all(req.authUser!.id);
  res.json({
    history: rows.map((r) => ({
      id: String(r.id),
      inputType: String(r.input_type),
      defangedPreview: String(r.defanged_preview),
      riskScore: Number(r.risk_score),
      riskLevel: String(r.risk_level),
      findingCount: Number(r.finding_count),
      createdAt: String(r.created_at),
    })),
  });
});

// ============================================================
// THREAT REPORTS & TRACKING & SAFE EVIDENCE
// ============================================================
const createReportSchema = z.object({
  stateCode: z.enum(['AP', 'TS']),
  campusId: z.string().trim().min(1),
  branchId: z.string().trim().min(1),
  scamCategory: z.string().trim().min(2).max(100),
  submittedUrl: z.string().trim().max(1000).optional().default(''),
  messageText: z.string().trim().max(5000).optional().default(''),
  senderInfo: z.string().trim().max(240).optional().default(''),
  sensitiveWarningAcknowledged: z.boolean().optional().default(false),
  evidence: z
    .object({
      fileName: z.string().trim().min(1).max(150),
      mimeType: z.string().trim().min(3).max(100),
      base64Data: z.string().min(1).max(3_200_000),
    })
    .optional(),
});

app.post('/api/reports', requireAuth, (req: AuthedRequest, res) => {
  if (!checkRateLimit(getClientKey(req, `report:${req.authUser!.id}`), 20, 60 * 60 * 1000)) {
    res.status(429).json({ error: 'Submission rate limit reached. Please wait before submitting another report.' });
    return;
  }

  const parsed = createReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please check the report details.' });
    return;
  }

  const data = parsed.data;
  if (!data.submittedUrl && !data.messageText) {
    res.status(400).json({ error: 'Include either a suspicious URL or message text.' });
    return;
  }

  const campus = db
    .prepare('SELECT id, state_code, name FROM campuses WHERE id = ? AND active = 1')
    .get(data.campusId);
  if (!campus || String(campus.state_code) !== data.stateCode) {
    res.status(400).json({ error: 'Select a valid participating campus.' });
    return;
  }
  const branch = db
    .prepare('SELECT id, name FROM branches WHERE id = ? AND active = 1')
    .get(data.branchId);
  if (!branch) {
    res.status(400).json({ error: 'Select a valid degree branch.' });
    return;
  }

  const scan = analyzeThreatInput(data.submittedUrl, data.messageText);
  if (scan.sensitiveDataDetected.length > 0 && !data.sensitiveWarningAcknowledged) {
    res.status(400).json({
      error: 'Please remove passwords, OTPs, or banking details before submitting.',
      sensitiveWarnings: scan.sensitiveDataDetected,
    });
    return;
  }

  const primaryUrl = data.submittedUrl || extractUrls(data.messageText)[0] || '';
  const normalizedUrl = primaryUrl ? normalizeUrlForGrouping(primaryUrl) : '';
  const urlHash = normalizedUrl ? sha256Hex(normalizedUrl).slice(0, 24) : '';

  let savedEvidence: ReturnType<typeof saveEvidenceFile> | null = null;
  if (data.evidence) {
    try {
      savedEvidence = saveEvidenceFile(UPLOAD_DIR, data.evidence);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid evidence file.' });
      return;
    }
  }

  const reportId = generateId('rpt');
  const trackingCode = generateTrackingCode();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO threat_reports (
      id, tracking_code, reporter_user_id, state_code, campus_id, branch_id, student_year,
      scam_category, submitted_url, normalized_url, url_hash, message_text, sender_info,
      preliminary_score, preliminary_level, preliminary_summary, sensitive_warning_acknowledged,
      status, verdict, reviewer_explanation, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', NULL, '', ?, ?)`
  ).run(
    reportId,
    trackingCode,
    req.authUser!.id,
    data.stateCode,
    data.campusId,
    data.branchId,
    req.authUser!.studentYear || null,
    data.scamCategory,
    primaryUrl,
    normalizedUrl,
    urlHash,
    data.messageText,
    data.senderInfo,
    scan.score,
    scan.riskLevel,
    JSON.stringify(scan.findings),
    data.sensitiveWarningAcknowledged ? 1 : 0,
    now,
    now
  );

  if (savedEvidence) {
    db.prepare(
      `INSERT INTO report_evidence (id, report_id, original_name, stored_name, mime_type, size_bytes, sha256_hex, uploaded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      generateId('evd'),
      reportId,
      savedEvidence.originalName,
      savedEvidence.storedName,
      savedEvidence.mimeType,
      savedEvidence.sizeBytes,
      savedEvidence.sha256Hex,
      now
    );
  }

  writeAuditLog(
    req.authUser!.id,
    req.authUser!.role,
    'report.submitted',
    'report',
    reportId,
    `Threat report ${trackingCode} submitted (${data.scamCategory}) for ${String(campus.name)}.`
  );

  const createdRow = db
    .prepare(
      `SELECT r.*, s.name AS state_name, c.name AS campus_name, b.name AS branch_name,
        (SELECT id FROM campus_alerts a WHERE a.source_report_id = r.id ORDER BY a.published_at DESC LIMIT 1) AS linked_alert_id,
        (SELECT status FROM campus_alerts a WHERE a.source_report_id = r.id ORDER BY a.published_at DESC LIMIT 1) AS linked_alert_status
       FROM threat_reports r
       JOIN states s ON s.code = r.state_code
       JOIN campuses c ON c.id = r.campus_id
       JOIN branches b ON b.id = r.branch_id
       WHERE r.id = ?`
    )
    .get(reportId);

  res.status(201).json({
    report: createdRow ? mapReportRow(createdRow, false) : null,
    scan,
  });
});

app.get('/api/reports/mine', requireAuth, (req: AuthedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT r.*, s.name AS state_name, c.name AS campus_name, b.name AS branch_name,
        (SELECT COUNT(*) FROM threat_reports r2 WHERE r.url_hash != '' AND r2.url_hash = r.url_hash) AS duplicate_count,
        (SELECT id FROM campus_alerts a WHERE a.source_report_id = r.id ORDER BY a.published_at DESC LIMIT 1) AS linked_alert_id,
        (SELECT status FROM campus_alerts a WHERE a.source_report_id = r.id ORDER BY a.published_at DESC LIMIT 1) AS linked_alert_status
       FROM threat_reports r
       JOIN states s ON s.code = r.state_code
       JOIN campuses c ON c.id = r.campus_id
       JOIN branches b ON b.id = r.branch_id
       WHERE r.reporter_user_id = ?
       ORDER BY r.created_at DESC
       LIMIT 100`
    )
    .all(req.authUser!.id);

  res.json({ reports: rows.map((r) => mapReportRow(r, false)) });
});

app.get('/api/reports/:id/evidence/:evidenceId', requireAuth, (req: AuthedRequest, res) => {
  const report = db
    .prepare('SELECT id, reporter_user_id FROM threat_reports WHERE id = ?')
    .get(req.params.id);
  if (!report) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  const user = req.authUser!;
  const canAccess =
    String(report.reporter_user_id) === user.id ||
    user.role === UserRole.REVIEWER ||
    user.role === UserRole.ADMIN;
  if (!canAccess) {
    res.status(403).json({ error: 'You are not authorized to download this evidence file.' });
    return;
  }

  const evidence = db
    .prepare('SELECT * FROM report_evidence WHERE id = ? AND report_id = ?')
    .get(req.params.evidenceId, req.params.id);
  if (!evidence) {
    res.status(404).json({ error: 'Evidence file not found.' });
    return;
  }

  const safePath = resolveSafeUploadPath(UPLOAD_DIR, String(evidence.stored_name));
  if (!safePath) {
    res.status(404).json({ error: 'Evidence file is unavailable on disk.' });
    return;
  }

  writeAuditLog(
    user.id,
    user.role,
    'evidence.downloaded',
    'evidence',
    String(evidence.id),
    `Downloaded evidence attached to report ${req.params.id}.`
  );

  res.setHeader('Content-Type', String(evidence.mime_type));
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${String(evidence.original_name).replace(/"/g, '')}"`
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  fs.createReadStream(safePath).pipe(res);
});

// ============================================================
// COMMUNITY REPORTS (STRICTLY ANONYMIZED URL CLUSTERS)
// ============================================================
app.get('/api/community/clusters', requireAuth, (req: AuthedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT url_hash, submitted_url, normalized_url, reporter_user_id, campus_id, branch_id,
              state_code, scam_category, status, verdict, preliminary_score, created_at
       FROM threat_reports
       WHERE url_hash != ''
       ORDER BY created_at DESC
       LIMIT 500`
    )
    .all();

  const stateFilter = typeof req.query.state === 'string' ? req.query.state : '';

  const groups = new Map<
    string,
    {
      urlHash: string;
      sampleUrl: string;
      reportCount: number;
      students: Set<string>;
      campuses: Set<string>;
      branches: Set<string>;
      states: Set<StateCode>;
      categories: Set<string>;
      latestStatus: ReportStatus;
      highestVerdict: Verdict | null;
      maxScore: number;
      firstAt: string;
      lastAt: string;
    }
  >();

  const verdictRank: Record<string, number> = {
    'Confirmed Scam': 3,
    Suspicious: 2,
    Safe: 1,
  };

  for (const r of rows) {
    const hash = String(r.url_hash);
    const sc = String(r.state_code) as StateCode;
    let g = groups.get(hash);
    if (!g) {
      g = {
        urlHash: hash,
        sampleUrl: String(r.normalized_url || r.submitted_url || ''),
        reportCount: 0,
        students: new Set(),
        campuses: new Set(),
        branches: new Set(),
        states: new Set(),
        categories: new Set(),
        latestStatus: String(r.status) as ReportStatus,
        highestVerdict: r.verdict ? (String(r.verdict) as Verdict) : null,
        maxScore: 0,
        firstAt: String(r.created_at),
        lastAt: String(r.created_at),
      };
      groups.set(hash, g);
    }

    g.reportCount += 1;
    g.students.add(String(r.reporter_user_id));
    g.campuses.add(String(r.campus_id));
    g.branches.add(String(r.branch_id));
    g.states.add(sc);
    g.categories.add(String(r.scam_category));
    g.maxScore = Math.max(g.maxScore, Number(r.preliminary_score || 0));

    const ts = String(r.created_at);
    if (ts < g.firstAt) g.firstAt = ts;
    if (ts > g.lastAt) {
      g.lastAt = ts;
      g.latestStatus = String(r.status) as ReportStatus;
    }

    if (r.verdict) {
      const v = String(r.verdict) as Verdict;
      if (!g.highestVerdict || (verdictRank[v] ?? 0) > (verdictRank[g.highestVerdict] ?? 0)) {
        g.highestVerdict = v;
      }
    }
  }

  const clusters = Array.from(groups.values())
    .filter((g) => !stateFilter || g.states.has(stateFilter as StateCode))
    .map((g) => ({
      urlHash: g.urlHash,
      defangedUrl: defangUrl(g.sampleUrl),
      reportCount: g.reportCount,
      uniqueStudentCount: g.students.size,
      campusCount: g.campuses.size,
      branchCount: g.branches.size,
      affectedStates: Array.from(g.states),
      categories: Array.from(g.categories),
      latestStatus: g.latestStatus,
      highestVerdict: g.highestVerdict,
      maxPreliminaryScore: g.maxScore,
      firstReportedAt: g.firstAt,
      lastReportedAt: g.lastAt,
    }))
    .sort((a, b) => b.reportCount - a.reportCount || b.lastReportedAt.localeCompare(a.lastReportedAt));

  res.json({ clusters });
});

// ============================================================
// CAMPUS ALERT BOARD (VERIFIED & PUBLISHED ONLY)
// ============================================================
function mapAlertRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    sourceReportId: String(r.source_report_id),
    title: String(r.title),
    summary: String(r.summary),
    safetyAdvice: String(r.safety_advice),
    scamCategory: String(r.scam_category),
    stateCode: String(r.state_code) as StateCode,
    stateName: r.state_name ? String(r.state_name) : undefined,
    campusId: r.campus_id ? String(r.campus_id) : null,
    campusName: r.campus_name ? String(r.campus_name) : null,
    branchId: r.branch_id ? String(r.branch_id) : null,
    branchName: r.branch_name ? String(r.branch_name) : null,
    defangedIndicator: String(r.defanged_indicator || ''),
    urlHash: String(r.url_hash || ''),
    severity: String(r.severity) as 'High' | 'Critical',
    status: String(r.status) as 'published' | 'archived',
    publishedAt: String(r.published_at),
    updatedAt: String(r.updated_at),
    reportCount: Number(r.report_count ?? 1),
  };
}

app.get('/api/alerts', requireAuth, (req: AuthedRequest, res) => {
  const conditions: string[] = [];
  const params: Array<string> = [];

  const isStaff = req.authUser!.role === UserRole.REVIEWER || req.authUser!.role === UserRole.ADMIN;
  const includeArchived = isStaff && req.query.includeArchived === 'true';
  if (!includeArchived) {
    conditions.push("a.status = 'published'");
  }

  if (typeof req.query.state === 'string' && (req.query.state === 'AP' || req.query.state === 'TS')) {
    conditions.push('a.state_code = ?');
    params.push(req.query.state);
  }
  if (typeof req.query.campusId === 'string' && req.query.campusId) {
    conditions.push('(a.campus_id = ? OR a.campus_id IS NULL)');
    params.push(req.query.campusId);
  }
  if (typeof req.query.branchId === 'string' && req.query.branchId) {
    conditions.push('(a.branch_id = ? OR a.branch_id IS NULL)');
    params.push(req.query.branchId);
  }
  if (typeof req.query.category === 'string' && req.query.category) {
    conditions.push('a.scam_category = ?');
    params.push(req.query.category);
  }
  if (typeof req.query.q === 'string' && req.query.q.trim()) {
    const like = `%${req.query.q.trim().toLowerCase()}%`;
    conditions.push('(lower(a.title) LIKE ? OR lower(a.summary) LIKE ? OR lower(a.defanged_indicator) LIKE ?)');
    params.push(like, like, like);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT a.*, s.name AS state_name, c.name AS campus_name, b.name AS branch_name,
        (SELECT COUNT(*) FROM threat_reports tr WHERE (a.url_hash != '' AND tr.url_hash = a.url_hash) OR tr.id = a.source_report_id) AS report_count
       FROM campus_alerts a
       JOIN states s ON s.code = a.state_code
       LEFT JOIN campuses c ON c.id = a.campus_id
       LEFT JOIN branches b ON b.id = a.branch_id
       ${where}
       ORDER BY a.published_at DESC
       LIMIT 100`
    )
    .all(...params);

  res.json({ alerts: rows.map(mapAlertRow) });
});

// ============================================================
// REVIEWER CONSOLE (REVIEWER + ADMIN ONLY)
// ============================================================
app.get('/api/reviewer/reports', requireAuth, requireRole(UserRole.REVIEWER, UserRole.ADMIN), (req, res) => {
  const conditions: string[] = [];
  const params: Array<string> = [];

  if (typeof req.query.status === 'string' && req.query.status) {
    conditions.push('r.status = ?');
    params.push(req.query.status);
  }
  if (typeof req.query.verdict === 'string' && req.query.verdict) {
    conditions.push('r.verdict = ?');
    params.push(req.query.verdict);
  }
  if (typeof req.query.state === 'string' && (req.query.state === 'AP' || req.query.state === 'TS')) {
    conditions.push('r.state_code = ?');
    params.push(req.query.state);
  }
  if (typeof req.query.campusId === 'string' && req.query.campusId) {
    conditions.push('r.campus_id = ?');
    params.push(req.query.campusId);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT r.*, s.name AS state_name, c.name AS campus_name, b.name AS branch_name,
        u.full_name AS reporter_name, u.email AS reporter_email, u.student_id AS reporter_student_id,
        (SELECT COUNT(*) FROM threat_reports r2 WHERE r.url_hash != '' AND r2.url_hash = r.url_hash) AS duplicate_count,
        (SELECT id FROM campus_alerts a WHERE a.source_report_id = r.id ORDER BY a.published_at DESC LIMIT 1) AS linked_alert_id,
        (SELECT status FROM campus_alerts a WHERE a.source_report_id = r.id ORDER BY a.published_at DESC LIMIT 1) AS linked_alert_status
       FROM threat_reports r
       JOIN states s ON s.code = r.state_code
       JOIN campuses c ON c.id = r.campus_id
       JOIN branches b ON b.id = r.branch_id
       JOIN users u ON u.id = r.reporter_user_id
       ${where}
       ORDER BY
         CASE r.status WHEN 'Submitted' THEN 1 WHEN 'Under Review' THEN 2 WHEN 'Verified' THEN 3 ELSE 4 END,
         r.created_at DESC
       LIMIT 200`
    )
    .all(...params);

  res.json({ reports: rows.map((r) => mapReportRow(r, true)) });
});

app.get(
  '/api/reviewer/reports/:id/history',
  requireAuth,
  requireRole(UserRole.REVIEWER, UserRole.ADMIN),
  (req, res) => {
    const decisions = db
      .prepare(
        `SELECT d.*, u.full_name AS reviewer_name
         FROM reviewer_decisions d
         JOIN users u ON u.id = d.reviewer_user_id
         WHERE d.report_id = ?
         ORDER BY d.decided_at DESC`
      )
      .all(req.params.id)
      .map((d) => ({
        id: String(d.id),
        reportId: String(d.report_id),
        reviewerName: String(d.reviewer_name),
        previousStatus: String(d.previous_status),
        newStatus: String(d.new_status),
        verdict: d.verdict ? String(d.verdict) : null,
        explanation: String(d.explanation),
        alertPublished: Number(d.alert_published) === 1,
        decidedAt: String(d.decided_at),
      }));

    res.json({ decisions });
  }
);

const decisionSchema = z.object({
  status: z.enum(['Under Review', 'Verified', 'Closed']),
  verdict: z.enum(['Safe', 'Suspicious', 'Confirmed Scam']).nullable(),
  explanation: z.string().trim().min(5, 'Add a clear reviewer explanation (min 5 characters).').max(2000),
  publishAlert: z.boolean().optional().default(false),
  alertTitle: z.string().trim().max(160).optional().default(''),
  alertAdvice: z.string().trim().max(1000).optional().default(''),
  alertSeverity: z.enum(['High', 'Critical']).optional().default('High'),
  campusWideScope: z.boolean().optional().default(true),
});

app.post(
  '/api/reviewer/reports/:id/decision',
  requireAuth,
  requireRole(UserRole.REVIEWER, UserRole.ADMIN),
  (req: AuthedRequest, res) => {
    const report = db
      .prepare('SELECT * FROM threat_reports WHERE id = ?')
      .get(req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }

    const parsed = decisionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid review decision.' });
      return;
    }

    const d = parsed.data;
    if (d.publishAlert && d.verdict !== Verdict.CONFIRMED_SCAM) {
      res.status(400).json({
        error: 'Unverified reports cannot be published. Mark the report as "Confirmed Scam" before publishing a campus alert.',
      });
      return;
    }
    if (d.status === ReportStatus.VERIFIED && !d.verdict) {
      res.status(400).json({ error: 'Choose a verdict (Safe, Suspicious, or Confirmed Scam) when marking Verified.' });
      return;
    }

    const now = new Date().toISOString();
    const prevStatus = String(report.status);
    const finalStatus = d.publishAlert ? ReportStatus.VERIFIED : d.status;

    db.prepare(
      `UPDATE threat_reports
       SET status = ?, verdict = ?, reviewer_explanation = ?, reviewed_by_user_id = ?, reviewed_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(finalStatus, d.verdict, d.explanation, req.authUser!.id, now, now, req.params.id);

    let alertId: string | null = null;
    if (d.publishAlert && d.verdict === Verdict.CONFIRMED_SCAM) {
      const existingAlert = db
        .prepare('SELECT id FROM campus_alerts WHERE source_report_id = ?')
        .get(req.params.id);

      const title =
        d.alertTitle.trim() || `Confirmed ${String(report.scam_category)} Alert`;
      const advice =
        d.alertAdvice.trim() ||
        'Do not open the link, reply to the sender, or share OTPs, passwords, or UPI PINs. Report similar messages immediately through PhishDesk.';
      const rawUrl = String(report.submitted_url || '');
      const defanged = rawUrl ? defangUrl(rawUrl) : '';
      const scopeCampusId = d.campusWideScope ? null : String(report.campus_id);
      const scopeBranchId = d.campusWideScope ? null : String(report.branch_id);

      if (existingAlert) {
        alertId = String(existingAlert.id);
        db.prepare(
          `UPDATE campus_alerts
           SET title = ?, summary = ?, safety_advice = ?, severity = ?, campus_id = ?, branch_id = ?, status = 'published', updated_at = ?
           WHERE id = ?`
        ).run(title, d.explanation, advice, d.alertSeverity, scopeCampusId, scopeBranchId, now, alertId);
      } else {
        alertId = generateId('alt');
        db.prepare(
          `INSERT INTO campus_alerts (
            id, source_report_id, title, summary, safety_advice, scam_category,
            state_code, campus_id, branch_id, defanged_indicator, url_hash,
            severity, status, published_by_user_id, published_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?)`
        ).run(
          alertId,
          req.params.id,
          title,
          d.explanation,
          advice,
          String(report.scam_category),
          String(report.state_code),
          scopeCampusId,
          scopeBranchId,
          defanged,
          String(report.url_hash || ''),
          d.alertSeverity,
          req.authUser!.id,
          now,
          now
        );
      }

      writeAuditLog(
        req.authUser!.id,
        req.authUser!.role,
        'alert.published',
        'alert',
        alertId,
        `Verified campus alert published from report ${String(report.tracking_code)}.`
      );
    }

    db.prepare(
      `INSERT INTO reviewer_decisions (id, report_id, reviewer_user_id, previous_status, new_status, verdict, explanation, alert_published, decided_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      generateId('dec'),
      req.params.id,
      req.authUser!.id,
      prevStatus,
      finalStatus,
      d.verdict,
      d.explanation,
      d.publishAlert ? 1 : 0,
      now
    );

    writeAuditLog(
      req.authUser!.id,
      req.authUser!.role,
      'report.reviewed',
      'report',
      req.params.id,
      `Report ${String(report.tracking_code)} marked ${finalStatus}${d.verdict ? ` (${d.verdict})` : ''}.`
    );

    res.json({ ok: true, status: finalStatus, verdict: d.verdict, alertId });
  }
);

app.patch(
  '/api/reviewer/alerts/:id',
  requireAuth,
  requireRole(UserRole.REVIEWER, UserRole.ADMIN),
  (req: AuthedRequest, res) => {
    const schema = z.object({
      status: z.enum(['published', 'archived']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid alert status.' });
      return;
    }
    const existing = db.prepare('SELECT id, title FROM campus_alerts WHERE id = ?').get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Alert not found.' });
      return;
    }
    db.prepare('UPDATE campus_alerts SET status = ?, updated_at = ? WHERE id = ?').run(
      parsed.data.status,
      new Date().toISOString(),
      req.params.id
    );
    writeAuditLog(
      req.authUser!.id,
      req.authUser!.role,
      `alert.${parsed.data.status}`,
      'alert',
      req.params.id,
      `Alert "${String(existing.title)}" set to ${parsed.data.status}.`
    );
    res.json({ ok: true });
  }
);

// ============================================================
// ADMIN CONSOLE (ADMIN ONLY)
// ============================================================
app.get('/api/admin/overview', requireAuth, requireRole(UserRole.ADMIN), (_req, res) => {
  const count = (sql: string) => Number(db.prepare(sql).get()?.cnt ?? 0);
  res.json({
    overview: {
      campusesCount: count('SELECT COUNT(*) as cnt FROM campuses'),
      activeCampusesCount: count('SELECT COUNT(*) as cnt FROM campuses WHERE active = 1'),
      branchesCount: count('SELECT COUNT(*) as cnt FROM branches'),
      activeBranchesCount: count('SELECT COUNT(*) as cnt FROM branches WHERE active = 1'),
      domainsCount: count('SELECT COUNT(*) as cnt FROM approved_domains'),
      studentIdsCount: count('SELECT COUNT(*) as cnt FROM approved_student_ids'),
      claimedStudentIdsCount: count('SELECT COUNT(*) as cnt FROM approved_student_ids WHERE claimed_by_user_id IS NOT NULL'),
      usersCount: count('SELECT COUNT(*) as cnt FROM users'),
      studentsCount: count("SELECT COUNT(*) as cnt FROM users WHERE role = 'student'"),
      reviewersCount: count("SELECT COUNT(*) as cnt FROM users WHERE role = 'reviewer'"),
      adminsCount: count("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'"),
      totalReportsCount: count('SELECT COUNT(*) as cnt FROM threat_reports'),
      pendingReportsCount: count("SELECT COUNT(*) as cnt FROM threat_reports WHERE status IN ('Submitted', 'Under Review')"),
      publishedAlertsCount: count("SELECT COUNT(*) as cnt FROM campus_alerts WHERE status = 'published'"),
      auditLogsCount: count('SELECT COUNT(*) as cnt FROM audit_logs'),
    },
  });
});

// Campuses CRUD
app.get('/api/admin/campuses', requireAuth, requireRole(UserRole.ADMIN), (_req, res) => {
  const rows = db
    .prepare(
      `SELECT c.*, s.name AS state_name FROM campuses c JOIN states s ON s.code = c.state_code ORDER BY s.name ASC, c.name ASC`
    )
    .all();
  res.json({
    campuses: rows.map((r) => ({
      id: String(r.id),
      stateCode: String(r.state_code),
      stateName: String(r.state_name),
      name: String(r.name),
      code: String(r.code),
      district: String(r.district),
      active: Number(r.active) === 1,
      createdAt: String(r.created_at),
    })),
  });
});

app.post('/api/admin/campuses', requireAuth, requireRole(UserRole.ADMIN), (req: AuthedRequest, res) => {
  const schema = z.object({
    stateCode: z.enum(['AP', 'TS']),
    name: z.string().trim().min(2).max(140),
    code: z.string().trim().min(2).max(24).regex(/^[A-Za-z0-9_-]+$/),
    district: z.string().trim().max(80).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid campus details.' });
    return;
  }
  const id = generateId('cmp');
  const code = parsed.data.code.toUpperCase();
  try {
    db.prepare(
      `INSERT INTO campuses (id, state_code, name, code, district, active, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`
    ).run(id, parsed.data.stateCode, parsed.data.name, code, parsed.data.district, new Date().toISOString());
  } catch {
    res.status(409).json({ error: 'A campus with this code already exists.' });
    return;
  }
  writeAuditLog(req.authUser!.id, UserRole.ADMIN, 'campus.created', 'campus', id, `Added campus ${parsed.data.name} (${code}, ${parsed.data.stateCode}).`);
  res.status(201).json({ id });
});

app.patch('/api/admin/campuses/:id', requireAuth, requireRole(UserRole.ADMIN), (req: AuthedRequest, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(140).optional(),
    district: z.string().trim().max(80).optional(),
    active: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid campus update.' });
    return;
  }
  const existing = db.prepare('SELECT * FROM campuses WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Campus not found.' });
    return;
  }
  const name = parsed.data.name ?? String(existing.name);
  const district = parsed.data.district ?? String(existing.district);
  const active = parsed.data.active !== undefined ? (parsed.data.active ? 1 : 0) : Number(existing.active);
  db.prepare('UPDATE campuses SET name = ?, district = ?, active = ? WHERE id = ?').run(name, district, active, req.params.id);
  writeAuditLog(req.authUser!.id, UserRole.ADMIN, 'campus.updated', 'campus', req.params.id, `Updated campus ${name} (active=${active === 1}).`);
  res.json({ ok: true });
});

// Branches CRUD
app.get('/api/admin/branches', requireAuth, requireRole(UserRole.ADMIN), (_req, res) => {
  const rows = db.prepare('SELECT * FROM branches ORDER BY name ASC').all();
  res.json({
    branches: rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      code: String(r.code),
      durationYears: Number(r.duration_years),
      active: Number(r.active) === 1,
      createdAt: String(r.created_at),
    })),
  });
});

app.post('/api/admin/branches', requireAuth, requireRole(UserRole.ADMIN), (req: AuthedRequest, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(120),
    code: z.string().trim().min(2).max(24).regex(/^[A-Za-z0-9_-]+$/),
    durationYears: z.number().int().min(1).max(5).default(3),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid branch details.' });
    return;
  }
  const id = generateId('brn');
  const code = parsed.data.code.toUpperCase();
  try {
    db.prepare(
      `INSERT INTO branches (id, name, code, duration_years, active, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`
    ).run(id, parsed.data.name, code, parsed.data.durationYears, new Date().toISOString());
  } catch {
    res.status(409).json({ error: 'A branch with this code already exists.' });
    return;
  }
  writeAuditLog(req.authUser!.id, UserRole.ADMIN, 'branch.created', 'branch', id, `Added degree branch ${parsed.data.name} (${code}).`);
  res.status(201).json({ id });
});

app.patch('/api/admin/branches/:id', requireAuth, requireRole(UserRole.ADMIN), (req: AuthedRequest, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(120).optional(),
    durationYears: z.number().int().min(1).max(5).optional(),
    active: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid branch update.' });
    return;
  }
  const existing = db.prepare('SELECT * FROM branches WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Branch not found.' });
    return;
  }
  const name = parsed.data.name ?? String(existing.name);
  const durationYears = parsed.data.durationYears ?? Number(existing.duration_years);
  const active = parsed.data.active !== undefined ? (parsed.data.active ? 1 : 0) : Number(existing.active);
  db.prepare('UPDATE branches SET name = ?, duration_years = ?, active = ? WHERE id = ?').run(name, durationYears, active, req.params.id);
  writeAuditLog(req.authUser!.id, UserRole.ADMIN, 'branch.updated', 'branch', req.params.id, `Updated branch ${name} (active=${active === 1}).`);
  res.json({ ok: true });
});

// Approved Email Domains
app.get('/api/admin/domains', requireAuth, requireRole(UserRole.ADMIN), (_req, res) => {
  const rows = db
    .prepare(
      `SELECT d.*, c.name AS campus_name FROM approved_domains d
       LEFT JOIN campuses c ON c.id = d.campus_id ORDER BY d.domain ASC`
    )
    .all();
  res.json({
    domains: rows.map((r) => ({
      id: String(r.id),
      domain: String(r.domain),
      campusId: r.campus_id ? String(r.campus_id) : null,
      campusName: r.campus_name ? String(r.campus_name) : null,
      notes: String(r.notes || ''),
      createdAt: String(r.created_at),
    })),
  });
});

app.post('/api/admin/domains', requireAuth, requireRole(UserRole.ADMIN), (req: AuthedRequest, res) => {
  const schema = z.object({
    domain: z.string().trim().min(4).max(120).regex(/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/),
    campusId: z.string().trim().nullable().optional(),
    notes: z.string().trim().max(200).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email domain (without @).' });
    return;
  }
  const id = generateId('dom');
  const domain = parsed.data.domain.toLowerCase();
  try {
    db.prepare(
      `INSERT INTO approved_domains (id, domain, campus_id, notes, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(id, domain, parsed.data.campusId || null, parsed.data.notes, new Date().toISOString());
  } catch {
    res.status(409).json({ error: 'This domain is already in the approved list.' });
    return;
  }
  writeAuditLog(req.authUser!.id, UserRole.ADMIN, 'domain.added', 'domain', id, `Approved email domain ${domain}.`);
  res.status(201).json({ id });
});

app.delete('/api/admin/domains/:id', requireAuth, requireRole(UserRole.ADMIN), (req: AuthedRequest, res) => {
  const existing = db.prepare('SELECT domain FROM approved_domains WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Domain not found.' });
    return;
  }
  db.prepare('DELETE FROM approved_domains WHERE id = ?').run(req.params.id);
  writeAuditLog(req.authUser!.id, UserRole.ADMIN, 'domain.removed', 'domain', req.params.id, `Removed approved email domain ${String(existing.domain)}.`);
  res.json({ ok: true });
});

// Approved Student IDs
app.get('/api/admin/student-ids', requireAuth, requireRole(UserRole.ADMIN), (_req, res) => {
  const rows = db
    .prepare(
      `SELECT sid.*, c.name AS campus_name, b.name AS branch_name
       FROM approved_student_ids sid
       LEFT JOIN campuses c ON c.id = sid.campus_id
       LEFT JOIN branches b ON b.id = sid.branch_id
       ORDER BY sid.created_at DESC
       LIMIT 300`
    )
    .all();
  res.json({
    studentIds: rows.map((r) => ({
      id: String(r.id),
      studentId: String(r.student_id),
      campusId: r.campus_id ? String(r.campus_id) : null,
      campusName: r.campus_name ? String(r.campus_name) : null,
      branchId: r.branch_id ? String(r.branch_id) : null,
      branchName: r.branch_name ? String(r.branch_name) : null,
      studentYear: String(r.student_year || ''),
      claimedByUserId: r.claimed_by_user_id ? String(r.claimed_by_user_id) : null,
      createdAt: String(r.created_at),
    })),
  });
});

app.post('/api/admin/student-ids', requireAuth, requireRole(UserRole.ADMIN), (req: AuthedRequest, res) => {
  const schema = z.object({
    rawIds: z.string().trim().min(2).max(20000),
    campusId: z.string().trim().nullable().optional(),
    branchId: z.string().trim().nullable().optional(),
    studentYear: z.string().trim().max(40).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide one or more Student IDs separated by commas or newlines.' });
    return;
  }
  const tokens = Array.from(
    new Set(
      parsed.data.rawIds
        .split(/[\s,;]+/)
        .map((t) => t.trim().toUpperCase())
        .filter((t) => t.length >= 3 && t.length <= 50 && /^[A-Z0-9._-]+$/.test(t))
    )
  ).slice(0, 500);

  if (tokens.length === 0) {
    res.status(400).json({ error: 'No valid Student ID codes found.' });
    return;
  }

  const now = new Date().toISOString();
  const stmt = db.prepare(
    `INSERT OR IGNORE INTO approved_student_ids (id, student_id, campus_id, branch_id, student_year, claimed_by_user_id, created_at)
     VALUES (?, ?, ?, ?, ?, NULL, ?)`
  );
  let added = 0;
  for (const sid of tokens) {
    const result = stmt.run(
      generateId('sid'),
      sid,
      parsed.data.campusId || null,
      parsed.data.branchId || null,
      parsed.data.studentYear,
      now
    );
    if (Number(result.changes) > 0) added += 1;
  }

  writeAuditLog(req.authUser!.id, UserRole.ADMIN, 'student_id.bulk_added', 'student_id', '', `Added ${added} approved Student ID(s).`);
  res.status(201).json({ added, submitted: tokens.length });
});

app.delete('/api/admin/student-ids/:id', requireAuth, requireRole(UserRole.ADMIN), (req: AuthedRequest, res) => {
  const existing = db.prepare('SELECT student_id FROM approved_student_ids WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Student ID record not found.' });
    return;
  }
  db.prepare('DELETE FROM approved_student_ids WHERE id = ?').run(req.params.id);
  writeAuditLog(req.authUser!.id, UserRole.ADMIN, 'student_id.removed', 'student_id', req.params.id, `Removed approved Student ID ${String(existing.student_id)}.`);
  res.json({ ok: true });
});

// Admin Settings
app.get('/api/admin/settings', requireAuth, requireRole(UserRole.ADMIN), (_req, res) => {
  res.json({
    verificationMode: getSetting('verification_mode', VerificationMode.EITHER),
    allowSelfRegistration: getSetting('allow_self_registration', 'true') === 'true',
  });
});

app.patch('/api/admin/settings', requireAuth, requireRole(UserRole.ADMIN), (req: AuthedRequest, res) => {
  const schema = z.object({
    verificationMode: z.enum(['either', 'email_domain', 'student_id']).optional(),
    allowSelfRegistration: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid settings payload.' });
    return;
  }
  if (parsed.data.verificationMode) {
    setSetting('verification_mode', parsed.data.verificationMode);
  }
  if (parsed.data.allowSelfRegistration !== undefined) {
    setSetting('allow_self_registration', String(parsed.data.allowSelfRegistration));
  }
  writeAuditLog(
    req.authUser!.id,
    UserRole.ADMIN,
    'settings.updated',
    'settings',
    'platform',
    `Updated platform verification settings.`
  );
  res.json({ ok: true });
});

// Admin Users Management
app.get('/api/admin/users', requireAuth, requireRole(UserRole.ADMIN), (_req, res) => {
  const rows = db
    .prepare(
      `SELECT u.*, c.name AS campus_name, b.name AS branch_name
       FROM users u
       LEFT JOIN campuses c ON c.id = u.campus_id
       LEFT JOIN branches b ON b.id = u.branch_id
       ORDER BY
         CASE u.role WHEN 'admin' THEN 1 WHEN 'reviewer' THEN 2 ELSE 3 END,
         u.created_at DESC
       LIMIT 300`
    )
    .all();
  res.json({ users: rows.map(mapUserRow) });
});

app.post('/api/admin/users', requireAuth, requireRole(UserRole.ADMIN), (req: AuthedRequest, res) => {
  const schema = z.object({
    fullName: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(160),
    role: z.enum(['reviewer', 'admin', 'student']),
    password: z.string().min(10, 'Password must be at least 10 characters.').max(128),
    campusId: z.string().trim().nullable().optional(),
    branchId: z.string().trim().nullable().optional(),
    stateCode: z.enum(['AP', 'TS']).nullable().optional(),
    studentId: z.string().trim().max(60).nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid account details.' });
    return;
  }
  const id = generateId('usr');
  const email = parsed.data.email.toLowerCase();
  const studentId = parsed.data.studentId ? parsed.data.studentId.toUpperCase() : null;
  try {
    db.prepare(
      `INSERT INTO users (id, email, student_id, full_name, role, password_hash, state_code, campus_id, branch_id, verification_method, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'admin_created', 1, ?)`
    ).run(
      id,
      email,
      studentId,
      parsed.data.fullName,
      parsed.data.role,
      hashPassword(parsed.data.password),
      parsed.data.stateCode || null,
      parsed.data.campusId || null,
      parsed.data.branchId || null,
      new Date().toISOString()
    );
  } catch {
    res.status(409).json({ error: 'An account with this email or Student ID already exists.' });
    return;
  }
  writeAuditLog(
    req.authUser!.id,
    UserRole.ADMIN,
    'user.created',
    'user',
    id,
    `Created ${parsed.data.role} account for ${parsed.data.fullName}.`
  );
  res.status(201).json({ user: getUserById(id) });
});

app.patch('/api/admin/users/:id', requireAuth, requireRole(UserRole.ADMIN), (req: AuthedRequest, res) => {
  const schema = z.object({
    role: z.enum(['student', 'reviewer', 'admin']).optional(),
    active: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid user update.' });
    return;
  }
  const target = db.prepare('SELECT id, role, active, full_name FROM users WHERE id = ?').get(req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (req.params.id === req.authUser!.id && parsed.data.active === false) {
    res.status(400).json({ error: 'You cannot deactivate your own administrator account.' });
    return;
  }
  if (req.params.id === req.authUser!.id && parsed.data.role && parsed.data.role !== UserRole.ADMIN) {
    res.status(400).json({ error: 'You cannot downgrade your own administrator role.' });
    return;
  }

  const nextRole = parsed.data.role ?? String(target.role);
  const nextActive = parsed.data.active !== undefined ? (parsed.data.active ? 1 : 0) : Number(target.active);
  db.prepare('UPDATE users SET role = ?, active = ? WHERE id = ?').run(nextRole, nextActive, req.params.id);
  if (nextActive === 0) {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(req.params.id);
  }
  writeAuditLog(
    req.authUser!.id,
    UserRole.ADMIN,
    'user.updated',
    'user',
    req.params.id,
    `Updated ${String(target.full_name)} (role=${nextRole}, active=${nextActive === 1}).`
  );
  res.json({ ok: true });
});

// Audit Logs
app.get('/api/admin/audit-logs', requireAuth, requireRole(UserRole.ADMIN), (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const rows = q
    ? db
        .prepare(
          `SELECT a.*, u.email AS actor_email
           FROM audit_logs a
           LEFT JOIN users u ON u.id = a.actor_user_id
           WHERE lower(a.action) LIKE ? OR lower(a.summary) LIKE ? OR lower(coalesce(u.email, '')) LIKE ?
           ORDER BY a.created_at DESC LIMIT 200`
        )
        .all(`%${q}%`, `%${q}%`, `%${q}%`)
    : db
        .prepare(
          `SELECT a.*, u.email AS actor_email
           FROM audit_logs a
           LEFT JOIN users u ON u.id = a.actor_user_id
           ORDER BY a.created_at DESC LIMIT 200`
        )
        .all();

  res.json({
    logs: rows.map((r) => ({
      id: String(r.id),
      actorUserId: r.actor_user_id ? String(r.actor_user_id) : null,
      actorEmail: r.actor_email ? String(r.actor_email) : null,
      actorRole: String(r.actor_role),
      action: String(r.action),
      targetType: String(r.target_type),
      targetId: String(r.target_id || ''),
      summary: String(r.summary),
      createdAt: String(r.created_at),
    })),
  });
});

// Fallback for unknown API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Global error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Server error:', err.message);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve('dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PhishDesk – Aditya Campus Shield running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
