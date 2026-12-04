import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { DemoLoginPanel, type DemoAuthSessionPayload, type EndUserAuth } from './DemoLoginPanel';
import {
  Check,
  Clock,
  CornerDownRight,
  Edit3,
  Flag,
  Heart,
  Loader2,
  LogIn,
  MessageCircle,
  MoreHorizontal,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { PublicDebateFeedCard } from './DebatePollCard';
import {
  COMMENT_COMMUNITY_RULES,
  COMMENT_MAX_LENGTH,
  COMMENT_REPORT_REASONS,
  extractFirstNameOnly,
  formatCommentRelativeTimeId,
  getTeamColorPalette,
  type CommentReportReason,
  type CommentSheetPayload,
  type CommentSortMode,
  type PublicDebateComment,
} from '../../lib/debateCommentTypes';
import { triggerHapticLight } from '../../lib/haptics';
import { getMembershipLevelById } from '../../lib/pointsSystem';
import { buildDeviceAuthHeaders, getDeviceIdentitySync } from '../../lib/anonymousId';
import { MOTION_DURATION, MOTION_EASE, SPRING_SOFT } from '../../lib/motionTokens';

interface CommentBottomSheetProps {
  card: PublicDebateFeedCard;
  anonymousId: string;
  firebaseUser: EndUserAuth | null;
  authLoading?: boolean;
  onGoogleSignIn: () => Promise<void>;
  onDemoSignIn?: (session: DemoAuthSessionPayload) => Promise<void>;
  onClose: () => void;
  onApprovedCountChange?: (cardId: string, newCount: number) => void;
}

const LOCAL_RULES_ACK_KEY = 'kurioz_comment_rules_ack_v1';

function readLocalRulesAck(): boolean {
  try {
    return localStorage.getItem(LOCAL_RULES_ACK_KEY) === '1';
  } catch {
    return false;
  }
}

export function CommentBottomSheet({
  card,
  anonymousId,
  firebaseUser,
  authLoading = false,
  onGoogleSignIn,
  onDemoSignIn,
  onClose,
  onApprovedCountChange,
}: CommentBottomSheetProps) {
  const prefersReducedMotion = useReducedMotion();
  const [demoLoginOpen, setDemoLoginOpen] = useState(false);
  const [sort, setSort] = useState<CommentSortMode>('newest');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<CommentSheetPayload | null>(null);

  const [body, setBody] = useState('');
  const [replyingTo, setReplyingTo] = useState<{ id: string; authorName: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [composerNotice, setComposerNotice] = useState<{
    type: 'ok' | 'warn' | 'err';
    text: string;
  } | null>(null);
  const [cooldownLeft, setCooldownLeft] = useState(0);

  // Nickname inline edit
  const [editingNickname, setEditingNickname] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState('');
  const [savingNickname, setSavingNickname] = useState(false);

  // Community rules first-time card
  const [rulesDismissedLocal, setRulesDismissedLocal] = useState<boolean>(() => readLocalRulesAck());

  // Overflow menu & in-app report bottom sheet
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [reportingCommentId, setReportingCommentId] = useState<string | null>(null);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportToast, setReportToast] = useState<string | null>(null);

  // C6: Track newly posted comment id (1s team-color highlight) & like pop animation
  const [highlightedCommentId, setHighlightedCommentId] = useState<string | null>(null);
  const [justLikedId, setJustLikedId] = useState<string | null>(null);

  // C6: Drag-down-to-close (>30% height)
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [sheetDragY, setSheetDragY] = useState(0);
  const [isDraggingSheet, setIsDraggingSheet] = useState(false);
  const sheetDragStartRef = useRef<{ pointerId: number; startY: number } | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const eventLoggedRef = useRef(false);

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const deviceHeaders = buildDeviceAuthHeaders(getDeviceIdentitySync());
    if (!firebaseUser) return deviceHeaders;
    try {
      const token = await firebaseUser.getIdToken();
      return { ...deviceHeaders, Authorization: `Bearer ${token}` };
    } catch {
      return deviceHeaders;
    }
  }, [firebaseUser]);

  const fetchComments = useCallback(
    async (sortMode: CommentSortMode) => {
      setLoading(true);
      setError(null);
      try {
        const authHeaders = await getAuthHeaders();
        const qs = new URLSearchParams({
          sort: sortMode,
        });
        const res = await fetch(
          `/api/public/poll-cards/${encodeURIComponent(card.id)}/comments?${qs.toString()}`,
          { headers: authHeaders }
        );
        const data = (await res.json().catch(() => ({}))) as CommentSheetPayload & {
          error?: string;
        };
        if (!res.ok) {
          setError(data.error || 'Gagal memuat komentar.');
          return;
        }
        setPayload(data);
        setCooldownLeft(data.viewer.cooldownSecondsLeft || 0);
        if (data.viewer.nickname) {
          setNicknameDraft(data.viewer.nickname);
        } else if (firebaseUser?.displayName) {
          setNicknameDraft(extractFirstNameOnly(firebaseUser.displayName));
        }
        onApprovedCountChange?.(card.id, data.totalApprovedCount);
      } catch {
        setError('Koneksi terganggu saat memuat komentar.');
      } finally {
        setLoading(false);
      }
    },
    [anonymousId, card.id, firebaseUser?.displayName, getAuthHeaders, onApprovedCountChange]
  );

  // Initial load + refetch on sort or login change
  useEffect(() => {
    void fetchComments(sort);
  }, [fetchComments, sort]);

  // Fire comment_sheet_opened analytics event once per open
  useEffect(() => {
    if (eventLoggedRef.current) return;
    eventLoggedRef.current = true;
    void (async () => {
      try {
        const authHeaders = await getAuthHeaders();
        await fetch(`/api/public/poll-cards/${encodeURIComponent(card.id)}/comments/event`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify({ event: 'comment_sheet_opened', anonymousId }),
        });
      } catch {
        // non-blocking analytics
      }
    })();
  }, [anonymousId, card.id, getAuthHeaders]);

  // Lock body scroll & Escape key close
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (reportingCommentId) {
          setReportingCommentId(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, reportingCommentId]);

  const handleDragPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    sheetDragStartRef.current = { pointerId: e.pointerId, startY: e.clientY };
    setIsDraggingSheet(true);
  };

  const handleDragPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = sheetDragStartRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    const dy = Math.max(0, e.clientY - st.startY);
    setSheetDragY(dy);
  };

  const handleDragPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = sheetDragStartRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    sheetDragStartRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const sheetHeight = sheetRef.current?.clientHeight || 500;
    const shouldClose = sheetDragY > sheetHeight * 0.3;
    setIsDraggingSheet(false);
    setSheetDragY(0);
    if (shouldClose) {
      onClose();
    }
  };

  // Cooldown 1s ticker
  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const t = window.setInterval(() => {
      setCooldownLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [cooldownLeft]);

  const handleAcknowledgeRules = async () => {
    setRulesDismissedLocal(true);
    try {
      localStorage.setItem(LOCAL_RULES_ACK_KEY, '1');
    } catch {
      // ignore
    }
    if (firebaseUser) {
      try {
        const authHeaders = await getAuthHeaders();
        await fetch('/api/public/reader/comment-profile', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify({ rulesAccepted: true }),
        });
        setPayload((prev) =>
          prev ? { ...prev, viewer: { ...prev.viewer, rulesAccepted: true } } : prev
        );
      } catch {
        // non-blocking
      }
    }
  };

  const handleSaveNickname = async () => {
    if (!firebaseUser) return;
    const clean = nicknameDraft.trim();
    if (clean.length < 2 || clean.includes('@')) {
      setComposerNotice({
        type: 'err',
        text: 'Nama panggilan minimal 2 karakter dan tidak boleh berupa email.',
      });
      return;
    }
    setSavingNickname(true);
    setComposerNotice(null);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch('/api/public/reader/comment-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ nickname: clean }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        profile?: { nickname: string };
      };
      if (!res.ok || !data.ok) {
        setComposerNotice({ type: 'err', text: data.error || 'Gagal menyimpan nama.' });
        return;
      }
      const nextName = data.profile?.nickname || clean;
      setNicknameDraft(nextName);
      setPayload((prev) =>
        prev ? { ...prev, viewer: { ...prev.viewer, nickname: nextName } } : prev
      );
      setEditingNickname(false);
      setComposerNotice({ type: 'ok', text: `Nama tampil diperbarui menjadi "${nextName}".` });
    } catch {
      setComposerNotice({ type: 'err', text: 'Gagal menyimpan nama panggilan.' });
    } finally {
      setSavingNickname(false);
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || submitting) return;
    const trimmed = body.trim();
    if (!trimmed) return;

    setSubmitting(true);
    setComposerNotice(null);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch(`/api/public/poll-cards/${encodeURIComponent(card.id)}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          body: trimmed,
          parentId: replyingTo?.id ?? null,
          anonymousId,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        pendingReview?: boolean;
        cooldownSecondsLeft?: number;
        comment?: { id?: string };
      };
      if (!res.ok || !data.ok) {
        if (typeof data.cooldownSecondsLeft === 'number' && data.cooldownSecondsLeft > 0) {
          setCooldownLeft(data.cooldownSecondsLeft);
        }
        setComposerNotice({ type: 'err', text: data.error || 'Gagal mengirim komentar.' });
        return;
      }

      triggerHapticLight();
      setBody('');
      setReplyingTo(null);
      setRulesDismissedLocal(true);
      try {
        localStorage.setItem(LOCAL_RULES_ACK_KEY, '1');
      } catch {
        // ignore
      }

      if (data.pendingReview) {
        setComposerNotice({
          type: 'warn',
          text: 'Komentarmu ditahan untuk moderasi dan sementara hanya terlihat olehmu.',
        });
      } else {
        setComposerNotice(null);
      }
      await fetchComments(sort);
      if (data.comment?.id) {
        setHighlightedCommentId(data.comment.id);
        window.setTimeout(() => {
          setHighlightedCommentId((prev) => (prev === data.comment?.id ? null : prev));
        }, 1050);
      }
    } catch {
      setComposerNotice({ type: 'err', text: 'Gagal mengirim komentar. Coba lagi.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleLike = async (commentId: string) => {
    if (!firebaseUser) {
      setComposerNotice({ type: 'warn', text: 'Masuk dengan Google dulu untuk menyukai komentar.' });
      return;
    }
    triggerHapticLight();
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch(
        `/api/public/poll-cards/${encodeURIComponent(card.id)}/comments/${encodeURIComponent(commentId)}/like`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify({ anonymousId }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        liked?: boolean;
        likesCount?: number;
      };
      if (!res.ok || !data.ok) return;

      if (data.liked) {
        setJustLikedId(commentId);
        window.setTimeout(() => {
          setJustLikedId((prev) => (prev === commentId ? null : prev));
        }, 320);
      }

      const patchComment = (c: PublicDebateComment): PublicDebateComment => {
        if (c.id === commentId) {
          return {
            ...c,
            likedByMe: Boolean(data.liked),
            likesCount: data.likesCount ?? c.likesCount,
          };
        }
        return {
          ...c,
          replies: c.replies.map(patchComment),
        };
      };
      setPayload((prev) =>
        prev ? { ...prev, comments: prev.comments.map(patchComment) } : prev
      );
    } catch {
      // ignore transient error
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!firebaseUser) return;
    setOpenMenuId(null);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch(
        `/api/public/poll-cards/${encodeURIComponent(card.id)}/comments/${encodeURIComponent(commentId)}`,
        {
          method: 'DELETE',
          headers: authHeaders,
        }
      );
      if (res.ok) {
        triggerHapticLight();
        await fetchComments(sort);
      }
    } catch {
      // ignore
    }
  };

  const handleReportComment = async (commentId: string, reason: CommentReportReason) => {
    if (!firebaseUser || reportSubmitting) return;
    setReportSubmitting(true);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch(
        `/api/public/poll-cards/${encodeURIComponent(card.id)}/comments/${encodeURIComponent(commentId)}/report`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify({ reason, anonymousId }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        autoHidden?: boolean;
        error?: string;
      };
      setReportingCommentId(null);
      setOpenMenuId(null);
      if (!res.ok || !data.ok) {
        setReportToast(data.error || 'Gagal mengirim laporan.');
      } else {
        setReportToast(
          data.autoHidden
            ? 'Laporan diterima. Komentar ini disembunyikan sementara untuk review.'
            : 'Laporan diterima. Terima kasih sudah bantu jaga obrolan tetap nyaman.'
        );
        await fetchComments(sort);
      }
      window.setTimeout(() => setReportToast(null), 3500);
    } catch {
      setReportToast('Gagal mengirim laporan.');
    } finally {
      setReportSubmitting(false);
    }
  };

  const emptyPromptTeamName = useMemo(() => {
    if (payload?.userTeam?.teamName) return payload.userTeam.teamName;
    if (payload?.teamSummary?.[0]?.teamName) return payload.teamSummary[0].teamName;
    return 'Kamu';
  }, [payload]);

  const showRulesCard =
    !rulesDismissedLocal && (!payload?.viewer.isLoggedIn || !payload?.viewer.rulesAccepted);

  const renderCommentItem = (comment: PublicDebateComment, isReply = false) => {
    const teamPalette = getTeamColorPalette(comment.teamOptionId);
    const isMenuOpen = openMenuId === comment.id;
    const isNewlyPosted = highlightedCommentId === comment.id;
    const teamTintHex =
      comment.teamOptionId === 'B'
        ? 'rgba(240, 90, 60, 0.16)'
        : comment.teamOptionId === 'C'
          ? 'rgba(47, 127, 232, 0.16)'
          : comment.teamOptionId === 'D'
            ? 'rgba(20, 160, 127, 0.16)'
            : 'rgba(107, 75, 245, 0.16)';

    return (
      <div
        key={comment.id}
        style={
          isNewlyPosted
            ? ({ '--kurioz-team-tint': teamTintHex } as React.CSSProperties)
            : undefined
        }
        className={`${
          isReply
            ? 'pl-3.5 ml-3 border-l-2 border-[#231535]/10 dark:border-white/12 pt-2.5'
            : 'py-3.5 border-b border-[#231535]/8 dark:border-white/[0.08] last:border-b-0'
        } ${isNewlyPosted ? 'kurioz-new-comment-highlight rounded-xl px-2 -mx-2' : ''}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="text-[13.5px] font-bold text-[#1A1226] dark:text-[#F8F7FB] truncate max-w-[140px]">
              {comment.authorName}
            </span>

            {!comment.isAdmin && comment.authorLevel && comment.authorLevel !== 'penonton' && (
              (() => {
                const lvl = getMembershipLevelById(comment.authorLevel);
                return (
                  <span
                    className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${lvl.commentBadgeClasses}`}
                    title={`Level ${lvl.name}`}
                  >
                    {lvl.name}
                  </span>
                );
              })()
            )}

            {comment.isAdmin ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#231535] text-[#FFC83B] dark:bg-[#FFC83B] dark:text-[#1A1226]">
                <ShieldCheck className="w-3 h-3" />
                <span>Kurioz</span>
              </span>
            ) : (
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${teamPalette.badgeClass}`}
              >
                {comment.teamName}
              </span>
            )}

            <span className="text-[11.5px] text-[#766E8F] dark:text-[#9F97B8]">
              · {formatCommentRelativeTimeId(comment.createdAt)}
            </span>

            {comment.pendingReview && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                <Clock className="w-2.5 h-2.5" />
                <span>Menunggu review</span>
              </span>
            )}
          </div>

          {/* Overflow menu ⋯ */}
          <div className="relative shrink-0">
            <button
              type="button"
              aria-label="Menu komentar"
              onClick={() => {
                setOpenMenuId(isMenuOpen ? null : comment.id);
                setReportingCommentId(null);
              }}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#766E8F] dark:text-[#9F97B8] hover:bg-[#231535]/6 dark:hover:bg-white/10 cursor-pointer"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {isMenuOpen && (
              <div className="absolute right-0 top-8 z-20 min-w-[140px] rounded-xl bg-white dark:bg-[#241B35] border border-[#231535]/12 dark:border-white/12 shadow-lg py-1">
                {comment.isOwn ? (
                  <button
                    type="button"
                    onClick={() => void handleDeleteComment(comment.id)}
                    className="w-full px-3 py-2 text-left text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (!firebaseUser) {
                        setOpenMenuId(null);
                        setComposerNotice({
                          type: 'warn',
                          text: 'Masuk dengan Google dulu untuk melaporkan komentar.',
                        });
                        return;
                      }
                      setOpenMenuId(null);
                      setReportingCommentId(comment.id);
                    }}
                    className="w-full px-3 py-2 text-left text-xs font-semibold text-[#2F2744] dark:text-[#E5E0F5] hover:bg-[#F5F1FF] dark:hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>{comment.reportedByMe ? 'Sudah dilaporkan' : 'Laporkan'}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <p className="mt-1.5 text-[14px] leading-[1.5] text-[#261E38] dark:text-[#ECE8F8] whitespace-pre-line break-words">
          {comment.body}
        </p>

        {/* Action row: Like (icon pop + vertical-slide count) + Balas (1 level only!) */}
        {!comment.pendingReview && (
          <div className="mt-2 flex items-center gap-4">
            <button
              type="button"
              onClick={() => void handleToggleLike(comment.id)}
              aria-pressed={comment.likedByMe}
              className={`kurioz-icon-btn inline-flex items-center gap-1.5 text-[12.5px] font-semibold transition-colors cursor-pointer min-h-[32px] ${
                comment.likedByMe
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-[#6B6384] dark:text-[#A49CC0] hover:text-[#1A1226] dark:hover:text-white'
              }`}
            >
              <motion.span
                animate={
                  !prefersReducedMotion && justLikedId === comment.id
                    ? { scale: [1, 1.3, 1] }
                    : { scale: 1 }
                }
                transition={{ type: 'tween', duration: 0.26, times: [0, 0.5, 1], ease: MOTION_EASE.out }}
                className="inline-flex"
              >
                <Heart className={`w-3.5 h-3.5 ${comment.likedByMe ? 'fill-current' : ''}`} />
              </motion.span>
              <span className="relative inline-flex overflow-hidden h-[18px] items-center tabular-nums">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={comment.likesCount}
                    initial={prefersReducedMotion ? { opacity: 0 } : { y: 8, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { y: -8, opacity: 0 }}
                    transition={{ duration: 0.16, ease: MOTION_EASE.out }}
                    className="inline-block"
                  >
                    {comment.likesCount > 0 ? comment.likesCount : 'Suka'}
                  </motion.span>
                </AnimatePresence>
              </span>
            </button>

            {!isReply && (
              <button
                type="button"
                onClick={() => {
                  if (!firebaseUser) {
                    setComposerNotice({
                      type: 'warn',
                      text: 'Masuk dengan Google dulu untuk membalas komentar.',
                    });
                    return;
                  }
                  setReplyingTo({ id: comment.id, authorName: comment.authorName });
                  textareaRef.current?.focus();
                }}
                className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#6B6384] dark:text-[#A49CC0] hover:text-[#1A1226] dark:hover:text-white transition-colors cursor-pointer min-h-[32px]"
              >
                <CornerDownRight className="w-3.5 h-3.5" />
                <span>Balas</span>
              </button>
            )}
          </div>
        )}

        {/* 1-level replies */}
        {!isReply && comment.replies.length > 0 && (
          <div className="mt-2 space-y-1">
            {comment.replies.map((reply) => renderCommentItem(reply, true))}
          </div>
        )}
      </div>
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: prefersReducedMotion ? 0.12 : MOTION_DURATION.base / 1000 }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Komentar untuk ${card.title}`}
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
        className="relative w-full max-w-[520px] max-h-[88dvh] bg-white dark:bg-[#191324] rounded-t-[28px] sm:rounded-[28px] border border-[#231535]/10 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Drag handle (interactive drag-down-to-close >30%) */}
        <div
          onPointerDown={handleDragPointerDown}
          onPointerMove={handleDragPointerMove}
          onPointerUp={handleDragPointerUp}
          onPointerCancel={handleDragPointerUp}
          className="pt-2.5 pb-2 flex justify-center sm:hidden shrink-0 touch-none cursor-grab active:cursor-grabbing"
          aria-hidden="true"
        >
          <span className="w-10 h-1.5 rounded-full bg-[#231535]/20 dark:bg-white/20" />
        </div>

        {/* Header: Title + Team comment summary + Close */}
        <div className="px-4 sm:px-5 pt-2 sm:pt-4 pb-3 border-b border-[#231535]/10 dark:border-white/10 shrink-0 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#6D4CC9] dark:text-[#C8B6FF]">
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Obrolan ({(payload?.totalApprovedCount ?? card.commentCount ?? 0).toLocaleString('id-ID')})
                </span>
              </div>
              <h2 className="font-display text-[16px] font-bold text-[#1A1226] dark:text-[#F8F7FB] leading-snug line-clamp-2 mt-0.5">
                {card.title}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup komentar"
              className="w-10 h-10 -mr-1 rounded-full flex items-center justify-center text-[#5E5673] dark:text-[#B4ADC9] hover:bg-[#231535]/6 dark:hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Team comment count summary (e.g. "Tim Tebal 12 · Tim Kriuk 9") */}
          {payload && payload.teamSummary.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] font-semibold text-[#3C3454] dark:text-[#DDD7EE]">
              {payload.teamSummary.map((team, idx) => {
                const pal = getTeamColorPalette(team.optionId);
                return (
                  <span key={team.optionId} className="inline-flex items-center gap-1.5">
                    {idx > 0 && <span className="text-[#9A92B2] mr-1">·</span>}
                    <span className={`w-2 h-2 rounded-full ${pal.dotBg}`} aria-hidden="true" />
                    <span>{team.teamName}</span>
                    <span className="tabular-nums text-[#6B6384] dark:text-[#AFA8C7]">
                      {team.count}
                    </span>
                  </span>
                );
              })}
            </div>
          )}

          {/* Sort Tabs: Terbaru (default) & Paling disukai */}
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => setSort('newest')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer min-h-[34px] ${
                sort === 'newest'
                  ? 'bg-[#231535] text-white dark:bg-[#FFC83B] dark:text-[#1A1226]'
                  : 'bg-[#F3F0FA] dark:bg-white/[0.07] text-[#5E5673] dark:text-[#B8B0CE]'
              }`}
            >
              Terbaru
            </button>
            <button
              type="button"
              onClick={() => setSort('most_liked')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer min-h-[34px] ${
                sort === 'most_liked'
                  ? 'bg-[#231535] text-white dark:bg-[#FFC83B] dark:text-[#1A1226]'
                  : 'bg-[#F3F0FA] dark:bg-white/[0.07] text-[#5E5673] dark:text-[#B8B0CE]'
              }`}
            >
              Paling disukai
            </button>
          </div>
        </div>

        {/* Report feedback banner */}
        {reportToast && (
          <div className="px-4 py-2 bg-[#F5F1FF] dark:bg-[#241B35] border-b border-[#C8B6FF]/40 text-xs font-semibold text-[#3C2B66] dark:text-[#DFD5FF] shrink-0">
            {reportToast}
          </div>
        )}

        {/* Scrollable Comment List */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-2">
          {/* First-time "Aturan ngobrol" 3-point card */}
          {showRulesCard && (
            <div className="my-2.5 rounded-2xl bg-[#FAF8FF] dark:bg-[#231B33] border border-[#C8B6FF]/50 dark:border-[#C8B6FF]/20 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12.5px] font-bold text-[#4C2FA0] dark:text-[#D6C7FF]">
                  Aturan ngobrol di Kurioz
                </p>
                <button
                  type="button"
                  onClick={() => void handleAcknowledgeRules()}
                  className="px-2.5 py-1 rounded-full bg-[#231535] text-white dark:bg-[#FFC83B] dark:text-[#1A1226] text-[11px] font-bold cursor-pointer"
                >
                  Siap, paham
                </button>
              </div>
              <ol className="space-y-1 text-[12.5px] text-[#3B3354] dark:text-[#DDD7EE] list-decimal list-inside">
                {COMMENT_COMMUNITY_RULES.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ol>
            </div>
          )}

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-[#6B6384] dark:text-[#AFA8C7]">
              <Loader2 className="w-5 h-5 animate-spin text-[#6D4CC9]" />
              <span>Memuat obrolan...</span>
            </div>
          ) : error ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">{error}</p>
            </div>
          ) : !payload || payload.comments.length === 0 ? (
            <div className="py-12 text-center space-y-1.5">
              <p className="font-display text-[16px] font-bold text-[#1A1226] dark:text-[#F8F7FB]">
                {emptyPromptTeamName}, apa alasanmu?
              </p>
              <p className="text-[13px] text-[#6B6384] dark:text-[#AFA8C7] max-w-xs mx-auto">
                Jadi yang pertama cerita kenapa kamu pilih jawaban ini.
              </p>
            </div>
          ) : (
            <div>{payload.comments.map((c) => renderCommentItem(c, false))}</div>
          )}
        </div>

        {/* Footer Composer (Login required to comment; voting remains no-login; 0 points!) */}
        <div className="px-4 sm:px-5 py-3 border-t border-[#231535]/10 dark:border-white/10 bg-[#FAF9FE] dark:bg-[#140F1E] shrink-0 space-y-2 pb-[calc(12px+env(safe-area-inset-bottom))]">
          {composerNotice && (
            <div
              className={`rounded-xl px-3 py-2 text-[12px] font-semibold ${
                composerNotice.type === 'err'
                  ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                  : composerNotice.type === 'warn'
                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
              }`}
            >
              {composerNotice.text}
            </div>
          )}

          {!firebaseUser ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <p className="text-[13.5px] font-semibold text-[#261E38] dark:text-[#ECE8F8]">
                  Masuk untuk ikut ngobrol
                </p>
                <div className="flex items-center gap-2">
                  {import.meta.env.DEV && onDemoSignIn && !demoLoginOpen && (
                    <button
                      type="button"
                      data-testid="comment-demo-login-toggle"
                      onClick={() => setDemoLoginOpen(true)}
                      className="px-3 py-2 rounded-full border border-[#231535]/15 dark:border-white/20 text-[#231535] dark:text-[#ECE8F8] text-xs font-semibold cursor-pointer min-h-[42px]"
                    >
                      Akun demo
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={() => void onGoogleSignIn()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#FFC83B] hover:brightness-95 text-[#1A1226] text-xs font-bold cursor-pointer min-h-[42px] disabled:opacity-60"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Masuk dengan Google</span>
                  </button>
                </div>
              </div>
              {import.meta.env.DEV && onDemoSignIn && demoLoginOpen && (
                <DemoLoginPanel
                  compact
                  onSuccess={async (session) => {
                    await onDemoSignIn(session);
                    setDemoLoginOpen(false);
                  }}
                  onCancel={() => setDemoLoginOpen(false)}
                />
              )}
            </div>
          ) : payload?.viewer.isBanned ? (
            <p className="text-[12.5px] font-medium text-[#6B6384] dark:text-[#AFA8C7] text-center py-1">
              Akunmu sementara tidak dapat berkomentar. Kamu tetap bisa ikut polling seperti biasa.
            </p>
          ) : (
            <form onSubmit={(e) => void handleSubmitComment(e)} className="space-y-2">
              {/* Editable nickname bar (NEVER displays email) */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                {editingNickname ? (
                  <div className="flex items-center gap-1.5 flex-1">
                    <input
                      type="text"
                      maxLength={24}
                      value={nicknameDraft}
                      onChange={(e) => setNicknameDraft(e.target.value)}
                      placeholder="Nama panggilan (2–24 kar)"
                      className="flex-1 min-w-0 px-2.5 py-1 rounded-lg border border-[#231535]/20 dark:border-white/20 bg-white dark:bg-[#191324] text-xs text-[#1A1226] dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={savingNickname}
                      onClick={() => void handleSaveNickname()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#231535] text-white dark:bg-[#FFC83B] dark:text-[#1A1226] text-[11px] font-bold cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      <span>Simpan</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNickname(false);
                        setNicknameDraft(
                          payload?.viewer.nickname || extractFirstNameOnly(firebaseUser.displayName)
                        );
                      }}
                      className="px-2 py-1 text-[11px] text-[#6B6384] cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-[#5E5673] dark:text-[#B4ADC9] min-w-0">
                    <span>Tampil sebagai:</span>
                    <strong className="text-[#1A1226] dark:text-white truncate max-w-[130px]">
                      {payload?.viewer.nickname || extractFirstNameOnly(firebaseUser.displayName)}
                    </strong>
                    {payload?.userTeam && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${
                          getTeamColorPalette(payload.userTeam.optionId).badgeClass
                        }`}
                      >
                        {payload.userTeam.teamName}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setNicknameDraft(
                          payload?.viewer.nickname || extractFirstNameOnly(firebaseUser.displayName)
                        );
                        setEditingNickname(true);
                      }}
                      className="inline-flex items-center gap-0.5 text-[#5B45C4] dark:text-[#C8B6FF] font-semibold hover:underline cursor-pointer ml-0.5"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Ubah</span>
                    </button>
                  </div>
                )}

                {payload && (
                  <span className="text-[11px] text-[#766E8F] dark:text-[#9F97B8] tabular-nums shrink-0">
                    Sisa {payload.viewer.remainingTodayOnCard}/5 hari ini
                  </span>
                )}
              </div>

              {/* Replying-to indicator */}
              {replyingTo && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#EFE9FF] dark:bg-[#241B35] text-[12px] font-semibold text-[#4C2FA0] dark:text-[#D6C7FF]">
                  <span className="truncate">Membalas {replyingTo.authorName}</span>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    aria-label="Batal membalas"
                    className="p-0.5 hover:opacity-75 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Input + Send */}
              <div className="flex items-end gap-2">
                <div className="flex-1 relative">
                  <textarea
                    ref={textareaRef}
                    rows={2}
                    maxLength={COMMENT_MAX_LENGTH}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder={
                      replyingTo
                        ? `Tulis balasan untuk ${replyingTo.authorName}...`
                        : `${emptyPromptTeamName}, tulis pendapatmu...`
                    }
                    className="w-full px-3.5 py-2.5 pr-12 rounded-2xl border border-[#231535]/15 dark:border-white/15 bg-white dark:bg-[#191324] text-[14px] text-[#1A1226] dark:text-white placeholder:text-[#867E9E] focus:outline-none focus:ring-2 focus:ring-[#FFC83B] resize-none leading-snug"
                  />
                  <span
                    className={`absolute right-3 bottom-2 text-[10.5px] tabular-nums ${
                      body.length >= COMMENT_MAX_LENGTH - 20
                        ? 'text-amber-600 dark:text-amber-400 font-bold'
                        : 'text-[#8E86A6]'
                    }`}
                  >
                    {body.length}/{COMMENT_MAX_LENGTH}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={
                    submitting ||
                    !body.trim() ||
                    cooldownLeft > 0 ||
                    (payload ? payload.viewer.remainingTodayOnCard <= 0 : false)
                  }
                  aria-label="Kirim komentar"
                  className="min-w-[46px] min-h-[46px] px-3.5 rounded-2xl bg-[#FFC83B] hover:brightness-95 text-[#1A1226] font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : cooldownLeft > 0 ? (
                    <span className="text-xs tabular-nums">{cooldownLeft}d</span>
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
        {/* Small In-App Report Bottom Sheet Modal (C6) */}
        <AnimatePresence>
          {reportingCommentId && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0.12 : 0.2 }}
              onClick={() => setReportingCommentId(null)}
              className="absolute inset-0 z-30 bg-black/45 flex items-end justify-center"
            >
              <motion.div
                initial={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
                animate={{ y: 0, opacity: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
                transition={{
                  duration: prefersReducedMotion ? 0.12 : 0.26,
                  ease: MOTION_EASE.out,
                }}
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label="Laporkan komentar"
                className="w-full rounded-t-[24px] bg-white dark:bg-[#1E172E] border-t border-[#16131F]/10 dark:border-white/12 p-4 pb-[calc(18px+env(safe-area-inset-bottom))] space-y-3 shadow-2xl"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[14.5px] font-bold text-[#16131F] dark:text-[#F8F7FB]">
                    Laporkan komentar ini
                  </p>
                  <button
                    type="button"
                    onClick={() => setReportingCommentId(null)}
                    aria-label="Batal laporkan"
                    className="kurioz-icon-btn w-8 h-8 rounded-full flex items-center justify-center text-[#6B6679] dark:text-[#A9A2BD] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-[12.5px] text-[#6B6679] dark:text-[#A9A2BD]">
                  Pilih alasan yang paling sesuai agar tim Kurioz bisa meninjau komentar ini.
                </p>
                <div className="divide-y divide-[#16131F]/[0.07] dark:divide-white/[0.08] rounded-2xl border border-[#16131F]/10 dark:border-white/10 overflow-hidden">
                  {COMMENT_REPORT_REASONS.map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      disabled={reportSubmitting}
                      onClick={() => void handleReportComment(reportingCommentId, reason)}
                      className="kurioz-menu-row w-full min-h-[46px] px-3.5 text-left text-[13.5px] font-semibold text-[#16131F] dark:text-[#F8F7FB] flex items-center justify-between cursor-pointer disabled:opacity-50"
                    >
                      <span>{reason}</span>
                      <Flag className="w-3.5 h-3.5 text-[#6B6679] dark:text-[#A9A2BD]" />
                    </button>
                  ))}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}
