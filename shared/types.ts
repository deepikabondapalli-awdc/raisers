export enum UserRole {
  STUDENT = 'student',
  REVIEWER = 'reviewer',
  ADMIN = 'admin',
}

export enum StateCode {
  AP = 'AP',
  TS = 'TS',
}

export enum ReportStatus {
  SUBMITTED = 'Submitted',
  UNDER_REVIEW = 'Under Review',
  VERIFIED = 'Verified',
  CLOSED = 'Closed',
}

export enum Verdict {
  SAFE = 'Safe',
  SUSPICIOUS = 'Suspicious',
  CONFIRMED_SCAM = 'Confirmed Scam',
}

export enum RiskLevel {
  LOW = 'Low Risk',
  CAUTION = 'Caution',
  HIGH = 'High Risk',
}

export enum VerificationMode {
  EITHER = 'either',
  EMAIL_DOMAIN = 'email_domain',
  STUDENT_ID = 'student_id',
}

export const SCAM_CATEGORIES = [
  'Fake Scholarship / Fee Waiver',
  'Exam Hall Ticket / Result Phishing',
  'Part-Time Job / Internship Scam',
  'Campus / Faculty Impersonation',
  'UPI / Banking / KYC Fraud',
  'Account Login / Password Theft',
  'WhatsApp / Telegram Group Scam',
  'Parcel / Delivery Fee Scam',
  'QR Code / Refund Scam',
  'Malicious Attachment / APK Link',
  'Other Suspicious Message',
] as const;

export type ScamCategory = (typeof SCAM_CATEGORIES)[number];

export const STUDENT_YEARS = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year',
  'Staff / Faculty',
] as const;

export type StudentYear = (typeof STUDENT_YEARS)[number];

export interface CollegeState {
  code: StateCode;
  name: string;
}

export interface Campus {
  id: string;
  stateCode: StateCode;
  stateName?: string;
  name: string;
  code: string;
  district: string;
  active: boolean;
  createdAt: string;
}

export interface Branch {
  id: string;
  name: string;
  code: string;
  durationYears: number;
  active: boolean;
  createdAt: string;
}

export interface PublicConfig {
  needsAdminSetup: boolean;
  states: CollegeState[];
  campuses: Campus[];
  branches: Branch[];
  studentYears: string[];
  scamCategories: string[];
  verificationMode: VerificationMode;
  allowSelfRegistration: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  studentId: string | null;
  fullName: string;
  role: UserRole;
  stateCode: StateCode | null;
  campusId: string | null;
  campusName: string | null;
  branchId: string | null;
  branchName: string | null;
  studentYear: string | null;
  verificationMethod: string;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface ScanFinding {
  id: string;
  category: 'URL Structure' | 'Domain & Host' | 'Wording & Urgency' | 'Payment & Credentials' | 'Impersonation';
  severity: 'low' | 'medium' | 'high';
  title: string;
  explanation: string;
  evidence: string;
  points: number;
}

export interface ScanResult {
  score: number;
  riskLevel: RiskLevel;
  defangedUrls: string[];
  detectedUrls: string[];
  findings: ScanFinding[];
  sensitiveDataDetected: string[];
  summary: string;
  disclaimer: string;
}

export interface EvidenceFile {
  id: string;
  reportId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256Hex: string;
  uploadedAt: string;
}

export interface ThreatReport {
  id: string;
  trackingCode: string;
  stateCode: StateCode;
  stateName?: string;
  campusId: string;
  campusName?: string;
  branchId: string;
  branchName?: string;
  studentYear: string | null;
  scamCategory: string;
  defangedUrl: string;
  submittedUrl?: string;
  urlHash: string;
  messageText: string;
  senderInfo: string;
  preliminaryScore: number;
  preliminaryLevel: RiskLevel;
  preliminaryFindings: ScanFinding[];
  status: ReportStatus;
  verdict: Verdict | null;
  reviewerExplanation: string;
  reviewedAt: string | null;
  duplicateCount?: number;
  evidence: EvidenceFile[];
  linkedAlertId?: string | null;
  linkedAlertStatus?: string | null;
  createdAt: string;
  updatedAt: string;
  // Only populated for reviewer/admin queues
  reporterName?: string;
  reporterEmail?: string;
  reporterStudentId?: string | null;
}

export interface DecisionLog {
  id: string;
  reportId: string;
  reviewerName: string;
  previousStatus: ReportStatus;
  newStatus: ReportStatus;
  verdict: Verdict | null;
  explanation: string;
  alertPublished: boolean;
  decidedAt: string;
}

export interface CommunityCluster {
  urlHash: string;
  defangedUrl: string;
  reportCount: number;
  uniqueStudentCount: number;
  campusCount: number;
  branchCount: number;
  affectedStates: StateCode[];
  categories: string[];
  latestStatus: ReportStatus;
  highestVerdict: Verdict | null;
  maxPreliminaryScore: number;
  firstReportedAt: string;
  lastReportedAt: string;
}

export interface CampusAlert {
  id: string;
  sourceReportId: string;
  title: string;
  summary: string;
  safetyAdvice: string;
  scamCategory: string;
  stateCode: StateCode;
  stateName?: string;
  campusId: string | null;
  campusName: string | null;
  branchId: string | null;
  branchName: string | null;
  defangedIndicator: string;
  urlHash: string;
  severity: 'High' | 'Critical';
  status: 'published' | 'archived';
  publishedAt: string;
  updatedAt: string;
  reportCount: number;
}

export interface SafetyTip {
  id: string;
  category: string;
  title: string;
  body: string;
  sortOrder: number;
}

export interface ScanHistoryItem {
  id: string;
  inputType: 'url' | 'message' | 'combined';
  defangedPreview: string;
  riskScore: number;
  riskLevel: RiskLevel;
  findingCount: number;
  createdAt: string;
}

export interface DashboardSummary {
  stats: {
    mySubmitted: number;
    myUnderReview: number;
    confirmedAlerts: number;
    clusteredThreats: number;
    pendingQueueCount?: number;
  };
  trend: Array<{
    date: string;
    label: string;
    reports: number;
    alerts: number;
  }>;
  categoryBreakdown: Array<{
    category: string;
    shortName: string;
    count: number;
  }>;
  recentAlerts: CampusAlert[];
  safetyTips: SafetyTip[];
}

export interface ApprovedDomain {
  id: string;
  domain: string;
  campusId: string | null;
  campusName: string | null;
  notes: string;
  createdAt: string;
}

export interface ApprovedStudentId {
  id: string;
  studentId: string;
  campusId: string | null;
  campusName: string | null;
  branchId: string | null;
  branchName: string | null;
  studentYear: string;
  claimedByUserId: string | null;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorUserId: string | null;
  actorEmail: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface AdminOverview {
  campusesCount: number;
  activeCampusesCount: number;
  branchesCount: number;
  activeBranchesCount: number;
  domainsCount: number;
  studentIdsCount: number;
  claimedStudentIdsCount: number;
  usersCount: number;
  studentsCount: number;
  reviewersCount: number;
  adminsCount: number;
  totalReportsCount: number;
  pendingReportsCount: number;
  publishedAlertsCount: number;
  auditLogsCount: number;
}
