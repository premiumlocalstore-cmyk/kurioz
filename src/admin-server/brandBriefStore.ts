import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  BRAND_BRIEF_STATUSES,
  type BrandBriefRecord,
  type BrandBriefStatus,
  type BrandTargetResponsesOption,
  type BrandWaitlistRecord,
} from '../lib/pollDebateTypes.ts';
import { getAdminKvSetting, saveAdminKvSetting } from './db.ts';

interface PersistedBrandBriefStore {
  briefs: BrandBriefRecord[];
  waitlist: BrandWaitlistRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'kurioz-brand-briefs.json');
const KV_KEY = 'kurioz_brand_briefs_v1';

// Anti-spam rate limiters (per hashed IP)
const BRIEF_RATE_LIMIT_MAX = 3;
const BRIEF_RATE_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const WAITLIST_RATE_LIMIT_MAX = 5;
const WAITLIST_RATE_WINDOW_MS = 60 * 60 * 1000; // 1 hour

const briefIpTimestamps = new Map<string, number[]>();
const waitlistIpTimestamps = new Map<string, number[]>();

let loaded = false;
let loadPromise: Promise<void> | null = null;

const memoryStore: PersistedBrandBriefStore = {
  briefs: [],
  waitlist: [],
};

function sanitizeSingleLine(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeMultiline(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim()
    .slice(0, maxLen);
}

export function isValidEmailAddress(email: string): boolean {
  if (!email || email.length > 150) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export function normalizeTargetResponses(raw: unknown): BrandTargetResponsesOption {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === '500') return '500';
  if (s === '1000' || s === '1.000') return '1000';
  if (s === '2000' || s === '2.000') return '2000';
  return 'belum_tahu';
}

export function normalizeBriefStatus(raw: unknown): BrandBriefStatus | null {
  const s = String(raw ?? '').trim();
  const match = BRAND_BRIEF_STATUSES.find((st) => st.toLowerCase() === s.toLowerCase());
  return match ?? null;
}

export function checkBriefRateLimit(ipHash: string): { allowed: boolean; retryAfterSeconds: number } {
  return checkSlidingWindow(briefIpTimestamps, ipHash, BRIEF_RATE_LIMIT_MAX, BRIEF_RATE_WINDOW_MS);
}

export function checkWaitlistRateLimit(ipHash: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  return checkSlidingWindow(
    waitlistIpTimestamps,
    ipHash,
    WAITLIST_RATE_LIMIT_MAX,
    WAITLIST_RATE_WINDOW_MS
  );
}

function checkSlidingWindow(
  map: Map<string, number[]>,
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const safeKey = key || 'unknown';
  const prev = (map.get(safeKey) || []).filter((ts) => now - ts < windowMs);
  if (prev.length >= maxRequests) {
    const oldest = prev[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    map.set(safeKey, prev);
    return { allowed: false, retryAfterSeconds };
  }
  prev.push(now);
  map.set(safeKey, prev);
  return { allowed: true, retryAfterSeconds: 0 };
}

async function ensureLoaded(): Promise<void> {
  if (loaded) return;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      let parsed: Partial<PersistedBrandBriefStore> | null = null;
      try {
        const kv = await getAdminKvSetting<Partial<PersistedBrandBriefStore> | null>(KV_KEY, null);
        if (kv && typeof kv === 'object') {
          parsed = kv;
        }
      } catch {
        // fallback to disk
      }

      if (!parsed && fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const json = JSON.parse(raw) as Partial<PersistedBrandBriefStore>;
        if (json && typeof json === 'object') {
          parsed = json;
        }
      }

      if (parsed) {
        if (Array.isArray(parsed.briefs)) {
          memoryStore.briefs = parsed.briefs;
        }
        if (Array.isArray(parsed.waitlist)) {
          memoryStore.waitlist = parsed.waitlist;
        }
      }
    } catch {
      // keep clean empty defaults
    } finally {
      loaded = true;
    }
  })();

  return loadPromise;
}

async function persist(): Promise<void> {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(memoryStore, null, 2), 'utf8');
  } catch {
    // non-fatal on read-only disk
  }
  try {
    await saveAdminKvSetting(KV_KEY, memoryStore);
  } catch {
    // non-fatal
  }
}

async function sendBriefNotificationEmail(
  brief: BrandBriefRecord,
  toEmail: string
): Promise<'sent' | 'logged'> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const fromEmail = (process.env.BRAND_NOTIFICATION_FROM_EMAIL || 'Kurioz <notifikasi@kurioz.id>').trim();

  if (apiKey && isValidEmailAddress(toEmail)) {
    try {
      const targetLabel =
        brief.targetResponses === 'belum_tahu'
          ? 'Belum tahu'
          : `${Number(brief.targetResponses).toLocaleString('id-ID')} jawaban`;
      const textBody = [
        'Brief polling bersponsor baru masuk di Kurioz:',
        '',
        `ID Brief: ${brief.id}`,
        `Nama: ${brief.name}`,
        `Brand / Usaha: ${brief.brandName}`,
        `Email kerja: ${brief.workEmail}`,
        `Nomor WhatsApp: ${brief.whatsapp || '-'}`,
        `Target jawaban: ${targetLabel}`,
        '',
        'Apa yang ingin diketahui:',
        brief.inquiry,
        '',
        `Dikirim pada: ${brief.createdAt}`,
      ].join('\n');

      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [toEmail],
          reply_to: brief.workEmail,
          subject: `[Brief brand] ${brief.brandName} (${targetLabel})`,
          text: textBody,
        }),
      });
      if (res.ok) {
        return 'sent';
      }
    } catch {
      // fall through to logged status
    }
  }

  console.info(
    `[BrandBrief] Notifikasi brief baru (${brief.id}) untuk ${toEmail} dari brand "${brief.brandName}" (status email: logged).`
  );
  return 'logged';
}

export async function createBrandBrief(input: {
  name: string;
  brandName: string;
  workEmail: string;
  whatsapp?: string;
  inquiry: string;
  targetResponses?: unknown;
  consentAccepted: boolean;
  notifyEmail: string;
}): Promise<BrandBriefRecord> {
  await ensureLoaded();

  const name = sanitizeSingleLine(input.name, 100);
  const brandName = sanitizeSingleLine(input.brandName, 120);
  const workEmail = sanitizeSingleLine(input.workEmail, 150).toLowerCase();
  const whatsapp = sanitizeSingleLine(input.whatsapp, 32).replace(/[^0-9+\-\s()]/g, '');
  const inquiry = sanitizeMultiline(input.inquiry, 300);
  const targetResponses = normalizeTargetResponses(input.targetResponses);
  const notifyEmail = isValidEmailAddress(input.notifyEmail)
    ? input.notifyEmail.trim().toLowerCase()
    : 'brand@kurioz.id';

  if (!name) throw new Error('Nama wajib diisi.');
  if (!brandName) throw new Error('Nama brand atau usaha wajib diisi.');
  if (!isValidEmailAddress(workEmail)) throw new Error('Email kerja tidak valid.');
  if (!inquiry) throw new Error('Ceritakan apa yang ingin kamu ketahui.');
  if (inquiry.length > 300) throw new Error('Pertanyaan maksimal 300 karakter.');
  if (!input.consentAccepted) {
    throw new Error('Centang persetujuan terlebih dahulu sebelum mengirim brief.');
  }

  const nowIso = new Date().toISOString();
  const record: BrandBriefRecord = {
    id: `brief_${crypto.randomBytes(6).toString('hex')}`,
    name,
    brandName,
    workEmail,
    whatsapp,
    inquiry,
    targetResponses,
    consentAccepted: true,
    status: 'Baru',
    internalNotes: '',
    linkedCardId: null,
    notifiedEmail: notifyEmail,
    emailNotificationStatus: 'logged',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  record.emailNotificationStatus = await sendBriefNotificationEmail(record, notifyEmail);

  memoryStore.briefs.unshift(record);
  await persist();
  return record;
}

export async function listBrandBriefs(): Promise<BrandBriefRecord[]> {
  await ensureLoaded();
  return [...memoryStore.briefs];
}

export async function getBrandBriefById(id: string): Promise<BrandBriefRecord | null> {
  await ensureLoaded();
  return memoryStore.briefs.find((b) => b.id === id) ?? null;
}

export async function updateBrandBrief(
  id: string,
  patch: {
    status?: BrandBriefStatus;
    internalNotes?: string;
    linkedCardId?: string | null;
  }
): Promise<BrandBriefRecord | null> {
  await ensureLoaded();
  const idx = memoryStore.briefs.findIndex((b) => b.id === id);
  if (idx < 0) return null;

  const existing = memoryStore.briefs[idx];
  const nextStatus =
    patch.status !== undefined ? normalizeBriefStatus(patch.status) ?? existing.status : existing.status;
  const nextNotes =
    typeof patch.internalNotes === 'string'
      ? sanitizeMultiline(patch.internalNotes, 2000)
      : existing.internalNotes;
  const nextLinkedCardId =
    patch.linkedCardId !== undefined ? patch.linkedCardId : existing.linkedCardId;

  const updated: BrandBriefRecord = {
    ...existing,
    status: nextStatus,
    internalNotes: nextNotes,
    linkedCardId: nextLinkedCardId,
    updatedAt: new Date().toISOString(),
  };

  memoryStore.briefs[idx] = updated;
  await persist();
  return updated;
}

export async function createBrandWaitlistEntry(input: {
  name: string;
  email: string;
  category: string;
}): Promise<BrandWaitlistRecord> {
  await ensureLoaded();

  const name = sanitizeSingleLine(input.name, 100);
  const email = sanitizeSingleLine(input.email, 150).toLowerCase();
  const category = sanitizeSingleLine(input.category, 60);

  if (!name) throw new Error('Nama wajib diisi.');
  if (!isValidEmailAddress(email)) throw new Error('Email tidak valid.');
  if (!category) throw new Error('Pilih kategori yang diminati.');

  const record: BrandWaitlistRecord = {
    id: `wait_${crypto.randomBytes(6).toString('hex')}`,
    name,
    email,
    category,
    createdAt: new Date().toISOString(),
  };

  memoryStore.waitlist.unshift(record);
  await persist();
  return record;
}

export async function listBrandWaitlistEntries(): Promise<BrandWaitlistRecord[]> {
  await ensureLoaded();
  return [...memoryStore.waitlist];
}
