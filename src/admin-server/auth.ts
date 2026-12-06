import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  getAdminKvSetting,
  getAdminUserByEmail,
  listAdminUsers,
  saveAdminKvSetting,
  saveAdminUser,
} from './db.ts';
import type { AdminPublicUser, AdminRole, AdminUserRecord } from './types.ts';

const CLIENT_INDUSTRIES_KV_KEY = 'admin_client_industries_map_v1';

export async function getClientIndustriesMap(): Promise<Record<string, string[]>> {
  const raw = await getAdminKvSetting<Record<string, string[]>>(CLIENT_INDUSTRIES_KV_KEY, {});
  return raw && typeof raw === 'object' ? raw : {};
}

export async function setClientIndustriesForUser(
  userId: string,
  industries: string[]
): Promise<void> {
  const map = await getClientIndustriesMap();
  map[userId] = Array.from(new Set(industries.filter((x) => typeof x === 'string' && x.trim()))).slice(0, 20);
  await saveAdminKvSetting(CLIENT_INDUSTRIES_KV_KEY, map);
}

export async function removeClientIndustriesForUser(userId: string): Promise<void> {
  const map = await getClientIndustriesMap();
  if (userId in map) {
    delete map[userId];
    await saveAdminKvSetting(CLIENT_INDUSTRIES_KV_KEY, map);
  }
}

export const ADMIN_COOKIE_NAME = 'paham_admin_session';
export const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 menit tidak aktif
export const MAX_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 menit jeda

// Signing secret from process.env or ephemeral in-memory fallback (never hardcoded)
const JWT_SECRET =
  process.env.ADMIN_JWT_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

interface ActiveSession {
  jti: string;
  userId: string;
  email: string;
  name: string;
  role: AdminRole;
  assignedIndustries?: string[];
  createdAt: number;
  lastActivityAt: number;
}

interface BruteForceRecord {
  failedAttempts: number;
  lockedUntil: number | null;
  lastAttemptAt: number;
}

const activeSessions = new Map<string, ActiveSession>();
const loginAttempts = new Map<string, BruteForceRecord>();

export interface AdminRequest extends Request {
  adminUser?: AdminPublicUser & { jti: string; idleExpiresAt: number };
}

// ================= PASSWORD HASHING (scrypt) =================

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(plain: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) return false;
  const derived = crypto.scryptSync(plain, salt, 64);
  const expected = Buffer.from(hexDigest, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

// ================= HS256 JWT =================

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

interface JwtPayload {
  jti: string;
  sub: string;
  email: string;
  name: string;
  role: AdminRole;
  iat: number;
  exp: number;
}

function signJwt(payload: JwtPayload): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify(payload));
  const data = `${header}.${body}`;
  const signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(data)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${data}.${signature}`;
}

function verifyJwt(token: string): JwtPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const data = `${header}.${body}`;
  const expectedSig = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(data)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(body)) as JwtPayload;
    if (!parsed.jti || !parsed.sub || !parsed.exp) return null;
    if (Date.now() / 1000 > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

// ================= COOKIE HELPERS =================

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

export function setAdminSessionCookie(res: Response, token: string): void {
  const maxAgeSec = 12 * 60 * 60; // Hard JWT cap 12h (sliding idle timeout is 30m)
  const cookieParts = [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
    `Max-Age=${maxAgeSec}`,
  ];
  res.setHeader('Set-Cookie', cookieParts.join('; '));
}

export function clearAdminSessionCookie(res: Response): void {
  const cookieParts = [
    `${ADMIN_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
    'Max-Age=0',
  ];
  res.setHeader('Set-Cookie', cookieParts.join('; '));
}

// ================= ENV OVERRIDE & FIRST-RUN SETUP =================

function getEnvAdminAccounts(): Array<{ email: string; password: string; name: string; role: AdminRole }> {
  const accounts: Array<{ email: string; password: string; name: string; role: AdminRole }> = [];
  const superEmail = process.env.ADMIN_SUPER_EMAIL?.trim().toLowerCase();
  const superPass = process.env.ADMIN_SUPER_PASSWORD?.trim();
  if (superEmail && superPass) {
    accounts.push({
      email: superEmail,
      password: superPass,
      name: 'Super Admin',
      role: 'super_admin',
    });
  }
  const editorEmail = process.env.ADMIN_EDITOR_EMAIL?.trim().toLowerCase();
  const editorPass = process.env.ADMIN_EDITOR_PASSWORD?.trim();
  if (editorEmail && editorPass) {
    accounts.push({
      email: editorEmail,
      password: editorPass,
      name: 'Editor Redaksi',
      role: 'editor',
    });
  }
  return accounts;
}

export async function isFirstRunSetupRequired(): Promise<boolean> {
  const envAccounts = getEnvAdminAccounts();
  if (envAccounts.some((a) => a.role === 'super_admin')) {
    return false;
  }
  const storedUsers = await listAdminUsers();
  return storedUsers.length === 0;
}

export async function claimFirstSuperAdmin(input: {
  email: string;
  name: string;
  password: string;
}): Promise<AdminUserRecord> {
  const needed = await isFirstRunSetupRequired();
  if (!needed) {
    throw new Error('Akun Super Admin sudah terdaftar. Silakan masuk dengan email dan kata sandi.');
  }

  const email = input.email.trim().toLowerCase();
  const name = input.name.trim() || 'Super Admin';
  const password = input.password;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Format email tidak valid.');
  }
  if (password.length < 8) {
    throw new Error('Kata sandi minimal 8 karakter.');
  }

  const record: AdminUserRecord = {
    id: `adm-${crypto.randomUUID()}`,
    email,
    name,
    role: 'super_admin',
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };

  return saveAdminUser(record);
}

// ================= BRUTE FORCE PROTECTION =================

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function getBruteForceKey(req: Request, email: string): string {
  return `${getClientIp(req)}::${email.trim().toLowerCase()}`;
}

export function checkBruteForceLockout(req: Request, email: string): {
  locked: boolean;
  retryAfterSeconds: number;
  remainingAttempts: number;
} {
  const key = getBruteForceKey(req, email);
  const rec = loginAttempts.get(key);
  const now = Date.now();
  if (!rec) {
    return { locked: false, retryAfterSeconds: 0, remainingAttempts: MAX_LOGIN_ATTEMPTS };
  }
  if (rec.lockedUntil && now < rec.lockedUntil) {
    return {
      locked: true,
      retryAfterSeconds: Math.ceil((rec.lockedUntil - now) / 1000),
      remainingAttempts: 0,
    };
  }
  if (rec.lockedUntil && now >= rec.lockedUntil) {
    loginAttempts.delete(key);
    return { locked: false, retryAfterSeconds: 0, remainingAttempts: MAX_LOGIN_ATTEMPTS };
  }
  return {
    locked: false,
    retryAfterSeconds: 0,
    remainingAttempts: Math.max(0, MAX_LOGIN_ATTEMPTS - rec.failedAttempts),
  };
}

export function recordFailedLogin(req: Request, email: string): {
  locked: boolean;
  retryAfterSeconds: number;
  remainingAttempts: number;
} {
  const key = getBruteForceKey(req, email);
  const now = Date.now();
  const prev = loginAttempts.get(key) ?? {
    failedAttempts: 0,
    lockedUntil: null,
    lastAttemptAt: now,
  };
  const nextAttempts = prev.failedAttempts + 1;
  const lockedUntil = nextAttempts >= MAX_LOGIN_ATTEMPTS ? now + LOCKOUT_DURATION_MS : null;
  loginAttempts.set(key, {
    failedAttempts: nextAttempts,
    lockedUntil,
    lastAttemptAt: now,
  });
  return {
    locked: Boolean(lockedUntil),
    retryAfterSeconds: lockedUntil ? Math.ceil(LOCKOUT_DURATION_MS / 1000) : 0,
    remainingAttempts: Math.max(0, MAX_LOGIN_ATTEMPTS - nextAttempts),
  };
}

export function clearFailedLogin(req: Request, email: string): void {
  loginAttempts.delete(getBruteForceKey(req, email));
}

// ================= AUTHENTICATE & SESSIONS =================

export async function authenticateAdminCredentials(
  email: string,
  password: string
): Promise<AdminPublicUser | null> {
  const normEmail = email.trim().toLowerCase();
  if (!normEmail || !password) return null;

  // 1. Check process.env configured credentials first (always overrides fallback hash)
  const envAccounts = getEnvAdminAccounts();
  for (const acc of envAccounts) {
    if (acc.email === normEmail) {
      const a = Buffer.from(password);
      const b = Buffer.from(acc.password);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        return {
          id: `env-${acc.role}`,
          email: acc.email,
          name: acc.name,
          role: acc.role,
          createdAt: new Date().toISOString(),
        };
      }
      return null;
    }
  }

  // 2. Check database-stored hashed accounts
  const user = await getAdminUserByEmail(normEmail);
  if (!user) return null;
  if (!verifyPassword(password, user.passwordHash)) return null;

  const industriesMap = await getClientIndustriesMap();
  const assignedIndustries =
    user.role === 'klien' ? industriesMap[user.id] ?? user.assignedIndustries ?? [] : undefined;

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    assignedIndustries,
    createdAt: user.createdAt,
  };
}

export function createAdminSession(user: AdminPublicUser): {
  token: string;
  jti: string;
  idleExpiresAt: number;
} {
  const jti = crypto.randomUUID();
  const now = Date.now();
  const session: ActiveSession = {
    jti,
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    assignedIndustries: user.assignedIndustries,
    createdAt: now,
    lastActivityAt: now,
  };
  activeSessions.set(jti, session);

  const iatSec = Math.floor(now / 1000);
  const token = signJwt({
    jti,
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    iat: iatSec,
    exp: iatSec + 12 * 60 * 60,
  });

  return {
    token,
    jti,
    idleExpiresAt: now + IDLE_TIMEOUT_MS,
  };
}

export function revokeAdminSession(jti: string): void {
  activeSessions.delete(jti);
}

// ================= EXPRESS MIDDLEWARE =================

function verifySameOriginOrHeader(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return true;
  }
  const xrw = req.headers['x-requested-with'];
  if (xrw === 'PahamAdmin') return true;

  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      return originHost === host.split(',')[0].trim();
    } catch {
      return false;
    }
  }
  return false;
}

export function requireAdminAuth(req: AdminRequest, res: Response, next: NextFunction): void {
  if (!verifySameOriginOrHeader(req)) {
    res.status(403).json({
      error: 'Permintaan tidak terverifikasi (header/origin tidak cocok).',
      code: 'CSRF_CHECK_FAILED',
    });
    return;
  }

  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[ADMIN_COOKIE_NAME];
  if (!token) {
    res.status(401).json({
      error: 'Sesi admin belum aktif. Silakan masuk terlebih dahulu.',
      code: 'UNAUTHENTICATED',
    });
    return;
  }

  const payload = verifyJwt(token);
  if (!payload) {
    clearAdminSessionCookie(res);
    res.status(401).json({
      error: 'Token sesi tidak valid atau sudah kedaluwarsa.',
      code: 'INVALID_TOKEN',
    });
    return;
  }

  const session = activeSessions.get(payload.jti);
  if (!session) {
    clearAdminSessionCookie(res);
    res.status(401).json({
      error: 'Sesi telah berakhir. Silakan login kembali.',
      code: 'SESSION_ENDED',
    });
    return;
  }

  const now = Date.now();
  if (now - session.lastActivityAt > IDLE_TIMEOUT_MS) {
    activeSessions.delete(payload.jti);
    clearAdminSessionCookie(res);
    res.status(401).json({
      error: 'Auto-logout: sesi berakhir karena tidak aktif selama 30 menit.',
      code: 'SESSION_IDLE_TIMEOUT',
    });
    return;
  }

  // Slide activity window on real user requests (not background polling pings)
  const isPassivePoll = req.headers['x-paham-passive'] === '1';
  if (!isPassivePoll) {
    session.lastActivityAt = now;
  }

  req.adminUser = {
    id: session.userId,
    email: session.email,
    name: session.name,
    role: session.role,
    assignedIndustries: session.assignedIndustries,
    createdAt: new Date(session.createdAt).toISOString(),
    jti: session.jti,
    idleExpiresAt: session.lastActivityAt + IDLE_TIMEOUT_MS,
  };

  next();
}

export function requireSuperAdmin(req: AdminRequest, res: Response, next: NextFunction): void {
  if (!req.adminUser) {
    res.status(401).json({ error: 'Belum terautentikasi.' });
    return;
  }
  if (req.adminUser.role !== 'super_admin') {
    res.status(403).json({
      error: 'Akses ditolak: fitur ini khusus untuk peran Super Admin.',
      code: 'FORBIDDEN_ROLE',
    });
    return;
  }
  next();
}

export function requireEditorialAdmin(req: AdminRequest, res: Response, next: NextFunction): void {
  if (!req.adminUser) {
    res.status(401).json({ error: 'Belum terautentikasi.' });
    return;
  }
  if (req.adminUser.role !== 'super_admin' && req.adminUser.role !== 'editor') {
    res.status(403).json({
      error: 'Akses ditolak: akun Klien hanya memiliki akses baca ke halaman Insight.',
      code: 'FORBIDDEN_CLIENT_ROLE',
    });
    return;
  }
  next();
}

/**
 * Checks whether an incoming public request carries a valid, non-expired editorial admin session cookie.
 * Used to flag admin/test votes & events so they can be excluded from insight analytics.
 */
export function isRequestFromAdminSession(req: Request): boolean {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[ADMIN_COOKIE_NAME];
    if (!token) return false;
    const payload = verifyJwt(token);
    if (!payload) return false;
    const session = activeSessions.get(payload.jti);
    if (!session) return false;
    if (Date.now() - session.lastActivityAt > IDLE_TIMEOUT_MS) return false;
    return session.role === 'super_admin' || session.role === 'editor';
  } catch {
    return false;
  }
}

const ADMIN_PASSWORD_ROTATION_V1_KEY = 'admin_password_rotated_2026_12_05_v1';

/**
 * Idempotent security migration: rotates the legacy demo/UAT Super Admin account (`admin`)
 * in Cloud SQL to a fresh cryptographically strong random 32-char password (scrypt-hashed)
 * and revokes active sessions. Never prints, returns, or stores the plaintext password.
 */
export async function rotateLegacyAdminPasswordMigrationV1(): Promise<{
  skipped: boolean;
  rotatedCount: number;
}> {
  const marker = await getAdminKvSetting<{ done?: boolean } | null>(
    ADMIN_PASSWORD_ROTATION_V1_KEY,
    null
  );
  if (marker?.done) {
    return { skipped: true, rotatedCount: 0 };
  }

  const users = await listAdminUsers();
  let rotatedCount = 0;

  for (const user of users) {
    if (user.id === 'adm-super-admin' || user.email.trim().toLowerCase() === 'admin') {
      const strongRandomPassword = crypto.randomBytes(24).toString('base64url');
      await saveAdminUser({
        ...user,
        passwordHash: hashPassword(strongRandomPassword),
      });
      rotatedCount += 1;
    }
  }

  if (rotatedCount > 0) {
    activeSessions.clear();
  }

  await saveAdminKvSetting(ADMIN_PASSWORD_ROTATION_V1_KEY, {
    done: true,
    rotatedCount,
    rotatedAt: new Date().toISOString(),
  });

  return { skipped: false, rotatedCount };
}

const DEFAULT_OWNER_ADMIN_EMAIL = 'premiumlocalstore@gmail.com';

function getAllowedGoogleAdminEmails(): Set<string> {
  const allowed = new Set<string>([DEFAULT_OWNER_ADMIN_EMAIL]);
  const rawEnv = process.env.ADMIN_GOOGLE_EMAILS?.trim();
  if (rawEnv) {
    for (const part of rawEnv.split(/[,;\s]+/)) {
      const clean = part.trim().toLowerCase();
      if (clean && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
        allowed.add(clean);
      }
    }
  }
  const envSuper = process.env.ADMIN_SUPER_EMAIL?.trim().toLowerCase();
  if (envSuper && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(envSuper)) {
    allowed.add(envSuper);
  }
  return allowed;
}

/**
 * Authorizes a Firebase-verified Google identity for /admin access.
 * Only allows the project owner email, emails listed in ADMIN_GOOGLE_EMAILS,
 * or existing admin accounts stored in Cloud SQL.
 */
export async function authenticateAdminByGoogleEmail(params: {
  email: string;
  name?: string | null;
}): Promise<AdminPublicUser | null> {
  const normalized = params.email.trim().toLowerCase();
  if (!normalized) return null;

  const allowedSuperEmails = getAllowedGoogleAdminEmails();
  const stored = await getAdminUserByEmail(normalized);
  if (stored) {
    const industriesMap = await getClientIndustriesMap();
    return {
      id: stored.id,
      email: stored.email,
      name: stored.name || params.name?.trim() || 'Admin Kurioz',
      role: allowedSuperEmails.has(normalized) ? 'super_admin' : stored.role,
      createdAt: stored.createdAt,
      ...(stored.role === 'klien' ? { assignedIndustries: industriesMap[stored.id] ?? [] } : {}),
    };
  }

  if (allowedSuperEmails.has(normalized)) {
    return {
      id: `google-super-${crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 12)}`,
      email: normalized,
      name: params.name?.trim() || 'Super Admin',
      role: 'super_admin',
      createdAt: new Date().toISOString(),
    };
  }

  return null;
}

