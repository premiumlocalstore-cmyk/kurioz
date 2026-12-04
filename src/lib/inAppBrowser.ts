export interface InAppBrowserDetection {
  isInApp: boolean;
  appName: 'WhatsApp' | 'Instagram' | 'TikTok' | 'Facebook' | null;
  isAndroid: boolean;
  isIos: boolean;
}

export function detectInAppBrowser(userAgent?: string): InAppBrowserDetection {
  const ua =
    userAgent ??
    (typeof navigator !== 'undefined' ? navigator.userAgent || navigator.vendor || '' : '');

  const isAndroid = /Android/i.test(ua);
  const isIos = /iPhone|iPad|iPod/i.test(ua);

  if (/WhatsApp/i.test(ua)) {
    return { isInApp: true, appName: 'WhatsApp', isAndroid, isIos };
  }
  if (/Instagram/i.test(ua)) {
    return { isInApp: true, appName: 'Instagram', isAndroid, isIos };
  }
  if (/TikTok|BytedanceWebview|musical_ly|Trill/i.test(ua)) {
    return { isInApp: true, appName: 'TikTok', isAndroid, isIos };
  }
  if (/FBAN|FBAV|FB_IAB|FBIOS|FB4A/i.test(ua)) {
    return { isInApp: true, appName: 'Facebook', isAndroid, isIos };
  }

  return { isInApp: false, appName: null, isAndroid, isIos };
}

/**
 * Attempts to launch the current page in Chrome / external browser from an in-app WebView.
 * Avoids window.open() per runtime guidelines and uses anchor navigation / Android Chrome intent.
 */
export async function openCurrentPageInExternalBrowser(): Promise<'intent' | 'copied'> {
  if (typeof window === 'undefined') return 'copied';
  const currentUrl = window.location.href;
  const detection = detectInAppBrowser();

  if (detection.isAndroid) {
    try {
      const parsed = new URL(currentUrl);
      const scheme = parsed.protocol.replace(':', '') || 'https';
      const intentUrl = `intent://${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}#Intent;scheme=${scheme};package=com.android.chrome;end`;
      const a = document.createElement('a');
      a.href = intentUrl;
      a.rel = 'noopener noreferrer';
      a.click();
      return 'intent';
    } catch {
      // fall through to copy
    }
  }

  try {
    await navigator.clipboard.writeText(currentUrl);
  } catch {
    // ignore clipboard errors in restricted webviews
  }
  return 'copied';
}
