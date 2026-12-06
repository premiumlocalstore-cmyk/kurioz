import type { KoleksiCardItem, KoleksiPayload } from './pollDebateTypes';
import {
  TOTAL_CATEGORY_CARDS,
  TOTAL_WARGA_CARDS,
  type WargaCardTier,
} from './wargaKuriozCatalog';

export interface KoleksiShareCanvasData {
  ownedCount: number;
  totalCards: number;
  goldCount: number;
  unlockedCategoryCount: number;
  cards: Array<{
    id: string;
    name: string;
    categoryLabel: string;
    bgColor: string;
    goldBgColor: string;
    assetUrl: string;
    tier: WargaCardTier;
  }>;
}

export interface RecentResultCanvasData {
  title: string;
  category: string;
  totalVotes: number;
  newParticipants: number;
  options: Array<{
    id: string;
    label: string;
    count: number;
    pct: number;
  }>;
  valoAssetUrl?: string;
}

const CANVAS_W = 1080;
const CANVAS_H = 1350;
const FONT_STACK =
  '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const BAR_COLORS = ['#6B4BF5', '#F05A3C', '#2F7FE8', '#14A07F'];

function loadImageSafe(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!url) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(' ');
        let clipped = rest;
        while (clipped.length > 4 && ctx.measureText(`${clipped}...`).width > maxWidth) {
          clipped = clipped.slice(0, -1).trimEnd();
        }
        lines.push(clipped.length < rest.length ? `${clipped}...` : clipped);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function renderSilhouetteCanvas(img: HTMLImageElement, size: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  if (!octx) return null;
  octx.drawImage(img, 0, 0, size, size);
  octx.globalCompositeOperation = 'source-in';
  octx.fillStyle = '#2B2438';
  octx.fillRect(0, 0, size, size);
  return off;
}

function drawSharedKuriozChrome(ctx: CanvasRenderingContext2D, subtitle: string): void {
  ctx.fillStyle = '#FAF8FF';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  drawRoundedRect(ctx, 48, 48, CANVAS_W - 96, CANVAS_H - 96, 36);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(35, 21, 53, 0.08)';
  ctx.stroke();

  ctx.fillStyle = '#6B4BF5';
  ctx.font = `700 44px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('kurioz', 96, 138);

  ctx.fillStyle = '#595270';
  ctx.font = `600 26px ${FONT_STACK}`;
  ctx.textAlign = 'right';
  ctx.fillText(subtitle, CANVAS_W - 96, 136);

  ctx.beginPath();
  ctx.moveTo(96, 168);
  ctx.lineTo(CANVAS_W - 96, 168);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(35, 21, 53, 0.07)';
  ctx.stroke();
}

function drawSharedKuriozFooter(
  ctx: CanvasRenderingContext2D,
  valoImg: HTMLImageElement | null,
  footerCaption: string
): void {
  const footerY = CANVAS_H - 144;
  ctx.beginPath();
  ctx.moveTo(96, footerY - 22);
  ctx.lineTo(CANVAS_W - 96, footerY - 22);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(35, 21, 53, 0.07)';
  ctx.stroke();

  if (valoImg) {
    ctx.drawImage(valoImg, 96, footerY - 8, 68, 68);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#181326';
  ctx.font = `700 27px ${FONT_STACK}`;
  ctx.fillText(footerCaption, valoImg ? 182 : 96, footerY + 24);

  ctx.fillStyle = '#595270';
  ctx.font = `500 22px ${FONT_STACK}`;
  ctx.fillText('kurioz.id', valoImg ? 182 : 96, footerY + 54);
}

/**
 * 1080x1350 Koleksi V2 share image:
 * 4x3 grid of all 12 Warga Kurioz cards (owned in solid color/gold, locked as clean silhouettes).
 * Strictly zero personal info (no name, no answers, no demographics).
 */
export async function renderKoleksiShareCanvas(
  canvas: HTMLCanvasElement,
  data: KoleksiShareCanvasData
): Promise<void> {
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  drawSharedKuriozChrome(ctx, 'Warga Kurioz');

  ctx.textAlign = 'left';
  ctx.fillStyle = '#181326';
  ctx.font = `700 54px ${FONT_STACK}`;
  ctx.fillText(`${data.ownedCount} dari ${data.totalCards} kartu`, 96, 244);

  const subLine =
    data.goldCount > 0
      ? `${data.unlockedCategoryCount} dari ${TOTAL_CATEGORY_CARDS} kategori · ${data.goldCount} kartu Emas`
      : `${data.unlockedCategoryCount} dari ${TOTAL_CATEGORY_CARDS} kategori terbuka`;
  ctx.fillStyle = '#595270';
  ctx.font = `600 26px ${FONT_STACK}`;
  ctx.fillText(subLine, 96, 286);

  const visibleCards = data.cards.slice(0, data.totalCards || TOTAL_WARGA_CARDS);
  const [valoImg, ...cardImgs] = await Promise.all([
    loadImageSafe('/warga-kurioz/valo.webp'),
    ...visibleCards.map((c) => loadImageSafe(c.assetUrl)),
  ]);

  const cols = 4;
  const gapX = 20;
  const gapY = 20;
  const gridLeft = 96;
  const gridWidth = CANVAS_W - 192;
  const cardW = Math.floor((gridWidth - gapX * (cols - 1)) / cols);
  const cardH = Math.round((cardW * 4) / 3); // 3:4 aspect ratio
  const gridTop = 320;

  for (let idx = 0; idx < visibleCards.length; idx += 1) {
    const card = visibleCards[idx];
    const img = cardImgs[idx];
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = gridLeft + col * (cardW + gapX);
    const y = gridTop + row * (cardH + gapY);

    const isLocked = card.tier === 'locked';
    const isGold = card.tier === 'gold';
    const fill = isLocked ? '#EAE7F2' : isGold ? card.goldBgColor : card.bgColor;

    // Card container
    drawRoundedRect(ctx, x, y, cardW, cardH, 20);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = isLocked
      ? 'rgba(35, 21, 53, 0.12)'
      : card.bgColor.toUpperCase() === '#FFFFFF' && !isGold
        ? 'rgba(20, 17, 28, 0.2)'
        : 'rgba(20, 17, 28, 0.14)';
    ctx.stroke();

    // Top-left "Warga\nKurioz"
    ctx.textAlign = 'left';
    ctx.fillStyle = isLocked ? 'rgba(89, 82, 112, 0.68)' : '#14111C';
    ctx.font = `700 13px ${FONT_STACK}`;
    ctx.fillText('Warga', x + 14, y + 24);
    ctx.fillText('Kurioz', x + 14, y + 38);

    // Gold badge
    if (isGold) {
      drawRoundedRect(ctx, x + cardW - 60, y + 12, 48, 22, 6);
      ctx.fillStyle = '#181326';
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFE27A';
      ctx.font = `700 12px ${FONT_STACK}`;
      ctx.fillText('Emas', x + cardW - 36, y + 27);
    }

    // Center illustration (or black silhouette when locked)
    const artSize = Math.round(cardW * 0.72);
    const artX = Math.round(x + (cardW - artSize) / 2);
    const artY = Math.round(y + (cardH - artSize) / 2 - 4);
    if (img) {
      if (isLocked) {
        const sil = renderSilhouetteCanvas(img, artSize);
        if (sil) {
          ctx.save();
          ctx.globalAlpha = 0.72;
          ctx.drawImage(sil, artX, artY, artSize, artSize);
          ctx.restore();
        }
      } else {
        ctx.drawImage(img, artX, artY, artSize, artSize);
      }
    }

    // Bottom-left "kurioz"
    ctx.textAlign = 'left';
    ctx.fillStyle = isLocked ? 'rgba(89, 82, 112, 0.65)' : '#14111C';
    ctx.font = `700 13px ${FONT_STACK}`;
    ctx.fillText('kurioz', x + 14, y + cardH - 14);

    // Bottom-right name + category
    ctx.textAlign = 'right';
    ctx.fillStyle = isLocked ? '#4B4560' : '#14111C';
    ctx.font = `700 14px ${FONT_STACK}`;
    const shortName = wrapTextLines(ctx, card.name, cardW - 74, 1)[0] || card.name;
    ctx.fillText(shortName, x + cardW - 14, y + cardH - 25);

    ctx.fillStyle = isLocked ? '#6A6382' : 'rgba(20, 17, 28, 0.78)';
    ctx.font = `500 11px ${FONT_STACK}`;
    ctx.fillText(card.categoryLabel, x + cardW - 14, y + cardH - 12);
  }

  drawSharedKuriozFooter(ctx, valoImg, 'Ikut jawab polling & kumpulkan Warga Kurioz');
}

/**
 * 1080x1350 Admin WhatsApp preview image:
 * Most recent answered poll's latest aggregate results (strictly zero personal data).
 */
export async function renderRecentResultExperimentCanvas(
  canvas: HTMLCanvasElement,
  data: RecentResultCanvasData
): Promise<void> {
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  drawSharedKuriozChrome(ctx, 'Hasil polling');

  const valoImg = await loadImageSafe(data.valoAssetUrl || '/warga-kurioz/valo.webp');

  ctx.font = `600 24px ${FONT_STACK}`;
  const catText = data.category || 'Polling Kurioz';
  const catW = Math.min(440, ctx.measureText(catText).width + 44);
  drawRoundedRect(ctx, 96, 210, catW, 48, 24);
  ctx.fillStyle = '#F2EFFA';
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#5B35B8';
  ctx.fillText(catText, 118, 242);

  ctx.fillStyle = '#181326';
  ctx.font = `700 46px ${FONT_STACK}`;
  const titleLines = wrapTextLines(ctx, data.title, CANVAS_W - 192, 3);
  let y = 320;
  for (const line of titleLines) {
    ctx.fillText(line, 96, y);
    y += 58;
  }

  const growthLine =
    data.newParticipants >= 1
      ? `+${data.newParticipants.toLocaleString('id-ID')} peserta sejak kamu jawab`
      : 'Belum ada peserta baru sejak kamu jawab';
  ctx.fillStyle = '#6B4BF5';
  ctx.font = `600 28px ${FONT_STACK}`;
  ctx.fillText(growthLine, 96, y + 18);
  y += 72;

  const underTen = data.totalVotes < 10;
  const maxVotes = Math.max(1, ...data.options.map((o) => o.count));
  const barAreaW = CANVAS_W - 192;

  for (let i = 0; i < data.options.length; i += 1) {
    const opt = data.options[i];
    const barColor = BAR_COLORS[i % BAR_COLORS.length];
    const ratio = underTen
      ? Math.max(0.06, opt.count / maxVotes)
      : Math.max(0.06, opt.pct / 100);

    drawRoundedRect(ctx, 96, y, barAreaW, 104, 22);
    ctx.fillStyle = '#F7F5FD';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(35, 21, 53, 0.08)';
    ctx.stroke();

    const fillW = Math.max(24, Math.round((barAreaW - 24) * ratio));
    drawRoundedRect(ctx, 108, y + 64, fillW, 24, 12);
    ctx.fillStyle = barColor;
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#181326';
    ctx.font = `700 28px ${FONT_STACK}`;
    const labelClipped = wrapTextLines(ctx, opt.label, barAreaW - 210, 1)[0] || opt.label;
    ctx.fillText(labelClipped, 120, y + 44);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#231535';
    ctx.font = `700 30px ${FONT_STACK}`;
    const valText = underTen
      ? `${opt.count.toLocaleString('id-ID')} suara`
      : `${opt.pct}%`;
    ctx.fillText(valText, CANVAS_W - 120, y + 44);

    y += 124;
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#595270';
  ctx.font = `600 24px ${FONT_STACK}`;
  const totalText = underTen
    ? `Total ${data.totalVotes.toLocaleString('id-ID')} peserta sejauh ini (persentase tampil mulai 10 peserta)`
    : `${data.totalVotes.toLocaleString('id-ID')} peserta sudah menjawab`;
  ctx.fillText(totalText, 96, Math.min(y + 24, CANVAS_H - 210));

  drawSharedKuriozFooter(ctx, valoImg, 'Lihat hasil terbaru & jawab polling lain');
}

export function buildKoleksiShareDataFromPayload(
  payload: KoleksiPayload
): KoleksiShareCanvasData {
  return {
    ownedCount: payload.ownedCount,
    totalCards: payload.totalCards,
    goldCount: payload.goldCount,
    unlockedCategoryCount: payload.unlockedCategoryCount,
    cards: payload.cards.map((c: KoleksiCardItem) => ({
      id: c.id,
      name: c.name,
      categoryLabel: c.categoryLabel,
      bgColor: c.bgColor,
      goldBgColor: c.goldBgColor,
      assetUrl: c.assetUrl,
      tier: c.tier,
    })),
  };
}
