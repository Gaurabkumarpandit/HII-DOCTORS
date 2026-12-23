import { useEffect, useRef, useState } from 'react';
import type {
  AdminRole,
  FeedPost,
  ModerationReport,
  Organization,
  PlatformSettings,
  PublicProfile,
  ReportStatus,
} from '../types';
import { parseCommaTags } from '../utils/validation';

interface AdminDashboardViewProps {
  profiles: PublicProfile[];
  organizations: Organization[];
  posts: FeedPost[];
  reports: ModerationReport[];
  settings: PlatformSettings;
  adminRole?: AdminRole | null;
  canManagePlatform?: boolean;
  hasMoreProfiles?: boolean;
  loadingMoreProfiles?: boolean;
  onLoadMoreProfiles?: () => void;
  hasMoreOrgs?: boolean;
  loadingMoreOrgs?: boolean;
  onLoadMoreOrgs?: () => void;
  hasMorePosts?: boolean;
  loadingMorePosts?: boolean;
  onLoadMorePosts?: () => void;
  hasMoreReports?: boolean;
  loadingMoreReports?: boolean;
  onLoadMoreReports?: () => void;
  onToggleUserActive: (uid: string, nextActive: boolean) => void;
  onToggleOrgActive?: (orgId: string, nextActive: boolean) => void;
  onDeletePost: (postId: string) => void;
  onDeleteOrg: (orgId: string) => void;
  onResolveReport: (reportId: string, status: ReportStatus) => void;
  onSaveSettings: (next: PlatformSettings) => Promise<void>;
  onOpenProfile: (uid: string) => void;
  onOpenOrg: (orgId: string) => void;
}

export function AdminDashboardView({
  profiles,
  organizations,
  posts,
  reports,
  settings,
  adminRole = 'admin',
  canManagePlatform = true,
  hasMoreProfiles = false,
  loadingMoreProfiles = false,
  onLoadMoreProfiles,
  hasMoreOrgs = false,
  loadingMoreOrgs = false,
  onLoadMoreOrgs,
  hasMorePosts = false,
  loadingMorePosts = false,
  onLoadMorePosts,
  hasMoreReports = false,
  loadingMoreReports = false,
  onLoadMoreReports,
  onToggleUserActive,
  onToggleOrgActive,
  onDeletePost,
  onDeleteOrg,
  onResolveReport,
  onSaveSettings,
  onOpenProfile,
  onOpenOrg,
}: AdminDashboardViewProps) {
  const [section, setSection] = useState<'users' | 'orgs' | 'posts' | 'reports' | 'settings'>(
    canManagePlatform ? 'users' : 'posts'
  );
  const [userFilter, setUserFilter] = useState('');
  const [specialtiesText, setSpecialtiesText] = useState(settings.specialties.join(', '));
  const [industriesText, setIndustriesText] = useState(settings.industries.join(', '));
  const [savedNotice, setSavedNotice] = useState('');
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    };
  }, []);

  const filteredUsers = profiles.filter((p) => {
    const q = userFilter.trim().toLowerCase();
    if (!q) return true;
    return `${p.name} ${p.specialty ?? ''} ${p.accountType}`.toLowerCase().includes(q);
  });

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await onSaveSettings({
        specialties: parseCommaTags(specialtiesText, 50),
        industries: parseCommaTags(industriesText, 30),
      });
      setSavedNotice('Platform categories saved.');
    } catch {
      setSavedNotice('Permission denied or failed to save.');
    }
    if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    savedTimerRef.current = window.setTimeout(() => setSavedNotice(''), 3000);
  };

  const navItems: { id: typeof section; label: string; count?: number }[] = canManagePlatform
    ? [
        { id: 'users', label: 'Users', count: profiles.length },
        { id: 'orgs', label: 'Organizations', count: organizations.length },
        { id: 'posts', label: 'Posts', count: posts.length },
        { id: 'reports', label: 'Reports', count: reports.filter((r) => r.status === 'open').length },
        { id: 'settings', label: 'Settings' },
      ]
    : [
        { id: 'posts', label: 'Posts', count: posts.length },
        { id: 'reports', label: 'Reports', count: reports.filter((r) => r.status === 'open').length },
      ];

  const roleLabel =
    adminRole === 'super_admin'
      ? 'Super Admin'
      : adminRole === 'moderator'
        ? 'Moderator'
        : 'Admin';

  return (
    <main className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 lg:py-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F172A]">Admin Moderation Console</h1>
          <p className="text-sm text-[#64748B] mt-1">
            {canManagePlatform
              ? 'Manage accounts, organization pages, public posts, reports, and platform taxonomy.'
              : 'Review reported content and moderate public posts.'}
          </p>
        </div>
        <span className="text-xs font-semibold uppercase tracking-wide px-3 py-1 rounded-full bg-[#EBF3FE] text-[#0B5ED7] border border-[#BFDBFE]">
          {roleLabel}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-3 bg-white border border-[#DCE4EE] rounded-xl p-2 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                section === item.id
                  ? 'bg-[#EBF3FE] text-[#0B5ED7]'
                  : 'text-[#334155] hover:bg-[#F4F7FB]'
              }`}
            >
              <span>{item.label}</span>
              {item.count !== undefined && (
                <span className="font-mono text-xs tabular-nums">{item.count}</span>
              )}
            </button>
          ))}
        </aside>

        <section className="lg:col-span-9 bg-white border border-[#DCE4EE] rounded-xl overflow-hidden">
          {section === 'users' && (
            <div>
              <div className="p-4 border-b border-[#DCE4EE] flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-base font-semibold text-[#0F172A]">Accounts</h2>
                <input
                  type="search"
                  value={userFilter}
                  onChange={(e) => setUserFilter(e.target.value)}
                  placeholder="Filter users..."
                  className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F4F7FB] border-b border-[#DCE4EE] text-xs font-medium text-[#475569]">
                    <tr>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Specialty / Location</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF3F8]">
                    {filteredUsers.map((u) => (
                      <tr key={u.uid} className="hover:bg-[#F8FAFC]">
                        <td className="px-4 py-3 font-medium text-[#0F172A]">
                          <button
                            type="button"
                            onClick={() => onOpenProfile(u.uid)}
                            className="hover:text-[#0B5ED7] cursor-pointer"
                          >
                            {u.name}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-[#475569]">
                          {u.accountType === 'doctor' ? 'Doctor' : 'General User'}
                        </td>
                        <td className="px-4 py-3 text-[#64748B]">
                          {u.specialty || u.location || '—'}
                        </td>
                        <td className="px-4 py-3">
                          <span className={u.isActive ? 'text-[#166534] font-medium' : 'text-[#B91C1C] font-medium'}>
                            {u.isActive ? 'Active' : 'Blocked'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            disabled={u.isSeed}
                            onClick={() => onToggleUserActive(u.uid, !u.isActive)}
                            className="text-xs font-medium text-[#0B5ED7] hover:underline disabled:opacity-40 cursor-pointer"
                          >
                            {u.isActive ? 'Block' : 'Unblock'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {hasMoreProfiles && onLoadMoreProfiles && (
                <div className="p-3 border-t border-[#EEF3F8] text-center">
                  <button
                    type="button"
                    disabled={loadingMoreProfiles}
                    onClick={onLoadMoreProfiles}
                    className="px-4 py-1.5 rounded-lg border border-[#CBD5E1] text-xs font-medium text-[#334155] hover:bg-[#F4F7FB] disabled:opacity-60 cursor-pointer"
                  >
                    {loadingMoreProfiles ? 'Loading...' : 'Load more users'}
                  </button>
                </div>
              )}
            </div>
          )}

          {section === 'orgs' && (
            <div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F4F7FB] border-b border-[#DCE4EE] text-xs font-medium text-[#475569]">
                    <tr>
                      <th className="px-4 py-3">Organization</th>
                      <th className="px-4 py-3">Industry</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Followers</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF3F8]">
                    {organizations.map((o) => (
                      <tr key={o.orgId} className="hover:bg-[#F8FAFC]">
                        <td className="px-4 py-3 font-medium text-[#0F172A]">
                          <button
                            type="button"
                            onClick={() => onOpenOrg(o.orgId)}
                            className="hover:text-[#0B5ED7] cursor-pointer"
                          >
                            {o.name}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-[#475569]">{o.industry}</td>
                        <td className="px-4 py-3">
                          <span className={o.isActive ? 'text-[#166534] font-medium' : 'text-[#B91C1C] font-medium'}>
                            {o.isActive ? 'Active' : 'Suspended'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#334155]">
                          {o.followersCount.toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-3">
                          {onToggleOrgActive && (
                            <button
                              type="button"
                              disabled={o.isSeed}
                              onClick={() => onToggleOrgActive(o.orgId, !o.isActive)}
                              className="text-xs font-medium text-[#0B5ED7] hover:underline disabled:opacity-40 cursor-pointer"
                            >
                              {o.isActive ? 'Suspend' : 'Reactivate'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={o.isSeed}
                            onClick={() => onDeleteOrg(o.orgId)}
                            className="text-xs font-medium text-[#B91C1C] hover:underline disabled:opacity-40 cursor-pointer"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {hasMoreOrgs && onLoadMoreOrgs && (
                <div className="p-3 border-t border-[#EEF3F8] text-center">
                  <button
                    type="button"
                    disabled={loadingMoreOrgs}
                    onClick={onLoadMoreOrgs}
                    className="px-4 py-1.5 rounded-lg border border-[#CBD5E1] text-xs font-medium text-[#334155] hover:bg-[#F4F7FB] disabled:opacity-60 cursor-pointer"
                  >
                    {loadingMoreOrgs ? 'Loading...' : 'Load more organizations'}
                  </button>
                </div>
              )}
            </div>
          )}

          {section === 'posts' && (
            <div className="divide-y divide-[#EEF3F8]">
              {posts.map((p) => (
                <div key={p.postId} className="p-4 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A]">{p.authorName}</p>
                    <p className="text-sm text-[#475569] line-clamp-2 mt-0.5">{p.content}</p>
                  </div>
                  <button
                    type="button"
                    disabled={p.isSeed}
                    onClick={() => onDeletePost(p.postId)}
                    className="text-xs font-medium text-[#B91C1C] hover:underline disabled:opacity-40 shrink-0 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ))}
              {hasMorePosts && onLoadMorePosts && (
                <div className="p-3 text-center">
                  <button
                    type="button"
                    disabled={loadingMorePosts}
                    onClick={onLoadMorePosts}
                    className="px-4 py-1.5 rounded-lg border border-[#CBD5E1] text-xs font-medium text-[#334155] hover:bg-[#F4F7FB] disabled:opacity-60 cursor-pointer"
                  >
                    {loadingMorePosts ? 'Loading...' : 'Load more posts'}
                  </button>
                </div>
              )}
            </div>
          )}

          {section === 'reports' && (
            <div className="divide-y divide-[#EEF3F8]">
              {reports.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#64748B]">No moderation reports submitted.</div>
              ) : (
                reports.map((r) => (
                  <div key={r.reportId} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#0F172A]">
                        {r.targetType.toUpperCase()} · {r.targetLabel}
                      </p>
                      <p className="text-sm text-[#475569] mt-0.5">{r.reason}</p>
                      <p className="text-xs text-[#64748B] mt-1">Status: {r.status}</p>
                    </div>
                    {r.status === 'open' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onResolveReport(r.reportId, 'resolved')}
                          className="px-3 py-1.5 rounded-lg bg-[#0B5ED7] text-white text-xs font-medium cursor-pointer"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() => onResolveReport(r.reportId, 'dismissed')}
                          className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-[#475569] text-xs font-medium cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
              {hasMoreReports && onLoadMoreReports && (
                <div className="p-3 text-center">
                  <button
                    type="button"
                    disabled={loadingMoreReports}
                    onClick={onLoadMoreReports}
                    className="px-4 py-1.5 rounded-lg border border-[#CBD5E1] text-xs font-medium text-[#334155] hover:bg-[#F4F7FB] disabled:opacity-60 cursor-pointer"
                  >
                    {loadingMoreReports ? 'Loading...' : 'Load more reports'}
                  </button>
                </div>
              )}
            </div>
          )}

          {section === 'settings' && (
            <form onSubmit={handleSaveSettings} className="p-6 space-y-5">
              <div>
                <label htmlFor="admin-specialties" className="block text-sm font-medium text-[#0F172A] mb-1">
                  Medical specialties (comma-separated)
                </label>
                <textarea
                  id="admin-specialties"
                  rows={4}
                  value={specialtiesText}
                  onChange={(e) => setSpecialtiesText(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                />
              </div>
              <div>
                <label htmlFor="admin-industries" className="block text-sm font-medium text-[#0F172A] mb-1">
                  Organization industries (comma-separated)
                </label>
                <textarea
                  id="admin-industries"
                  rows={3}
                  value={industriesText}
                  onChange={(e) => setIndustriesText(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                />
              </div>
              <div className="flex items-center gap-4">
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] cursor-pointer"
                >
                  Save Categories
                </button>
                {savedNotice && <span className="text-sm text-[#166534]">{savedNotice}</span>}
              </div>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
