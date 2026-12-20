import { useState } from 'react';
import { Bell, Download, LogOut, Trash2 } from 'lucide-react';
import type { AppNotification, PublicProfile } from '../types';
import { formatRelativeDate } from '../utils/validation';

interface NotificationsViewProps {
  notifications: AppNotification[];
  onMarkRead: (notif: AppNotification) => void;
}

export function NotificationsView({ notifications, onMarkRead }: NotificationsViewProps) {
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
    </main>
  );
}

interface SettingsViewProps {
  profile: PublicProfile | null;
  email: string | null;
  onEditProfile: () => void;
  onExportData: () => void;
  onDeleteAccount: () => Promise<void>;
  onSignOut: () => void;
}

export function SettingsView({
  profile,
  email,
  onEditProfile,
  onExportData,
  onDeleteAccount,
  onSignOut,
}: SettingsViewProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteAccount();
    } finally {
      setDeleting(false);
    }
  };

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
        <h2 className="font-display text-base font-semibold text-[#B91C1C]">Delete Account Data</h2>
        <p className="text-sm text-[#475569]">
          Permanently remove your public profile, private account metadata, follows, connections,
          and received notifications from HIIDOCTORS. Public posts/comments you authored and
          messages inside shared conversations remain unless deleted individually. To revoke Google
          sign-in access, remove HIIDOCTORS in your Google Account security settings.
        </p>
        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#FCA5A5] text-[#B91C1C] text-sm font-medium hover:bg-[#FEF2F2] cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Delete My Data
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={deleting}
              onClick={handleConfirmDelete}
              className="px-4 py-2 rounded-lg bg-[#B91C1C] text-white text-sm font-medium hover:bg-[#991B1B] disabled:opacity-60 cursor-pointer"
            >
              {deleting ? 'Deleting...' : 'Confirm Permanent Deletion'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="px-4 py-2 rounded-lg text-sm font-medium text-[#475569] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
