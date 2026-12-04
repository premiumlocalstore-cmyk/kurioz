import { useState } from 'react';
import { MessageSquareText, Send, Loader2, AlertCircle } from 'lucide-react';
import type { CuratedArticle } from '../../data/curatedArticles';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import {
  getDailyAiAskQuota,
  getDeviceFingerprint,
  incrementDailyAiAskQuota,
} from '../../lib/pollIntegrity';
import { PrimaryPillButton } from './design/UiPrimitives';

interface AskArticleAIProps {
  article: CuratedArticle;
  starterQuestions?: string[];
  onQuestionAsked: (articleId: string) => void;
}

interface QAPair {
  question: string;
  answer: string;
  groundedInArticle: boolean;
}

const DEFAULT_STARTER_CHIPS = [
  'Maksudnya apa?',
  'Dampaknya ke saya?',
  'Kenapa ini terjadi?',
];

export function AskArticleAI({
  article,
  starterQuestions,
  onQuestionAsked,
}: AskArticleAIProps) {
  const isOnline = useOnlineStatus();
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<QAPair[]>([]);
  const [quota, setQuota] = useState(() => getDailyAiAskQuota());

  const chips =
    starterQuestions && starterQuestions.length >= 3
      ? starterQuestions.slice(0, 3)
      : DEFAULT_STARTER_CHIPS;

  const isLimitReached = quota.remaining <= 0;

  const submitQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (question.length < 3 || loading) return;

    const latestQuota = getDailyAiAskQuota();
    setQuota(latestQuota);
    if (latestQuota.remaining <= 0) {
      setError('Batas 10 pertanyaan AI per hari sudah tercapai. Kembali lagi besok ya.');
      return;
    }

    if (!isOnline) {
      setError('Kamu sedang offline. Sambungkan internet dulu untuk bertanya tentang artikel ini.');
      return;
    }

    setLoading(true);
    setError(null);
    onQuestionAsked(article.id);

    try {
      const res = await fetch('/api/ask-article', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: article.title,
          category: article.category,
          sourceName: article.sourceName,
          intinya: article.intinya,
          paragraphs: article.paragraphs,
          question,
          deviceId: getDeviceFingerprint(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.result?.answer) {
        throw new Error(data.error || 'Gagal mendapatkan jawaban saat ini.');
      }

      const nextQuota = incrementDailyAiAskQuota();
      setQuota(nextQuota);

      setHistory((prev) => [
        ...prev,
        {
          question,
          answer: data.result.answer,
          groundedInArticle: Boolean(data.result.groundedInArticle),
        },
      ]);
      setInput('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Layanan Tanya AI sedang sibuk. Coba lagi sebentar ya.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      aria-label="Tanya AI tentang artikel ini"
      className="paham-card p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <h2 className="font-display text-base font-semibold text-[#12101A] dark:text-[#F8F7FB] flex items-center gap-2">
            <span className="w-7 h-7 rounded-full bg-[#C4CEFF] text-[#12101A] flex items-center justify-center shrink-0">
              <MessageSquareText className="w-3.5 h-3.5" />
            </span>
            <span>Tanya AI tentang artikel ini</span>
          </h2>
          <p className="text-xs text-[#676178] dark:text-[#A7A0B8] leading-relaxed">
            Dijawab singkat (maks. 3–4 kalimat) hanya dari isi artikel &amp; sumber ini.
          </p>
        </div>

        <span className="px-2.5 py-1 rounded-full bg-[#F2EFF9] dark:bg-white/[0.08] text-[11px] font-bold tabular-nums text-[#676178] dark:text-[#C4BED2] shrink-0">
          Sisa {quota.remaining}/{quota.limit} hari ini
        </span>
      </div>

      {/* 3 Tappable Starter Chips */}
      <div className="flex flex-wrap gap-2">
        {chips.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading || isLimitReached}
            onClick={() => submitQuestion(q)}
            className="text-left px-3.5 py-2 rounded-full border border-[#12101A]/10 dark:border-white/10 bg-[#F2EFF9] dark:bg-white/[0.06] hover:border-[#C4CEFF] dark:hover:bg-white/[0.12] disabled:opacity-45 text-xs font-semibold text-[#12101A] dark:text-[#F2EFFA] transition-colors cursor-pointer min-h-[38px]"
          >
            {q}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitQuestion(input);
        }}
        className="flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          disabled={isLimitReached}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            isLimitReached
              ? 'Batas 10 pertanyaan hari ini tercapai'
              : 'Tulis pertanyaanmu tentang isi berita ini...'
          }
          aria-label="Tulis pertanyaan tentang artikel ini"
          maxLength={240}
          className="flex-1 px-4 py-2.5 text-sm rounded-full border border-[#12101A]/10 dark:border-white/10 bg-[#F2EFF9] dark:bg-white/[0.06] text-[#12101A] dark:text-[#F8F7FB] placeholder:text-[#7E7891] dark:placeholder:text-[#8E87A0] focus:outline-none focus:ring-2 focus:ring-[#C4CEFF] disabled:opacity-55 min-h-[46px]"
        />
        <PrimaryPillButton
          type="submit"
          size="sm"
          disabled={loading || isLimitReached || input.trim().length < 3}
          aria-label="Kirim pertanyaan"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
          <span className="hidden sm:inline">Tanya</span>
        </PrimaryPillButton>
      </form>

      {/* Clean, mascot-free alert banner for reading area */}
      {error && (
        <div
          role="alert"
          className="rounded-[18px] bg-[#FFE7EC] dark:bg-[#3A2229] border border-[#E598AC]/35 px-3.5 py-3 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-[#9B334E] dark:text-[#F9C6EE] shrink-0 mt-0.5" />
          <p className="text-xs font-medium text-[#7A2A40] dark:text-[#FAD7E6] leading-relaxed">
            {error}
          </p>
        </div>
      )}

      {history.length > 0 && (
        <div className="space-y-3 pt-2 border-t border-[#12101A]/8 dark:border-white/[0.08]">
          {history.map((item, idx) => (
            <div
              key={idx}
              className="rounded-[20px] bg-[#F2EFF9] dark:bg-white/[0.05] border border-[#12101A]/6 dark:border-white/[0.08] p-4 space-y-2"
            >
              <p className="text-xs font-bold text-[#676178] dark:text-[#C4CEFF]">
                Kamu: {item.question}
              </p>
              <p className="text-sm text-[#12101A] dark:text-[#F8F7FB] leading-relaxed">
                {item.answer}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#7E7891] dark:text-[#968FA8]">
                <span>
                  {item.groundedInArticle
                    ? `Sumber: isi artikel & ${article.sourceName}`
                    : 'Di luar cakupan isi artikel ini'}
                </span>
                <span className="font-semibold">Jawaban AI, bisa keliru</span>
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="text-[11px] text-[#7E7891] dark:text-[#8E87A0]">
        Jawaban AI, bisa keliru · Maksimal {quota.limit} pertanyaan per pengguna per hari.
      </p>
    </section>
  );
}
