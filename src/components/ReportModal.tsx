import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { ReportTargetType } from '../types';
import { formatUserErrorMessage } from '../firebase';

interface ReportModalProps {
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<void>;
}

export function ReportModal({
  targetType,
  targetLabel,
  onClose,
  onSubmit,
}: ReportModalProps) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [submitting, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 4) {
      setError('Please describe the issue (at least 4 characters).');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onSubmit(reason.trim());
      onClose();
    } catch (err) {
      setError(formatUserErrorMessage(err, 'Unable to submit report.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-modal-title"
        className="w-full max-w-md bg-white border border-[#DCE4EE] rounded-xl p-6"
      >
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 id="report-modal-title" className="font-display text-lg font-semibold text-[#0F172A]">
            Report {targetType}
          </h2>
          <button
            type="button"
            aria-label="Close report dialog"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F4F7FB] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-sm text-[#475569] mb-4">
          Flagging <span className="font-medium text-[#0F172A]">{targetLabel}</span> for admin moderation review.
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="report-reason" className="block text-sm font-medium text-[#0F172A] mb-1">
              Reason for report
            </label>
            <textarea
              id="report-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Spam, misleading claims, harassment, or policy violation..."
              className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
            />
            {error && <p className="text-xs text-[#B91C1C] mt-1">{error}</p>}
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-[#475569] hover:bg-[#F4F7FB] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-[#B91C1C] text-white text-sm font-medium hover:bg-[#991B1B] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
