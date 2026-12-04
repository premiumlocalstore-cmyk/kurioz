import { X, Bell, BellRing, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import type { BreakingAlertItem } from '../types/news';
import { formatRelativeTime } from '../utils/format';

interface AlertsDrawerProps {
  open: boolean;
  onClose: () => void;
  alerts: BreakingAlertItem[];
  pushPermission: NotificationPermission | 'unsupported';
  alertsEnabled: boolean;
  onTogglePushNotifications: () => void;
  onSelectArticleId: (articleId: number) => void;
}

export function AlertsDrawer({
  open,
  onClose,
  alerts,
  pushPermission,
  alertsEnabled,
  onTogglePushNotifications,
  onSelectArticleId,
}: AlertsDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Breaking news alerts"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-[#111622] h-full border-l border-stone-200 dark:border-slate-800 flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-5 border-b border-stone-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <BellRing className="w-5 h-5 text-red-700 dark:text-red-400" />
            <h2 className="font-serif text-xl font-semibold text-stone-950 dark:text-slate-50">
              Breaking Alerts
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close alerts panel"
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Browser Push Notification Controls */}
        <div className="px-6 py-4 bg-stone-50 dark:bg-slate-900/70 border-b border-stone-200 dark:border-slate-800">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-stone-900 dark:text-slate-100">
                Desktop Push Alerts
              </p>
              <p className="mt-0.5 text-xs text-stone-600 dark:text-slate-400 leading-relaxed">
                Receive instant plain-language notifications whenever a breaking briefing hits the live wire.
              </p>
            </div>
            <button
              type="button"
              onClick={onTogglePushNotifications}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer min-h-[38px] ${
                alertsEnabled && pushPermission === 'granted'
                  ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                  : 'bg-stone-950 text-white hover:bg-stone-800 dark:bg-blue-600 dark:hover:bg-blue-500'
              }`}
            >
              {alertsEnabled && pushPermission === 'granted' ? 'Alerts On' : 'Enable Push'}
            </button>
          </div>
          {pushPermission === 'denied' && (
            <p className="mt-2 text-xs text-red-700 dark:text-red-400">
              Browser notifications are currently blocked in your site settings. In-app live breaking banners remain active.
            </p>
          )}
          {alertsEnabled && pushPermission === 'granted' && (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Push alerts active for live breaking dispatches.</span>
            </p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-stone-200 dark:divide-slate-800">
          {alerts.length === 0 ? (
            <div className="px-6 py-12 text-center text-stone-500 dark:text-slate-400">
              <Bell className="w-8 h-8 mx-auto mb-3 opacity-40" />
              <p className="text-sm">No breaking alerts at the moment.</p>
            </div>
          ) : (
            alerts.map((alert) => (
              <div key={alert.id} className="px-6 py-5 hover:bg-stone-50 dark:hover:bg-slate-800/40 transition-colors">
                <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-slate-400">
                  <span className="font-semibold text-red-700 dark:text-red-400">Breaking</span>
                  <span aria-hidden="true">·</span>
                  <span>{alert.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{formatRelativeTime(alert.createdAt)}</span>
                </div>
                <h3 className="mt-1.5 font-serif text-lg font-semibold text-stone-950 dark:text-slate-100 leading-snug">
                  {alert.headline}
                </h3>
                <p className="mt-1.5 text-sm text-stone-600 dark:text-slate-300 leading-relaxed">
                  {alert.summary}
                </p>
                {alert.articleId && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectArticleId(alert.articleId!);
                      onClose();
                    }}
                    className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    <span>Read plain-language briefing</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
