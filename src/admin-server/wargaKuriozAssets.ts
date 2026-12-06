/**
 * Warga Kurioz V2 Character Asset Pipeline
 *
 * Produces 12 consistent flat-2D cartoon mascot characters as 768x768 transparent WebP
 * files (<120 KB each) stored in `public/warga-kurioz/{id}.webp`.
 *
 * - Default/initial generation uses a deterministic flat-2D vector engine matching a single
 *   unified vinyl-toy mascot design system (uniform thick black outlines, pure flat fills,
 *   expressive cartoon eyes, chunky sneakers, ground oval shadow, zero gradients/text).
 * - Admin "Generate ulang" can invoke Gemini (`gemini-3.1-flash-lite-image`) with the shared
 *   style guide and automatic chroma-green backdrop removal, or reset to vector.
 */
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { GoogleGenAI } from '@google/genai';
import {
  WARGA_CARD_BY_ID,
  WARGA_KURIOZ_CARDS,
  WARGA_KURIOZ_STYLE_GUIDE,
  type WargaCardId,
} from '../lib/wargaKuriozCatalog.ts';

export const WARGA_ASSETS_DIR = path.resolve(process.cwd(), 'public', 'warga-kurioz');
export const WARGA_ASSET_SIZE = 768;
export const WARGA_ASSET_MAX_BYTES = 120 * 1024;

export interface WargaAssetInfo {
  id: WargaCardId;
  assetUrl: string;
  exists: boolean;
  sizeBytes: number;
  width: number;
  height: number;
  updatedAt: string | null;
}

const S = 'stroke="#14111D" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"';

function wrapSvg(body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="768" viewBox="0 0 768 768">${body}</svg>`;
}

function groundShadow(cy = 678, rx = 148, ry = 22): string {
  return `<ellipse cx="384" cy="${cy}" rx="${rx}" ry="${ry}" fill="#14111D" opacity="0.24"/>`;
}

function sneakersLegs(opts: {
  leftX?: number;
  rightX?: number;
  topY?: number;
  bottomY?: number;
  shoeColor?: string;
} = {}): string {
  const lx = opts.leftX ?? 322;
  const rx = opts.rightX ?? 446;
  const ty = opts.topY ?? 556;
  const by = opts.bottomY ?? 636;
  const sc = opts.shoeColor ?? '#FFFFFF';
  return `
    <!-- Left leg & sneaker -->
    <path d="M ${lx} ${ty} L ${lx - 10} ${by}" fill="none" stroke="#14111D" stroke-width="20" stroke-linecap="round"/>
    <path d="M ${lx - 58} ${by + 28} Q ${lx - 56} ${by - 12} ${lx - 12} ${by - 10} L ${lx + 24} ${by - 4} Q ${lx + 34} ${by + 18} ${lx + 22} ${by + 30} Z" fill="${sc}" ${S}/>
    <rect x="${lx - 58}" y="${by + 18}" width="84" height="14" rx="7" fill="#14111D"/>
    <!-- Right leg & sneaker -->
    <path d="M ${rx} ${ty} L ${rx + 10} ${by}" fill="none" stroke="#14111D" stroke-width="20" stroke-linecap="round"/>
    <path d="M ${rx - 24} ${by - 4} L ${rx + 12} ${by - 10} Q ${rx + 56} ${by - 12} ${rx + 58} ${by + 28} L ${rx - 22} ${by + 30} Q ${rx - 34} ${by + 18} ${rx - 24} ${by - 4} Z" fill="${sc}" ${S}/>
    <rect x="${rx - 26}" y="${by + 18}" width="84" height="14" rx="7" fill="#14111D"/>
  `;
}

function cartoonArms(opts: {
  leftOrigin: [number, number];
  leftHand: [number, number];
  rightOrigin: [number, number];
  rightHand: [number, number];
  gloveColor?: string;
}): string {
  const gc = opts.gloveColor ?? '#FFFFFF';
  const [lox, loy] = opts.leftOrigin;
  const [lhx, lhy] = opts.leftHand;
  const [rox, roy] = opts.rightOrigin;
  const [rhx, rhy] = opts.rightHand;
  const lcx = (lox + lhx) / 2 - 22;
  const lcy = (loy + lhy) / 2 + 18;
  const rcx = (rox + rhx) / 2 + 22;
  const rcy = (roy + rhy) / 2 + 18;
  return `
    <path d="M ${lox} ${loy} Q ${lcx} ${lcy} ${lhx} ${lhy}" fill="none" stroke="#14111D" stroke-width="18" stroke-linecap="round"/>
    <circle cx="${lhx}" cy="${lhy}" r="22" fill="${gc}" ${S}/>
    <path d="M ${rox} ${roy} Q ${rcx} ${rcy} ${rhx} ${rhy}" fill="none" stroke="#14111D" stroke-width="18" stroke-linecap="round"/>
    <circle cx="${rhx}" cy="${rhy}" r="22" fill="${gc}" ${S}/>
  `;
}

function cartoonEyes(opts: {
  cx?: number;
  cy: number;
  gap?: number;
  r?: number;
  pupilOffsetX?: number;
  pupilOffsetY?: number;
  sleepy?: boolean;
  glasses?: boolean;
}): string {
  const cx = opts.cx ?? 384;
  const gap = opts.gap ?? 44;
  const r = opts.r ?? 28;
  const px = opts.pupilOffsetX ?? 4;
  const py = opts.pupilOffsetY ?? 2;
  const lx = cx - gap;
  const rx = cx + gap;
  const pr = Math.round(r * 0.44);

  let out = `
    <circle cx="${lx}" cy="${opts.cy}" r="${r}" fill="#FFFFFF" ${S}/>
    <circle cx="${lx + px}" cy="${opts.cy + py}" r="${pr}" fill="#14111D"/>
    <circle cx="${lx + px - 5}" cy="${opts.cy + py - 5}" r="4.5" fill="#FFFFFF"/>
    <circle cx="${rx}" cy="${opts.cy}" r="${r}" fill="#FFFFFF" ${S}/>
    <circle cx="${rx + px}" cy="${opts.cy + py}" r="${pr}" fill="#14111D"/>
    <circle cx="${rx + px - 5}" cy="${opts.cy + py - 5}" r="4.5" fill="#FFFFFF"/>
  `;

  if (opts.sleepy) {
    out += `
      <path d="M ${lx - r - 2} ${opts.cy - 4} A ${r} ${r} 0 0 1 ${lx + r + 2} ${opts.cy - 4} Z" fill="#C9D3E6" ${S}/>
      <path d="M ${rx - r - 2} ${opts.cy - 4} A ${r} ${r} 0 0 1 ${rx + r + 2} ${opts.cy - 4} Z" fill="#C9D3E6" ${S}/>
    `;
  }

  if (opts.glasses) {
    const gr = r + 10;
    out += `
      <circle cx="${lx}" cy="${opts.cy}" r="${gr}" fill="none" stroke="#14111D" stroke-width="10"/>
      <circle cx="${rx}" cy="${opts.cy}" r="${gr}" fill="none" stroke="#14111D" stroke-width="10"/>
      <line x1="${lx + gr}" y1="${opts.cy}" x2="${rx - gr}" y2="${opts.cy}" stroke="#14111D" stroke-width="10"/>
    `;
  }

  return out;
}

function renderWargaSvg(id: WargaCardId): string {
  switch (id) {
    case 'makanan': {
      // Si Martabak: chunky folded martabak manis slice with melting chocolate & cheese
      return wrapSvg(`
        ${groundShadow(676, 154, 22)}
        ${sneakersLegs({ leftX: 320, rightX: 448, topY: 540, bottomY: 632, shoeColor: '#FF5C35' })}
        ${cartoonArms({ leftOrigin: [224, 412], leftHand: [148, 344], rightOrigin: [544, 412], rightHand: [620, 344], gloveColor: '#FFF3C4' })}
        <!-- Golden folded martabak body -->
        <path d="M 192 318 Q 204 202 384 198 Q 564 202 576 318 L 560 518 Q 552 562 496 566 L 272 566 Q 216 562 208 518 Z" fill="#F29F3D" ${S}/>
        <!-- Inner sponge crumb band -->
        <rect x="218" y="348" width="332" height="196" rx="34" fill="#FFE082" ${S}/>
        <!-- Melting chocolate & cheddar drips over top -->
        <path d="M 194 316 Q 214 204 384 198 Q 554 204 574 316 Q 554 344 532 324 Q 512 368 486 332 Q 464 386 436 334 Q 406 376 376 328 Q 346 392 316 334 Q 284 374 256 328 Q 228 360 194 316 Z" fill="#5A2A1A" ${S}/>
        <!-- Cheese sprinkles -->
        <rect x="260" y="250" width="32" height="12" rx="6" transform="rotate(-16 260 250)" fill="#FFD23F" stroke="#14111D" stroke-width="5"/>
        <rect x="366" y="232" width="34" height="12" rx="6" transform="rotate(14 366 232)" fill="#FFD23F" stroke="#14111D" stroke-width="5"/>
        <rect x="466" y="256" width="32" height="12" rx="6" transform="rotate(-12 466 256)" fill="#FFD23F" stroke="#14111D" stroke-width="5"/>
        <rect x="312" y="286" width="28" height="11" rx="5" transform="rotate(8 312 286)" fill="#FF7A59" stroke="#14111D" stroke-width="5"/>
        <rect x="424" y="282" width="28" height="11" rx="5" transform="rotate(-18 424 282)" fill="#FF7A59" stroke="#14111D" stroke-width="5"/>
        <!-- Face -->
        ${cartoonEyes({ cy: 432, gap: 48, r: 28, pupilOffsetX: 3, pupilOffsetY: 2 })}
        <path d="M 348 484 Q 384 522 420 484 Z" fill="#FF4D4D" ${S}/>
      `);
    }

    case 'kerja': {
      // Si Laptop Lembur: sleepy laptop holding warm coffee cup
      return wrapSvg(`
        ${groundShadow(676, 158, 22)}
        ${sneakersLegs({ leftX: 320, rightX: 448, topY: 544, bottomY: 632, shoeColor: '#FFD23F' })}
        <!-- Left arm resting -->
        <path d="M 222 440 Q 156 446 154 388" fill="none" stroke="#14111D" stroke-width="18" stroke-linecap="round"/>
        <circle cx="154" cy="388" r="22" fill="#FFFFFF" ${S}/>
        <!-- Right arm holding coffee mug -->
        <path d="M 546 440 Q 594 440 606 392" fill="none" stroke="#14111D" stroke-width="18" stroke-linecap="round"/>
        <!-- Coffee mug -->
        <path d="M 588 308 Q 598 286 588 268" fill="none" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round"/>
        <path d="M 616 302 Q 626 280 616 262" fill="none" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round"/>
        <path d="M 636 346 Q 666 346 666 374 Q 666 402 636 402" fill="none" stroke="#14111D" stroke-width="11"/>
        <rect x="566" y="326" width="72" height="92" rx="14" fill="#FF6B4A" ${S}/>
        <rect x="576" y="352" width="52" height="24" rx="6" fill="#FFE6A7"/>
        <circle cx="596" cy="392" r="20" fill="#FFFFFF" ${S}/>
        <!-- Laptop lid / screen -->
        <rect x="218" y="208" width="332" height="248" rx="26" fill="#DCE4F2" ${S}/>
        <rect x="244" y="234" width="280" height="196" rx="14" fill="#2A344A" ${S}/>
        <!-- Laptop keyboard base -->
        <path d="M 186 456 L 582 456 L 606 544 Q 608 558 588 558 L 180 558 Q 160 558 162 544 Z" fill="#B8C4DA" ${S}/>
        <rect x="234" y="480" width="300" height="28" rx="8" fill="#6F7D99" ${S}/>
        <rect x="336" y="520" width="96" height="20" rx="6" fill="#8B99B5"/>
        <!-- Sleepy face on screen -->
        ${cartoonEyes({ cy: 318, gap: 48, r: 28, sleepy: true, pupilOffsetX: 2, pupilOffsetY: 6 })}
        <path d="M 358 386 Q 384 374 410 386" fill="none" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round"/>
      `);
    }

    case 'uang': {
      // Si Celengan: traditional terracotta rooster piggy bank with gold coin
      return wrapSvg(`
        ${groundShadow(676, 156, 22)}
        ${sneakersLegs({ leftX: 322, rightX: 446, topY: 546, bottomY: 634, shoeColor: '#FF5C35' })}
        ${cartoonArms({ leftOrigin: [224, 434], leftHand: [148, 378], rightOrigin: [544, 434], rightHand: [620, 378], gloveColor: '#FFE8B6' })}
        <!-- Gold coin peeking from top slot -->
        <circle cx="384" cy="186" r="44" fill="#FFD23F" ${S}/>
        <circle cx="384" cy="186" r="24" fill="none" stroke="#14111D" stroke-width="7"/>
        <!-- Red rooster comb -->
        <path d="M 304 238 Q 290 184 334 198 Q 354 168 386 198 Q 418 176 434 218 L 420 250 Z" fill="#FF4D4D" ${S}/>
        <!-- Plump terracotta body -->
        <ellipse cx="384" cy="402" rx="176" ry="164" fill="#E98245" ${S}/>
        <!-- Traditional painted belly patch -->
        <ellipse cx="384" cy="458" rx="112" ry="76" fill="#FFF2D6" ${S}/>
        <!-- Coin slot -->
        <rect x="342" y="246" width="84" height="16" rx="8" fill="#14111D"/>
        <!-- Cute side wing patches -->
        <path d="M 224 384 Q 252 356 270 398 Q 252 440 220 426 Z" fill="#FFD23F" ${S}/>
        <path d="M 544 384 Q 516 356 498 398 Q 516 440 548 426 Z" fill="#FFD23F" ${S}/>
        <!-- Rooster face -->
        ${cartoonEyes({ cy: 364, gap: 46, r: 28, pupilOffsetX: 3, pupilOffsetY: 2 })}
        <!-- Orange beak -->
        <polygon points="384,398 358,426 384,444 410,426" fill="#FFD23F" ${S}/>
        <!-- Red wattle -->
        <circle cx="384" cy="456" r="16" fill="#FF4D4D" ${S}/>
      `);
    }

    case 'belanja': {
      // Si Kantong: overflowing shopping bag with wide grin
      return wrapSvg(`
        ${groundShadow(676, 152, 22)}
        ${sneakersLegs({ leftX: 322, rightX: 446, topY: 548, bottomY: 634, shoeColor: '#FFD23F' })}
        ${cartoonArms({ leftOrigin: [228, 424], leftHand: [148, 344], rightOrigin: [540, 424], rightHand: [622, 344], gloveColor: '#FFFFFF' })}
        <!-- Goodies peeking out the top -->
        <rect x="242" y="196" width="96" height="106" rx="14" transform="rotate(-12 242 196)" fill="#3FD0A8" ${S}/>
        <rect x="412" y="184" width="106" height="114" rx="14" transform="rotate(10 412 184)" fill="#FFD23F" ${S}/>
        <circle cx="364" cy="214" r="46" fill="#FF5CA8" ${S}/>
        <!-- Bag rope handle -->
        <path d="M 314 274 Q 314 166 384 166 Q 454 166 454 274" fill="none" stroke="#14111D" stroke-width="18" stroke-linecap="round"/>
        <!-- Main shopping bag body -->
        <path d="M 222 266 L 546 266 L 566 544 Q 568 564 544 564 L 224 564 Q 200 564 202 544 Z" fill="#FF6B4A" ${S}/>
        <!-- Folded top cuff -->
        <rect x="218" y="266" width="332" height="44" rx="8" fill="#FF9276" ${S}/>
        <!-- Handle grommets -->
        <circle cx="314" cy="292" r="10" fill="#14111D"/>
        <circle cx="454" cy="292" r="10" fill="#14111D"/>
        <!-- Big joyful face -->
        ${cartoonEyes({ cy: 404, gap: 48, r: 29, pupilOffsetX: 3, pupilOffsetY: 2 })}
        <path d="M 332 456 Q 384 522 436 456 Z" fill="#FFFFFF" ${S}/>
      `);
    }

    case 'keuangan': {
      // Si Kalkulator: upright calculator wearing round glasses
      return wrapSvg(`
        ${groundShadow(676, 146, 22)}
        ${sneakersLegs({ leftX: 324, rightX: 444, topY: 552, bottomY: 634, shoeColor: '#1FA2FF' })}
        ${cartoonArms({ leftOrigin: [242, 412], leftHand: [164, 354], rightOrigin: [526, 412], rightHand: [604, 344], gloveColor: '#FFFFFF' })}
        <!-- Calculator body -->
        <rect x="234" y="182" width="300" height="384" rx="38" fill="#3B4F6B" ${S}/>
        <!-- Mint LCD screen -->
        <rect x="268" y="218" width="232" height="92" rx="16" fill="#8BF0C6" ${S}/>
        <!-- Colorful calculator keypad -->
        <rect x="272" y="428" width="44" height="40" rx="10" fill="#FFFFFF" ${S}/>
        <rect x="334" y="428" width="44" height="40" rx="10" fill="#FFFFFF" ${S}/>
        <rect x="396" y="428" width="44" height="40" rx="10" fill="#FFFFFF" ${S}/>
        <rect x="456" y="428" width="44" height="96" rx="10" fill="#FF6B4A" ${S}/>
        <rect x="272" y="484" width="44" height="40" rx="10" fill="#FFFFFF" ${S}/>
        <rect x="334" y="484" width="44" height="40" rx="10" fill="#FFFFFF" ${S}/>
        <rect x="396" y="484" width="44" height="40" rx="10" fill="#FFD23F" ${S}/>
        <!-- Smart eyes with glasses over upper screen/body -->
        ${cartoonEyes({ cy: 264, gap: 46, r: 24, glasses: true, pupilOffsetX: 3, pupilOffsetY: 1 })}
        <!-- Confident smile -->
        <path d="M 350 364 Q 384 396 418 364" fill="none" stroke="#FFFFFF" stroke-width="11" stroke-linecap="round"/>
      `);
    }

    case 'mobilitas': {
      // Si Helm: motorcycle helmet with legs and flipped-up open visor
      return wrapSvg(`
        ${groundShadow(676, 152, 22)}
        ${sneakersLegs({ leftX: 320, rightX: 448, topY: 540, bottomY: 632, shoeColor: '#FFD23F' })}
        ${cartoonArms({ leftOrigin: [218, 434], leftHand: [148, 376], rightOrigin: [550, 434], rightHand: [622, 360], gloveColor: '#FFFFFF' })}
        <!-- Helmet shell -->
        <path d="M 196 412 C 196 244 276 186 384 186 C 492 186 572 244 572 412 C 572 514 508 558 384 558 C 260 558 196 514 196 412 Z" fill="#FF6B35" ${S}/>
        <!-- White center racing stripe -->
        <path d="M 356 188 L 412 188 L 412 292 L 356 292 Z" fill="#FFFFFF" stroke="#14111D" stroke-width="9"/>
        <!-- Face opening inside helmet -->
        <rect x="242" y="316" width="284" height="168" rx="56" fill="#231F31" ${S}/>
        <!-- Flipped-up translucent sky-blue visor perched on forehead -->
        <path d="M 224 272 Q 384 202 544 272 L 534 328 Q 384 274 234 328 Z" fill="#7CE0FF" ${S}/>
        <!-- Side visor bolts -->
        <circle cx="222" cy="364" r="18" fill="#FFD23F" ${S}/>
        <circle cx="546" cy="364" r="18" fill="#FFD23F" ${S}/>
        <!-- Expressive eyes peeking out -->
        ${cartoonEyes({ cy: 392, gap: 46, r: 28, pupilOffsetX: 4, pupilOffsetY: 1 })}
        <path d="M 354 446 Q 384 472 414 446" fill="none" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round"/>
      `);
    }

    case 'hiburan': {
      // Si Popcorn: red-and-white popcorn bucket holding a cinema ticket
      return wrapSvg(`
        ${groundShadow(676, 152, 22)}
        ${sneakersLegs({ leftX: 322, rightX: 446, topY: 548, bottomY: 634, shoeColor: '#FF4D4D' })}
        <!-- Left arm -->
        <path d="M 232 436 Q 168 430 156 368" fill="none" stroke="#14111D" stroke-width="18" stroke-linecap="round"/>
        <circle cx="156" cy="368" r="22" fill="#FFFFFF" ${S}/>
        <!-- Right arm holding cinema ticket -->
        <path d="M 536 436 Q 594 424 608 368" fill="none" stroke="#14111D" stroke-width="18" stroke-linecap="round"/>
        <g transform="rotate(14 622 330)">
          <rect x="574" y="294" width="96" height="58" rx="10" fill="#1FA2FF" ${S}/>
          <line x1="604" y1="294" x2="604" y2="352" stroke="#14111D" stroke-width="7" stroke-dasharray="9 8"/>
          <circle cx="638" cy="323" r="10" fill="#FFD23F"/>
        </g>
        <circle cx="604" cy="366" r="21" fill="#FFFFFF" ${S}/>
        <!-- Fluffy popcorn puffs overflowing on top -->
        <circle cx="268" cy="272" r="44" fill="#FFF4CC" ${S}/>
        <circle cx="328" cy="232" r="50" fill="#FFE699" ${S}/>
        <circle cx="398" cy="222" r="52" fill="#FFF4CC" ${S}/>
        <circle cx="468" cy="242" r="48" fill="#FFE699" ${S}/>
        <circle cx="508" cy="284" r="40" fill="#FFF4CC" ${S}/>
        <circle cx="364" cy="276" r="46" fill="#FFF4CC" ${S}/>
        <circle cx="436" cy="282" r="44" fill="#FFE699" ${S}/>
        <!-- Striped bucket -->
        <path d="M 228 294 L 540 294 L 510 556 Q 508 566 492 566 L 276 566 Q 260 566 258 556 Z" fill="#FFFFFF" ${S}/>
        <!-- Red vertical stripes -->
        <polygon points="246,298 296,298 308,562 268,562" fill="#FF4D4D" stroke="#14111D" stroke-width="8"/>
        <polygon points="358,298 410,298 410,562 358,562" fill="#FF4D4D" stroke="#14111D" stroke-width="8"/>
        <polygon points="472,298 522,298 500,562 460,562" fill="#FF4D4D" stroke="#14111D" stroke-width="8"/>
        <!-- Bucket rim -->
        <rect x="218" y="284" width="332" height="28" rx="12" fill="#FF4D4D" ${S}/>
        <!-- Face -->
        ${cartoonEyes({ cy: 408, gap: 46, r: 28, pupilOffsetX: 3, pupilOffsetY: 2 })}
        <path d="M 348 466 Q 384 504 420 466 Z" fill="#14111D" ${S}/>
      `);
    }

    case 'keluarga': {
      // Si Rantang: 3-tier Indonesian tiffin box with arched top handle
      return wrapSvg(`
        ${groundShadow(676, 150, 22)}
        ${sneakersLegs({ leftX: 322, rightX: 446, topY: 552, bottomY: 634, shoeColor: '#FF6B4A' })}
        ${cartoonArms({ leftOrigin: [242, 412], leftHand: [160, 366], rightOrigin: [526, 412], rightHand: [608, 366], gloveColor: '#FFFFFF' })}
        <!-- Arched metal carrier handle -->
        <path d="M 244 268 L 244 522" fill="none" stroke="#14111D" stroke-width="18" stroke-linecap="round"/>
        <path d="M 524 268 L 524 522" fill="none" stroke="#14111D" stroke-width="18" stroke-linecap="round"/>
        <path d="M 294 248 Q 294 176 384 176 Q 474 176 474 248" fill="none" stroke="#14111D" stroke-width="18" stroke-linecap="round"/>
        <!-- Tier 3 (bottom - mint) -->
        <rect x="256" y="454" width="256" height="104" rx="22" fill="#3FD0A8" ${S}/>
        <!-- Tier 2 (middle - butter yellow) -->
        <rect x="256" y="352" width="256" height="106" rx="22" fill="#FFD23F" ${S}/>
        <!-- Tier 1 (top - coral) -->
        <rect x="256" y="250" width="256" height="106" rx="22" fill="#FF6B4A" ${S}/>
        <!-- Dome lid on top -->
        <path d="M 270 254 Q 384 214 498 254 Z" fill="#FFFFFF" ${S}/>
        <!-- Warm cozy face on middle tier -->
        ${cartoonEyes({ cy: 396, gap: 46, r: 27, pupilOffsetX: 3, pupilOffsetY: 2 })}
        <path d="M 356 442 Q 384 468 412 442" fill="none" ${S}/>
      `);
    }

    case 'teknologi': {
      // Si Charger: cheerful power adapter with curving USB cable tail
      return wrapSvg(`
        ${groundShadow(676, 152, 22)}
        <!-- Curving USB cable tail behind body -->
        <path d="M 514 484 C 606 492 642 426 614 364 C 594 322 634 274 662 292" fill="none" stroke="#14111D" stroke-width="18" stroke-linecap="round"/>
        <rect x="646" y="268" width="38" height="30" rx="8" transform="rotate(24 646 268)" fill="#1FA2FF" ${S}/>
        ${sneakersLegs({ leftX: 322, rightX: 446, topY: 544, bottomY: 632, shoeColor: '#1FA2FF' })}
        ${cartoonArms({ leftOrigin: [232, 418], leftHand: [152, 356], rightOrigin: [536, 418], rightHand: [604, 376], gloveColor: '#FFD23F' })}
        <!-- Two metallic plug prongs on top -->
        <rect x="310" y="182" width="32" height="86" rx="14" fill="#D5DCE6" ${S}/>
        <rect x="426" y="182" width="32" height="86" rx="14" fill="#D5DCE6" ${S}/>
        <!-- Rounded square adapter brick -->
        <rect x="228" y="256" width="312" height="298" rx="64" fill="#FFFFFF" ${S}/>
        <!-- Yellow lightning emblem on forehead -->
        <polygon points="396,282 356,334 386,334 372,374 416,320 386,320" fill="#FFD23F" stroke="#14111D" stroke-width="7" stroke-linejoin="round"/>
        <!-- Face -->
        ${cartoonEyes({ cy: 416, gap: 48, r: 28, pupilOffsetX: 3, pupilOffsetY: 1 })}
        <path d="M 352 470 Q 384 504 416 470" fill="none" ${S}/>
      `);
    }

    case 'brand': {
      // Si Label Diskon: bold yellow retail price tag with waving loop string
      return wrapSvg(`
        ${groundShadow(676, 152, 22)}
        ${sneakersLegs({ leftX: 324, rightX: 444, topY: 548, bottomY: 634, shoeColor: '#FFFFFF' })}
        ${cartoonArms({ leftOrigin: [244, 424], leftHand: [162, 350], rightOrigin: [524, 424], rightHand: [614, 336], gloveColor: '#FFFFFF' })}
        <!-- Playful waving tag string -->
        <path d="M 384 226 C 384 156 468 142 496 188 C 520 226 456 254 438 220" fill="none" stroke="#14111D" stroke-width="14" stroke-linecap="round"/>
        <!-- Classic beveled price tag body -->
        <path d="M 314 198 L 454 198 L 534 278 L 534 534 Q 534 562 504 562 L 264 562 Q 234 562 234 534 L 234 278 Z" fill="#FFD23F" ${S}/>
        <!-- Punch hole grommet -->
        <circle cx="384" cy="244" r="22" fill="#FF4D4D" ${S}/>
        <!-- Big % badge accents (geometric circles & bar, zero text glyphs) -->
        <circle cx="332" cy="488" r="16" fill="#FF4D4D" ${S}/>
        <circle cx="436" cy="512" r="16" fill="#FF4D4D" ${S}/>
        <line x1="354" y1="526" x2="414" y2="474" stroke="#14111D" stroke-width="12" stroke-linecap="round"/>
        <!-- Face -->
        ${cartoonEyes({ cy: 368, gap: 48, r: 29, pupilOffsetX: 4, pupilOffsetY: 2 })}
        <path d="M 346 424 Q 384 462 422 424 Z" fill="#FFFFFF" ${S}/>
      `);
    }

    case 'valo': {
      // Valo: flat 2D version of the lavender Kurioz owl mascot
      return wrapSvg(`
        ${groundShadow(676, 152, 22)}
        ${sneakersLegs({ leftX: 326, rightX: 442, topY: 544, bottomY: 632, shoeColor: '#FFC83B' })}
        <!-- Waving wings -->
        <path d="M 226 396 Q 134 374 148 310 Q 178 292 234 342 Z" fill="#7D56F0" ${S}/>
        <path d="M 542 396 Q 634 374 620 310 Q 590 292 534 342 Z" fill="#7D56F0" ${S}/>
        <!-- Dark plum owl ear tufts -->
        <polygon points="244,284 226,184 316,232" fill="#4C2E96" ${S}/>
        <polygon points="524,284 542,184 452,232" fill="#4C2E96" ${S}/>
        <!-- Round lavender owl body -->
        <ellipse cx="384" cy="396" rx="168" ry="170" fill="#8B6CFF" ${S}/>
        <!-- Soft lilac belly with scalloped feathers -->
        <ellipse cx="384" cy="466" rx="108" ry="86" fill="#ECE4FF" ${S}/>
        <path d="M 326 456 Q 344 474 362 456 M 366 456 Q 384 474 402 456 M 406 456 Q 424 474 442 456" fill="none" stroke="#8B6CFF" stroke-width="9" stroke-linecap="round"/>
        <!-- Big expressive owl eyes -->
        <circle cx="326" cy="348" r="46" fill="#FFFFFF" ${S}/>
        <circle cx="332" cy="350" r="20" fill="#14111D"/>
        <circle cx="324" cy="340" r="7" fill="#FFFFFF"/>
        <circle cx="442" cy="348" r="46" fill="#FFFFFF" ${S}/>
        <circle cx="448" cy="350" r="20" fill="#14111D"/>
        <circle cx="440" cy="340" r="7" fill="#FFFFFF"/>
        <!-- Signature bright yellow eyebrow accent on Valo -->
        <path d="M 284 294 Q 326 270 364 296" fill="none" stroke="#FFC83B" stroke-width="18" stroke-linecap="round"/>
        <path d="M 284 294 Q 326 270 364 296" fill="none" stroke="#14111D" stroke-width="6" stroke-linecap="round"/>
        <!-- Orange diamond beak -->
        <polygon points="384,366 360,394 384,418 408,394" fill="#FF9233" ${S}/>
      `);
    }

    case 'si-peta': {
      // Si Peta: accordion-folded explorer map with location pin & marching legs
      return wrapSvg(`
        ${groundShadow(676, 158, 22)}
        ${sneakersLegs({ leftX: 320, rightX: 448, topY: 544, bottomY: 632, shoeColor: '#FF4D4D' })}
        ${cartoonArms({ leftOrigin: [222, 424], leftHand: [148, 360], rightOrigin: [546, 424], rightHand: [620, 356], gloveColor: '#FFFFFF' })}
        <!-- Bright red location pin sticking out top fold -->
        <path d="M 384 252 C 344 218 338 176 384 176 C 430 176 424 218 384 252 Z" fill="#FF4D4D" ${S}/>
        <circle cx="384" cy="204" r="14" fill="#FFFFFF" stroke="#14111D" stroke-width="7"/>
        <!-- 3-panel accordion folded map -->
        <polygon points="214,274 328,246 328,530 214,558" fill="#FFF7DF" ${S}/>
        <polygon points="328,246 440,274 440,558 328,530" fill="#F2E4BE" ${S}/>
        <polygon points="440,274 554,246 554,530 440,558" fill="#FFF7DF" ${S}/>
        <!-- Flat map terrain shapes: green park + blue river + red dashed trail -->
        <polygon points="224,294 316,274 316,356 224,376" fill="#59D185"/>
        <polygon points="452,448 544,428 544,518 452,538" fill="#59D185"/>
        <path d="M 222 478 Q 290 454 328 468 Q 384 494 440 474 Q 496 456 546 364" fill="none" stroke="#1FA2FF" stroke-width="22" stroke-linecap="round"/>
        <path d="M 254 334 Q 332 308 384 318 Q 456 330 514 294" fill="none" stroke="#FF4D4D" stroke-width="9" stroke-dasharray="14 14" stroke-linecap="round"/>
        <!-- Re-stroke fold edges cleanly so folds stay crisp above map art -->
        <polygon points="214,274 328,246 328,530 214,558" fill="none" ${S}/>
        <polygon points="328,246 440,274 440,558 328,530" fill="none" ${S}/>
        <polygon points="440,274 554,246 554,530 440,558" fill="none" ${S}/>
        <!-- Face centered over map -->
        ${cartoonEyes({ cx: 384, cy: 388, gap: 46, r: 28, pupilOffsetX: 4, pupilOffsetY: 0 })}
        <path d="M 350 442 Q 384 476 418 442" fill="none" ${S}/>
      `);
    }
  }
}

async function encodeTransparentWebpUnderBudget(
  inputPngOrSharp: ReturnType<typeof sharp>
): Promise<Buffer> {
  const qualities = [88, 82, 76, 68, 60];
  let best: Buffer | null = null;
  for (const quality of qualities) {
    const buf = await inputPngOrSharp
      .clone()
      .resize(WARGA_ASSET_SIZE, WARGA_ASSET_SIZE, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .webp({ quality, alphaQuality: 90, effort: 5 })
      .toBuffer();
    best = buf;
    if (buf.length <= WARGA_ASSET_MAX_BYTES) {
      return buf;
    }
  }
  return best!;
}

/**
 * Flood-fill edge background removal for AI-generated character images
 * (removes solid chroma-green or white backdrop connected to image edges cleanly).
 */
async function removeBackdropToTransparentPng(imageBuffer: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(imageBuffer)
    .ensureAlpha()
    .resize(WARGA_ASSET_SIZE, WARGA_ASSET_SIZE, { fit: 'contain', background: { r: 0, g: 255, b: 0, alpha: 1 } })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const rgba = Buffer.from(data);

  // Sample corner color as background reference
  const bgR = rgba[0];
  const bgG = rgba[1];
  const bgB = rgba[2];
  const isGreenScreen = bgG > 170 && bgG - bgR > 60 && bgG - bgB > 60;

  const isBgPixel = (idx: number): boolean => {
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    if (isGreenScreen) {
      return g > 140 && g - r > 45 && g - b > 45;
    }
    const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
    return dist < 72;
  };

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const enqueue = (x: number, y: number) => {
    const pos = y * w + x;
    if (visited[pos]) return;
    if (!isBgPixel(pos * 4)) return;
    visited[pos] = 1;
    queue[tail++] = pos;
  };

  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }

  while (head < tail) {
    const pos = queue[head++];
    const x = pos % w;
    const y = (pos - x) / w;
    rgba[pos * 4 + 3] = 0;
    if (x > 0) enqueue(x - 1, y);
    if (x + 1 < w) enqueue(x + 1, y);
    if (y > 0) enqueue(x, y - 1);
    if (y + 1 < h) enqueue(x, y + 1);
  }

  // De-spill faint green halo along edges
  if (isGreenScreen) {
    for (let i = 0; i < w * h; i++) {
      const idx = i * 4;
      if (rgba[idx + 3] === 0) continue;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      if (g > 130 && g - r > 40 && g - b > 40) {
        rgba[idx + 1] = Math.max(r, b);
      }
    }
  }

  return sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}

export function getWargaAssetFilePath(id: WargaCardId): string {
  return path.join(WARGA_ASSETS_DIR, `${id}.webp`);
}

export function getWargaAssetInfo(id: WargaCardId): WargaAssetInfo {
  const def = WARGA_CARD_BY_ID[id];
  const assetUrl = def?.assetUrl ?? `/warga-kurioz/${id}.webp`;
  const filePath = getWargaAssetFilePath(id);
  if (!fs.existsSync(filePath)) {
    return {
      id,
      assetUrl,
      exists: false,
      sizeBytes: 0,
      width: WARGA_ASSET_SIZE,
      height: WARGA_ASSET_SIZE,
      updatedAt: null,
    };
  }
  const stat = fs.statSync(filePath);
  return {
    id,
    assetUrl,
    exists: true,
    sizeBytes: stat.size,
    width: WARGA_ASSET_SIZE,
    height: WARGA_ASSET_SIZE,
    updatedAt: stat.mtime.toISOString(),
  };
}

export async function generateWargaVectorAsset(id: WargaCardId): Promise<WargaAssetInfo> {
  fs.mkdirSync(WARGA_ASSETS_DIR, { recursive: true });
  const svg = renderWargaSvg(id);
  const webpBuf = await encodeTransparentWebpUnderBudget(sharp(Buffer.from(svg)));
  fs.writeFileSync(getWargaAssetFilePath(id), webpBuf);
  return getWargaAssetInfo(id);
}

export async function generateWargaAiAsset(id: WargaCardId): Promise<WargaAssetInfo> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const def = WARGA_CARD_BY_ID[id];
  if (!apiKey || !def) {
    return generateWargaVectorAsset(id);
  }
  const ai = new GoogleGenAI({ apiKey });
  const prompt = `${WARGA_KURIOZ_STYLE_GUIDE} Subject: ${def.aiSubjectPrompt}.`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite-image',
      contents: prompt,
      config: {
        responseModalities: ['IMAGE'],
      },
    });

    const parts = response.candidates?.[0]?.content?.parts ?? [];
    const imgPart = parts.find(
      (p) => p.inlineData?.data && (p.inlineData.mimeType || '').startsWith('image/')
    );
    if (!imgPart?.inlineData?.data) {
      return generateWargaVectorAsset(id);
    }

    const rawBuf = Buffer.from(imgPart.inlineData.data, 'base64');
    const cleanPng = await removeBackdropToTransparentPng(rawBuf);
    const webpBuf = await encodeTransparentWebpUnderBudget(sharp(cleanPng));
    fs.mkdirSync(WARGA_ASSETS_DIR, { recursive: true });
    fs.writeFileSync(getWargaAssetFilePath(id), webpBuf);
    return getWargaAssetInfo(id);
  } catch (err) {
    console.warn(`[WargaKurioz] AI regeneration fallback to vector for ${id}:`, err);
    return generateWargaVectorAsset(id);
  }
}

export async function ensureAllWargaAssetsGenerated(force = false): Promise<WargaAssetInfo[]> {
  fs.mkdirSync(WARGA_ASSETS_DIR, { recursive: true });
  const results: WargaAssetInfo[] = [];
  for (const card of WARGA_KURIOZ_CARDS) {
    const info = getWargaAssetInfo(card.id);
    if (!force && info.exists && info.sizeBytes > 0 && info.sizeBytes <= WARGA_ASSET_MAX_BYTES) {
      results.push(info);
    } else {
      const created = await generateWargaVectorAsset(card.id);
      results.push(created);
    }
  }
  return results;
}
