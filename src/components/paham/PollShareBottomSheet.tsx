import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Download,
  Share2,
  Copy,
  Check,
  Smartphone,
  Square,
  MessageCircle,
} from 'lucide-react';
import type { CuratedArticle } from '../../data/curatedArticles';
import { computePollDistribution } from '../../lib/pollIntegrity';
import { isSensitiveArticle } from './design/designTokens';
import { PrimaryPillButton } from './design/UiPrimitives';
import { getArticleSlug } from '../../lib/articleMeta';
import { renderPollShareCardCanvas, type ShareAspect } from '../../lib/shareCardCanvas';
import { triggerHapticLight } from '../../lib/haptics';

interface PollShareBottomSheetProps {
  article: CuratedArticle | null;
  selectedOptionId?: string;
  liveCounts?: Record<string, number>;
  shareCode?: string;
  onClose: () => void;
  onPollShared: (article: CuratedArticle, format: ShareAspect) => void;
}

export function PollShareBottomSheet({
  article,
  selectedOptionId,
  liveCounts,
  shareCode,
  onClose,
  onPollShared,
}: PollShareBottomSheetProps) {
  const [aspect, setAspect] = useState<ShareAspect>('9:16');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const sensitive = article ? isSensitiveArticle(article) : false;

  const dist = useMemo(() => {
    if (!article) return null;
    return computePollDistribution({
      poll: article.poll,
      selectedOptionId,
      liveCounts,
      isSensitive: sensitive,
    });
  }, [article, selectedOptionId, liveCounts, sensitive]);

  const shareUrl = useMemo(() => {
    if (!article || typeof window === 'undefined') return 'https://kurioz.id';
    const base = `${window.location.origin}/berita/${encodeURIComponent(getArticleSlug(article))}`;
    const cleanCode = typeof shareCode === 'string' ? shareCode.trim() : '';
    if (cleanCode && /^sc_[a-zA-Z0-9_-]{8,32}$/.test(cleanCode)) {
      const qs = new URLSearchParams({
        ref_poll: cleanCode,
        poll_id: article.id,
      });
      return `${base}?${qs.toString()}`;
    }
    return base;
  }, [article, shareCode]);

  useEffect(() => {
    if (!article || !dist || !canvasRef.current) return;
    let cancelled = false;
    void renderPollShareCardCanvas(canvasRef.current, {
      article,
      dist,
      selectedOptionId,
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
  }, [article, dist, selectedOptionId, aspect, shareUrl]);

  const handleDownload = useCallback(() => {
    if (!article || !previewUrl) return;
    triggerHapticLight();
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = `kurioz-poll-${getArticleSlug(article)}-${aspect === '9:16' ? 'story' : 'square'}.png`;
    a.click();
    onPollShared(article, aspect);
  }, [article, aspect, onPollShared, previewUrl]);

  const handleWhatsAppShare = useCallback(() => {
    if (!article || !dist) return;
    triggerHapticLight();
    const selectedOpt = dist.options.find((o) => o.id === selectedOptionId);
    const summaryText = `📊 ${dist.effectivePoll.question}\n${
      selectedOpt ? `Aku pilih: ${selectedOpt.label} (${selectedOpt.pct}%)\n` : ''
    }${dist.totalVotes.toLocaleString('id-ID')} pembaca ikut memilih di Kurioz.\n\nIkut polling & baca beritanya:\n${shareUrl}`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(summaryText)}`;
    const link = document.createElement('a');
    link.href = waUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
    onPollShared(article, '1:1');
  }, [article, dist, onPollShared, selectedOptionId, shareUrl]);

  const handleNativeShare = useCallback(async () => {
    if (!article || !dist) return;
    triggerHapticLight();
    const selectedOpt = dist.options.find((o) => o.id === selectedOptionId);
    const summaryText = `📊 ${dist.effectivePoll.question}\n${
      selectedOpt ? `Aku pilih: ${selectedOpt.label} (${selectedOpt.pct}%)\n` : ''
    }Ikut polling di Kurioz: ${shareUrl}`;

    try {
      if (navigator.share && canvasRef.current) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvasRef.current?.toBlob(resolve, 'image/png')
        );
        if (blob) {
          const file = new File([blob], `kurioz-poll-${getArticleSlug(article)}.png`, {
            type: 'image/png',
          });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: `Suara Pembaca · ${article.title}`,
              text: summaryText,
              files: [file],
            });
            onPollShared(article, aspect);
            return;
          }
        }
        await navigator.share({
          title: `Suara Pembaca · ${article.title}`,
          text: summaryText,
          url: shareUrl,
        });
        onPollShared(article, aspect);
        return;
      }
    } catch {
      // user cancelled or unsupported -> fall back to download
    }
    handleDownload();
  }, [article, aspect, dist, handleDownload, onPollShared, selectedOptionId, shareUrl]);

  const handleCopyLink = async () => {
    if (!article) return;
    triggerHapticLight();
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onPollShared(article, aspect);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  if (!article || !dist) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Bagikan hasil polling"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-[30px] sm:rounded-[30px] bg-white dark:bg-[#181320] text-[#12101A] dark:text-[#F8F7FB] border border-[#12101A]/10 dark:border-white/10 shadow-2xl max-h-[92vh] overflow-y-auto pb-safe"
      >
        <div className="pt-3 pb-1 flex justify-center sm:hidden">
          <span className="w-10 h-1.5 rounded-full bg-[#D8D3E6] dark:bg-white/20" />
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#12101A] dark:text-[#F8F7FB]">
                Bagikan Hasil Polling
              </h2>
              <p className="text-xs text-[#676178] dark:text-[#A7A0B8]">
                Kartu otomatis dengan QR code siap unggah ke IG Story &amp; WhatsApp.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="paham-icon-circle w-9 h-9 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Aspect Ratio Switcher: 9:16 vs 1:1 */}
          <div
            className="grid grid-cols-2 gap-2 p-1 rounded-full bg-[#F2EFF9] dark:bg-white/[0.06]"
            role="tablist"
            aria-label="Pilih rasio gambar"
          >
            <button
              type="button"
              role="tab"
              aria-selected={aspect === '9:16'}
              onClick={() => setAspect('9:16')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer min-h-[38px] ${
                aspect === '9:16'
                  ? 'bg-[#231535] text-white dark:bg-[#FFBC2B] dark:text-[#12101A] shadow-xs'
                  : 'text-[#676178] dark:text-[#A7A0B8]'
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
                  ? 'bg-[#231535] text-white dark:bg-[#FFBC2B] dark:text-[#12101A] shadow-xs'
                  : 'text-[#676178] dark:text-[#A7A0B8]'
              }`}
            >
              <Square className="w-3.5 h-3.5" />
              <span>1:1 · WhatsApp</span>
            </button>
          </div>

          {/* Hidden offscreen canvas + Live Generated Image Preview */}
          <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
          <div className="flex justify-center bg-[#F2EFF9] dark:bg-[#0F0C16] rounded-[22px] p-3 border border-[#12101A]/6 dark:border-white/[0.08]">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={`Pratinjau kartu hasil poll rasio ${aspect}`}
                className={`rounded-[16px] shadow-md object-contain ${
                  aspect === '9:16' ? 'max-h-[330px] w-auto' : 'max-h-[280px] w-auto'
                }`}
              />
            ) : (
              <div className="h-56 flex items-center justify-center text-xs text-[#7E7891]">
                Menyiapkan kartu &amp; QR code...
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="space-y-2.5">
            <PrimaryPillButton type="button" fullWidth onClick={() => void handleNativeShare()}>
              <Share2 className="w-4 h-4" />
              <span>Bagikan Kartu ({aspect})</span>
            </PrimaryPillButton>

            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#BCEFE4] hover:brightness-95 text-[#12101A] text-xs font-bold cursor-pointer min-h-[42px]"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Kirim ke WhatsApp</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#F2EFF9] dark:bg-white/[0.08] hover:bg-[#E7E2F4] dark:hover:bg-white/[0.14] text-xs font-bold text-[#12101A] dark:text-[#F8F7FB] cursor-pointer min-h-[42px]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh PNG</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#F2EFF9] dark:bg-white/[0.08] hover:bg-[#E7E2F4] dark:hover:bg-white/[0.14] text-xs font-bold text-[#12101A] dark:text-[#F8F7FB] cursor-pointer min-h-[42px]"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#BCEFE4]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copied ? 'Tautan disalin' : 'Salin tautan'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
