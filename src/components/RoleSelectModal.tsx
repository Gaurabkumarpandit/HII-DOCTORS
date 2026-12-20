import { useEffect } from 'react';
import { Stethoscope, User, X } from 'lucide-react';
import type { AccountType } from '../types';

interface RoleSelectModalProps {
  open: boolean;
  loading: boolean;
  error: string | null;
  onSelectRole: (role: AccountType) => void;
  onClose: () => void;
}

export function RoleSelectModal({
  open,
  loading,
  error,
  onSelectRole,
  onClose,
}: RoleSelectModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, loading, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="role-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 px-4 py-6"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white border border-[#DCE4EE] rounded-2xl p-6 sm:p-8 shadow-xl relative">
        <button
          type="button"
          aria-label="Close sign in dialog"
          disabled={loading}
          onClick={onClose}
          className="absolute right-4 top-4 p-2 rounded-lg text-[#64748B] hover:bg-[#F4F7FB] hover:text-[#0F172A] cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        <p className="font-display text-sm font-bold tracking-tight text-[#0B5ED7]">HIIDOCTORS</p>
        <h2
          id="role-modal-title"
          className="mt-2 font-display text-2xl font-bold text-[#0F172A] tracking-tight"
        >
          How would you like to join?
        </h2>
        <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">
          Choose your account type before continuing with Google. All professional details are
          self-declared.
        </p>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            disabled={loading}
            onClick={() => onSelectRole('doctor')}
            className="text-left p-5 rounded-xl border border-[#DCE4EE] hover:border-[#0B5ED7] hover:bg-[#F4F8FF] transition-colors flex flex-col cursor-pointer disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7]"
          >
            <Stethoscope className="w-6 h-6 text-[#0B5ED7] mb-3" aria-hidden="true" />
            <span className="font-display text-base font-semibold text-[#0F172A]">
              Doctor / Clinician
            </span>
            <span className="mt-1 text-xs text-[#64748B] leading-relaxed">
              Surgeons, physicians, nurses, and healthcare professionals building a clinical profile.
            </span>
            <span className="mt-auto pt-4 text-xs font-semibold text-[#0B5ED7]">
              {loading ? 'Opening Google...' : 'Continue as Doctor →'}
            </span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => onSelectRole('user')}
            className="text-left p-5 rounded-xl border border-[#DCE4EE] hover:border-[#0B5ED7] hover:bg-[#F4F8FF] transition-colors flex flex-col cursor-pointer disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7]"
          >
            <User className="w-6 h-6 text-[#0B5ED7] mb-3" aria-hidden="true" />
            <span className="font-display text-base font-semibold text-[#0F172A]">
              General User / Patient
            </span>
            <span className="mt-1 text-xs text-[#64748B] leading-relaxed">
              Follow specialists and hospitals, read updates, and message healthcare members.
            </span>
            <span className="mt-auto pt-4 text-xs font-semibold text-[#0B5ED7]">
              {loading ? 'Opening Google...' : 'Continue as Member →'}
            </span>
          </button>
        </div>

        {error && (
          <p role="alert" className="mt-4 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <p className="mt-5 text-[11px] text-[#64748B] text-center">
          No verification badges or medical advice · Free Google sign-in
        </p>
      </div>
    </div>
  );
}
