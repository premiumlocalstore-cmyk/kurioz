import QRCode from 'qrcode';
import type { CuratedArticle } from '../data/curatedArticles';
import type { ComputedPollDistribution } from './pollIntegrity';
import { POLL_DISCLAIMER } from './pollIntegrity';
import { BRAND_CONFIG } from '../components/BrandLogo';
import { getShortSourceName } from './articleMeta';

export type ShareAspect = '9:16' | '1:1';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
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

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

function loadImage(src: string, crossOrigin = false): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function generateQrImage(url: string, size: number): Promise<HTMLImageElement | null> {
  try {
    const dataUrl = await QRCode.toDataURL(url, {
      width: Math.max(160, size * 2),
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#231535',
        light: '#FFFFFF',
      },
    });
    return await loadImage(dataUrl);
  } catch {
    return null;
  }
}

/**
 * Render Kartu Share Hasil Polling (9:16 IG Story atau 1:1 WhatsApp/Feed)
 * lengkap dengan QR code nyata yang bisa dipindai langsung menuju /berita/{slug}.
 */
export async function renderPollShareCardCanvas(
  canvas: HTMLCanvasElement,
  params: {
    article: CuratedArticle;
    dist: ComputedPollDistribution;
    selectedOptionId?: string;
    aspect: ShareAspect;
    shareUrl: string;
  }
): Promise<void> {
  const { article, dist, selectedOptionId, aspect, shareUrl } = params;
  const width = 1080;
  const height = aspect === '9:16' ? 1920 : 1080;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const [logoImg, qrImg] = await Promise.all([
    loadImage(BRAND_CONFIG.assets.logoPrimary),
    generateQrImage(shareUrl, aspect === '9:16' ? 148 : 118),
  ]);

  // Kurioz Plum Canvas with signature Lavender ambient glow
  ctx.fillStyle = '#231535';
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(
    width * 0.5,
    height * 0.25,
    80,
    width * 0.5,
    height * 0.25,
    760
  );
  glow.addColorStop(0, 'rgba(200, 182, 255, 0.30)');
  glow.addColorStop(1, 'rgba(35, 21, 53, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient orbs
  ctx.save();
  ctx.globalAlpha = 0.42;
  ctx.fillStyle = '#FFBC2B';
  ctx.beginPath();
  ctx.arc(width - 110, 140, 185, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#C8B6FF';
  ctx.beginPath();
  ctx.arc(120, height - 150, 220, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const isStory = aspect === '9:16';
  const cardX = 72;
  const cardW = width - 144;
  const cardY = isStory ? 190 : 66;
  const cardH = isStory ? 1540 : 948;

  // Main Rounded Card Surface
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 20;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 48);
  const cardGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  cardGrad.addColorStop(0, '#E8EBFF');
  cardGrad.addColorStop(0.55, '#F3E5FD');
  cardGrad.addColorStop(1, '#FFF4DC');
  ctx.fillStyle = cardGrad;
  ctx.fill();
  ctx.restore();

  let cursorY = cardY + (isStory ? 76 : 56);
  const padX = cardX + 60;
  const innerW = cardW - 120;

  // Header: Kurioz Logo + Category badge
  if (logoImg) {
    const logoH = 50;
    const logoW = Math.round((logoImg.naturalWidth / logoImg.naturalHeight) * logoH);
    ctx.drawImage(logoImg, padX, cursorY, logoW, logoH);
    ctx.fillStyle = '#4A435C';
    ctx.font = '700 22px "Open Sans", system-ui, sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText(`Suara Pembaca · ${article.category}`, padX, cursorY + logoH + 10);
  } else {
    ctx.fillStyle = '#231535';
    ctx.font = '700 42px "Open Sans", system-ui, sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText('kurioz', padX, cursorY);
    ctx.fillStyle = '#4A435C';
    ctx.font = '700 22px "Open Sans", system-ui, sans-serif';
    ctx.fillText(`Suara Pembaca · ${article.category}`, padX, cursorY + 52);
  }

  cursorY += isStory ? 124 : 96;

  // Poll Question
  ctx.fillStyle = '#12101A';
  ctx.font = `700 ${isStory ? 52 : 38}px Outfit, "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.textBaseline = 'top';
  const qLines = wrapCanvasText(ctx, dist.effectivePoll.question, innerW, 3);
  const qLineHeight = isStory ? 66 : 48;
  for (const line of qLines) {
    ctx.fillText(line, padX, cursorY);
    cursorY += qLineHeight;
  }

  cursorY += isStory ? 26 : 16;

  // User Pick Pill ("Aku pilih: ...")
  const selectedOpt = dist.options.find((o) => o.id === selectedOptionId);
  if (selectedOpt) {
    const pickText = `Aku pilih: ${selectedOpt.emoji ? `${selectedOpt.emoji} ` : ''}${selectedOpt.label}`;
    ctx.font = '700 26px "Plus Jakarta Sans", system-ui, sans-serif';
    const pillW = Math.min(innerW, ctx.measureText(pickText).width + 56);
    drawRoundedRect(ctx, padX, cursorY, pillW, 54, 27);
    ctx.fillStyle = '#231535';
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(pickText, padX + 28, cursorY + 28);
    cursorY += isStory ? 96 : 74;
  } else {
    cursorY += 14;
  }

  // Percentage Bars
  const barHeight = isStory ? 108 : 80;
  const barGap = isStory ? 24 : 16;
  const topOptionId = dist.majorityOption?.id;

  for (const opt of dist.options.slice(0, 4)) {
    const isSelected = opt.id === selectedOptionId;
    const isTop = opt.id === topOptionId && dist.totalVotes > 0;
    drawRoundedRect(ctx, padX, cursorY, innerW, barHeight, 24);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.fill();

    const pctToDraw = dist.totalVotes > 0 ? opt.pct : 0;
    const fillW = pctToDraw > 0 ? Math.max(24, Math.round((innerW * pctToDraw) / 100)) : 0;
    if (fillW > 0) {
      ctx.save();
      drawRoundedRect(ctx, padX, cursorY, innerW, barHeight, 24);
      ctx.clip();
      ctx.fillStyle = isSelected || isTop ? 'rgba(255, 188, 43, 0.38)' : 'rgba(35, 21, 53, 0.09)';
      ctx.fillRect(padX, cursorY, fillW, barHeight);
      ctx.restore();
    }

    if (isSelected) {
      drawRoundedRect(ctx, padX, cursorY, innerW, barHeight, 24);
      ctx.strokeStyle = '#231535';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }

    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#12101A';
    ctx.font = `700 ${isStory ? 34 : 26}px "Plus Jakarta Sans", system-ui, sans-serif`;
    const optLabel = `${isSelected ? '✓ ' : ''}${opt.emoji ? `${opt.emoji} ` : ''}${opt.label}`;
    ctx.fillText(optLabel, padX + 30, cursorY + barHeight / 2);

    ctx.font = `700 ${isStory ? 36 : 28}px "Plus Jakarta Sans", system-ui, sans-serif`;
    const pctText = dist.totalVotes > 0 ? `${opt.pct}%` : '0%';
    const pctWidth = ctx.measureText(pctText).width;
    ctx.fillText(pctText, padX + innerW - 30 - pctWidth, cursorY + barHeight / 2);

    cursorY += barHeight + barGap;
  }

  // Total Votes + Disclaimer
  cursorY += isStory ? 18 : 8;
  ctx.fillStyle = '#3E3656';
  ctx.textBaseline = 'top';
  ctx.font = '700 25px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    `${dist.totalVotes.toLocaleString('id-ID')} pembaca ikut memilih`,
    padX,
    cursorY
  );
  cursorY += 34;
  ctx.fillStyle = '#625A78';
  ctx.font = '500 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(POLL_DISCLAIMER, padX, cursorY);

  // Footer box with source title + REAL scannable QR code
  const footerH = isStory ? 200 : 156;
  const footerY = cardY + cardH - footerH - 44;
  drawRoundedRect(ctx, padX, footerY, innerW, footerH, 28);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fill();

  const qrSize = isStory ? 148 : 116;
  const qrX = padX + innerW - qrSize - 24;
  const qrY = footerY + (footerH - qrSize) / 2;

  drawRoundedRect(ctx, qrX - 6, qrY - 6, qrSize + 12, qrSize + 12, 14);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  if (qrImg) {
    ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
  }

  const textAreaW = innerW - qrSize - 76;
  const shortSource = getShortSourceName(article.sourceName, article.shortName, article.sourceUrl);
  ctx.fillStyle = '#5B45C4';
  ctx.font = '700 21px "Open Sans", system-ui, sans-serif';
  ctx.fillText('Pindai QR · Ikut polling di Kurioz', padX + 28, footerY + 26);

  ctx.fillStyle = '#12101A';
  ctx.font = `700 ${isStory ? 26 : 21}px Outfit, "Plus Jakarta Sans", system-ui, sans-serif`;
  const titleLines = wrapCanvasText(ctx, article.title, textAreaW, 2);
  titleLines.forEach((l, i) => {
    ctx.fillText(l, padX + 28, footerY + 60 + i * 32);
  });

  ctx.fillStyle = '#554E68';
  ctx.font = '600 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`Sumber: ${shortSource}`, padX + 28, footerY + footerH - 38);
}

/**
 * Render Kartu Share Ringkasan Berita (9:16 IG Story atau 1:1 WhatsApp/Feed)
 * lengkap dengan QR code nyata menuju /berita/{slug}.
 */
export async function renderArticleShareCardCanvas(
  canvas: HTMLCanvasElement,
  params: {
    article: CuratedArticle;
    aspect: ShareAspect;
    shareUrl: string;
  }
): Promise<void> {
  const { article, aspect, shareUrl } = params;
  const width = 1080;
  const height = aspect === '9:16' ? 1920 : 1080;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isStory = aspect === '9:16';
  const [logoImg, coverImg, qrImg] = await Promise.all([
    loadImage(BRAND_CONFIG.assets.logoReverse),
    loadImage(article.imageUrl, true),
    generateQrImage(shareUrl, isStory ? 136 : 112),
  ]);

  ctx.fillStyle = BRAND_CONFIG.colors.plum;
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(width * 0.5, 260, 60, width * 0.5, 260, 680);
  glow.addColorStop(0, 'rgba(200, 182, 255, 0.25)');
  glow.addColorStop(1, 'rgba(35, 21, 53, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Header Logo + Category
  const padX = 76;
  const innerW = width - padX * 2;
  let y = isStory ? 74 : 52;

  if (logoImg) {
    const logoH = isStory ? 54 : 44;
    const logoW = Math.round((logoImg.naturalWidth / logoImg.naturalHeight) * logoH);
    ctx.drawImage(logoImg, padX, y, logoW, logoH);
    ctx.fillStyle = BRAND_CONFIG.colors.lavender;
    ctx.font = `600 ${isStory ? 28 : 24}px "Open Sans", sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.fillText(`·  ${article.category}`, padX + logoW + 22, y + logoH / 2);
    y += logoH + (isStory ? 44 : 26);
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${isStory ? 42 : 36}px "Open Sans", sans-serif`;
    ctx.textBaseline = 'top';
    ctx.fillText('kurioz', padX, y);
    y += isStory ? 84 : 64;
  }

  // Cover Image (shown larger on 9:16, compact strip on 1:1)
  if (coverImg) {
    const targetH = isStory ? 660 : 280;
    const ratio = Math.max(innerW / coverImg.naturalWidth, targetH / coverImg.naturalHeight);
    const drawW = coverImg.naturalWidth * ratio;
    const drawH = coverImg.naturalHeight * ratio;
    ctx.save();
    drawRoundedRect(ctx, padX, y, innerW, targetH, 32);
    ctx.clip();
    ctx.drawImage(
      coverImg,
      padX + (innerW - drawW) / 2,
      y + (targetH - drawH) / 2,
      drawW,
      drawH
    );
    ctx.restore();
    y += targetH + (isStory ? 46 : 30);
  }

  // Headline
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#F8F7FB';
  ctx.font = `700 ${isStory ? 48 : 38}px Outfit, "Plus Jakarta Sans", sans-serif`;
  const titleLines = wrapCanvasText(ctx, article.title, innerW, isStory ? 3 : 2);
  const titleLH = isStory ? 62 : 48;
  for (const line of titleLines) {
    ctx.fillText(line, padX, y);
    y += titleLH;
  }

  y += isStory ? 22 : 16;

  // INTINYA kicker + bullets
  ctx.fillStyle = BRAND_CONFIG.colors.amber;
  ctx.font = `700 ${isStory ? 24 : 20}px "Open Sans", sans-serif`;
  ctx.fillText('INTINYA', padX, y);
  y += isStory ? 42 : 34;

  ctx.fillStyle = '#E8E4F2';
  ctx.font = `400 ${isStory ? 30 : 24}px "Plus Jakarta Sans", sans-serif`;
  const bulletsToDraw = isStory ? article.intinya.slice(0, 3) : article.intinya.slice(0, 2);
  for (const bullet of bulletsToDraw) {
    const bLines = wrapCanvasText(ctx, `• ${bullet}`, innerW, 2);
    for (const bl of bLines) {
      ctx.fillText(bl, padX, y);
      y += isStory ? 42 : 34;
    }
    y += isStory ? 12 : 8;
  }

  // Footer with Source Attribution + REAL QR Code
  const footerH = isStory ? 176 : 144;
  const footerY = height - footerH - (isStory ? 64 : 44);
  drawRoundedRect(ctx, padX, footerY, innerW, footerH, 28);
  ctx.fillStyle = '#181026';
  ctx.fill();
  ctx.strokeStyle = 'rgba(200, 182, 255, 0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const qrSize = isStory ? 132 : 108;
  const qrX = padX + innerW - qrSize - 22;
  const qrY = footerY + (footerH - qrSize) / 2;
  drawRoundedRect(ctx, qrX - 6, qrY - 6, qrSize + 12, qrSize + 12, 12);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  if (qrImg) {
    ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
  }

  const shortSource = getShortSourceName(article.sourceName, article.shortName, article.sourceUrl);
  ctx.fillStyle = BRAND_CONFIG.colors.amber;
  ctx.font = '700 21px "Open Sans", sans-serif';
  ctx.fillText('Pindai QR untuk baca lengkap di Kurioz', padX + 28, footerY + 28);

  ctx.fillStyle = '#F8F7FB';
  ctx.font = '600 25px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Sumber asli: ${shortSource}`, padX + 28, footerY + 68);

  ctx.fillStyle = '#C8B6FF';
  ctx.font = '500 20px monospace';
  const shortUrl = shareUrl.replace(/^https?:\/\//, '').slice(0, 42);
  ctx.fillText(shortUrl, padX + 28, footerY + footerH - 42);
}

/**
 * Bagian 1c & 1: Kartu Share Hasil Polling Perdebatan (9:16 & 1:1)
 * Menggunakan foto cover AI sebagai background + label wajib "Foto ilustrasi AI" + QR code ke /poll/{slug}.
 */
export async function renderDebatePollShareCardCanvas(
  canvas: HTMLCanvasElement,
  params: {
    title: string;
    category: string;
    question: string;
    coverImageUrl: string | null;
    coverIsAiGenerated?: boolean;
    options: Array<{ id: string; label: string }>;
    optionPercentages: Record<string, number>;
    optionCounts?: Record<string, number>;
    totalVotes: number;
    showPercentages: boolean;
    selectedOptionId: string | null;
    isSimulated?: boolean;
    aspect: ShareAspect;
    shareUrl: string;
  }
): Promise<void> {
  const {
    title,
    category,
    question,
    coverImageUrl,
    coverIsAiGenerated = true,
    options,
    optionPercentages,
    optionCounts,
    totalVotes,
    showPercentages,
    selectedOptionId,
    isSimulated = false,
    aspect,
    shareUrl,
  } = params;

  const width = 1080;
  const height = aspect === '9:16' ? 1920 : 1080;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isStory = aspect === '9:16';
  const [logoImg, coverImg, qrImg] = await Promise.all([
    loadImage(BRAND_CONFIG.assets.logoReverse),
    coverImageUrl ? loadImage(coverImageUrl, true) : Promise.resolve(null),
    generateQrImage(shareUrl, isStory ? 140 : 112),
  ]);

  // 1. Background: AI cover photo full-bleed with dark scrim (or plum fallback)
  ctx.fillStyle = '#231535';
  ctx.fillRect(0, 0, width, height);

  if (coverImg) {
    const ratio = Math.max(width / coverImg.naturalWidth, height / coverImg.naturalHeight);
    const drawW = coverImg.naturalWidth * ratio;
    const drawH = coverImg.naturalHeight * ratio;
    ctx.drawImage(coverImg, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);

    // Rich dark overlay for >= 4.5:1 readability
    const scrim = ctx.createLinearGradient(0, 0, 0, height);
    scrim.addColorStop(0, 'rgba(20, 11, 34, 0.72)');
    scrim.addColorStop(0.5, 'rgba(20, 11, 34, 0.80)');
    scrim.addColorStop(1, 'rgba(18, 10, 30, 0.94)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, width, height);
  } else {
    const glow = ctx.createRadialGradient(width * 0.5, height * 0.3, 60, width * 0.5, height * 0.3, 760);
    glow.addColorStop(0, 'rgba(200, 182, 255, 0.28)');
    glow.addColorStop(1, 'rgba(35, 21, 53, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }

  const padX = 76;
  const innerW = width - padX * 2;
  let y = isStory ? 92 : 56;

  // Header: Logo + Category + "Foto ilustrasi AI" label
  if (logoImg) {
    const logoH = isStory ? 52 : 42;
    const logoW = Math.round((logoImg.naturalWidth / logoImg.naturalHeight) * logoH);
    ctx.drawImage(logoImg, padX, y, logoW, logoH);
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${isStory ? 44 : 36}px "Open Sans", sans-serif`;
    ctx.textBaseline = 'top';
    ctx.fillText('kurioz', padX, y);
  }

  if (coverImg && coverIsAiGenerated) {
    const badgeLabel = 'Foto ilustrasi AI';
    ctx.font = '600 21px "Open Sans", sans-serif';
    const bw = ctx.measureText(badgeLabel).width + 36;
    drawRoundedRect(ctx, width - padX - bw, y + 6, bw, 40, 20);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeLabel, width - padX - bw + 18, y + 26);
  }

  y += isStory ? 102 : 74;

  // Category Pill + optional "Data simulasi" badge
  ctx.font = '700 24px "Open Sans", sans-serif';
  const catW = Math.min(innerW, ctx.measureText(category).width + 44);
  drawRoundedRect(ctx, padX, y, catW, 46, 23);
  ctx.fillStyle = 'rgba(255, 200, 59, 0.22)';
  ctx.fill();
  ctx.fillStyle = '#FFC83B';
  ctx.textBaseline = 'middle';
  ctx.fillText(category, padX + 22, y + 23);

  if (isSimulated) {
    const simLabel = 'Data simulasi';
    ctx.font = '700 22px "Open Sans", sans-serif';
    const simW = ctx.measureText(simLabel).width + 36;
    drawRoundedRect(ctx, padX + catW + 14, y, simW, 46, 23);
    ctx.fillStyle = 'rgba(240, 90, 60, 0.90)';
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(simLabel, padX + catW + 32, y + 23);
  }

  y += isStory ? 78 : 60;

  // Topic Title
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${isStory ? 62 : 46}px Outfit, "Open Sans", sans-serif`;
  const titleLines = wrapCanvasText(ctx, title, innerW, 2);
  for (const line of titleLines) {
    ctx.fillText(line, padX, y);
    y += isStory ? 76 : 56;
  }

  y += isStory ? 22 : 12;

  // Poll Question
  ctx.fillStyle = '#E8E2F6';
  ctx.font = `600 ${isStory ? 38 : 29}px "Open Sans", sans-serif`;
  const qLines = wrapCanvasText(ctx, question, innerW, 3);
  for (const line of qLines) {
    ctx.fillText(line, padX, y);
    y += isStory ? 52 : 39;
  }

  y += isStory ? 44 : 26;

  // User choice pill if voted
  const picked = options.find((o) => o.id === selectedOptionId);
  if (picked) {
    const pickTxt = `Pilihanku: ${picked.label}`;
    ctx.font = '700 25px "Open Sans", sans-serif';
    const pw = Math.min(innerW, ctx.measureText(pickTxt).width + 52);
    drawRoundedRect(ctx, padX, y, pw, 52, 26);
    ctx.fillStyle = '#FFC83B';
    ctx.fill();
    ctx.fillStyle = '#1A1226';
    ctx.textBaseline = 'middle';
    ctx.fillText(pickTxt, padX + 26, y + 26);
    y += isStory ? 84 : 66;
  }

  // Option bars
  const barH = isStory ? 104 : 74;
  const barGap = isStory ? 20 : 14;
  const hasProvisionalCounts = !showPercentages && totalVotes > 0 && Boolean(optionCounts);
  for (const opt of options.slice(0, 4)) {
    const isSel = opt.id === selectedOptionId;
    const pct = showPercentages ? (optionPercentages[opt.id] ?? 0) : 0;
    const count = hasProvisionalCounts ? (optionCounts?.[opt.id] ?? 0) : 0;
    const fillPct = showPercentages
      ? pct
      : hasProvisionalCounts && totalVotes > 0
        ? Math.round((count / totalVotes) * 100)
        : 0;

    drawRoundedRect(ctx, padX, y, innerW, barH, 22);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fill();

    if (fillPct > 0) {
      ctx.save();
      drawRoundedRect(ctx, padX, y, innerW, barH, 22);
      ctx.clip();
      ctx.fillStyle = isSel ? 'rgba(255, 200, 59, 0.42)' : 'rgba(200, 182, 255, 0.28)';
      ctx.fillRect(padX, y, Math.max(24, Math.round((innerW * fillPct) / 100)), barH);
      ctx.restore();
    }

    if (isSel) {
      drawRoundedRect(ctx, padX, y, innerW, barH, 22);
      ctx.strokeStyle = '#FFC83B';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }

    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${isStory ? 31 : 24}px "Open Sans", sans-serif`;
    ctx.fillText(`${isSel ? '✓ ' : ''}${opt.label}`.slice(0, 36), padX + 28, y + barH / 2);

    if (showPercentages) {
      ctx.fillStyle = '#FFC83B';
      ctx.font = `700 ${isStory ? 34 : 26}px "Open Sans", sans-serif`;
      const pctStr = `${pct}%`;
      const pw = ctx.measureText(pctStr).width;
      ctx.fillText(pctStr, padX + innerW - 28 - pw, y + barH / 2);
    } else if (hasProvisionalCounts) {
      ctx.fillStyle = '#FFC83B';
      ctx.font = `700 ${isStory ? 28 : 22}px "Open Sans", sans-serif`;
      const cntStr = `${count.toLocaleString('id-ID')} peserta`;
      const cw = ctx.measureText(cntStr).width;
      ctx.fillText(cntStr, padX + innerW - 28 - cw, y + barH / 2);
    }

    y += barH + barGap;
  }

  // Votes meta
  y += 12;
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#D7CEE8';
  ctx.font = '600 24px "Open Sans", sans-serif';
  ctx.fillText(
    showPercentages
      ? `${totalVotes.toLocaleString('id-ID')} peserta sudah memilih · Kamu tim mana?`
      : hasProvisionalCounts
        ? `Hasil sementara · ${totalVotes.toLocaleString('id-ID')} peserta sudah memilih`
        : 'Ikut pilih sekarang di Kurioz!',
    padX,
    y
  );

  // Footer box with QR Code
  const footerH = isStory ? 186 : 144;
  const footerY = height - footerH - (isStory ? 64 : 44);
  drawRoundedRect(ctx, padX, footerY, innerW, footerH, 28);
  ctx.fillStyle = 'rgba(24, 16, 38, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(200, 182, 255, 0.30)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const qrSize = isStory ? 138 : 108;
  const qrX = padX + innerW - qrSize - 24;
  const qrY = footerY + (footerH - qrSize) / 2;
  drawRoundedRect(ctx, qrX - 6, qrY - 6, qrSize + 12, qrSize + 12, 12);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  if (qrImg) {
    ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
  }

  ctx.fillStyle = '#FFC83B';
  ctx.font = '700 22px "Open Sans", sans-serif';
  ctx.fillText('Pindai QR · Kurioz: opini ringan sehari-hari', padX + 28, footerY + 30);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${isStory ? 28 : 22}px Outfit, "Open Sans", sans-serif`;
  ctx.fillText('Beri pendapat tanpa perlu daftar', padX + 28, footerY + 70);

  ctx.fillStyle = '#C8B6FF';
  ctx.font = '500 19px monospace';
  ctx.fillText(shareUrl.replace(/^https?:\/\//, '').slice(0, 42), padX + 28, footerY + footerH - 42);
}
