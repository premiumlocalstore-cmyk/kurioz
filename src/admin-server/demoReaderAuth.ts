import crypto from 'crypto';
import type { Response } from 'express';
import { getAdminKvSetting, saveAdminKvSetting } from './db.ts';
import {
  getPersistedDemoAccount,
  savePersistedDemoAccount,
  savePersistedDemoAccountAsync,
} from './readerStore.ts';

export const DEMO_USER_UID = 'demo-reader-kurioz';
export const DEMO_TOKEN_PREFIX = 'kzd.';
export const DEMO_COOKIE_NAME = 'kurioz_demo_session';
const DEMO_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days (persists across refreshes until explicit logout)
const DEFAULT_DEMO_USERNAME = 'demo';
const DEFAULT_DEMO_EMAIL = 'demo@kurioz.id';
const DEFAULT_DEMO_NAME = 'Akun Demo';
const DEMO_SIGNING_KEY_KV_KEY = 'kurioz_demo_session_signing_key_v1';

// Ephemeral per-process fallback until env or Cloud SQL key is loaded (never hardcoded or stored in local files)
let demoSessionSigningKey =
  process.env.DEMO_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
let demoSigningKeyHydrated = Boolean(process.env.DEMO_SESSION_SECRET?.trim());

export async function ensureDemoSigningKeyHydrated(): Promise<void> {
  if (demoSigningKeyHydrated) return;
  try {
    const stored = await getAdminKvSetting<{ key?: string } | null>(DEMO_SIGNING_KEY_KV_KEY, null);
    if (stored?.key && typeof stored.key === 'string' && stored.key.length >= 32) {
      demoSessionSigningKey = stored.key;
      demoSigningKeyHydrated = true;
      return;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    await saveAdminKvSetting(DEMO_SIGNING_KEY_KV_KEY, {
      key: generated,
      createdAt: new Date().toISOString(),
    });
    demoSessionSigningKey = generated;
    demoSigningKeyHydrated = true;
  } catch {
    // Keep ephemeral in-memory signing key if DB unavailable
  }
}

export function setDemoSessionCookie(res: Response, token: string): void {
  const cookieParts = [
    `${DEMO_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
    `Max-Age=${DEMO_TOKEN_TTL_SECONDS}`,
  ];
  res.append('Set-Cookie', cookieParts.join('; '));
}

export function clearDemoSessionCookie(res: Response): void {
  const cookieParts = [
    `${DEMO_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
    'Max-Age=0',
  ];
  res.append('Set-Cookie', cookieParts.join('; '));
}

export function extractDemoCookieToken(cookieHeader: string | undefined): string {
  if (!cookieHeader) return '';
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    if (key !== DEMO_COOKIE_NAME) continue;
    const rawVal = part.slice(eq + 1).trim();
    if (!rawVal) return '';
    try {
      return decodeURIComponent(rawVal).trim();
    } catch {
      return rawVal;
    }
  }
  return '';
}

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
  username: string;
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

export function hashDemoPassword(plain: string): string {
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

function sanitizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toLowerCase().slice(0, 64);
}

export function getDemoUserStatus(): DemoUserStatus {
  const envPassword = process.env.DEMO_USER_PASSWORD?.trim() || '';
  const envUsername = sanitizeUsername(process.env.DEMO_USER_USERNAME) || DEFAULT_DEMO_USERNAME;
  const envEmail = sanitizeEmail(process.env.DEMO_USER_EMAIL) || DEFAULT_DEMO_EMAIL;
  const envName = sanitizeDisplayName(process.env.DEMO_USER_NAME) || DEFAULT_DEMO_NAME;
  const persisted = getPersistedDemoAccount();

  if (persisted?.passwordHash && persisted.source === 'admin') {
    return {
      enabled: true,
      configured: true,
      canClaim: false,
      username: sanitizeUsername(persisted.username) || envUsername,
      email: persisted.email || envEmail,
      displayName: persisted.displayName || envName,
    };
  }

  if (envPassword.length > 0) {
    return {
      enabled: true,
      configured: true,
      canClaim: false,
      username: envUsername,
      email: envEmail,
      displayName: envName,
    };
  }

  if (persisted?.passwordHash) {
    return {
      enabled: true,
      configured: true,
      canClaim: false,
      username: sanitizeUsername(persisted.username) || envUsername,
      email: persisted.email || envEmail,
      displayName: persisted.displayName || envName,
    };
  }

  return {
    enabled: true,
    configured: false,
    canClaim: true,
    username: envUsername,
    email: envEmail,
    displayName: envName,
  };
}

export function claimDemoUserAccount(input: {
  password: string;
  username?: string;
  email?: string;
  displayName?: string;
}):
  | { ok: true; user: { uid: string; username: string; email: string; displayName: string } }
  | { ok: false; statusCode: number; error: string } {
  const status = getDemoUserStatus();
  if (!status.canClaim) {
    return {
      ok: false,
      statusCode: 409,
      error: 'Akun demo sudah aktif. Silakan masuk menggunakan username dan kata sandi akun demo.',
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

  const usernameCandidate = sanitizeUsername(input.username) || status.username;
  const displayName = sanitizeDisplayName(input.displayName) || status.displayName;
  const passwordHash = hashDemoPassword(password);

  savePersistedDemoAccount({
    username: usernameCandidate,
    email: emailCandidate,
    displayName,
    passwordHash,
    claimedAt: new Date().toISOString(),
  });

  return {
    ok: true,
    user: {
      uid: DEMO_USER_UID,
      username: usernameCandidate,
      email: emailCandidate,
      displayName,
    },
  };
}

export async function setDemoUserCredentialsByAdmin(input: {
  password: string;
  username?: string;
  email?: string;
  displayName?: string;
}): Promise<
  | { ok: true; user: { uid: string; username: string; email: string; displayName: string } }
  | { ok: false; statusCode: number; error: string }
> {
  const password = typeof input.password === 'string' ? input.password : '';
  if (password.length < 6 || password.length > 128) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Kata sandi akun demo minimal 6 karakter (maksimal 128 karakter).',
    };
  }

  const current = getDemoUserStatus();
  const usernameCandidate = sanitizeUsername(input.username) || current.username || DEFAULT_DEMO_USERNAME;
  const emailCandidate = sanitizeEmail(input.email) || current.email || DEFAULT_DEMO_EMAIL;
  if (!isBasicValidEmail(emailCandidate)) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Format email akun demo tidak valid.',
    };
  }
  const displayName = sanitizeDisplayName(input.displayName) || current.displayName || DEFAULT_DEMO_NAME;
  const passwordHash = hashDemoPassword(password);

  await savePersistedDemoAccountAsync({
    username: usernameCandidate,
    email: emailCandidate,
    displayName,
    passwordHash,
    claimedAt: new Date().toISOString(),
    source: 'admin',
  });

  return {
    ok: true,
    user: {
      uid: DEMO_USER_UID,
      username: usernameCandidate,
      email: emailCandidate,
      displayName,
    },
  };
}

export function verifyDemoUserCredentials(input: {
  username?: string;
  email?: string;
  password: string;
}):
  | { ok: true; user: { uid: string; username: string; email: string; displayName: string } }
  | { ok: false; statusCode: number; error: string } {
  const envPassword = process.env.DEMO_USER_PASSWORD?.trim() || '';
  const envUsername = sanitizeUsername(process.env.DEMO_USER_USERNAME) || DEFAULT_DEMO_USERNAME;
  const envEmail = sanitizeEmail(process.env.DEMO_USER_EMAIL) || DEFAULT_DEMO_EMAIL;
  const envName = sanitizeDisplayName(process.env.DEMO_USER_NAME) || DEFAULT_DEMO_NAME;
  const persisted = getPersistedDemoAccount();

  const submittedIdentifier = sanitizeEmail(input.username || input.email);
  const submittedPassword = typeof input.password === 'string' ? input.password : '';

  if (!submittedIdentifier || !submittedPassword) {
    return { ok: false, statusCode: 400, error: 'Username atau email dan kata sandi wajib diisi.' };
  }

  const verifyAgainstPersisted = ():
    | { ok: true; user: { uid: string; username: string; email: string; displayName: string } }
    | { ok: false; statusCode: number; error: string } => {
    if (!persisted?.passwordHash) {
      return {
        ok: false,
        statusCode: 403,
        error: 'Akun demo belum diaktifkan. Silakan atur kata sandi akun demo terlebih dahulu.',
      };
    }
    const expectedEmail = sanitizeEmail(persisted.email) || envEmail;
    const expectedUsername = sanitizeUsername(persisted.username) || envUsername;
    const emailMatches = timingSafeStringEqual(submittedIdentifier, expectedEmail);
    const usernameMatches = timingSafeStringEqual(submittedIdentifier, expectedUsername);
    const identifierMatches = emailMatches || usernameMatches;
    const passwordMatches = verifyScryptPassword(submittedPassword, persisted.passwordHash);
    if (!identifierMatches || !passwordMatches) {
      return { ok: false, statusCode: 401, error: 'Username atau kata sandi akun demo salah.' };
    }
    return {
      ok: true,
      user: {
        uid: DEMO_USER_UID,
        username: expectedUsername,
        email: expectedEmail,
        displayName: persisted.displayName || envName,
      },
    };
  };

  // Admin-rotated Cloud SQL demo credentials take precedence over stale env vars
  if (persisted?.passwordHash && persisted.source === 'admin') {
    return verifyAgainstPersisted();
  }

  // Otherwise env DEMO_USER_PASSWORD takes precedence over initial claimed fallback hash
  if (envPassword.length > 0) {
    const emailMatches = timingSafeStringEqual(submittedIdentifier, envEmail);
    const usernameMatches = timingSafeStringEqual(submittedIdentifier, envUsername);
    const identifierMatches = emailMatches || usernameMatches;
    const passwordMatches = timingSafeStringEqual(submittedPassword, envPassword);
    if (!identifierMatches || !passwordMatches) {
      return { ok: false, statusCode: 401, error: 'Username atau kata sandi akun demo salah.' };
    }
    return {
      ok: true,
      user: {
        uid: DEMO_USER_UID,
        username: envUsername,
        email: envEmail,
        displayName: envName,
      },
    };
  }

  return verifyAgainstPersisted();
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
    .createHmac('sha256', demoSessionSigningKey)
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
    .createHmac('sha256', demoSessionSigningKey)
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
