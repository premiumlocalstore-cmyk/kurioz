import { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  MessageCircle,
  Copy,
  Check,
  Download,
  Share2,
  Smartphone,
  Square,
} from 'lucide-react';
import type { CuratedArticle } from '../../data/curatedArticles';
import { PrimaryPillButton } from './design/UiPrimitives';
import { getArticleSlug } from '../../lib/articleMeta';
import { renderArticleShareCardCanvas, type ShareAspect } from '../../lib/shareCardCanvas';
import { triggerHapticLight } from '../../lib/haptics';

interface ShareBottomSheetProps {
  article: CuratedArticle | null;
  onClose: () => void;
  onShared: (article: CuratedArticle, channel: string) => void;
}

export function ShareBottomSheet({ article, onClose, onShared }: ShareBottomSheetProps) {
  const [aspect, setAspect] = useState<ShareAspect>('9:16');
  const [previewUrl, setPreviewUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const slug = article ? getArticleSlug(article) : '';
  const articleLink = useMemo(() => {
    if (!article || typeof window === 'undefined') return 'https://kurioz.id';
    return `${window.location.origin}/berita/${encodeURIComponent(slug)}`;
  }, [article, slug]);

  useEffect(() => {
    if (!article || !canvasRef.current) return;
    let cancelled = false;
    void renderArticleShareCardCanvas(canvasRef.current, {
      article,
      aspect,
      shareUrl: articleLink,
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
  }, [article, aspect, articleLink]);

  if (!article) return null;

  const shareMessage = `${article.title}\n\nIntinya:\n• ${article.intinya[0]}\n• ${article.intinya[1]}\n• ${article.intinya[2]}\n\nSumber: ${article.sourceName}\nBaca ringkasan lengkap di Kurioz:\n${articleLink}`;

  const handleWhatsApp = () => {
    triggerHapticLight();
    const waUrl = `https://wa.me/?text=${encodeURIComponent(shareMessage)}`;
    const link = document.createElement('a');
    link.href = waUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
    onShared(article, 'WhatsApp');
    onClose();
  };

  const handleCopyText = async () => {
    triggerHapticLight();
    try {
      await navigator.clipboard.writeText(shareMessage);
      setCopied(true);
      onShared(article, 'Salin Tautan');
      setTimeout(() => {
        setCopied(false);
        onClose();
      }, 900);
    } catch {
      onShared(article, 'Salin Tautan');
      onClose();
    }
  };

  const handleDownloadCard = () => {
    if (!previewUrl) return;
    triggerHapticLight();
    setDownloading(true);
    try {
      const a = document.createElement('a');
      a.href = previewUrl;
      a.download = `kurioz-berita-${slug}-${aspect === '9:16' ? 'story' : 'square'}.png`;
      a.click();
      onShared(article, aspect === '9:16' ? 'IG Story' : 'Kartu 1:1');
    } finally {
      setDownloading(false);
    }
  };

  const handleNativeShare = async () => {
    triggerHapticLight();
    try {
      if (navigator.share && canvasRef.current) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvasRef.current?.toBlob(resolve, 'image/png')
        );
        if (blob) {
          const file = new File([blob], `kurioz-${slug}.png`, { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: article.title,
              text: shareMessage,
              files: [file],
            });
            onShared(article, 'Share Native');
            onClose();
            return;
          }
        }
        await navigator.share({
          title: article.title,
          text: shareMessage,
          url: articleLink,
        });
        onShared(article, 'Share Native');
        onClose();
        return;
      }
    } catch {
      // fallback to download
    }
    handleDownloadCard();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Bagikan berita"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-[30px] sm:rounded-[30px] bg-white dark:bg-[#181320] border-t sm:border border-[#12101A]/10 dark:border-white/10 p-5 pb-safe shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-[#D8D3E6] dark:bg-white/20 rounded-full mx-auto sm:hidden" />

        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#12101A] dark:text-[#F8F7FB]">
              Bagikan Ringkasan
            </h3>
            <p className="text-[13px] text-[#676178] dark:text-[#A7A0B8]">
              Lengkap dengan QR code langsung ke berita asli di Kurioz.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="paham-icon-circle w-11 h-11 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Aspect Ratio Switcher: 9:16 vs 1:1 */}
        <div
          className="grid grid-cols-2 gap-2 p-1 rounded-full bg-[#F2EFF9] dark:bg-white/[0.06]"
          role="tablist"
          aria-label="Pilih rasio kartu"
        >
          <button
            type="button"
            role="tab"
            aria-selected={aspect === '9:16'}
            onClick={() => setAspect('9:16')}
            className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full text-[13px] font-bold transition-colors cursor-pointer min-h-[44px] ${
              aspect === '9:16'
                ? 'bg-[#231535] text-white dark:bg-[#FFBC2B] dark:text-[#12101A]'
                : 'text-[#676178] dark:text-[#A7A0B8]'
            }`}
          >
            <Smartphone className="w-4 h-4" />
            <span>9:16 · IG Story</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={aspect === '1:1'}
            onClick={() => setAspect('1:1')}
            className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full text-[13px] font-bold transition-colors cursor-pointer min-h-[44px] ${
              aspect === '1:1'
                ? 'bg-[#231535] text-white dark:bg-[#FFBC2B] dark:text-[#12101A]'
                : 'text-[#676178] dark:text-[#A7A0B8]'
            }`}
          >
            <Square className="w-4 h-4" />
            <span>1:1 · WhatsApp</span>
          </button>
        </div>

        <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
        <div className="flex justify-center bg-[#F2EFF9] dark:bg-[#0F0C16] rounded-[22px] p-3 border border-[#12101A]/6 dark:border-white/[0.08]">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={`Pratinjau kartu berita rasio ${aspect}`}
              className={`rounded-[16px] shadow-md object-contain ${
                aspect === '9:16' ? 'max-h-[310px] w-auto' : 'max-h-[260px] w-auto'
              }`}
            />
          ) : (
            <div className="h-52 flex items-center justify-center text-xs text-[#7E7891]">
              Menyiapkan kartu &amp; QR code...
            </div>
          )}
        </div>

        <div className="space-y-2.5">
          <PrimaryPillButton
            type="button"
            fullWidth
            onClick={() => void handleNativeShare()}
            disabled={downloading}
          >
            <Share2 className="w-4 h-4" />
            <span>{downloading ? 'Menyiapkan gambar...' : `Bagikan Kartu (${aspect})`}</span>
          </PrimaryPillButton>

          <button
            type="button"
            onClick={handleWhatsApp}
            className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#BCEFE4] hover:brightness-95 text-[#12101A] text-xs font-display font-bold transition-all active:scale-[0.97] cursor-pointer min-h-[44px]"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Kirim Ringkasan ke WhatsApp</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownloadCard}
              disabled={!previewUrl}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#F2EFF9] dark:bg-white/[0.08] hover:bg-[#E7E2F4] dark:hover:bg-white/[0.14] text-[13px] font-bold text-[#12101A] dark:text-[#F8F7FB] cursor-pointer min-h-[44px]"
            >
              <Download className="w-4 h-4" />
              <span>Unduh PNG</span>
            </button>
            <button
              type="button"
              onClick={handleCopyText}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#F2EFF9] dark:bg-white/[0.08] hover:bg-[#E7E2F4] dark:hover:bg-white/[0.14] text-[13px] font-bold text-[#12101A] dark:text-[#F8F7FB] cursor-pointer min-h-[44px]"
            >
              {copied ? (
                <Check className="w-4 h-4 text-[#16A34A] dark:text-[#BCEFE4]" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>{copied ? 'Tersalin!' : 'Salin Tautan'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
