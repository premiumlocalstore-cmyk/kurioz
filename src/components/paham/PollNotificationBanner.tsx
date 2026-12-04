import { AnimatePresence, motion } from 'motion/react';
import { Bell, X, ArrowRight } from 'lucide-react';
import type { CuratedArticle } from '../../data/curatedArticles';

export interface PollMilestoneNotification {
  id: string;
  article: CuratedArticle;
  title: string;
  body: string;
}

interface PollNotificationBannerProps {
  notification: PollMilestoneNotification | null;
  onOpen: (notification: PollMilestoneNotification) => void;
  onDismiss: () => void;
}

export function PollNotificationBanner({
  notification,
  onOpen,
  onDismiss,
}: PollNotificationBannerProps) {
  return (
    <AnimatePresence>
      {notification && (
        <motion.div
          initial={{ opacity: 0, y: -18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -18, scale: 0.96 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          role="status"
          aria-live="polite"
          className="fixed top-16 lg:top-5 right-4 left-4 sm:left-auto sm:w-[390px] z-50 rounded-[24px] bg-white/95 dark:bg-[#181320]/95 backdrop-blur-xl border border-[#12101A]/10 dark:border-[#C4CEFF]/30 shadow-[0_18px_40px_rgba(0,0,0,0.3)] p-3.5 flex items-start gap-3"
        >
          <span className="w-9 h-9 rounded-full bg-[#FFE27A] text-[#12101A] flex items-center justify-center shrink-0 mt-0.5">
            <Bell className="w-4 h-4" />
          </span>

          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-[11px] font-bold text-[#5C4FD6] dark:text-[#C4CEFF]">
              {notification.title}
            </p>
            <p className="text-xs font-semibold text-[#12101A] dark:text-[#F8F7FB] leading-snug">
              {notification.body}
            </p>
            <button
              type="button"
              onClick={() => onOpen(notification)}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#12101A] dark:text-[#F9C6EE] hover:underline pt-0.5 cursor-pointer"
            >
              <span>Lihat hasil poll</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Tutup notifikasi poll"
            className="w-7 h-7 rounded-full text-[#7E7891] hover:bg-[#F2EFF9] dark:hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
