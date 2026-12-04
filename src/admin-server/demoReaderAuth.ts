import crypto from 'crypto';
import { getPersistedDemoAccount, savePersistedDemoAccount } from './readerStore.ts';

export const DEMO_USER_UID = 'demo-reader-kurioz';
export const DEMO_TOKEN_PREFIX = 'kzd.';
const DEMO_TOKEN_TTL_SECONDS = 8 * 60 * 60; // 8 hours
const DEFAULT_DEMO_EMAIL = 'demo@kurioz.id';
const DEFAULT_DEMO_NAME = 'Budi Demo';

// Ephemeral per-process fallback if DEMO_SESSION_SECRET is unset (never hardcoded or stored in files)
const DEMO_SESSION_SIGNING_KEY =
  process.env.DEMO_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

interface DemoTokenPayload {
  typ: 'kurioz_demo_reader';
  uid: string;
  email: string;
  name: string;
  jti: string;
  iat: number;
  exp: number;
}

export interface VerifiedDemoIdentity {
  uid: string;
  email: string;
  name: string;
  jti: string;
}

export interface DemoUserStatus {
  enabled: boolean;
  configured: boolean;
  canClaim: boolean;
  email: string;
  displayName: string;
}

// Server-side revocation set for logged-out demo tokens (bounded to avoid unbounded memory growth)
const revokedJtis = new Map<string, number>();

// Per-IP sliding window rate limiter for demo login/setup (max 15 attempts per 15 min)
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS_PER_WINDOW = 15;
const failedAttemptsByIp = new Map<string, { count: number; resetAt: number }>();

function pruneRevokedTokens(nowSec: number): void {
  if (revokedJtis.size < 200) return;
  for (const [jti, exp] of revokedJtis.entries()) {
    if (exp <= nowSec) revokedJtis.delete(jti);
  }
}

export function checkDemoAuthRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = failedAttemptsByIp.get(ip);
  if (!entry || entry.resetAt <= now) {
    if (entry) failedAttemptsByIp.delete(ip);
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= MAX_ATTEMPTS_PER_WINDOW) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordDemoAuthFailure(ip: string): void {
  const now = Date.now();
  const entry = failedAttemptsByIp.get(ip);
  if (!entry || entry.resetAt <= now) {
    failedAttemptsByIp.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearDemoAuthFailures(ip: string): void {
  failedAttemptsByIp.delete(ip);
}

function hashDemoPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyScryptPassword(plain: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(plain, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function sanitizeEmail(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toLowerCase().slice(0, 120);
}

function sanitizeDisplayName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, ' ').slice(0, 40);
}

function isBasicValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function getDemoUserStatus(): DemoUserStatus {
  const envPassword = process.env.DEMO_USER_PASSWORD?.trim() || '';
  const envEmail = sanitizeEmail(process.env.DEMO_USER_EMAIL) || DEFAULT_DEMO_EMAIL;
  const envName = sanitizeDisplayName(process.env.DEMO_USER_NAME) || DEFAULT_DEMO_NAME;
  const persisted = getPersistedDemoAccount();

  if (envPassword.length > 0) {
    return {
      enabled: true,
      configured: true,
      canClaim: false,
      email: envEmail,
      displayName: envName,
    };
  }

  if (persisted?.passwordHash) {
    return {
      enabled: true,
      configured: true,
      canClaim: false,
      email: persisted.email || envEmail,
      displayName: persisted.displayName || envName,
    };
  }

  return {
    enabled: true,
    configured: false,
    canClaim: true,
    email: envEmail,
    displayName: envName,
  };
}

export function claimDemoUserAccount(input: {
  password: string;
  email?: string;
  displayName?: string;
}):
  | { ok: true; user: { uid: string; email: string; displayName: string } }
  | { ok: false; statusCode: number; error: string } {
  const status = getDemoUserStatus();
  if (!status.canClaim) {
    return {
      ok: false,
      statusCode: 409,
      error: 'Akun demo sudah aktif. Silakan masuk menggunakan email dan kata sandi akun demo.',
    };
  }

  const password = typeof input.password === 'string' ? input.password : '';
  if (password.length < 8 || password.length > 128) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Kata sandi akun demo minimal 8 karakter (maksimal 128 karakter).',
    };
  }

  const emailCandidate = sanitizeEmail(input.email) || status.email;
  if (!isBasicValidEmail(emailCandidate)) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Format email akun demo tidak valid.',
    };
  }

  const displayName = sanitizeDisplayName(input.displayName) || status.displayName;
  const passwordHash = hashDemoPassword(password);

  savePersistedDemoAccount({
    email: emailCandidate,
    displayName,
    passwordHash,
    claimedAt: new Date().toISOString(),
  });

  return {
    ok: true,
    user: {
      uid: DEMO_USER_UID,
      email: emailCandidate,
      displayName,
    },
  };
}

export function verifyDemoUserCredentials(input: {
  email: string;
  password: string;
}):
  | { ok: true; user: { uid: string; email: string; displayName: string } }
  | { ok: false; statusCode: number; error: string } {
  const envPassword = process.env.DEMO_USER_PASSWORD?.trim() || '';
  const envEmail = sanitizeEmail(process.env.DEMO_USER_EMAIL) || DEFAULT_DEMO_EMAIL;
  const envName = sanitizeDisplayName(process.env.DEMO_USER_NAME) || DEFAULT_DEMO_NAME;
  const persisted = getPersistedDemoAccount();

  const submittedEmail = sanitizeEmail(input.email);
  const submittedPassword = typeof input.password === 'string' ? input.password : '';

  if (!submittedEmail || !submittedPassword) {
    return { ok: false, statusCode: 400, error: 'Email dan kata sandi wajib diisi.' };
  }

  // Env DEMO_USER_PASSWORD always takes precedence over any claimed fallback hash
  if (envPassword.length > 0) {
    const emailMatches = timingSafeStringEqual(submittedEmail, envEmail);
    const passwordMatches = timingSafeStringEqual(submittedPassword, envPassword);
    if (!emailMatches || !passwordMatches) {
      return { ok: false, statusCode: 401, error: 'Email atau kata sandi akun demo salah.' };
    }
    return {
      ok: true,
      user: {
        uid: DEMO_USER_UID,
        email: envEmail,
        displayName: envName,
      },
    };
  }

  if (!persisted?.passwordHash) {
    return {
      ok: false,
      statusCode: 403,
      error: 'Akun demo belum diaktifkan. Silakan atur kata sandi akun demo terlebih dahulu.',
    };
  }

  const expectedEmail = sanitizeEmail(persisted.email) || envEmail;
  const emailMatches = timingSafeStringEqual(submittedEmail, expectedEmail);
  const passwordMatches = verifyScryptPassword(submittedPassword, persisted.passwordHash);
  if (!emailMatches || !passwordMatches) {
    return { ok: false, statusCode: 401, error: 'Email atau kata sandi akun demo salah.' };
  }

  return {
    ok: true,
    user: {
      uid: DEMO_USER_UID,
      email: expectedEmail,
      displayName: persisted.displayName || envName,
    },
  };
}

export function issueDemoReaderToken(user: {
  uid: string;
  email: string;
  displayName: string;
}): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: DemoTokenPayload = {
    typ: 'kurioz_demo_reader',
    uid: user.uid,
    email: user.email,
    name: user.displayName,
    jti: crypto.randomBytes(16).toString('base64url'),
    iat: nowSec,
    exp: nowSec + DEMO_TOKEN_TTL_SECONDS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', DEMO_SESSION_SIGNING_KEY)
    .update(encodedPayload)
    .digest('base64url');
  return `${DEMO_TOKEN_PREFIX}${encodedPayload}.${sig}`;
}

export function verifyDemoReaderToken(token: string): VerifiedDemoIdentity | null {
  if (!token.startsWith(DEMO_TOKEN_PREFIX)) return null;
  const body = token.slice(DEMO_TOKEN_PREFIX.length);
  const dotIdx = body.indexOf('.');
  if (dotIdx <= 0 || dotIdx === body.length - 1) return null;

  const encodedPayload = body.slice(0, dotIdx);
  const providedSig = body.slice(dotIdx + 1);
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', DEMO_SESSION_SIGNING_KEY)
    .update(encodedPayload)
    .digest('base64url');

  const sigA = Buffer.from(providedSig);
  const sigB = Buffer.from(expectedSig);
  if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as Partial<DemoTokenPayload>;
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      parsed.typ !== 'kurioz_demo_reader' ||
      parsed.uid !== DEMO_USER_UID ||
      typeof parsed.email !== 'string' ||
      typeof parsed.name !== 'string' ||
      typeof parsed.jti !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= nowSec
    ) {
      return null;
    }
    if (revokedJtis.has(parsed.jti)) return null;
    return {
      uid: parsed.uid,
      email: parsed.email,
      name: parsed.name,
      jti: parsed.jti,
    };
  } catch {
    return null;
  }
}

export function revokeDemoReaderToken(token: string): void {
  const verified = verifyDemoReaderToken(token);
  if (!verified) return;
  const nowSec = Math.floor(Date.now() / 1000);
  pruneRevokedTokens(nowSec);
  revokedJtis.set(verified.jti, nowSec + DEMO_TOKEN_TTL_SECONDS);
}
