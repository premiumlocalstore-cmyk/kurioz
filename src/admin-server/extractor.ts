import dns from 'dns';
import net from 'net';
import { Readability } from '@mozilla/readability';
import { parseHTML } from 'linkedom';

export interface ExtractedArticleData {
  originalTitle: string;
  originalContent: string;
  mediaName: string;
  author: string;
  publishedAt: string;
  sourceImageUrl: string | null;
  domain: string;
}

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'igshid',
  'mc_cid',
  'mc_eid',
  'ref',
  'ref_src',
]);

export function parseAndNormalizeUrl(raw: string): {
  valid: boolean;
  error?: string;
  cleanUrl?: string;
  normalizedUrl?: string;
  domain?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, error: 'URL kosong.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Format URL tidak valid. Pastikan diawali https:// atau http://.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Hanya URL dengan protokol http:// atau https:// yang diizinkan.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'URL dengan kredensial tertanam tidak diizinkan.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || !host.includes('.') || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return { valid: false, error: 'Domain lokal atau internal tidak diizinkan.' };
  }

  if (isBlockedIpAddress(host)) {
    return { valid: false, error: 'Alamat IP privat atau loopback tidak diizinkan.' };
  }

  const norm = new URL(parsed.toString());
  norm.hash = '';
  for (const key of Array.from(norm.searchParams.keys())) {
    if (TRACKING_PARAMS.has(key.toLowerCase())) {
      norm.searchParams.delete(key);
    }
  }
  norm.searchParams.sort();
  let normalizedStr = norm.toString();
  if (normalizedStr.endsWith('/') && norm.pathname !== '/') {
    normalizedStr = normalizedStr.slice(0, -1);
  }

  return {
    valid: true,
    cleanUrl: parsed.toString(),
    normalizedUrl: normalizedStr.toLowerCase(),
    domain: host.replace(/^www\./, ''),
  };
}

function isBlockedIpAddress(ipOrHost: string): boolean {
  const ipVersion = net.isIP(ipOrHost);
  if (ipVersion === 4) {
    const parts = ipOrHost.split('.').map(Number);
    if (parts.length !== 4) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true; // 0.0.0.0/8, 10.0.0.0/8, 127.0.0.0/8
    if (a === 169 && b === 254) return true; // link-local / cloud metadata 169.254.169.254
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (ipVersion === 6) {
    const lower = ipOrHost.toLowerCase();
    if (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80') ||
      lower.startsWith('::ffff:127.') ||
      lower.startsWith('::ffff:10.') ||
      lower.startsWith('::ffff:169.254.') ||
      lower.startsWith('::ffff:192.168.')
    ) {
      return true;
    }
    return false;
  }
  return false;
}

export async function assertSafeRemoteHost(urlStr: string): Promise<void> {
  const parsed = new URL(urlStr);
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Akses ke host lokal/internal diblokir demi keamanan server.');
  }
  if (isBlockedIpAddress(host)) {
    throw new Error('Alamat IP privat atau metadata diblokir demi keamanan server.');
  }

  try {
    const records = await dns.promises.lookup(host, { all: true });
    for (const rec of records) {
      if (isBlockedIpAddress(rec.address)) {
        throw new Error('Domain mengarah ke alamat IP internal dan diblokir demi keamanan.');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('diblokir')) {
      throw err;
    }
    throw new Error(`Domain "${host}" tidak dapat ditemukan (DNS gagal). Periksa kembali link artikel.`);
  }
}

export interface SourceUrlVerificationResult {
  ok: boolean;
  statusCode: number | null;
  finalUrl: string;
  error?: string;
}

/**
 * Verifikasi ketat bahwa source_url benar-benar valid dan merespons HTTP 200
 * sebelum artikel boleh diterbitkan ke feed publik. Dilengkapi proteksi SSRF.
 */
export async function verifySourceUrlReachable(
  rawUrl: string,
  options?: { timeoutMs?: number }
): Promise<SourceUrlVerificationResult> {
  const parsed = parseAndNormalizeUrl(rawUrl || '');
  if (!parsed.valid || !parsed.cleanUrl) {
    return {
      ok: false,
      statusCode: null,
      finalUrl: rawUrl || '',
      error: parsed.error || 'URL sumber kosong atau tidak valid.',
    };
  }

  const timeoutMs = options?.timeoutMs ?? 8000;
  const maxRedirects = 4;

  const probe = async (method: 'HEAD' | 'GET'): Promise<SourceUrlVerificationResult> => {
    let currentUrl = parsed.cleanUrl!;
    for (let hop = 0; hop <= maxRedirects; hop += 1) {
      await assertSafeRemoteHost(currentUrl);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(currentUrl, {
          method,
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (compatible; KuriozEditorialBot/1.0; +https://kurioz.id)',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.7',
          },
        });
        clearTimeout(timer);

        // Cancel body immediately on GET so we don't download full pages during link check
        if (method === 'GET' && res.body) {
          try {
            await res.body.cancel();
          } catch {
            // ignore cancel error
          }
        }

        if (res.status >= 300 && res.status < 400) {
          const location = res.headers.get('location');
          if (!location) {
            return {
              ok: false,
              statusCode: res.status,
              finalUrl: currentUrl,
              error: `URL redirect (${res.status}) tanpa header Location.`,
            };
          }
          currentUrl = new URL(location, currentUrl).toString();
          continue;
        }

        if (res.status === 200) {
          return {
            ok: true,
            statusCode: 200,
            finalUrl: currentUrl,
          };
        }

        return {
          ok: false,
          statusCode: res.status,
          finalUrl: currentUrl,
          error: `URL sumber merespons HTTP ${res.status} (bukan HTTP 200).`,
        };
      } catch (err) {
        clearTimeout(timer);
        const message =
          err instanceof Error && err.name === 'AbortError'
            ? `URL sumber timeout setelah ${Math.round(timeoutMs / 1000)} detik.`
            : err instanceof Error
              ? err.message
              : 'Gagal menghubungi URL sumber.';
        return {
          ok: false,
          statusCode: null,
          finalUrl: currentUrl,
          error: message,
        };
      }
    }

    return {
      ok: false,
      statusCode: null,
      finalUrl: currentUrl,
      error: 'Terlalu banyak redirect pada URL sumber.',
    };
  };

  try {
    const headResult = await probe('HEAD');
    if (headResult.ok) return headResult;
    // Some Indonesian news publishers block HEAD with 400/403/405/501 — retry with GET
    if (
      headResult.statusCode === null ||
      headResult.statusCode === 400 ||
      headResult.statusCode === 403 ||
      headResult.statusCode === 405 ||
      headResult.statusCode === 501
    ) {
      return await probe('GET');
    }
    return headResult;
  } catch (err) {
    return {
      ok: false,
      statusCode: null,
      finalUrl: parsed.cleanUrl,
      error: err instanceof Error ? err.message : 'Verifikasi URL sumber gagal.',
    };
  }
}

// ================= ROBOTS.TXT COMPLIANCE & PER-HOST RATE LIMITER =================

interface RobotsCacheEntry {
  fetchedAt: number;
  disallowPrefixes: string[];
  allowPrefixes: string[];
  crawlDelayMs: number;
}

const robotsCache = new Map<string, RobotsCacheEntry>();
const hostLastRequestAt = new Map<string, number>();
const ROBOTS_CACHE_TTL_MS = 30 * 60 * 1000;

function parseRobotsTxt(raw: string): Omit<RobotsCacheEntry, 'fetchedAt'> {
  const lines = raw.split(/\r?\n/);
  const genericDisallow: string[] = [];
  const genericAllow: string[] = [];
  const botDisallow: string[] = [];
  const botAllow: string[] = [];
  let genericDelayMs = 0;
  let botDelayMs = 0;

  let activeGroup: 'none' | 'all' | 'bot' = 'none';

  for (const rawLine of lines) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const val = line.slice(colonIdx + 1).trim();

    if (key === 'user-agent') {
      const ua = val.toLowerCase();
      if (ua === '*') {
        activeGroup = 'all';
      } else if (ua.includes('pahameditorialbot') || ua.includes('paham')) {
        activeGroup = 'bot';
      } else {
        activeGroup = 'none';
      }
      continue;
    }

    if (activeGroup === 'none') continue;

    if (key === 'disallow' && val) {
      if (activeGroup === 'bot') botDisallow.push(val);
      else genericDisallow.push(val);
    } else if (key === 'allow' && val) {
      if (activeGroup === 'bot') botAllow.push(val);
      else genericAllow.push(val);
    } else if (key === 'crawl-delay') {
      const sec = Number(val);
      if (Number.isFinite(sec) && sec > 0 && sec <= 30) {
        if (activeGroup === 'bot') botDelayMs = Math.round(sec * 1000);
        else genericDelayMs = Math.round(sec * 1000);
      }
    }
  }

  const useBot = botDisallow.length > 0 || botAllow.length > 0 || botDelayMs > 0;
  return {
    disallowPrefixes: useBot ? botDisallow : genericDisallow,
    allowPrefixes: useBot ? botAllow : genericAllow,
    crawlDelayMs: useBot ? botDelayMs : genericDelayMs,
  };
}

export async function checkRobotsTxtAllowed(urlStr: string): Promise<{
  allowed: boolean;
  crawlDelayMs: number;
  reason?: string;
}> {
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    return { allowed: false, crawlDelayMs: 0, reason: 'URL tidak valid.' };
  }

  const originKey = parsed.origin.toLowerCase();
  let entry = robotsCache.get(originKey);
  const now = Date.now();

  if (!entry || now - entry.fetchedAt > ROBOTS_CACHE_TTL_MS) {
    const robotsUrl = `${parsed.origin}/robots.txt`;
    try {
      await assertSafeRemoteHost(robotsUrl);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetch(robotsUrl, {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': 'PahamEditorialBot/1.0 (+https://paham.id)',
            Accept: 'text/plain,*/*;q=0.5',
          },
        });
        if (res.ok) {
          const text = (await res.text()).slice(0, 120_000);
          entry = { fetchedAt: now, ...parseRobotsTxt(text) };
        } else {
          // If robots.txt returns 404/410/5xx, standard RFC 9309 permits fetching
          entry = { fetchedAt: now, disallowPrefixes: [], allowPrefixes: [], crawlDelayMs: 0 };
        }
      } finally {
        clearTimeout(timeout);
      }
    } catch {
      entry = { fetchedAt: now, disallowPrefixes: [], allowPrefixes: [], crawlDelayMs: 0 };
    }
    robotsCache.set(originKey, entry);
  }

  const targetPath = `${parsed.pathname}${parsed.search}`;
  let longestDisallow = '';
  for (const rule of entry.disallowPrefixes) {
    const cleanRule = rule.replace(/\*+$/, '');
    if (cleanRule && targetPath.startsWith(cleanRule) && cleanRule.length > longestDisallow.length) {
      longestDisallow = cleanRule;
    }
  }
  let longestAllow = '';
  for (const rule of entry.allowPrefixes) {
    const cleanRule = rule.replace(/\*+$/, '');
    if (cleanRule && targetPath.startsWith(cleanRule) && cleanRule.length > longestAllow.length) {
      longestAllow = cleanRule;
    }
  }

  if (longestDisallow && longestDisallow.length > longestAllow.length) {
    return {
      allowed: false,
      crawlDelayMs: entry.crawlDelayMs,
      reason: `Diblokir oleh aturan robots.txt (${parsed.hostname}: Disallow ${longestDisallow}).`,
    };
  }

  return { allowed: true, crawlDelayMs: entry.crawlDelayMs };
}

export async function waitForHostRateLimit(host: string, minDelayMs: number): Promise<void> {
  const key = host.toLowerCase();
  const effectiveDelay = Math.max(400, Math.min(minDelayMs, 15_000));
  const lastAt = hostLastRequestAt.get(key) ?? 0;
  const waitMs = lastAt + effectiveDelay - Date.now();
  if (waitMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
  hostLastRequestAt.set(key, Date.now());
}

export async function safeFetchText(
  urlStr: string,
  options?: {
    accept?: string;
    headers?: Record<string, string>;
    respectRobots?: boolean;
    rateLimitMs?: number;
    maxRedirects?: number;
    timeoutMs?: number;
  }
): Promise<{ text: string; finalUrl: string; contentType: string }> {
  const maxRedirects = options?.maxRedirects ?? 4;
  const timeoutMs = options?.timeoutMs ?? 12000;
  let currentUrl = urlStr;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const check = parseAndNormalizeUrl(currentUrl);
    if (!check.valid) {
      throw new Error(check.error || 'URL sumber tidak valid.');
    }
    await assertSafeRemoteHost(currentUrl);

    let crawlDelayMs = 0;
    if (options?.respectRobots !== false) {
      const robots = await checkRobotsTxtAllowed(currentUrl);
      if (!robots.allowed) {
        throw new Error(robots.reason || 'Akses ditolak oleh robots.txt situs sumber.');
      }
      crawlDelayMs = robots.crawlDelayMs;
    }

    const host = new URL(currentUrl).hostname;
    await waitForHostRateLimit(host, Math.max(options?.rateLimitMs ?? 1200, crawlDelayMs));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; PahamEditorialBot/1.0; +https://paham.id)',
          Accept: options?.accept || 'application/rss+xml, application/xml, text/xml, application/json;q=0.9, */*;q=0.8',
          'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
          ...(options?.headers || {}),
        },
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error(`Timeout (> ${Math.round(timeoutMs / 1000)} dtk) saat mengambil feed.`);
      }
      throw new Error(`Gagal terhubung ke sumber: ${err instanceof Error ? err.message : 'kesalahan jaringan'}`);
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) throw new Error('Redirect tanpa alamat tujuan.');
      currentUrl = new URL(loc, currentUrl).toString();
      continue;
    }

    if (res.status === 429) {
      throw new Error('Rate limit tercapai (HTTP 429). Sumber meminta jeda lebih lama.');
    }
    if (!res.ok) {
      throw new Error(`Feed gagal dimuat (HTTP ${res.status}).`);
    }

    const text = (await res.text()).slice(0, 3_000_000);
    return {
      text,
      finalUrl: currentUrl,
      contentType: (res.headers.get('content-type') || '').toLowerCase(),
    };
  }

  throw new Error('Terlalu banyak redirect pada URL sumber.');
}

async function safeFetchHtml(urlStr: string, maxRedirects = 4): Promise<{ html: string; finalUrl: string }> {
  let currentUrl = urlStr;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    await assertSafeRemoteHost(currentUrl);
    const robots = await checkRobotsTxtAllowed(currentUrl);
    if (!robots.allowed) {
      throw new Error(robots.reason || 'Halaman diblokir oleh robots.txt situs sumber.');
    }
    await waitForHostRateLimit(new URL(currentUrl).hostname, Math.max(800, robots.crawlDelayMs));

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 14000);

    let res: Response;
    try {
      res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; PahamEditorialBot/1.0; +https://paham.id)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
        },
      });
    } catch (err) {
      clearTimeout(timeout);
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('Waktu tunggu habis (timeout > 14 detik) saat membuka halaman sumber.');
      }
      throw new Error(
        `Gagal terhubung ke situs sumber: ${err instanceof Error ? err.message : 'kesalahan jaringan'}`
      );
    } finally {
      clearTimeout(timeout);
    }

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) {
        throw new Error('Situs sumber melakukan redirect tanpa alamat tujuan.');
      }
      const nextUrl = new URL(loc, currentUrl).toString();
      const check = parseAndNormalizeUrl(nextUrl);
      if (!check.valid) {
        throw new Error(`Redirect mengarah ke URL tidak diizinkan: ${check.error}`);
      }
      currentUrl = nextUrl;
      continue;
    }

    if (res.status === 401 || res.status === 402) {
      throw new Error(
        `Artikel berada di balik paywall / butuh langganan (HTTP ${res.status}). Gunakan kolom tempel teks sumber manual jika memiliki akses redaksi.`
      );
    }
    if (res.status === 403 || res.status === 429) {
      throw new Error(
        `Situs sumber memblokir pembacaan otomatis (HTTP ${res.status} Anti-Bot/Cloudflare). Coba lagi nanti atau tempel teks artikel secara manual.`
      );
    }
    if (!res.ok) {
      throw new Error(`Halaman sumber gagal dimuat (HTTP ${res.status}).`);
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
      throw new Error('Link tidak mengarah ke halaman artikel HTML yang dapat diekstrak.');
    }

    const html = await res.text();
    if (html.length > 5_000_000) {
      return { html: html.slice(0, 5_000_000), finalUrl: currentUrl };
    }
    return { html, finalUrl: currentUrl };
  }

  throw new Error('Terlalu banyak redirect pada URL sumber.');
}

const PAYWALL_MARKERS = [
  'khusus pelanggan',
  'berlangganan untuk membaca',
  'subscribe to continue reading',
  'this content is for subscribers',
  'just a moment...',
  'checking your browser before accessing',
  'enable javascript and cookies to continue',
  'verify you are human',
];

function formatMediaNameFromDomain(domain: string): string {
  const root = domain.split('.')[0] || domain;
  return root.charAt(0).toUpperCase() + root.slice(1);
}

export async function extractArticleFromUrl(
  urlStr: string,
  manualSourceText?: string
): Promise<ExtractedArticleData> {
  const parsedInfo = parseAndNormalizeUrl(urlStr);
  if (!parsedInfo.valid || !parsedInfo.cleanUrl || !parsedInfo.domain) {
    throw new Error(parsedInfo.error || 'URL tidak valid.');
  }

  // If admin provided manual fallback text (e.g. for paywalled or licensed wire copy), parse cleanly
  if (manualSourceText && manualSourceText.trim().length >= 120) {
    const cleanText = manualSourceText.trim();
    const lines = cleanText.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const inferredTitle = lines[0]?.slice(0, 140) || `Artikel dari ${formatMediaNameFromDomain(parsedInfo.domain)}`;
    return {
      originalTitle: inferredTitle,
      originalContent: cleanText.slice(0, 14000),
      mediaName: formatMediaNameFromDomain(parsedInfo.domain),
      author: 'Redaksi Sumber',
      publishedAt: new Date().toISOString().slice(0, 10),
      sourceImageUrl: null,
      domain: parsedInfo.domain,
    };
  }

  const { html, finalUrl } = await safeFetchHtml(parsedInfo.cleanUrl);
  const lowerHtml = html.toLowerCase();

  // Check Cloudflare / anti-bot interstitial
  if (
    (lowerHtml.includes('cf-browser-verification') ||
      lowerHtml.includes('challenge-platform') ||
      lowerHtml.includes('just a moment...')) &&
    html.length < 25000
  ) {
    throw new Error(
      'Situs sumber menampilkan tantangan keamanan anti-bot (Cloudflare). Tempel teks artikel di opsi teks manual untuk tetap memproses.'
    );
  }

  const { document } = parseHTML(html);

  const getMeta = (selectors: string[]): string => {
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      const val = el?.getAttribute('content')?.trim();
      if (val) return val;
    }
    return '';
  };

  const ogSiteName = getMeta(['meta[property="og:site_name"]', 'meta[name="application-name"]']);
  const ogTitle = getMeta(['meta[property="og:title"]', 'meta[name="twitter:title"]']);
  const metaAuthor = getMeta([
    'meta[name="author"]',
    'meta[property="article:author"]',
    'meta[name="twitter:creator"]',
  ]);
  const metaPublished = getMeta([
    'meta[property="article:published_time"]',
    'meta[name="pubdate"]',
    'meta[name="publishdate"]',
    'meta[itemprop="datePublished"]',
  ]);
  const ogImage = getMeta(['meta[property="og:image"]', 'meta[name="twitter:image"]']);

  const reader = new Readability(document as unknown as Document);
  const parsed = reader.parse();

  const rawText = (parsed?.textContent || '')
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const lowerText = rawText.toLowerCase();
  const hasPaywallHint = PAYWALL_MARKERS.some((marker) => lowerText.includes(marker));

  if (rawText.length < 180) {
    if (hasPaywallHint) {
      throw new Error(
        'Konten artikel terdeteksi di balik paywall (hanya cuplikan pendek yang terbuka). Gunakan opsi tempel teks manual jika redaksi memiliki akses berlangganan.'
      );
    }
    throw new Error(
      'Isi artikel terlalu pendek atau tidak terbaca oleh parser Readability (kemungkinan halaman dinamis/paywall).'
    );
  }

  if (hasPaywallHint && rawText.length < 550) {
    throw new Error(
      'Artikel hanya menampilkan pratinjau paywall. Tempel teks lengkap di opsi teks manual atau gunakan link sumber lain.'
    );
  }

  const finalDomain = new URL(finalUrl).hostname.toLowerCase().replace(/^www\./, '');
  let safeSourceImage: string | null = null;
  if (ogImage) {
    try {
      const resolved = new URL(ogImage, finalUrl);
      if (resolved.protocol === 'https:' || resolved.protocol === 'http:') {
        safeSourceImage = resolved.toString();
      }
    } catch {
      safeSourceImage = null;
    }
  }

  const cleanDate = metaPublished
    ? metaPublished.slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  return {
    originalTitle: (parsed?.title || ogTitle || document.title || 'Tanpa Judul').trim().slice(0, 220),
    originalContent: rawText.slice(0, 14000),
    mediaName: (ogSiteName || parsed?.siteName || formatMediaNameFromDomain(finalDomain)).trim(),
    author: (parsed?.byline || metaAuthor || 'Redaksi Sumber').trim().slice(0, 120),
    publishedAt: cleanDate,
    sourceImageUrl: safeSourceImage,
    domain: finalDomain,
  };
}
