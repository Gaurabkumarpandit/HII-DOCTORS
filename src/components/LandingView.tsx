import { ArrowRight, Building2, Stethoscope, UserRound } from 'lucide-react';
import { HERO_IMAGE } from '../data/seedData';
import type { AccountType } from '../types';

interface LandingViewProps {
  onSelectRole: (role: AccountType) => void;
  onExploreNetwork: () => void;
  authLoading: boolean;
  authError: string | null;
}

export function LandingView({
  onSelectRole,
  onExploreNetwork,
  authLoading,
  authError,
}: LandingViewProps) {
  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F4F7FB]">
      {/* Hero Split */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <h1
              className="font-display text-[clamp(2.15rem,3.5vw,3.15rem)] leading-[1.1] font-bold tracking-tight text-[#0F172A] mb-5"
              style={{ textWrap: 'balance' }}
            >
              Where healthcare connects professionally
            </h1>
            <p className="text-base sm:text-lg text-[#475569] leading-relaxed max-w-xl mb-8">
              Build a self-declared clinical or personal profile, exchange peer updates, follow hospitals and research organizations, and discover open healthcare roles.
            </p>

            {/* Primary Role Entry Options */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5 items-stretch">
              <button
                type="button"
                disabled={authLoading}
                onClick={() => onSelectRole('doctor')}
                className="group flex flex-col text-left bg-white border border-[#DCE4EE] hover:border-[#0B5ED7] rounded-xl p-5 transition-colors cursor-pointer disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7]"
              >
                <div className="w-10 h-10 rounded-lg bg-[#EBF3FE] text-[#0B5ED7] flex items-center justify-center mb-3">
                  <Stethoscope className="w-5 h-5" aria-hidden="true" />
                </div>
                <span className="block font-display text-base font-semibold text-[#0F172A] mb-1">
                  I’m a Healthcare Professional
                </span>
                <span className="block text-sm text-[#64748B] leading-snug mb-4">
                  Doctors, surgeons, nurses, and clinicians creating detailed profiles.
                </span>
                <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-medium text-[#0B5ED7] group-hover:underline">
                  Continue with Google <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </span>
              </button>

              <button
                type="button"
                disabled={authLoading}
                onClick={() => onSelectRole('user')}
                className="group flex flex-col text-left bg-white border border-[#DCE4EE] hover:border-[#0B5ED7] rounded-xl p-5 transition-colors cursor-pointer disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7]"
              >
                <div className="w-10 h-10 rounded-lg bg-[#EEF3F8] text-[#334155] flex items-center justify-center mb-3">
                  <UserRound className="w-5 h-5" aria-hidden="true" />
                </div>
                <span className="block font-display text-base font-semibold text-[#0F172A] mb-1">
                  I’m a Patient / General User
                </span>
                <span className="block text-sm text-[#64748B] leading-snug mb-4">
                  Follow specialists, hospitals, and read public healthcare updates.
                </span>
                <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-medium text-[#0B5ED7] group-hover:underline">
                  Continue with Google <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </span>
              </button>
            </div>

            {authError && (
              <p role="alert" className="text-sm text-[#B91C1C] mb-4">
                {authError}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="button"
                onClick={onExploreNetwork}
                className="px-4 py-2 rounded-lg text-sm font-medium text-[#334155] bg-white border border-[#DCE4EE] hover:bg-[#EEF3F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Explore Public Feed
              </button>
              <span className="text-xs text-[#64748B]">
                Self-declared profiles only · No medical advice or booking
              </span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-[#DCE4EE] bg-white">
              <img
                src={HERO_IMAGE}
                alt="Doctors collaborating in a modern hospital atrium"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Hairline-separated Ecosystem Overview */}
      <section className="bg-white border-t border-b border-[#DCE4EE]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-14 lg:py-20">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
            <div>
              <p className="font-mono text-xs text-[#0B5ED7] mb-2 tabular-nums">01.</p>
              <h2 className="font-display text-lg font-semibold text-[#0F172A] mb-2">
                Self-Declared Profiles
              </h2>
              <p className="text-sm text-[#475569] leading-relaxed">
                Clinicians list specialties, medical education, languages, and optional self-reported procedural counts. No fake badges or third-party trust seals.
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-[#0B5ED7] mb-2 tabular-nums">02.</p>
              <h2 className="font-display text-lg font-semibold text-[#0F172A] mb-2">
                Institutional Pages
              </h2>
              <p className="text-sm text-[#475569] leading-relaxed">
                Hospitals, clinics, pharma teams, diagnostic labs, and medical colleges publish updates, manage followers, and share open positions.
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-[#0B5ED7] mb-2 tabular-nums">03.</p>
              <h2 className="font-display text-lg font-semibold text-[#0F172A] mb-2">
                Focused Networking
              </h2>
              <p className="text-sm text-[#475569] leading-relaxed">
                Built strictly for professional visibility and healthcare updates—without telemedicine, appointment booking, or patient ratings.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Organization CTA + Quiet Footer */}
      <footer className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 pb-8 border-b border-[#DCE4EE]">
          <div className="flex items-start gap-3">
            <Building2 className="w-5 h-5 text-[#0B5ED7] mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-[#0F172A]">
                Representing a hospital, clinic, or medical organization?
              </p>
              <p className="text-sm text-[#64748B]">
                Sign in and create an organization page to publish updates and post open clinical roles.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onExploreNetwork}
            className="px-4 py-2 rounded-lg bg-[#0F172A] text-white text-sm font-medium hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            View Organizations
          </button>
        </div>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-6 text-xs text-[#64748B]">
          <span>HIIDOCTORS · Professional Healthcare Networking</span>
          <span>All professional qualifications and metrics are self-declared.</span>
        </div>
      </footer>
    </div>
  );
}
