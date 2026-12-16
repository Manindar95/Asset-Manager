import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { NextFunction, Request, Response } from 'express';
import { isEmailConfigured, sendPasswordResetEmail } from './emailService.ts';

interface StoredCredential {
  salt: string;
  hash: string;
  email?: string;
  createdAt: string;
}

interface StoredResetToken {
  tokenHash: string;
  expiresAt: number;
  used: boolean;
  createdAt: string;
}

interface SessionPayload {
  sid: string;
  iat: number;
  exp: number;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const AUTH_FILE = path.join(DATA_DIR, 'auth.json');
const RESET_FILE = path.join(DATA_DIR, 'reset-tokens.json');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const RESET_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_ATTEMPTS = 12;
const WINDOW_MS = 5 * 60 * 1000;
const MAX_RESET_REQUESTS = 5;
const RESET_WINDOW_MS = 15 * 60 * 1000;
const MAX_TOKEN_CHECKS = 15;
const MAX_SETUP_ATTEMPTS = 10;
const MAX_ADVISOR_REQUESTS = 10;
const MAX_TRACKED_IPS = 2000;
const MAX_ACTIVE_SESSIONS = 200;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SAFE_FALLBACK_HOST_REGEX =
  /^(localhost|127\.0\.0\.1|\[::1\]|[a-zA-Z0-9-]+\.(a\.)?run\.app|[a-zA-Z0-9-]+\.(web\.app|firebaseapp\.com))(:\d{1,5})?$/i;

// In-memory signing fallback when AUTH_SESSION_SECRET is not provided
const SESSION_SECRET =
  process.env.AUTH_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

// Active issued session IDs (supports server-side revocation on logout/reset)
const activeSessions = new Map<string, number>();

// Per-IP rate limiters (keyed off Express trust-proxy req.ip)
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const resetAttempts = new Map<string, { count: number; resetAt: number }>();
const resetCheckAttempts = new Map<string, { count: number; resetAt: number }>();
const setupAttempts = new Map<string, { count: number; resetAt: number }>();
const advisorAttempts = new Map<string, { count: number; resetAt: number }>();

function getEnvPasscode(): string {
  return (process.env.APP_PASSCODE ?? '').trim();
}

function writeFileSecureAtomic(filePath: string, content: string): void {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const tmpPath = `${filePath}.tmp.${crypto.randomBytes(6).toString('hex')}`;
  fs.writeFileSync(tmpPath, content, { mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}

function readClaimedCredential(): StoredCredential | null {
  try {
    if (!fs.existsSync(AUTH_FILE)) return null;
    const raw = fs.readFileSync(AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredCredential>;
    if (
      typeof parsed.salt === 'string' &&
      typeof parsed.hash === 'string' &&
      parsed.salt.length >= 16 &&
      parsed.hash.length >= 64
    ) {
      return {
        salt: parsed.salt,
        hash: parsed.hash,
        email: typeof parsed.email === 'string' ? parsed.email : undefined,
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function getOwnerEmail(): string | null {
  const envOwner = (process.env.OWNER_EMAIL ?? '').trim();
  if (envOwner && EMAIL_REGEX.test(envOwner)) return envOwner;

  const claimedEmail = readClaimedCredential()?.email?.trim() ?? '';
  if (claimedEmail && EMAIL_REGEX.test(claimedEmail)) return claimedEmail;

  const smtpUser = (process.env.SMTP_USER ?? '').trim();
  if (smtpUser && EMAIL_REGEX.test(smtpUser)) return smtpUser;

  return null;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export function getAuthStatus(): {
  configured: boolean;
  mode: 'env' | 'claimed' | 'setup';
  emailConfigured: boolean;
  hasRecoveryEmail: boolean;
  maskedEmail: string | null;
} {
  const envConfigured = getEnvPasscode().length > 0;
  const claimed = readClaimedCredential();
  const ownerEmail = getOwnerEmail();

  return {
    configured: envConfigured || claimed !== null,
    mode: envConfigured ? 'env' : claimed !== null ? 'claimed' : 'setup',
    emailConfigured: isEmailConfigured(),
    hasRecoveryEmail: ownerEmail !== null,
    maskedEmail: ownerEmail ? maskEmail(ownerEmail) : null,
  };
}

function constantTimeStringMatch(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashPasswordScrypt(password: string, saltHex: string): Buffer {
  return crypto.scryptSync(password, saltHex, 64);
}

function hashResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

function readResetToken(): StoredResetToken | null {
  try {
    if (!fs.existsSync(RESET_FILE)) return null;
    const raw = fs.readFileSync(RESET_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredResetToken>;
    if (
      typeof parsed.tokenHash === 'string' &&
      typeof parsed.expiresAt === 'number' &&
      typeof parsed.used === 'boolean'
    ) {
      return {
        tokenHash: parsed.tokenHash,
        expiresAt: parsed.expiresAt,
        used: parsed.used,
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeResetToken(record: StoredResetToken): void {
  writeFileSecureAtomic(RESET_FILE, JSON.stringify(record));
}

function verifyActiveResetToken(rawToken: string): StoredResetToken | null {
  if (!rawToken || rawToken.length < 16 || rawToken.length > 256) return null;
  const stored = readResetToken();
  if (!stored || stored.used || stored.expiresAt <= Date.now()) {
    return null;
  }

  const candidateHash = Buffer.from(hashResetToken(rawToken), 'hex');
  const storedHash = Buffer.from(stored.tokenHash, 'hex');
  if (candidateHash.length !== storedHash.length) return null;
  if (!crypto.timingSafeEqual(candidateHash, storedHash)) return null;

  return stored;
}

function issueSessionToken(): { token: string; expiresInMs: number } {
  const now = Date.now();
  const sid = crypto.randomBytes(18).toString('hex');
  const exp = now + SESSION_TTL_MS;

  for (const [key, expiresAt] of activeSessions.entries()) {
    if (expiresAt <= now) activeSessions.delete(key);
  }
  while (activeSessions.size >= MAX_ACTIVE_SESSIONS) {
    const oldestKey = activeSessions.keys().next().value;
    if (!oldestKey) break;
    activeSessions.delete(oldestKey);
  }
  activeSessions.set(sid, exp);

  const payload: SessionPayload = { sid, iat: now, exp };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');

  return { token: `${payloadB64}.${sig}`, expiresInMs: SESSION_TTL_MS };
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || token.length > 512) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as Partial<SessionPayload>;
    if (
      typeof parsed.sid !== 'string' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.iat !== 'number'
    ) {
      return null;
    }
    const now = Date.now();
    if (parsed.exp <= now) {
      activeSessions.delete(parsed.sid);
      return null;
    }
    const storedExp = activeSessions.get(parsed.sid);
    if (!storedExp || storedExp <= now) {
      return null;
    }
    return { sid: parsed.sid, iat: parsed.iat, exp: parsed.exp };
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string): void {
  const verified = verifySessionToken(token);
  if (verified) {
    activeSessions.delete(verified.sid);
  }
}

export function getClientIp(req: Request): string {
  // Relies on Express `trust proxy` configuration so spoofed X-Forwarded-For headers cannot bypass rate limits
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function pruneWindowMap(map: Map<string, { count: number; resetAt: number }>): void {
  const now = Date.now();
  for (const [key, entry] of map.entries()) {
    if (entry.resetAt <= now) map.delete(key);
  }
  while (map.size >= MAX_TRACKED_IPS) {
    const oldestKey = map.keys().next().value;
    if (!oldestKey) break;
    map.delete(oldestKey);
  }
}

function checkWindowLimit(
  map: Map<string, { count: number; resetAt: number }>,
  ip: string,
  max: number
): boolean {
  const now = Date.now();
  const entry = map.get(ip);
  if (!entry || entry.resetAt <= now) return true;
  return entry.count < max;
}

function recordWindowHit(
  map: Map<string, { count: number; resetAt: number }>,
  ip: string,
  windowMs: number
): void {
  pruneWindowMap(map);
  const now = Date.now();
  const entry = map.get(ip);
  if (!entry || entry.resetAt <= now) {
    map.set(ip, { count: 1, resetAt: now + windowMs });
  } else {
    entry.count += 1;
  }
}

function isAllowedHostHeader(host: string): boolean {
  const configuredAllowed = (process.env.ALLOWED_HOSTS ?? '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  if (configuredAllowed.includes(host.toLowerCase())) {
    return true;
  }
  return SAFE_FALLBACK_HOST_REGEX.test(host);
}

function getSafeBaseUrl(req: Request): string {
  const envAppUrl = (process.env.APP_URL ?? '').trim().replace(/\/+$/, '');
  if (
    envAppUrl &&
    envAppUrl !== 'MY_APP_URL' &&
    (envAppUrl.startsWith('https://') || envAppUrl.startsWith('http://'))
  ) {
    return envAppUrl;
  }

  const rawHost = (req.get('host') ?? '').trim();
  if (rawHost && isAllowedHostHeader(rawHost)) {
    const proto = req.protocol === 'https' ? 'https' : 'http';
    return `${proto}://${rawHost}`;
  }

  return `http://localhost:${Number(process.env.PORT) || 3000}`;
}

export function handleSetupPassword(req: Request, res: Response): Response {
  const ip = getClientIp(req);
  if (!checkWindowLimit(setupAttempts, ip, MAX_SETUP_ATTEMPTS)) {
    return res
      .status(429)
      .json({ error: 'Too many setup attempts. Please wait a few minutes.' });
  }
  recordWindowHit(setupAttempts, ip, WINDOW_MS);

  if (getEnvPasscode().length > 0 || readClaimedCredential() !== null) {
    return res.status(409).json({ error: 'Password is already configured. Please log in.' });
  }

  const body = req.body as { password?: unknown; email?: unknown };
  if (typeof body?.password !== 'string') {
    return res.status(400).json({ error: 'Password is required.' });
  }

  const password = body.password;
  if (password.length < 6 || password.length > 128) {
    return res
      .status(400)
      .json({ error: 'Password must be between 6 and 128 characters.' });
  }

  let cleanEmail: string | undefined;
  if (typeof body?.email === 'string' && body.email.trim().length > 0) {
    const trimmedEmail = body.email.trim().slice(0, 120);
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    cleanEmail = trimmedEmail;
  }

  try {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(password, salt).toString('hex');
    const record: StoredCredential = {
      salt,
      hash,
      ...(cleanEmail ? { email: cleanEmail } : {}),
      createdAt: new Date().toISOString(),
    };

    // Atomic exclusive creation prevents race conditions on bootstrap
    fs.writeFileSync(AUTH_FILE, JSON.stringify(record), {
      flag: 'wx',
      mode: 0o600,
    });

    const session = issueSessionToken();
    return res.status(201).json(session);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EEXIST') {
      return res.status(409).json({ error: 'Password is already configured. Please log in.' });
    }
    console.error('Auth setup error:', err);
    return res.status(500).json({ error: 'Unable to save password.' });
  }
}

export function handleLoginPassword(req: Request, res: Response): Response {
  const ip = getClientIp(req);
  if (!checkWindowLimit(loginAttempts, ip, MAX_ATTEMPTS)) {
    return res
      .status(429)
      .json({ error: 'Too many failed attempts. Please wait a few minutes.' });
  }

  const body = req.body as { password?: unknown };
  if (
    typeof body?.password !== 'string' ||
    body.password.length === 0 ||
    body.password.length > 128
  ) {
    recordWindowHit(loginAttempts, ip, WINDOW_MS);
    return res.status(400).json({ error: 'Enter a valid password.' });
  }

  const password = body.password;
  const envPasscode = getEnvPasscode();

  if (envPasscode.length > 0) {
    if (!constantTimeStringMatch(password, envPasscode)) {
      recordWindowHit(loginAttempts, ip, WINDOW_MS);
      return res.status(401).json({ error: 'Incorrect password.' });
    }
    loginAttempts.delete(ip);
    return res.json(issueSessionToken());
  }

  const claimed = readClaimedCredential();
  if (!claimed) {
    return res.status(400).json({ error: 'No password configured yet.' });
  }

  try {
    const derived = hashPasswordScrypt(password, claimed.salt);
    const storedBuf = Buffer.from(claimed.hash, 'hex');
    if (derived.length !== storedBuf.length || !crypto.timingSafeEqual(derived, storedBuf)) {
      recordWindowHit(loginAttempts, ip, WINDOW_MS);
      return res.status(401).json({ error: 'Incorrect password.' });
    }
  } catch {
    recordWindowHit(loginAttempts, ip, WINDOW_MS);
    return res.status(401).json({ error: 'Incorrect password.' });
  }

  loginAttempts.delete(ip);
  return res.json(issueSessionToken());
}

export async function handleForgotPassword(req: Request, res: Response): Promise<Response> {
  const ip = getClientIp(req);
  if (!checkWindowLimit(resetAttempts, ip, MAX_RESET_REQUESTS)) {
    return res
      .status(429)
      .json({ error: 'Too many reset requests. Please wait 15 minutes.' });
  }
  recordWindowHit(resetAttempts, ip, RESET_WINDOW_MS);

  if (getEnvPasscode().length > 0) {
    return res.status(400).json({
      error:
        'Password is locked by APP_PASSCODE environment variable. Update or remove APP_PASSCODE in Settings -> Secrets or .env.',
    });
  }

  const ownerEmail = getOwnerEmail();
  if (!ownerEmail) {
    return res.status(400).json({
      error:
        'No recovery email is configured. Set OWNER_EMAIL (or SMTP_USER) in Settings -> Secrets or .env.',
    });
  }

  if (!isEmailConfigured()) {
    return res.status(503).json({
      error:
        'Email delivery is not configured yet. Set SMTP_USER and SMTP_PASS in Settings -> Secrets or .env.',
    });
  }

  try {
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashResetToken(rawToken);
    writeResetToken({
      tokenHash,
      expiresAt: Date.now() + RESET_TTL_MS,
      used: false,
      createdAt: new Date().toISOString(),
    });

    const baseUrl = getSafeBaseUrl(req);
    const resetUrl = `${baseUrl}/?reset=${encodeURIComponent(rawToken)}`;

    await sendPasswordResetEmail({
      to: ownerEmail,
      resetUrl,
    });

    return res.json({
      ok: true,
      maskedEmail: maskEmail(ownerEmail),
    });
  } catch (err) {
    console.error('Password reset email error:', err);
    return res.status(502).json({
      error: 'Unable to send password reset email right now. Verify SMTP configuration.',
    });
  }
}

export function handleValidateResetToken(req: Request, res: Response): Response {
  const ip = getClientIp(req);
  if (!checkWindowLimit(resetCheckAttempts, ip, MAX_TOKEN_CHECKS)) {
    return res
      .status(429)
      .json({ valid: false, error: 'Too many reset link checks. Please wait 15 minutes.' });
  }
  recordWindowHit(resetCheckAttempts, ip, RESET_WINDOW_MS);

  if (getEnvPasscode().length > 0) {
    return res.status(400).json({
      valid: false,
      error: 'Password is managed by APP_PASSCODE environment variable.',
    });
  }

  const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  const validRecord = verifyActiveResetToken(token);
  if (!validRecord) {
    return res.status(400).json({
      valid: false,
      error: 'This reset link is invalid, already used, or has expired.',
    });
  }

  return res.json({
    valid: true,
    expiresAt: validRecord.expiresAt,
  });
}

export function handleConfirmResetPassword(req: Request, res: Response): Response {
  const ip = getClientIp(req);
  if (!checkWindowLimit(resetCheckAttempts, ip, MAX_TOKEN_CHECKS)) {
    return res
      .status(429)
      .json({ error: 'Too many reset attempts. Please wait 15 minutes.' });
  }
  recordWindowHit(resetCheckAttempts, ip, RESET_WINDOW_MS);

  if (getEnvPasscode().length > 0) {
    return res.status(400).json({
      error: 'Password is managed by APP_PASSCODE environment variable.',
    });
  }

  const body = req.body as { token?: unknown; password?: unknown };
  const rawToken = typeof body?.token === 'string' ? body.token.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';

  const validRecord = verifyActiveResetToken(rawToken);
  if (!validRecord) {
    return res.status(400).json({
      error: 'This reset link is invalid, already used, or has expired.',
    });
  }

  if (password.length < 6 || password.length > 128) {
    return res
      .status(400)
      .json({ error: 'Password must be between 6 and 128 characters.' });
  }

  try {
    // Mark reset token consumed immediately (one-time use)
    writeResetToken({
      ...validRecord,
      used: true,
    });

    const existingEmail = readClaimedCredential()?.email ?? getOwnerEmail() ?? undefined;
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(password, salt).toString('hex');

    const updatedRecord: StoredCredential = {
      salt,
      hash,
      ...(existingEmail ? { email: existingEmail } : {}),
      createdAt: new Date().toISOString(),
    };
    writeFileSecureAtomic(AUTH_FILE, JSON.stringify(updatedRecord));

    // Revoke all previously issued login sessions
    activeSessions.clear();

    const session = issueSessionToken();
    return res.json(session);
  } catch (err) {
    console.error('Reset confirm error:', err);
    return res.status(500).json({ error: 'Unable to update password.' });
  }
}

export function handleRegisterRecoveryEmail(req: Request, res: Response): Response {
  const body = req.body as { email?: unknown };
  const rawEmail = typeof body?.email === 'string' ? body.email.trim().slice(0, 120) : '';
  if (!rawEmail || !EMAIL_REGEX.test(rawEmail)) {
    return res.status(400).json({ error: 'Valid email is required.' });
  }

  const claimed = readClaimedCredential();
  if (!claimed) {
    return res.json({ ok: true, maskedEmail: maskEmail(getOwnerEmail() ?? rawEmail) });
  }

  if (!claimed.email) {
    try {
      writeFileSecureAtomic(
        AUTH_FILE,
        JSON.stringify({ ...claimed, email: rawEmail })
      );
    } catch (err) {
      console.error('Failed saving recovery email:', err);
      return res.status(500).json({ error: 'Unable to save recovery email.' });
    }
  }

  const activeEmail = getOwnerEmail() ?? rawEmail;
  return res.json({ ok: true, maskedEmail: maskEmail(activeEmail) });
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function requireSession(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token || !verifySessionToken(token)) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  next();
}

export function rateLimitAdvisor(req: Request, res: Response, next: NextFunction): void {
  const ip = getClientIp(req);
  if (!checkWindowLimit(advisorAttempts, ip, MAX_ADVISOR_REQUESTS)) {
    res
      .status(429)
      .json({ error: 'Rate limit reached for AI brief generation. Wait a few minutes.' });
    return;
  }
  recordWindowHit(advisorAttempts, ip, WINDOW_MS);
  next();
}
