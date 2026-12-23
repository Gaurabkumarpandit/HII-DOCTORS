import type { AppView } from '../types';

export type CookieConsentChoice = 'essential' | 'all';

export const COOKIE_CONSENT_KEY = 'hiidoctors_cookie_consent_v1';

export function readStoredCookieConsent(): CookieConsentChoice | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(COOKIE_CONSENT_KEY);
    if (raw === 'essential' || raw === 'all') return raw;
    return null;
  } catch {
    return null;
  }
}

export function saveCookieConsent(choice: CookieConsentChoice): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COOKIE_CONSENT_KEY, choice);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

interface CookieConsentBannerProps {
  visible: boolean;
  onChoose: (choice: CookieConsentChoice) => void;
  onNavigate: (view: AppView) => void;
}

export function CookieConsentBanner({
  visible,
  onChoose,
  onNavigate,
}: CookieConsentBannerProps) {
  if (!visible) return null;

  return (
    <div
      role="region"
      aria-label="Cookie consent"
      className="fixed bottom-[calc(3.5rem+2px+env(safe-area-inset-bottom))] lg:bottom-0 inset-x-0 z-30 lg:z-40 bg-white/95 backdrop-blur-sm border-t border-[#DCE4EE] shadow-[0_-2px_8px_rgba(15,23,42,0.06)]"
    >
      <div className="max-w-[1280px] mx-auto px-3 sm:px-6 py-2 sm:py-2.5 flex flex-row flex-wrap sm:flex-nowrap items-center justify-between gap-x-3 gap-y-1.5 text-[11px] sm:text-xs text-[#334155]">
        <p className="leading-snug flex-1 min-w-[180px]">
          Essential storage is used for sign-in and preferences.{' '}
          <button
            type="button"
            onClick={() => onNavigate('cookies')}
            className="text-[#0B5ED7] font-medium hover:underline cursor-pointer whitespace-nowrap"
          >
            Cookie Policy
          </button>
        </p>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onChoose('essential')}
            className="px-2.5 sm:px-3 py-1.5 min-h-[34px] rounded-lg border border-[#CBD5E1] text-[#334155] font-medium hover:bg-[#F4F7FB] transition-colors cursor-pointer whitespace-nowrap"
          >
            Essential Only
          </button>
          <button
            type="button"
            onClick={() => onChoose('all')}
            className="px-2.5 sm:px-3 py-1.5 min-h-[34px] rounded-lg bg-[#0B5ED7] text-white font-medium hover:bg-[#084298] transition-colors cursor-pointer whitespace-nowrap"
          >
            Accept All
          </button>
        </div>
      </div>
    </div>
  );
}
