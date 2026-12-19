import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const MAX_EVIDENCE_BYTES = 2 * 1024 * 1024; // 2 MB

export function generateId(prefix = ''): string {
  const id = crypto.randomUUID();
  return prefix ? `${prefix}_${id}` : id;
}

export function generateTrackingCode(): string {
  const num = crypto.randomBytes(3).toString('hex').toUpperCase();
  const yr = new Date().getFullYear().toString().slice(-2);
  return `PD-${yr}-${num}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, keyBuf.length);
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function sha256Hex(input: string | Buffer): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export interface AllowedUploadMeta {
  ext: string;
  mimeType: string;
}

const MIME_MAP: Record<string, AllowedUploadMeta> = {
  'image/png': { ext: 'png', mimeType: 'image/png' },
  'image/jpeg': { ext: 'jpg', mimeType: 'image/jpeg' },
  'image/webp': { ext: 'webp', mimeType: 'image/webp' },
  'application/pdf': { ext: 'pdf', mimeType: 'application/pdf' },
  'text/plain': { ext: 'txt', mimeType: 'text/plain' },
};

function matchesMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (buf.length < 4) return mimeType === 'text/plain';
  switch (mimeType) {
    case 'image/png':
      return (
        buf.length >= 8 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47
      );
    case 'image/jpeg':
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    case 'image/webp':
      return (
        buf.length >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case 'application/pdf':
      return buf.subarray(0, 5).toString('ascii') === '%PDF-';
    case 'text/plain': {
      // Reject binary NUL bytes or HTML script tags disguised as text
      if (buf.includes(0x00)) return false;
      const sample = buf.subarray(0, 512).toString('utf8').toLowerCase();
      if (sample.includes('<script') || sample.includes('<!doctype html') || sample.includes('<svg')) {
        return false;
      }
      return true;
    }
    default:
      return false;
  }
}

export function sanitizeDisplayFilename(raw: string): string {
  const base = path.basename(raw || 'evidence');
  const cleaned = base.replace(/[^a-zA-Z0-9._ -]/g, '_').trim();
  return cleaned.slice(0, 120) || 'evidence';
}

export interface SavedEvidence {
  storedName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256Hex: string;
}

export function saveEvidenceFile(
  uploadDir: string,
  input: { fileName: string; mimeType: string; base64Data: string }
): SavedEvidence {
  const normalizedMime = input.mimeType.toLowerCase().trim();
  const meta = MIME_MAP[normalizedMime];
  if (!meta) {
    throw new Error('Unsupported file type. Only PNG, JPEG, WEBP, PDF, and plain text files are allowed.');
  }

  // Strip optional data URL prefix
  const cleanBase64 = input.base64Data.includes(',')
    ? input.base64Data.slice(input.base64Data.indexOf(',') + 1)
    : input.base64Data;

  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length === 0) {
    throw new Error('Evidence file is empty.');
  }
  if (buffer.length > MAX_EVIDENCE_BYTES) {
    throw new Error('Evidence file exceeds the 2 MB limit.');
  }
  if (!matchesMagicBytes(buffer, meta.mimeType)) {
    throw new Error('File content does not match the declared file type.');
  }

  const resolvedBase = path.resolve(uploadDir);
  fs.mkdirSync(resolvedBase, { recursive: true });

  const storedName = `${crypto.randomUUID()}.${meta.ext}`;
  const targetPath = path.resolve(resolvedBase, storedName);
  if (!targetPath.startsWith(resolvedBase + path.sep)) {
    throw new Error('Invalid storage path.');
  }

  fs.writeFileSync(targetPath, buffer, { mode: 0o600 });

  return {
    storedName,
    originalName: sanitizeDisplayFilename(input.fileName),
    mimeType: meta.mimeType,
    sizeBytes: buffer.length,
    sha256Hex: sha256Hex(buffer),
  };
}

export function resolveSafeUploadPath(uploadDir: string, storedName: string): string | null {
  const baseName = path.basename(storedName);
  if (!/^[a-f0-9-]+\.(png|jpg|webp|pdf|txt)$/i.test(baseName)) {
    return null;
  }
  const resolvedBase = path.resolve(uploadDir);
  const resolvedTarget = path.resolve(resolvedBase, baseName);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  if (!fs.existsSync(resolvedTarget)) {
    return null;
  }
  return resolvedTarget;
}

// Lightweight sliding-window rate limiter for authentication & submission endpoints
const buckets = new Map<string, number[]>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const windowStart = now - windowMs;
  const timestamps = (buckets.get(key) ?? []).filter((ts) => ts > windowStart);
  if (timestamps.length >= maxRequests) {
    buckets.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  buckets.set(key, timestamps);
  return true;
}

// Periodically prune stale buckets
setInterval(() => {
  const cutoff = Date.now() - 15 * 60 * 1000;
  for (const [key, list] of buckets.entries()) {
    const fresh = list.filter((ts) => ts > cutoff);
    if (fresh.length === 0) buckets.delete(key);
    else buckets.set(key, fresh);
  }
}, 5 * 60 * 1000).unref();
