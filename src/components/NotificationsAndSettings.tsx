import { useState } from 'react';
import { Bell, Download, LogOut, Trash2 } from 'lucide-react';
import type { AppNotification, PublicProfile } from '../types';
import type { ServerAccountDeletionJob } from '../services/hiidoctorsService';
import { formatRelativeDate } from '../utils/validation';

const SERVER_DELETION_PHASE_LABELS: Record<string, string> = {
  preflight: 'Checking account permissions and organization ownership...',
  follows: 'Removing follows and updating organization follower counts...',
  likes: 'Removing likes and updating post counters...',
  comments: 'Removing comments and updating post counters...',
  posts: 'Deleting authored posts and nested likes/comments...',
  notifications_received: 'Deleting received notifications...',
  notifications_actor: 'Cleaning up notifications referencing your account...',
  connections: 'Removing mutual connections...',
  profile: 'Removing public profile and private account metadata...',
  verify: 'Verifying all required records are removed...',
  revoke_tokens: 'Revoking active sessions across all devices...',
  delete_auth: 'Removing Firebase Authentication account...',
  completed: 'Account deletion completed.',
};

interface NotificationsViewProps {
  isSignedIn?: boolean;
  onSignIn?: () => void;
  notifications: AppNotification[];
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  onMarkRead: (notif: AppNotification) => void;
}

export function NotificationsView({
  isSignedIn = true,
  onSignIn,
  notifications,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  onMarkRead,
}: NotificationsViewProps) {
  if (!isSignedIn) {
    return (
      <main className="max-w-[760px] mx-auto px-4 sm:px-6 py-10">
        <div className="bg-white border border-[#DCE4EE] rounded-xl p-8 text-center space-y-4">
          <Bell className="w-6 h-6 text-[#94A3B8] mx-auto" aria-hidden="true" />
          <h1 className="font-display text-2xl font-bold text-[#0F172A]">Notifications</h1>
          <p className="text-sm text-[#64748B]">
            Sign in to view likes, comments, connection requests, and message updates.
          </p>
          {onSignIn && (
            <button
              type="button"
              onClick={onSignIn}
              className="px-5 py-2.5 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-[760px] mx-auto px-4 sm:px-6 py-6 lg:py-8 space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F172A]">Notifications</h1>
        <p className="text-sm text-[#64748B] mt-1">
          Updates on likes, comments, and connection requests.
        </p>
      </div>

      <div className="bg-white border border-[#DCE4EE] rounded-xl divide-y divide-[#EEF3F8]">
        {notifications.length === 0 ? (
          <div className="p-10 text-center">
            <Bell className="w-6 h-6 text-[#94A3B8] mx-auto mb-2" aria-hidden="true" />
            <p className="text-sm text-[#64748B]">You’re all caught up. No notifications yet.</p>
          </div>
        ) : (
          notifications.map((n) => (
            <button
              key={n.notifId}
              type="button"
              onClick={() => onMarkRead(n)}
              className={`w-full text-left px-5 py-4 hover:bg-[#F4F7FB] transition-colors cursor-pointer ${
                !n.isRead ? 'bg-[#EBF3FE]/60' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <p className={`text-sm ${!n.isRead ? 'font-semibold text-[#0F172A]' : 'text-[#334155]'}`}>
                  {n.message}
                </p>
                <span className="text-xs text-[#64748B] whitespace-nowrap tabular-nums">
                  {formatRelativeDate(n.createdAt)}
                </span>
              </div>
              {!n.isRead && (
                <p className="text-xs text-[#0B5ED7] mt-1">Unread · Click to open</p>
              )}
            </button>
          ))
        )}
      </div>

      {hasMore && onLoadMore && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            disabled={loadingMore}
            onClick={onLoadMore}
            className="px-5 py-2.5 rounded-lg border border-[#CBD5E1] bg-white text-sm font-medium text-[#334155] hover:bg-[#F4F7FB] disabled:opacity-50 cursor-pointer"
          >
            {loadingMore ? 'Loading notifications...' : 'Load more notifications'}
          </button>
        </div>
      )}
    </main>
  );
}

interface SettingsViewProps {
  isSignedIn?: boolean;
  onSignIn?: () => void;
  profile: PublicProfile | null;
  email: string | null;
  onEditProfile: () => void;
  onExportData: () => void;
  onDeleteAccount: (options: { confirmPhrase: string; resume?: boolean }) => Promise<void>;
  onSignOut: () => void;
  deletionJob?: ServerAccountDeletionJob | null;
  deletionError?: string | null;
  deletionBusy?: boolean;
}

export function SettingsView({
  isSignedIn = true,
  onSignIn,
  profile,
  email,
  onEditProfile,
  onExportData,
  onDeleteAccount,
  onSignOut,
  deletionJob = null,
  deletionError = null,
  deletionBusy = false,
}: SettingsViewProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmPhrase, setConfirmPhrase] = useState('');

  const isJobProcessing = deletionBusy || deletionJob?.status === 'processing';
  const isJobFailed = deletionJob?.status === 'failed';
  const isJobPaused = deletionJob?.status === 'pending';
  const isJobResumable = isJobFailed || isJobPaused;
  const canSubmitPhrase = confirmPhrase.trim() === 'DELETE' && !isJobProcessing;

  const handleConfirmDelete = async (resume = false) => {
    if (!canSubmitPhrase) return;
    await onDeleteAccount({ confirmPhrase: confirmPhrase.trim(), resume });
  };

  if (!isSignedIn) {
    return (
      <main className="max-w-[760px] mx-auto px-4 sm:px-6 py-10">
        <div className="bg-white border border-[#DCE4EE] rounded-xl p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-[#0F172A]">Privacy & Account</h1>
          <p className="text-sm text-[#64748B]">
            Sign in to manage your profile settings, export your data, or delete your account data.
          </p>
          {onSignIn && (
            <button
              type="button"
              onClick={onSignIn}
              className="px-5 py-2.5 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-[760px] mx-auto px-4 sm:px-6 py-6 lg:py-8 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F172A]">Privacy & Account</h1>
        <p className="text-sm text-[#64748B] mt-1">
          Control your self-declared profile, download a copy of your data, or remove your account.
        </p>
      </div>

      <section className="bg-white border border-[#DCE4EE] rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-[#0F172A]">Account Summary</h2>
        <div className="text-sm text-[#475569] space-y-1">
          <p><span className="font-medium text-[#0F172A]">Name:</span> {profile?.name || 'Not set'}</p>
          <p><span className="font-medium text-[#0F172A]">Private email:</span> {email || 'Not signed in'} (never shown publicly)</p>
          <p><span className="font-medium text-[#0F172A]">Role:</span> {profile?.accountType === 'doctor' ? 'Healthcare Professional' : 'General User'}</p>
        </div>
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={onEditProfile}
            className="px-4 py-2 rounded-lg border border-[#CBD5E1] text-sm font-medium text-[#0F172A] hover:bg-[#F4F7FB] cursor-pointer"
          >
            Edit Profile
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#CBD5E1] text-sm font-medium text-[#334155] hover:bg-[#F4F7FB] cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </section>

      <section className="bg-white border border-[#DCE4EE] rounded-xl p-6 space-y-3">
        <h2 className="font-display text-base font-semibold text-[#0F172A]">Export Your Data</h2>
        <p className="text-sm text-[#475569]">
          Download a JSON copy of your HIIDOCTORS profile, posts, and connection counts.
        </p>
        <button
          type="button"
          onClick={onExportData}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] cursor-pointer"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          Download JSON Export
        </button>
      </section>

      <section className="bg-white border border-[#DCE4EE] rounded-xl p-6 space-y-3">
        <h2 className="font-display text-base font-semibold text-[#B91C1C]">Delete Account</h2>
        <p className="text-sm text-[#475569]">
          Account deletion runs on the server to permanently remove your public profile, private
          account metadata, follows, connections, likes, comments, authored posts (including nested
          likes and comments), received and actor notifications, active sessions across devices, and
          your sign-in credentials. Organization owners must transfer or delete owned organizations
          first, and administrator accounts require an authorized server-side workflow. Shared
          conversations and messages remain available for other participants.
        </p>

        {deletionJob && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-xs text-[#1E3A8A] space-y-1"
          >
            <p className="font-medium">
              Status: <span className="uppercase">{deletionJob.status}</span> ·{' '}
              {SERVER_DELETION_PHASE_LABELS[deletionJob.phase] ?? deletionJob.phase}
            </p>
            <p className="text-[#1D4ED8] tabular-nums">
              Attempt #{deletionJob.attemptCount} ·{' '}
              {deletionJob.counts.userFollowsDeleted + deletionJob.counts.orgFollowsDeleted} follows ·{' '}
              {deletionJob.counts.likesDeleted} likes · {deletionJob.counts.commentsDeleted} comments ·{' '}
              {deletionJob.counts.postsDeleted} posts ({deletionJob.counts.postSubdocsDeleted} nested) ·{' '}
              {deletionJob.counts.notificationsReceivedDeleted + deletionJob.counts.notificationsActorDeleted} notifications ·{' '}
              {deletionJob.counts.connectionsDeleted} connections
            </p>
          </div>
        )}

        {isJobProcessing && !deletionJob && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-xs text-[#1E3A8A]"
          >
            Starting secure server-side account deletion...
          </div>
        )}

        {deletionError && (
          <div
            role="alert"
            className="rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]"
          >
            {deletionError}
          </div>
        )}

        {!confirmDelete && !isJobResumable && !isJobProcessing && (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#FCA5A5] text-[#B91C1C] text-sm font-medium hover:bg-[#FEF2F2] cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Delete My Account
          </button>
        )}

        {(confirmDelete || isJobResumable || isJobProcessing) && (
          <div className="space-y-3 pt-1">
            <label className="block text-xs font-medium text-[#334155]">
              Type <span className="font-mono font-semibold text-[#B91C1C]">DELETE</span> to confirm permanent account deletion:
              <input
                type="text"
                value={confirmPhrase}
                onChange={(e) => setConfirmPhrase(e.target.value)}
                disabled={isJobProcessing}
                placeholder="DELETE"
                autoComplete="off"
                className="mt-1.5 w-full max-w-[220px] block rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#B91C1C]/30 disabled:opacity-60"
              />
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!canSubmitPhrase}
                onClick={() => handleConfirmDelete(isJobResumable)}
                className="px-4 py-2 rounded-lg bg-[#B91C1C] text-white text-sm font-medium hover:bg-[#991B1B] disabled:opacity-50 cursor-pointer"
              >
                {isJobProcessing
                  ? 'Deleting on Server...'
                  : isJobPaused
                    ? 'Continue Account Deletion'
                    : isJobFailed
                      ? 'Retry Account Deletion'
                      : 'Confirm Permanent Deletion'}
              </button>
              {!isJobProcessing && (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDelete(false);
                    setConfirmPhrase('');
                  }}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
