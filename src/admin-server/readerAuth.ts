import crypto from 'crypto';
import type { Request, Response } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  DEMO_TOKEN_PREFIX,
  ensureDemoSigningKeyHydrated,
  verifyDemoReaderToken,
} from './demoReaderAuth.ts';
import { sanitizeAnonymousId, verifyDeviceSecret } from './readerStore.ts';

export const HEADER_ANONYMOUS_ID = 'x-kurioz-anonymous-id';
export const HEADER_DEVICE_SECRET = 'x-kurioz-device-secret';
const VISITOR_COOKIE_NAME = 'kurioz_vid';

// Ephemeral in-memory fallback if env secret is not set (never persisted to files or .env.example)
const VISITOR_COOKIE_SIGNING_KEY =
  process.env.VISITOR_COOKIE_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

export interface VerifiedFirebaseIdentity {
  uid: string;
  name: string | null;
  email: string | null;
}

export interface ReaderAuthContext {
  fbUser: VerifiedFirebaseIdentity | null;
  userId: string | null;
  /** Raw sanitized anonymousId presented in request header (never from query string). */
  presentedAnonymousId: string;
  /** Verified anonymousId (ONLY non-null when X-Kurioz-Device-Secret matches the server hash). */
  verifiedAnonymousId: string | null;
  deviceVerified: boolean;
  /** True iff caller holds either a valid Firebase session OR a valid (anonymousId + deviceSecret) pair. */
  isAuthenticated: boolean;
  /** Effective anonymousId for store calls when authenticated (verifiedAnonymousId or uid fallback). */
  effectiveAnonymousId: string;
}

export async function extractOptionalFirebaseIdentity(
  req: Request
): Promise<VerifiedFirebaseIdentity | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  // Support server-signed demo end-user bearer tokens on /api/public/* routes only
  if (token.startsWith(DEMO_TOKEN_PREFIX)) {
    await ensureDemoSigningKeyHydrated();
    const demoIdentity = verifyDemoReaderToken(token);
    if (!demoIdentity) return null;
    return {
      uid: demoIdentity.uid,
      name: demoIdentity.name,
      email: demoIdentity.email,
    };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return {
      uid: decoded.uid,
      name: typeof decoded.name === 'string' ? decoded.name : null,
      email: typeof decoded.email === 'string' ? decoded.email : null,
    };
  } catch {
    return null;
  }
}

function readSingleHeader(req: Request, name: string): string {
  const raw = req.headers[name.toLowerCase()];
  if (typeof raw === 'string') return raw.trim();
  if (Array.isArray(raw) && typeof raw[0] === 'string') return raw[0].trim();
  return '';
}

/**
 * Extracts and verifies reader identity strictly from HTTP headers:
 * - Authorization: Bearer <firebaseIdToken>
 * - X-Kurioz-Anonymous-Id + X-Kurioz-Device-Secret
 *
 * SECURITY: NEVER trusts `req.query.anonymousId`!
 */
export async function resolveReaderAuth(req: Request): Promise<ReaderAuthContext> {
  const fbUser = await extractOptionalFirebaseIdentity(req);
  const userId = fbUser?.uid ?? null;

  const presentedAnonymousId = sanitizeAnonymousId(readSingleHeader(req, HEADER_ANONYMOUS_ID));
  const presentedSecret = readSingleHeader(req, HEADER_DEVICE_SECRET);
  const deviceVerified =
    Boolean(presentedAnonymousId && presentedSecret) &&
    verifyDeviceSecret(presentedAnonymousId, presentedSecret);
  const verifiedAnonymousId = deviceVerified ? presentedAnonymousId : null;

  const isAuthenticated = Boolean(userId || verifiedAnonymousId);
  const effectiveAnonymousId = verifiedAnonymousId || (userId ? `uid_${userId}` : '');

  return {
    fbUser,
    userId,
    presentedAnonymousId,
    verifiedAnonymousId,
    deviceVerified,
    isAuthenticated,
    effectiveAnonymousId,
  };
}

export function getClientIpFromRequest(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'local';
}

export function computeServerIpUaHash(req: Request): string {
  const ip = getClientIpFromRequest(req);
  const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 240) : '';
  return crypto
    .createHmac('sha256', VISITOR_COOKIE_SIGNING_KEY)
    .update(`ipua:${ip}|${ua}`)
    .digest('hex')
    .slice(0, 32);
}

function signVisitorId(vid: string): string {
  const sig = crypto
    .createHmac('sha256', VISITOR_COOKIE_SIGNING_KEY)
    .update(`vid:${vid}`)
    .digest('base64url')
    .slice(0, 22);
  return `${vid}.${sig}`;
}

function verifySignedVisitorToken(token: string): string | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const vid = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!/^[a-zA-Z0-9_-]{12,48}$/.test(vid) || !providedSig) return null;
  const expected = signVisitorId(vid).slice(vid.length + 1);
  const a = Buffer.from(providedSig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return vid;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

/**
 * Resolves a server-signed visitor cookie (`kurioz_vid`) or issues a new one.
 * Used exclusively by `share-open` to count unique visitors on the server without trusting client IDs.
 */
export function resolveOrIssueServerVisitorCookie(req: Request, res: Response): string {
  const cookies = parseCookies(req.headers.cookie);
  const existingRaw = cookies[VISITOR_COOKIE_NAME];
  if (existingRaw) {
    const verified = verifySignedVisitorToken(existingRaw);
    if (verified) return verified;
  }

  const freshVid = crypto.randomBytes(16).toString('base64url');
  const signed = signVisitorId(freshVid);
  res.append(
    'Set-Cookie',
    `${VISITOR_COOKIE_NAME}=${encodeURIComponent(signed)}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=None; Partitioned`
  );
  return freshVid;
}
