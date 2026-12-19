import { RiskLevel, ScanFinding, ScanResult } from './types.ts';

const SHORTENER_HOSTS = new Set([
  'bit.ly',
  'tinyurl.com',
  't.co',
  'cutt.ly',
  'rb.gy',
  'is.gd',
  'ow.ly',
  'shorturl.at',
  'rebrand.ly',
  'tiny.cc',
  's.id',
  'goo.su',
  'buff.ly',
]);

const SUSPICIOUS_TLDS = new Set([
  'xyz',
  'top',
  'click',
  'tk',
  'ml',
  'ga',
  'cf',
  'gq',
  'zip',
  'mov',
  'support',
  'online',
  'site',
  'club',
  'buzz',
  'work',
  'rest',
  'icu',
  'cfd',
  'live',
  'quest',
  'sbs',
  'shop',
  'ru',
  'cn',
]);

const URL_REGEX = /(?:https?:\/\/|www\.)[^\s<>"'()]+|(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|in|org|net|edu|gov|co|xyz|top|click|tk|ml|ga|cf|gq|zip|info|online|site|club|live|io|me|ly|cc|app|shop|support|buzz|work)(?:\/[^\s<>"'()]*)?/gi;

export const PRELIMINARY_DISCLAIMER =
  'Preliminary automated analysis only. This assessment checks visible URL structure and text patterns without opening any link. It is not proof that a message or link is malicious or safe. Always verify with an authorised reviewer or your college office before acting.';

export function defangUrl(raw: string): string {
  return raw
    .trim()
    .replace(/^https:\/\//i, 'hxxps://')
    .replace(/^http:\/\//i, 'hxxp://')
    .replace(/\./g, '[.]');
}

export function extractUrls(text: string): string[] {
  const matches = text.match(URL_REGEX) ?? [];
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const m of matches) {
    const trimmed = m.replace(/[.,;:!?)\]]+$/, '');
    if (trimmed.length < 4 || trimmed.length > 500) continue;
    // Skip email addresses masquerading as domains
    if (text.includes(`@${trimmed}`)) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(trimmed);
    }
    if (cleaned.length >= 12) break;
  }
  return cleaned;
}

export function normalizeUrlForGrouping(raw: string): string {
  const input = raw.trim();
  if (!input) return '';
  const candidate = /^https?:\/\//i.test(input) ? input : `https://${input}`;
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const path = parsed.pathname.replace(/\/+$/, '').toLowerCase();
    // Keep only non-tracking query keys sorted for better grouping
    const trackingPrefixes = ['utm_', 'fbclid', 'gclid', 'ref', 'mc_eid'];
    const params = Array.from(parsed.searchParams.entries())
      .filter(([k]) => !trackingPrefixes.some((p) => k.toLowerCase().startsWith(p)))
      .sort(([a], [b]) => a.localeCompare(b));
    const query = params.length > 0 ? `?${params.map(([k, v]) => `${k}=${v}`).join('&')}` : '';
    return `${host}${path}${query}`;
  } catch {
    return input.toLowerCase().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  }
}

export function detectSensitiveSecrets(text: string): string[] {
  const warnings: string[] = [];
  const lower = text.toLowerCase();
  if (/(?:password|passwd|pwd)\s*[:=]\s*\S{4,}/i.test(text)) {
    warnings.push('Possible password value detected in text');
  }
  if (/\b(?:otp|one[- ]time password|cvv|pin)\s*(?:is|:|=)\s*\d{3,8}\b/i.test(text)) {
    warnings.push('Possible OTP, CVV, or PIN value detected in text');
  }
  if (/\b(?:\d[ -]*?){13,19}\b/.test(text)) {
    const digitsOnly = text.match(/(?:\d[ -]*?){13,19}/g) ?? [];
    if (digitsOnly.some((d) => d.replace(/\D/g, '').length >= 13 && d.replace(/\D/g, '').length <= 19)) {
      warnings.push('Possible bank card or account number sequence detected');
    }
  }
  if (lower.includes('netbanking password') || lower.includes('atm pin')) {
    warnings.push('Banking credential keyword detected — remove personal secrets before submitting');
  }
  return warnings;
}

function analyzeSingleUrl(rawUrl: string, addFinding: (f: ScanFinding) => void) {
  const candidate = /^https?:\/\//i.test(rawUrl) ? rawUrl : `http://${rawUrl}`;
  let parsed: URL | null = null;
  try {
    parsed = new URL(candidate);
  } catch {
    addFinding({
      id: `url-malformed-${rawUrl.slice(0, 12)}`,
      category: 'URL Structure',
      severity: 'medium',
      title: 'Malformed or obfuscated URL format',
      explanation: 'This link does not follow a clean standard web address structure, which is often used to confuse filters.',
      evidence: defangUrl(rawUrl).slice(0, 120),
      points: 18,
    });
    return;
  }

  const host = parsed.hostname.toLowerCase();
  const fullPath = `${parsed.pathname}${parsed.search}`.toLowerCase();
  const tld = host.split('.').pop() ?? '';

  if (rawUrl.includes('@')) {
    addFinding({
      id: `url-userinfo-${host}`,
      category: 'URL Structure',
      severity: 'high',
      title: 'Misleading "@" sign in URL',
      explanation: 'Everything before the "@" symbol can be ignored by browsers, hiding the real destination website after it.',
      evidence: defangUrl(rawUrl).slice(0, 120),
      points: 35,
    });
  }

  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.startsWith('[')) {
    addFinding({
      id: `url-ip-${host}`,
      category: 'Domain & Host',
      severity: 'high',
      title: 'Uses a raw IP address instead of a domain name',
      explanation: 'Official college portals and banks use registered domain names, rarely direct numeric IP addresses.',
      evidence: defangUrl(host),
      points: 32,
    });
  }

  if (host.includes('xn--')) {
    addFinding({
      id: `url-punycode-${host}`,
      category: 'Domain & Host',
      severity: 'high',
      title: 'Encoded international characters (punycode)',
      explanation: 'Punycode domains ("xn--") can visually imitate familiar letters to impersonate legitimate college or banking sites.',
      evidence: defangUrl(host),
      points: 30,
    });
  }

  if (SHORTENER_HOSTS.has(host.replace(/^www\./, ''))) {
    addFinding({
      id: `url-shortener-${host}`,
      category: 'Domain & Host',
      severity: 'medium',
      title: 'Hidden destination via URL shortener',
      explanation: 'Shortened links mask the real website address. Do not tap shortened links from unsolicited messages.',
      evidence: defangUrl(rawUrl).slice(0, 100),
      points: 20,
    });
  }

  if (SUSPICIOUS_TLDS.has(tld)) {
    addFinding({
      id: `url-tld-${tld}-${host}`,
      category: 'Domain & Host',
      severity: 'medium',
      title: `Uncommon domain ending (.${tld})`,
      explanation: `Low-cost or high-abuse domain extensions like ".${tld}" frequently appear in temporary phishing campaigns.`,
      evidence: defangUrl(host),
      points: 18,
    });
  }

  const labels = host.split('.').filter(Boolean);
  if (labels.length >= 4) {
    addFinding({
      id: `url-subdomains-${host}`,
      category: 'URL Structure',
      severity: 'medium',
      title: 'Excessive subdomain chaining',
      explanation: 'Attackers add multiple subdomains (for example placing a brand name on the left) to make a fake site look trustworthy.',
      evidence: defangUrl(host),
      points: 16,
    });
  }

  const hasAuthTerms = /(login|signin|verify|kyc|account|password|otp|unlock|scholarship|hallticket|examfee|refund|upi|claim|reward)/.test(fullPath + host);
  if (parsed.protocol === 'http:' && /^http:\/\//i.test(rawUrl) && hasAuthTerms) {
    addFinding({
      id: `url-http-login-${host}`,
      category: 'URL Structure',
      severity: 'high',
      title: 'Unencrypted HTTP link asking for account or fee action',
      explanation: 'Submitting logins, verification details, or payments over plain HTTP exposes data in transit and is a strong phishing warning sign.',
      evidence: defangUrl(rawUrl).slice(0, 120),
      points: 24,
    });
  }

  if (/\.(apk|exe|scr|bat|msi|zip|rar)(\?|$)/i.test(parsed.pathname)) {
    addFinding({
      id: `url-file-${host}`,
      category: 'URL Structure',
      severity: 'high',
      title: 'Direct executable or archive download link',
      explanation: 'Unsolicited APK, executable, or compressed archive downloads frequently carry malware targeting student phones or laptops.',
      evidence: defangUrl(parsed.pathname).slice(0, 100),
      points: 30,
    });
  }

  if (/aditya|university|college|scholarship|sbi|hdfc|icici|paytm|phonepe|gpay|uidai|epass/.test(host) && !/\.(edu\.in|ac\.in|gov\.in)$/.test(host)) {
    addFinding({
      id: `url-impersonation-${host}`,
      category: 'Impersonation',
      severity: 'high',
      title: 'Possible brand or institutional name in non-official domain',
      explanation: 'The link mentions a college, scholarship, bank, or payment service inside a domain that does not end in an official ".ac.in", ".edu.in", or ".gov.in" address.',
      evidence: defangUrl(host),
      points: 26,
    });
  }

  if (host.split('-').length >= 3) {
    addFinding({
      id: `url-hyphens-${host}`,
      category: 'Domain & Host',
      severity: 'low',
      title: 'Multiple hyphens in domain name',
      explanation: 'Legitimate campus portals rarely combine three or more hyphenated words in a single domain label.',
      evidence: defangUrl(host),
      points: 10,
    });
  }
}

interface TextRule {
  id: string;
  category: ScanFinding['category'];
  severity: ScanFinding['severity'];
  title: string;
  explanation: string;
  points: number;
  pattern: RegExp;
}

const TEXT_RULES: TextRule[] = [
  {
    id: 'kw-urgency',
    category: 'Wording & Urgency',
    severity: 'medium',
    title: 'High-pressure urgency or threat of penalty',
    explanation: 'Scammers manufacture panic ("within 24 hours", "suspended", "blocked today") to stop you from verifying the message calmly.',
    points: 18,
    pattern: /\b(urgent|immediately|within\s+\d+\s*(?:hours?|hrs?|minutes?|mins?)|last chance|final notice|account (?:will be )?(?:suspended|blocked|closed|deactivated)|act now|expires? today|action required)\b/i,
  },
  {
    id: 'kw-otp-credentials',
    category: 'Payment & Credentials',
    severity: 'high',
    title: 'Requests OTP, PIN, password, or KYC verification',
    explanation: 'Neither colleges, banks, nor exam boards ever ask you to share an OTP, UPI PIN, CVV, or login password over messages or links.',
    points: 34,
    pattern: /\b(share (?:your )?otp|enter otp|send otp|upi pin|cvv|net ?banking password|confirm (?:your )?password|update (?:your )?kyc|kyc verification|aadhaar update|pan card update|verify your bank)\b/i,
  },
  {
    id: 'kw-scholarship-exam',
    category: 'Impersonation',
    severity: 'medium',
    title: 'Unsolicited scholarship, fee refund, or hall ticket lure',
    explanation: 'Student-targeted scams frequently promise instant fee waivers, scholarships, or urgent exam hall ticket re-issues tied to external links.',
    points: 20,
    pattern: /\b(scholarship (?:approved|awarded|claim|fee)|fee (?:waiver|refund|pending)|hall ?ticket (?:blocked|update|download)|exam fee penalty|jnanabhumi|epass|reimbursement claim)\b/i,
  },
  {
    id: 'kw-job-task',
    category: 'Payment & Credentials',
    severity: 'high',
    title: 'Too-good-to-be-true job or task-earning pitch',
    explanation: 'Messages promising high daily pay for simple online tasks, Telegram groups, or registration fees are common student fraud lures.',
    points: 26,
    pattern: /\b(earn\s*(?:₹|rs\.?|inr)?\s*\d[\d,]*\s*(?:daily|per day|a day)|part[- ]time (?:job|work)|work from home.*(?:telegram|whatsapp)|prepaid task|like and subscribe.*earn|guaranteed placement.*fee|registration fee.*(?:job|internship))\b/i,
  },
  {
    id: 'kw-authority-impersonation',
    category: 'Impersonation',
    severity: 'medium',
    title: 'Claims urgent request from principal, HOD, or faculty',
    explanation: 'Impersonators pose as college leadership or HR to pressure students into buying gift cards, paying fees, or forwarding codes.',
    points: 22,
    pattern: /\b(from the (?:principal|hod|dean|director)|urgent gift card|buy (?:amazon|google play) card|don'?t call,? text only|in a meeting right now.*(?:send|pay|transfer))\b/i,
  },
  {
    id: 'kw-payment-lure',
    category: 'Payment & Credentials',
    severity: 'high',
    title: 'QR code, lottery, or refund-transfer bait',
    explanation: 'Scanning a QR code or entering a UPI PIN always sends money out of your account — you never need a PIN to receive money or refunds.',
    points: 26,
    pattern: /\b(scan (?:this )?qr to receive|claim (?:your )?(?:prize|reward|lottery|cashback)|you(?:'ve| have) won|processing fee|parcel (?:held|stopped)|customs fee|send ₹?\d+ to verify)\b/i,
  },
  {
    id: 'kw-off-platform',
    category: 'Wording & Urgency',
    severity: 'low',
    title: 'Pushes conversation to private chat apps',
    explanation: 'Scammers often try to move victims quickly to unmonitored Telegram or unknown WhatsApp numbers to avoid college oversight.',
    points: 12,
    pattern: /\b(join (?:our )?telegram|dm on telegram|message on whatsapp|click link in bio|t\.me\/|chat\.whatsapp\.com)\b/i,
  },
  {
    id: 'kw-install-app',
    category: 'URL Structure',
    severity: 'high',
    title: 'Urges installing an unofficial app or remote tool',
    explanation: 'Installing unknown APK files or remote-screen apps (AnyDesk, TeamViewer) gives attackers full control over your phone and banking apps.',
    points: 32,
    pattern: /\b(install (?:this )?apk|download apk|anydesk|teamviewer|quicksupport|rustdesk|enable unknown sources|screen share)\b/i,
  },
];

export function analyzeThreatInput(rawUrl: string, rawMessage: string): ScanResult {
  const combinedText = `${rawUrl}\n${rawMessage}`.trim();
  const findings: ScanFinding[] = [];
  const seenIds = new Set<string>();

  const addFinding = (finding: ScanFinding) => {
    if (seenIds.has(finding.id)) return;
    seenIds.add(finding.id);
    findings.push(finding);
  };

  const detectedUrls = extractUrls(rawUrl ? `${rawUrl} ${rawMessage}` : rawMessage);
  const defangedUrls = detectedUrls.map(defangUrl);

  for (const url of detectedUrls) {
    analyzeSingleUrl(url, addFinding);
  }

  for (const rule of TEXT_RULES) {
    const match = combinedText.match(rule.pattern);
    if (match) {
      addFinding({
        id: rule.id,
        category: rule.category,
        severity: rule.severity,
        title: rule.title,
        explanation: rule.explanation,
        evidence: match[0].slice(0, 90),
        points: rule.points,
      });
    }
  }

  // Cap score cleanly at 100
  const rawScore = findings.reduce((sum, f) => sum + f.points, 0);
  const score = Math.min(100, Math.round(rawScore));

  let riskLevel: RiskLevel = RiskLevel.LOW;
  if (score >= 60) {
    riskLevel = RiskLevel.HIGH;
  } else if (score >= 25) {
    riskLevel = RiskLevel.CAUTION;
  }

  // Sort findings by severity desc then points desc
  const severityRank = { high: 3, medium: 2, low: 1 };
  findings.sort((a, b) => severityRank[b.severity] - severityRank[a.severity] || b.points - a.points);

  const sensitiveDataDetected = detectSensitiveSecrets(combinedText);

  let summary = '';
  if (findings.length === 0) {
    summary =
      'No common automated phishing markers were found in the submitted text or link structure. Still treat unexpected requests cautiously and verify with your college office when unsure.';
  } else if (riskLevel === RiskLevel.HIGH) {
    summary = `Multiple high-risk indicators (${findings.length} warning signs) matched known phishing or campus scam patterns. Avoid clicking any link, replying, or sharing personal details.`;
  } else if (riskLevel === RiskLevel.CAUTION) {
    summary = `${findings.length} caution indicator${findings.length === 1 ? '' : 's'} detected. Independently confirm the sender through official college channels before taking action.`;
  } else {
    summary = `${findings.length} minor indicator${findings.length === 1 ? '' : 's'} noted. Double-check the sender identity and web address carefully.`;
  }

  return {
    score,
    riskLevel,
    defangedUrls,
    detectedUrls,
    findings,
    sensitiveDataDetected,
    summary,
    disclaimer: PRELIMINARY_DISCLAIMER,
  };
}
