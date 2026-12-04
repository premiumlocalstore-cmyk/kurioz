import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Check,
  Copy,
  Download,
  MessageCircle,
  Share2,
  Smartphone,
  Square,
  X,
} from 'lucide-react';
import type { PublicDebateFeedCard } from './DebatePollCard';
import { PrimaryPillButton } from './design/UiPrimitives';
import { renderDebatePollShareCardCanvas, type ShareAspect } from '../../lib/shareCardCanvas';
import { MOTION_DURATION, MOTION_EASE, SPRING_SOFT } from '../../lib/motionTokens';

interface DebateShareBottomSheetProps {
  card: PublicDebateFeedCard | null;
  shareCode?: string;
  isSimulated?: boolean;
  onClose: () => void;
  onShared: (card: PublicDebateFeedCard, aspect: ShareAspect) => void;
}

export function DebateShareBottomSheet({
  card,
  shareCode,
  isSimulated = false,
  onClose,
  onShared,
}: DebateShareBottomSheetProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [aspect, setAspect] = useState<ShareAspect>('9:16');
  const [previewUrl, setPreviewUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [sheetDragY, setSheetDragY] = useState(0);
  const [isDraggingSheet, setIsDraggingSheet] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ pointerId: number; startY: number } | null>(null);

  // Escape key close + body scroll lock while open
  useEffect(() => {
    if (!card) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [card, onClose]);

  const shareUrl = useMemo(() => {
    if (!card || typeof window === 'undefined') return 'https://kurioz.id';
    const base = `${window.location.origin}/poll/${encodeURIComponent(card.slug)}`;
    const cleanCode = typeof shareCode === 'string' ? shareCode.trim() : '';
    if (cleanCode && /^sc_[a-zA-Z0-9_-]{8,32}$/.test(cleanCode)) {
      const qs = new URLSearchParams({ ref_poll: cleanCode, poll_id: card.id });
      return `${base}?${qs.toString()}`;
    }
    return base;
  }, [card, shareCode]);

  useEffect(() => {
    if (!card || !canvasRef.current) return;
    let cancelled = false;
    void renderDebatePollShareCardCanvas(canvasRef.current, {
      title: card.title,
      category: card.category,
      question: card.question,
      coverImageUrl: card.coverImageUrl,
      coverIsAiGenerated: card.coverIsAiGenerated,
      options: card.options,
      optionPercentages: card.voteSummary.optionPercentages,
      optionCounts: card.voteSummary.optionCounts,
      totalVotes: card.voteSummary.totalVotes,
      showPercentages: card.voteSummary.showPercentages,
      selectedOptionId: card.voteSummary.userChoice,
      isSimulated,
      aspect,
      shareUrl,
    }).then(() => {
      if (cancelled || !canvasRef.current) return;
      try {
        setPreviewUrl(canvasRef.current.toDataURL('image/png'));
      } catch {
        setPreviewUrl('');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [card, aspect, isSimulated, shareUrl]);

  const handleDragPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = { pointerId: e.pointerId, startY: e.clientY };
    setIsDraggingSheet(true);
  };

  const handleDragPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStartRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    setSheetDragY(Math.max(0, e.clientY - st.startY));
  };

  const handleDragPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStartRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    dragStartRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const h = sheetRef.current?.clientHeight || 500;
    const shouldClose = sheetDragY > h * 0.3;
    setIsDraggingSheet(false);
    setSheetDragY(0);
    if (shouldClose) onClose();
  };

  const handleDownload = useCallback(() => {
    if (!card || !previewUrl) return;
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = `kurioz-poll-${card.slug}-${aspect === '9:16' ? 'story' : 'square'}.png`;
    a.click();
    onShared(card, aspect);
  }, [aspect, card, onShared, previewUrl]);

  const handleWhatsAppShare = useCallback(() => {
    if (!card) return;
    const picked = card.options.find((o) => o.id === card.voteSummary.userChoice);
    const headline =
      card.question && card.question.trim().toLowerCase() !== card.title.trim().toLowerCase()
        ? `${card.title}: ${card.question}`
        : card.title;
    const lines = [
      isSimulated ? `[Data simulasi] ${headline}` : headline,
      picked ? `Pilihanku: ${picked.label}` : '',
      'Kurioz adalah tempat berbagi pendapat soal hal sehari-hari dan melihat pilihan orang lain, tanpa perlu daftar.',
      `Ikut jawab di sini: ${shareUrl}`,
    ].filter(Boolean);
    const link = document.createElement('a');
    link.href = `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
    onShared(card, '1:1');
  }, [card, isSimulated, onShared, shareUrl]);

  const handleNativeShare = useCallback(async () => {
    if (!card) return;
    const headline =
      card.question && card.question.trim().toLowerCase() !== card.title.trim().toLowerCase()
        ? `${card.title}: ${card.question}`
        : card.title;
    const text = `${isSimulated ? '[Data simulasi] ' : ''}${headline}\nKurioz adalah tempat berbagi pendapat soal hal sehari-hari dan melihat pilihan orang lain, tanpa perlu daftar.\nIkut jawab di sini: ${shareUrl}`;
    try {
      if (navigator.share && canvasRef.current) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvasRef.current?.toBlob(resolve, 'image/png')
        );
        if (blob) {
          const file = new File([blob], `kurioz-${card.slug}.png`, { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ title: card.title, text, files: [file] });
            onShared(card, aspect);
            return;
          }
        }
        await navigator.share({ title: card.title, text, url: shareUrl });
        onShared(card, aspect);
        return;
      }
    } catch {
      // Fallback to download
    }
    handleDownload();
  }, [aspect, card, handleDownload, isSimulated, onShared, shareUrl]);

  const handleCopyLink = async () => {
    if (!card) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onShared(card, aspect);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <AnimatePresence>
      {card && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.12 : MOTION_DURATION.base / 1000 }}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Bagikan kartu polling"
          onClick={onClose}
        >
          <motion.div
            ref={sheetRef}
            initial={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
            animate={{ y: sheetDragY, opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
            transition={
              isDraggingSheet
                ? { duration: 0 }
                : prefersReducedMotion
                  ? { duration: 0.12 }
                  : sheetDragY === 0
                    ? { duration: MOTION_DURATION.slow / 1000, ease: MOTION_EASE.out }
                    : SPRING_SOFT
            }
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-[30px] sm:rounded-[30px] bg-white dark:bg-[#181320] text-[#16131F] dark:text-[#F8F7FB] border border-[#16131F]/10 dark:border-white/10 shadow-2xl max-h-[92vh] overflow-y-auto pb-safe"
          >
            <div
              onPointerDown={handleDragPointerDown}
              onPointerMove={handleDragPointerMove}
              onPointerUp={handleDragPointerUp}
              onPointerCancel={handleDragPointerUp}
              className="pt-3 pb-1 flex justify-center sm:hidden touch-none cursor-grab active:cursor-grabbing"
              aria-hidden="true"
            >
              <span className="w-10 h-1.5 rounded-full bg-[#D8D3E6] dark:bg-white/20" />
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold">Bagikan polling</h2>
                  <p className="text-xs text-[#6B6679] dark:text-[#A7A0B8]">
                    Kartu dengan foto cover AI dan kode QR siap dibagikan ke IG Story atau WhatsApp.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup"
                  className="kurioz-icon-btn paham-icon-circle w-9 h-9 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div
                className="grid grid-cols-2 gap-2 p-1 rounded-full bg-[#ECE8F7] dark:bg-white/[0.06]"
                role="tablist"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={aspect === '9:16'}
                  onClick={() => setAspect('9:16')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer min-h-[38px] ${
                    aspect === '9:16'
                      ? 'bg-[#6B4BF5] text-white'
                      : 'text-[#6B6679] dark:text-[#A7A0B8]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>9:16 · IG Story</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={aspect === '1:1'}
                  onClick={() => setAspect('1:1')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer min-h-[38px] ${
                    aspect === '1:1'
                      ? 'bg-[#6B4BF5] text-white'
                      : 'text-[#6B6679] dark:text-[#A7A0B8]'
                  }`}
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>1:1 · WhatsApp</span>
                </button>
              </div>

              <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
              <div className="flex justify-center bg-[#FAF8FF] dark:bg-[#0F0C16] rounded-[22px] p-3 border border-[#16131F]/8 dark:border-white/[0.08]">
                {previewUrl ? (
                  <motion.img
                    key={`${aspect}-${previewUrl.slice(-24)}`}
                    src={previewUrl}
                    alt={`Pratinjau kartu share ${aspect}`}
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{
                      duration: prefersReducedMotion ? 0.12 : MOTION_DURATION.base / 1000,
                      ease: MOTION_EASE.out,
                    }}
                    className={`rounded-[16px] shadow-md object-contain ${
                      aspect === '9:16' ? 'max-h-[330px] w-auto' : 'max-h-[280px] w-auto'
                    }`}
                  />
                ) : (
                  <div className="h-56 flex items-center justify-center text-xs text-[#6B6679]">
                    Menyiapkan kartu share &amp; QR code...
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <PrimaryPillButton type="button" fullWidth onClick={() => void handleNativeShare()}>
                  <Share2 className="w-4 h-4" />
                  <span>Bagikan kartu ({aspect})</span>
                </PrimaryPillButton>

                <button
                  type="button"
                  onClick={handleWhatsAppShare}
                  className="kurioz-cta w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#BCEFE4] hover:brightness-95 text-[#16131F] text-xs font-bold cursor-pointer min-h-[42px]"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Kirim ke WhatsApp</span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="kurioz-cta inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#ECE8F7] dark:bg-white/[0.08] text-xs font-bold cursor-pointer min-h-[42px]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="kurioz-cta inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#ECE8F7] dark:bg-white/[0.08] text-xs font-bold cursor-pointer min-h-[42px]"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-[#14A07F]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copied ? 'Tautan disalin' : 'Salin tautan'}</span>
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
