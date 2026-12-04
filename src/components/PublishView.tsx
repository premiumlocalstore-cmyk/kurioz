import { useState } from 'react';
import { Sparkles, Loader2, BellRing, FileText } from 'lucide-react';
import { publishPlainLanguageStory } from '../lib/api';
import { NEWS_CATEGORIES, type ArticleItem, type BreakingAlertItem, type UserProfile } from '../types/news';

interface PublishViewProps {
  profile: UserProfile | null;
  token: string | null;
  onSignIn: () => void;
  onPublished: (article: ArticleItem, alert: BreakingAlertItem | null) => void;
}

const SAMPLE_DRAFTS = [
  {
    label: 'Try Climate & Power Policy Note',
    category: 'Climate',
    headlineHint: 'Municipal microgrids expand neighborhood solar sharing',
    isBreaking: true,
    rawNotes:
      'Municipal utility commissions across six metropolitan jurisdictions ratified an updated net-metering and peer-to-peer distributed energy tariff today. Under the new framework, residential apartment cooperatives equipped with rooftop photovoltaic arrays can credit surplus kilowatt-hours directly to low-income tenants on the same substation feeder without incurring commercial transmission surcharges. Early modeling indicates participating households could lower monthly utility outlays by 14 to 22 percent while easing peak transformer load during afternoon summer surges.',
  },
  {
    label: 'Try Public Health Research Note',
    category: 'Health',
    headlineHint: 'Rapid 15-minute home screening kits cut clinic wait times',
    isBreaking: false,
    rawNotes:
      'A multi-center epidemiological consortium published longitudinal findings demonstrating that over-the-counter lateral-flow multiplex respiratory assays—capable of differentiating influenza A, influenza B, and RSV within fifteen minutes—reduced unnecessary emergency room admissions by 26 percent across rural hospital networks. Patients who confirmed viral type at home were connected via telehealth to local pharmacies for same-day antiviral prescriptions when medically indicated.',
  },
];

export function PublishView({ profile, token, onSignIn, onPublished }: PublishViewProps) {
  const [headlineHint, setHeadlineHint] = useState('');
  const [category, setCategory] = useState<string>('Technology');
  const [rawNotes, setRawNotes] = useState('');
  const [isBreaking, setIsBreaking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!profile || !token) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center space-y-5">
        <Sparkles className="w-10 h-10 mx-auto text-blue-700 dark:text-blue-400" strokeWidth={1.5} />
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-stone-950 dark:text-slate-50">
          Plain-Language Newsroom Desk
        </h1>
        <p className="text-base text-stone-600 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
          Sign in with Google to submit complex reports or press releases. Our AI editor automatically rewrites every story into easy-to-understand language with key takeaways and broadcasts it live.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="px-6 py-3 rounded-lg bg-stone-950 text-white dark:bg-blue-600 hover:bg-stone-800 dark:hover:bg-blue-500 text-sm font-semibold transition-colors cursor-pointer"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rawNotes.trim().length < 30) {
      setError('Please enter at least 30 characters of reporting notes or draft text.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const { article, alert } = await publishPlainLanguageStory(
        {
          headlineHint: headlineHint.trim() || undefined,
          category,
          rawNotes: rawNotes.trim(),
          isBreaking,
        },
        token
      );
      setHeadlineHint('');
      setRawNotes('');
      setIsBreaking(false);
      onPublished(article, alert);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish story right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="pb-6 border-b border-stone-200 dark:border-slate-800 space-y-2">
        <p className="text-xs font-mono uppercase tracking-widest text-stone-500 dark:text-slate-400">
          AI-Assisted Plain-English Desk
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-stone-950 dark:text-slate-50">
          Publish a Clear-Language Briefing
        </h1>
        <p className="text-sm text-stone-600 dark:text-slate-400 max-w-2xl leading-relaxed">
          Paste any dense policy brief, scientific study, or news wire note. Our server-side AI editor removes jargon, writes a crisp everyday-English story, generates a 1-sentence summary plus 3 key takeaways, and broadcasts it in real time.
        </p>
      </div>

      {/* Quick realistic sample buttons */}
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="text-xs font-medium text-stone-500 dark:text-slate-400">
          Load sample reporting notes:
        </span>
        {SAMPLE_DRAFTS.map((sample, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => {
              setCategory(sample.category);
              setHeadlineHint(sample.headlineHint);
              setRawNotes(sample.rawNotes);
              setIsBreaking(sample.isBreaking);
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-stone-700 dark:text-slate-300 hover:border-stone-400 dark:hover:border-slate-500 transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
            <span>{sample.label}</span>
          </button>
        ))}
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl bg-white dark:bg-[#111622] border border-stone-200 dark:border-slate-800 p-6 sm:p-8 space-y-6"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label
              htmlFor="publish-category"
              className="block text-xs font-semibold text-stone-700 dark:text-slate-300"
            >
              News Category
            </label>
            <select
              id="publish-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-700"
            >
              {NEWS_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="publish-headline"
              className="block text-xs font-semibold text-stone-700 dark:text-slate-300"
            >
              Headline Angle (Optional)
            </label>
            <input
              id="publish-headline"
              type="text"
              value={headlineHint}
              onChange={(e) => setHeadlineHint(e.target.value)}
              placeholder="e.g., Local schools add solar canopies to cut bills"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-stone-900 dark:text-slate-100 placeholder:text-stone-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="publish-notes"
            className="block text-xs font-semibold text-stone-700 dark:text-slate-300"
          >
            Source Notes, Press Release, or Technical Draft
          </label>
          <textarea
            id="publish-notes"
            rows={7}
            value={rawNotes}
            onChange={(e) => setRawNotes(e.target.value)}
            placeholder="Paste raw facts, official announcements, or complex draft copy here. The AI editor will translate it into crystal-clear everyday wording and generate a summary..."
            className="w-full px-3.5 py-3 text-sm rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-stone-900 dark:text-slate-100 placeholder:text-stone-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-700 leading-relaxed"
          />
        </div>

        <label className="flex items-start gap-3 p-4 rounded-lg border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-900/60 cursor-pointer">
          <input
            type="checkbox"
            checked={isBreaking}
            onChange={(e) => setIsBreaking(e.target.checked)}
            className="mt-1 w-4 h-4 rounded border-stone-300 text-red-700 focus:ring-red-600"
          />
          <div className="space-y-0.5">
            <span className="text-sm font-semibold text-stone-900 dark:text-slate-100 flex items-center gap-1.5">
              <BellRing className="w-4 h-4 text-red-700 dark:text-red-400" />
              Dispatch as Live Breaking Push Alert
            </span>
            <p className="text-xs text-stone-600 dark:text-slate-400">
              Pushes an instant breaking news alert over WebSocket and triggers desktop notifications for subscribed readers.
            </p>
          </div>
        </label>

        {error && (
          <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer min-h-[44px]"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Rewriting in Plain English & Publishing...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Rewrite in Plain English & Publish</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
