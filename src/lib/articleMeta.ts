import { normalizeOfficialMediaName } from './categoryIllustrations.ts';

/**
 * Shared article metadata utilities: URL slugs, dynamic Indonesian relative timestamps,
 * and official media source name normalization (used across both client and SSR server).
 */

export function slugifyTitle(title: string, fallbackId = 'artikel'): string {
  const normalized = String(title || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72)
    .replace(/-+$/, '');

  return normalized || String(fallbackId || 'artikel').toLowerCase().replace(/[^a-z0-9-]+/g, '-');
}

export function getArticleSlug(article: { id: string; title: string; slug?: string }): string {
  if (article.slug && article.slug.trim().length > 0) {
    return article.slug.trim();
  }
  return slugifyTitle(article.title, article.id);
}

export function findArticleBySlug<T extends { id: string; title: string; slug?: string }>(
  articles: T[],
  slugOrId: string
): T | undefined {
  const clean = decodeURIComponent(String(slugOrId || '')).trim().toLowerCase();
  if (!clean) return undefined;
  return articles.find((a) => {
    if (a.id.toLowerCase() === clean) return true;
    if (a.slug && a.slug.toLowerCase() === clean) return true;
    return slugifyTitle(a.title, a.id) === clean;
  });
}

/**
 * Bagian 8: Nama sumber selalu nama media resmi ("CNN Indonesia", "BBC Indonesia", "Kompas.com", "ANTARA"),
 * bukan "Cnnindonesia", "Bbc", atau "News".
 */
export function getShortSourceName(
  sourceName: string,
  shortName?: string,
  sourceUrl?: string
): string {
  const official = normalizeOfficialMediaName(sourceName || shortName, sourceUrl);
  if (official && official !== 'Media Nasional') {
    return official;
  }
  if (shortName && shortName.trim().length > 0) {
    const normalizedShort = normalizeOfficialMediaName(shortName, sourceUrl);
    if (normalizedShort && normalizedShort !== 'Media Nasional') {
      return normalizedShort;
    }
  }
  return official || 'Edukasi Kurioz';
}

/**
 * Bagian 8: Waktu terbit: "Baru saja", "35 mnt lalu", "3 jam lalu", "1 hari lalu" (jangan "hr").
 */
export function formatRelativeTimeId(
  publishedAt?: string | null,
  fallbackLabel?: string
): string {
  if (publishedAt) {
    const parsed = Date.parse(publishedAt);
    if (!Number.isNaN(parsed)) {
      const diffMs = Math.max(0, Date.now() - parsed);
      const diffMins = Math.floor(diffMs / 60_000);
      if (diffMins < 1) return 'Baru saja';
      if (diffMins < 60) return `${diffMins} mnt lalu`;
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours} jam lalu`;
      const diffDays = Math.floor(diffHours / 24);
      if (diffDays < 7) return `${diffDays} hari lalu`;
      try {
        return new Intl.DateTimeFormat('id-ID', {
          day: 'numeric',
          month: 'short',
        }).format(new Date(parsed));
      } catch {
        return `${diffDays} hari lalu`;
      }
    }
  }

  if (fallbackLabel && fallbackLabel.trim().length > 0 && fallbackLabel !== 'Baru diterbitkan') {
    return fallbackLabel
      .trim()
      .replace(/\bmenit\b/gi, 'mnt')
      .replace(/\bhr\b/gi, 'hari');
  }

  return 'Baru saja';
}
