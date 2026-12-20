import type { AppView } from '../types';

import { SUPPORT_EMAIL } from '../config';

export { SUPPORT_EMAIL };

interface FooterProps {
  onNavigate: (view: AppView) => void;
  onOpenCookiePreferences: () => void;
}

export function Footer({ onNavigate, onOpenCookiePreferences }: FooterProps) {
  return (
    <footer className="mt-12 border-t border-[#DCE4EE] bg-white">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('feed')}
            className="font-display font-bold text-[#0B5ED7] tracking-tight cursor-pointer"
          >
            HIIDOCTORS
          </button>
          <span aria-hidden="true">·</span>
          <span>© 2026 HIIDOCTORS</span>
        </div>

        <nav
          aria-label="Legal and support"
          className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2"
        >
          <button
            type="button"
            onClick={() => onNavigate('blogs')}
            className="hover:text-[#0F172A] hover:underline cursor-pointer"
          >
            Blogs
          </button>
          <button
            type="button"
            onClick={() => onNavigate('privacy')}
            className="hover:text-[#0F172A] hover:underline cursor-pointer"
          >
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => onNavigate('terms')}
            className="hover:text-[#0F172A] hover:underline cursor-pointer"
          >
            Terms &amp; Conditions
          </button>
          <button
            type="button"
            onClick={() => onNavigate('cookies')}
            className="hover:text-[#0F172A] hover:underline cursor-pointer"
          >
            Cookie Policy
          </button>
          <button
            type="button"
            onClick={onOpenCookiePreferences}
            className="hover:text-[#0F172A] hover:underline cursor-pointer"
          >
            Cookie Preferences
          </button>
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="hover:text-[#0B5ED7] hover:underline"
          >
            {SUPPORT_EMAIL}
          </a>
        </nav>
      </div>
    </footer>
  );
}
