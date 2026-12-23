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
      className="fixed bottom-[calc(3.5rem+env(safe-area-inset-bottom))] lg:bottom-0 inset-x-0 z-40 bg-white border-t border-[#CBD5E1] shadow-sm"
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-[#334155]">
        <p className="text-center sm:text-left leading-snug">
          We use essential storage for Google sign-in and your preferences.{' '}
          <button
            type="button"
            onClick={() => onNavigate('cookies')}
            className="text-[#0B5ED7] font-medium hover:underline cursor-pointer"
          >
            Cookie Policy
          </button>
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onChoose('essential')}
            className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-[#334155] font-medium hover:bg-[#F4F7FB] transition-colors cursor-pointer whitespace-nowrap"
          >
            Essential Only
          </button>
          <button
            type="button"
            onClick={() => onChoose('all')}
            className="px-3 py-1.5 rounded-lg bg-[#0B5ED7] text-white font-medium hover:bg-[#084298] transition-colors cursor-pointer whitespace-nowrap"
          >
            Accept All
          </button>
        </div>
      </div>
    </div>
  );
}
