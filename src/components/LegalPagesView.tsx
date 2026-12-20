import { ArrowLeft, Mail } from 'lucide-react';
import type { AppView } from '../types';

export type LegalPageType = 'privacy' | 'terms' | 'cookies';

export const SUPPORT_EMAIL = 'gaurabkumarpandit9706@gmail.com';
const LAST_UPDATED = 'December 20, 2026';

interface LegalPagesViewProps {
  page: LegalPageType;
  onNavigate: (view: AppView) => void;
  onOpenCookiePreferences: () => void;
}

const LEGAL_TABS: { id: LegalPageType; label: string }[] = [
  { id: 'privacy', label: 'Privacy Policy' },
  { id: 'terms', label: 'Terms & Conditions' },
  { id: 'cookies', label: 'Cookie Policy' },
];

export function LegalPagesView({
  page,
  onNavigate,
  onOpenCookiePreferences,
}: LegalPagesViewProps) {
  return (
    <main className="max-w-[900px] mx-auto px-4 sm:px-6 py-8">
      <button
        type="button"
        onClick={() => onNavigate('feed')}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0B5ED7] mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        Back to Feed
      </button>

      <div className="bg-white border border-[#DCE4EE] rounded-xl overflow-hidden">
        <div className="px-6 sm:px-8 pt-6 border-b border-[#EEF3F8]">
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Legal documents">
            {LEGAL_TABS.map((tab) => {
              const active = tab.id === page;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onNavigate(tab.id)}
                  className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-[#0B5ED7] text-[#0B5ED7]'
                      : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <article className="px-6 sm:px-8 py-8 space-y-6 text-[#1E293B] text-[15px] leading-relaxed">
          {page === 'privacy' && (
            <>
              <header className="space-y-1.5 pb-4 border-b border-[#EEF3F8]">
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
                  Privacy Policy
                </h1>
                <p className="text-sm text-[#64748B]">
                  Effective date: {LAST_UPDATED} · HIIDOCTORS
                </p>
              </header>

              <p>
                HIIDOCTORS respects your privacy. This policy explains what information we collect
                when you use our healthcare networking website, how we use and store it, and the
                controls available to you to export or delete your data.
              </p>

              <section className="space-y-2">
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  1. Information We Collect
                </h2>
                <ul className="list-disc pl-5 space-y-1.5 text-[#334155]">
                  <li>
                    <strong>Account &amp; Sign-In Data:</strong> When you sign in with Google
                    OAuth (Firebase Authentication), we receive your display name, email address,
                    and profile photo URL to create and secure your account. We do not store
                    passwords.
                  </li>
                  <li>
                    <strong>Self-Declared Profile Information:</strong> Role choice (Doctor /
                    Clinician or General User / Patient), headline, specialty, education,
                    experience, location, languages, website, and optional self-reported career
                    counts you choose to share.
                  </li>
                  <li>
                    <strong>Community Activity:</strong> Text-only posts, hashtags, comments,
                    likes, connection requests, follows, organization pages, job listings, and
                    moderation reports.
                  </li>
                  <li>
                    <strong>Direct Messages:</strong> Messages exchanged in 1-to-1 conversations
                    between two signed-in members. Access is restricted strictly to the two
                    participants in each conversation.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  2. How We Use Information
                </h2>
                <p className="text-[#334155]">
                  We use your data strictly to operate the HIIDOCTORS platform: authenticate your
                  account, display public profiles and text-only updates, deliver direct messages
                  and notifications, support directory search, and review reported content for
                  safety. We do not sell your personal information to third parties.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  3. Data Storage, Security &amp; Retention
                </h2>
                <p className="text-[#334155]">
                  Application data is hosted on Google Firebase (Authentication and Cloud
                  Firestore) protected by encryption in transit (HTTPS/TLS) and security rules that
                  limit writes and private reads—including direct messages—to authorized accounts.
                  Do not submit sensitive patient health records (PHI/medical charts) in public
                  posts, comments, or direct messages.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  4. Your Choices &amp; Privacy Rights
                </h2>
                <p className="text-[#334155]">
                  You may edit your profile, export a JSON copy of your account data, or delete
                  your account and profile records anytime from <strong>Me → Settings</strong>. If
                  you need assistance with a privacy, GDPR, or data deletion request, contact us at{' '}
                  <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    className="text-[#0B5ED7] hover:underline font-medium"
                  >
                    {SUPPORT_EMAIL}
                  </a>
                  .
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  5. Children’s Privacy &amp; Policy Updates
                </h2>
                <p className="text-[#334155]">
                  HIIDOCTORS is intended for adults (18+) and healthcare professionals. We may
                  update this policy as features evolve; changes will appear on this page with an
                  updated effective date.
                </p>
              </section>
            </>
          )}

          {page === 'terms' && (
            <>
              <header className="space-y-1.5 pb-4 border-b border-[#EEF3F8]">
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
                  Terms &amp; Conditions
                </h1>
                <p className="text-sm text-[#64748B]">
                  Effective date: {LAST_UPDATED} · HIIDOCTORS
                </p>
              </header>

              <p>
                By accessing or using HIIDOCTORS, you agree to these Terms &amp; Conditions. Please
                read them carefully before creating a profile, publishing updates, or messaging
                other members.
              </p>

              <section className="space-y-2">
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  1. Self-Declared Profiles &amp; No Verification
                </h2>
                <p className="text-[#334155]">
                  All titles, clinical specialties, qualifications, institutions, and procedural
                  counts displayed on HIIDOCTORS are self-declared by members. HIIDOCTORS does not
                  independently verify medical licenses, board certifications, or employment claims
                  and does not issue verification or endorsement badges.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  2. No Medical Advice or Emergency Care
                </h2>
                <p className="text-[#334155]">
                  Content in the Feed, Messages, Profiles, and Blogs library is provided strictly
                  for professional networking and general educational purposes. Nothing on
                  HIIDOCTORS constitutes medical advice, diagnosis, treatment, or an emergency
                  service. Always consult a qualified healthcare provider or local emergency
                  services for medical care.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  3. Acceptable Use &amp; Content Standards
                </h2>
                <ul className="list-disc pl-5 space-y-1.5 text-[#334155]">
                  <li>Provide accurate, non-misleading information and never impersonate others.</li>
                  <li>
                    Posts are text-only. Do not post spam, harassment, unlawful content, hate
                    speech, or confidential patient health information.
                  </li>
                  <li>
                    Respect member boundaries in direct messaging and report misuse using the
                    in-app report control or by emailing support.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  4. Moderation, Availability &amp; Liability
                </h2>
                <p className="text-[#334155]">
                  We reserve the right to remove content or suspend accounts that violate these
                  terms. The platform is provided “as is” without warranties of uninterrupted
                  availability. To the fullest extent permitted by law, HIIDOCTORS is not liable
                  for decisions or outcomes arising from user-generated content or third-party
                  interactions.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  5. Contact &amp; Support
                </h2>
                <p className="text-[#334155]">
                  Questions regarding these terms or account moderation may be sent to{' '}
                  <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    className="text-[#0B5ED7] hover:underline font-medium"
                  >
                    {SUPPORT_EMAIL}
                  </a>
                  .
                </p>
              </section>
            </>
          )}

          {page === 'cookies' && (
            <>
              <header className="space-y-1.5 pb-4 border-b border-[#EEF3F8]">
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
                  Cookie Policy
                </h1>
                <p className="text-sm text-[#64748B]">
                  Effective date: {LAST_UPDATED} · HIIDOCTORS
                </p>
              </header>

              <p>
                HIIDOCTORS uses minimal browser storage and cookies to keep your session secure and
                remember your consent choice. This policy explains what is stored and how you can
                manage your preferences.
              </p>

              <section className="space-y-2">
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  1. Essential Storage (Always Active)
                </h2>
                <p className="text-[#334155]">
                  Firebase Authentication stores session tokens in browser storage so you stay
                  signed in securely across page reloads. We also store your cookie consent choice
                  in local storage (<code>hiidoctors_cookie_consent_v1</code>) so the banner does
                  not reappear on every visit.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  2. Optional Analytics &amp; Advertising
                </h2>
                <p className="text-[#334155]">
                  At launch, HIIDOCTORS does <strong>not</strong> run third-party advertising
                  cookies or cross-site ad trackers. If optional analytics are added in the future,
                  they will only be enabled when you choose “Accept All”.
                </p>
              </section>

              <section className="space-y-3">
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  3. Managing Your Preferences
                </h2>
                <p className="text-[#334155]">
                  You can reopen the cookie banner to update your choice at any time below or from
                  the website footer. You can also clear cookies and site storage in your browser
                  settings.
                </p>
                <button
                  type="button"
                  onClick={onOpenCookiePreferences}
                  className="px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] transition-colors cursor-pointer"
                >
                  Update Cookie Preferences
                </button>
              </section>
            </>
          )}

          <div className="pt-6 border-t border-[#EEF3F8] flex flex-wrap items-center justify-between gap-3 text-sm text-[#475569]">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
              <Mail className="w-4 h-4 text-[#0B5ED7] shrink-0" aria-hidden="true" />
              <span>Support:</span>
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="text-[#0B5ED7] hover:underline font-medium break-all"
              >
                {SUPPORT_EMAIL}
              </a>
            </span>
          </div>
        </article>
      </div>
    </main>
  );
}
