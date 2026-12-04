import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Bell,
  Check,
  Flag,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { adminApi } from '../../lib/adminApi';
import {
  formatCommentRelativeTimeId,
  getTeamColorPalette,
  type AdminCommentsOverviewResponse,
  type AdminModerationCommentItem,
} from '../../lib/debateCommentTypes';

interface AdminCommentsModerationViewProps {
  onPendingCountChange?: (count: number) => void;
}

type ModerationTab = 'queue' | 'approved' | 'banned';

export function AdminCommentsModerationView({
  onPendingCountChange,
}: AdminCommentsModerationViewProps) {
  const [overview, setOverview] = useState<AdminCommentsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<ModerationTab>('queue');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Official Kurioz reply state
  const [replyingItem, setReplyingItem] = useState<AdminModerationCommentItem | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.getCommentsOverview();
      setOverview(data);
      onPendingCountChange?.(data.dailySummary.totalPendingQueue);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data moderasi komentar.');
    } finally {
      setLoading(false);
    }
  }, [onPendingCountChange]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleModerate = async (commentId: string, action: 'approve' | 'delete') => {
    setBusyId(commentId);
    setFeedback(null);
    try {
      await adminApi.moderateComment(commentId, action);
      setFeedback({
        type: 'ok',
        text:
          action === 'approve'
            ? 'Komentar berhasil ditampilkan kembali ke publik.'
            : 'Komentar berhasil dihapus.',
      });
      await loadOverview();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memproses aksi moderasi.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleBan = async (userId: string, banned: boolean) => {
    setBusyId(`ban:${userId}`);
    setFeedback(null);
    try {
      await adminApi.setUserCommentBan(
        userId,
        banned,
        banned ? 'Diblokir oleh admin dari moderasi komentar' : undefined
      );
      setFeedback({
        type: 'ok',
        text: banned
          ? 'User diblokir dari kolom komentar (masih bisa ikut polling).'
          : 'Blokir komentar user berhasil dibuka.',
      });
      await loadOverview();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengubah status blokir user.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSendOfficialReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyingItem || !replyBody.trim() || sendingReply) return;
    setSendingReply(true);
    setFeedback(null);
    try {
      await adminApi.postOfficialCommentReply({
        cardId: replyingItem.cardId,
        parentId: replyingItem.parentId || replyingItem.id,
        body: replyBody.trim(),
      });
      setReplyBody('');
      setReplyingItem(null);
      setFeedback({
        type: 'ok',
        text: 'Balasan resmi dengan badge Kurioz berhasil dikirim.',
      });
      await loadOverview();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengirim balasan resmi.',
      });
    } finally {
      setSendingReply(false);
    }
  };

  const renderCommentCard = (item: AdminModerationCommentItem, isQueue: boolean) => {
    const teamPal = getTeamColorPalette(item.teamOptionId);
    const isBusy = busyId === item.id || busyId === `ban:${item.userId}`;

    return (
      <div
        key={item.id}
        className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4 space-y-3"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-bold text-stone-950 dark:text-white">
                {item.authorName}
              </span>
              {item.isAdmin ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#231535] text-[#FFC83B]">
                  <ShieldCheck className="w-3 h-3" />
                  <span>Kurioz</span>
                </span>
              ) : (
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${teamPal.badgeClass}`}
                >
                  {item.teamName}
                </span>
              )}
              <span className="text-xs text-stone-500 dark:text-slate-400">
                · {formatCommentRelativeTimeId(item.createdAt)}
              </span>
              {item.moderationStatus === 'pending_review' && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 text-[11px] font-bold">
                  Ditahan auto-filter
                </span>
              )}
              {item.moderationStatus === 'hidden_reported' && (
                <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-900/40 text-rose-800 dark:text-rose-200 text-[11px] font-bold">
                  Disembunyikan otomatis (&ge;3 laporan)
                </span>
              )}
              {item.userIsBanned && (
                <span className="px-2 py-0.5 rounded-full bg-stone-200 dark:bg-slate-800 text-stone-700 dark:text-slate-300 text-[11px] font-bold">
                  User Diblokir
                </span>
              )}
            </div>
            <p className="text-xs text-stone-500 dark:text-slate-400 truncate">
              Kartu: <strong className="text-stone-700 dark:text-slate-200">{item.cardTitle}</strong>
            </p>
          </div>
        </div>

        <p className="text-sm text-stone-900 dark:text-slate-100 bg-stone-50 dark:bg-slate-900/60 rounded-xl px-3.5 py-2.5 whitespace-pre-line break-words">
          {item.body}
        </p>

        {/* Flag & Report Reasons */}
        {(item.autoFlagReasons.length > 0 || item.reports.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {item.autoFlagReasons.map((reason, idx) => (
              <span
                key={`flag-${idx}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 font-semibold"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Filter: {reason}</span>
              </span>
            ))}
            {item.reports.length > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 font-semibold">
                <Flag className="w-3.5 h-3.5" />
                <span>
                  {item.reports.length} laporan (
                  {Array.from(new Set(item.reports.map((r) => r.reason))).join(', ')})
                </span>
              </span>
            )}
          </div>
        )}

        {/* Action buttons: Tampilkan | Hapus | Blokir user | Balas sbg Kurioz */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {(isQueue || item.moderationStatus !== 'approved') && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleModerate(item.id, 'approve')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Tampilkan</span>
            </button>
          )}

          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleModerate(item.id, 'delete')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Hapus</span>
          </button>

          {!item.isAdmin && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleToggleBan(item.userId, !item.userIsBanned)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer disabled:opacity-50 ${
                item.userIsBanned
                  ? 'border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                  : 'border-stone-300 dark:border-slate-700 text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800'
              }`}
            >
              {item.userIsBanned ? (
                <>
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Buka blokir user</span>
                </>
              ) : (
                <>
                  <Ban className="w-3.5 h-3.5" />
                  <span>Blokir user</span>
                </>
              )}
            </button>
          )}

          {item.moderationStatus === 'approved' && (
            <button
              type="button"
              onClick={() => {
                setReplyingItem(item);
                setReplyBody('');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-violet-300 dark:border-violet-700 text-violet-800 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/30 text-xs font-bold cursor-pointer ml-auto"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Balas sebagai Kurioz</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  if (loading && !overview) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-sm text-stone-500">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Memuat moderasi &amp; analitik komentar...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-stone-950 dark:text-white">
            Moderasi &amp; Analitik Komentar
          </h1>
          <p className="text-xs text-stone-500 dark:text-slate-400">
            Antrean komentar ditahan auto-filter, laporan pembaca, blokir user (khusus komentar), dan metrik keterlibatan obrolan.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs font-bold hover:bg-stone-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Muat ulang</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-4 py-3 text-xs font-semibold text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {overview && (
        <>
          {/* Daily Admin Notification Summary */}
          <div className="rounded-2xl bg-[#FAF8FF] dark:bg-[#1A1529] border border-[#C8B6FF]/60 dark:border-violet-800/50 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="w-9 h-9 rounded-xl bg-[#231535] dark:bg-[#FFC83B] text-[#FFC83B] dark:text-[#1A1226] flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#5B45C4] dark:text-[#C8B6FF]">
                  Ringkasan Harian ({overview.dailySummary.dateKeyWib} WIB)
                </p>
                <p className="text-sm font-semibold text-stone-900 dark:text-white mt-0.5">
                  Hari ini ada{' '}
                  <strong className="tabular-nums">{overview.dailySummary.newCommentsToday}</strong>{' '}
                  komentar baru ·{' '}
                  <strong className="tabular-nums text-amber-700 dark:text-amber-300">
                    {overview.dailySummary.heldCommentsToday}
                  </strong>{' '}
                  ditahan filter ·{' '}
                  <strong className="tabular-nums text-rose-700 dark:text-rose-300">
                    {overview.dailySummary.reportedCommentsToday}
                  </strong>{' '}
                  dilaporkan.
                </p>
              </div>
            </div>

            {overview.dailySummary.totalPendingQueue > 0 && (
              <span className="px-3 py-1.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 text-xs font-bold tabular-nums">
                {overview.dailySummary.totalPendingQueue} menunggu review
              </span>
            )}
          </div>

          {/* Comment Engagement Analytics KPIs (Isolated from Insight Datasets) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                % Voter Buka Komentar
              </p>
              <p className="text-2xl font-bold tabular-nums text-stone-950 dark:text-white">
                {overview.analytics.pctVotersOpenedComments}%
              </p>
              <p className="text-[11px] text-stone-500 tabular-nums">
                {overview.analytics.uniqueVotersOpenedComments} dari {overview.analytics.totalUniqueVoters} voter unik
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                % Voter Berkomentar
              </p>
              <p className="text-2xl font-bold tabular-nums text-stone-950 dark:text-white">
                {overview.analytics.pctVotersCommented}%
              </p>
              <p className="text-[11px] text-stone-500 tabular-nums">
                {overview.analytics.uniqueVotersCommented} dari {overview.analytics.totalUniqueVoters} voter unik
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Rata-rata Komentar / Kartu
              </p>
              <p className="text-2xl font-bold tabular-nums text-stone-950 dark:text-white">
                {overview.analytics.avgCommentsPerCard}
              </p>
              <p className="text-[11px] text-stone-500 tabular-nums">
                {overview.analytics.totalApprovedComments} komentar di {overview.analytics.totalPublishedCommentableCards} kartu aktif
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Aktivitas Event
              </p>
              <div className="text-xs text-stone-700 dark:text-slate-300 space-y-0.5 tabular-nums pt-0.5">
                <p>Dibuka: <strong>{overview.analytics.events.comment_sheet_opened}</strong></p>
                <p>Diposting: <strong>{overview.analytics.events.comment_posted}</strong></p>
                <p>Disukai: <strong>{overview.analytics.events.comment_liked}</strong> · Dilaporkan: <strong>{overview.analytics.events.comment_reported}</strong></p>
              </div>
            </div>
          </div>

          {/* Official Kurioz Reply Composer */}
          {replyingItem && (
            <form
              onSubmit={(e) => void handleSendOfficialReply(e)}
              className="rounded-2xl bg-white dark:bg-[#121721] border-2 border-[#231535] dark:border-[#FFC83B] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-stone-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#5B45C4] dark:text-[#FFC83B]" />
                  <span>
                    Balas komentar {replyingItem.authorName} dengan badge resmi &ldquo;Kurioz&rdquo;
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => setReplyingItem(null)}
                  className="text-xs text-stone-500 hover:underline cursor-pointer"
                >
                  Batal
                </button>
              </div>
              <textarea
                rows={2}
                maxLength={280}
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder="Tulis balasan santai dari tim Kurioz (maks. 280 karakter)..."
                className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-sm"
              />
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-stone-400 tabular-nums">
                  {replyBody.length}/280
                </span>
                <button
                  type="submit"
                  disabled={sendingReply || !replyBody.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Kirim Balasan Kurioz</span>
                </button>
              </div>
            </form>
          )}

          {/* Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2 border-b border-stone-200 dark:border-slate-800 pb-3">
            <button
              type="button"
              onClick={() => setTab('queue')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                tab === 'queue'
                  ? 'bg-stone-950 dark:bg-violet-600 text-white'
                  : 'bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 text-stone-700 dark:text-slate-300'
              }`}
            >
              Komentar ditahan &amp; dilaporkan ({overview.moderationQueue.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('approved')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                tab === 'approved'
                  ? 'bg-stone-950 dark:bg-violet-600 text-white'
                  : 'bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 text-stone-700 dark:text-slate-300'
              }`}
            >
              Komentar tayang ({overview.recentApproved.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('banned')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                tab === 'banned'
                  ? 'bg-stone-950 dark:bg-violet-600 text-white'
                  : 'bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 text-stone-700 dark:text-slate-300'
              }`}
            >
              User diblokir ({overview.bannedUsers.length})
            </button>
          </div>

          {/* Tab Content */}
          {tab === 'queue' && (
            <div className="space-y-3">
              {overview.moderationQueue.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-10 text-center space-y-2">
                  <MessageSquare className="w-8 h-8 mx-auto text-emerald-500" />
                  <p className="text-sm font-bold text-stone-900 dark:text-white">
                    Antrean moderasi bersih
                  </p>
                  <p className="text-xs text-stone-500 dark:text-slate-400">
                    Tidak ada komentar yang ditahan filter otomatis atau dilaporkan saat ini.
                  </p>
                </div>
              ) : (
                overview.moderationQueue.map((item) => renderCommentCard(item, true))
              )}
            </div>
          )}

          {tab === 'approved' && (
            <div className="space-y-3">
              {overview.recentApproved.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-10 text-center text-xs text-stone-500">
                  Belum ada komentar yang tayang.
                </div>
              ) : (
                overview.recentApproved.map((item) => renderCommentCard(item, false))
              )}
            </div>
          )}

          {tab === 'banned' && (
            <div className="space-y-3">
              {overview.bannedUsers.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-10 text-center text-xs text-stone-500">
                  Tidak ada user yang diblokir dari kolom komentar.
                </div>
              ) : (
                overview.bannedUsers.map((u) => (
                  <div
                    key={u.userId}
                    className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-stone-950 dark:text-white">
                        {u.nickname}
                      </p>
                      <p className="text-xs text-stone-500 dark:text-slate-400">
                        {u.bannedReason || 'Diblokir dari komentar'} · {u.commentCount} komentar
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === `ban:${u.userId}`}
                      onClick={() => void handleToggleBan(u.userId, false)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Buka blokir</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
