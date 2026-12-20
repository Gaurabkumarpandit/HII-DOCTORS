import {
  Bell,
  BookOpen,
  Briefcase,
  ChevronDown,
  Home,
  LogOut,
  Menu,
  MessageCircleMore,
  Search as SearchIcon,
  Settings,
  Shield,
  User,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AppView, PublicProfile } from '../types';

interface TopNavProps {
  activeView: AppView;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  onSearchSubmit: (q: string) => void;
  onNavigate: (view: AppView) => void;
  isSignedIn: boolean;
  isAdmin: boolean;
  profile: PublicProfile | null;
  unreadNotifications: number;
  unreadMessages: number;
  onSignIn: () => void;
  onSignOut: () => void;
  authLoading: boolean;
}

function formatBadgeCount(count: number): string {
  return count > 99 ? '99+' : String(count);
}

function ActiveHomeIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 3.2 3 10.6v10.2h6.3v-6.2h5.4v6.2H21V10.6L12 3.2z" />
    </svg>
  );
}

export function TopNav({
  activeView,
  searchQuery,
  onSearchQueryChange,
  onSearchSubmit,
  onNavigate,
  isSignedIn,
  isAdmin,
  profile,
  unreadNotifications,
  unreadMessages,
  onSignIn,
  onSignOut,
  authLoading,
}: TopNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [meMenuOpen, setMeMenuOpen] = useState(false);
  const meMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!meMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (meMenuRef.current && !meMenuRef.current.contains(e.target as Node)) {
        setMeMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMeMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [meMenuOpen]);

  const handleNav = (id: AppView) => {
    setMobileOpen(false);
    setMeMenuOpen(false);
    onNavigate(id);
  };

  const handleSearchFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setMobileOpen(false);
    onSearchSubmit(searchQuery);
  };

  const handleMeClick = () => {
    if (!isSignedIn) {
      onSignIn();
      return;
    }
    setMeMenuOpen((prev) => !prev);
  };

  const stackedTabClass = (isActive: boolean) =>
    `relative flex flex-col items-center justify-center h-full min-w-[66px] lg:min-w-[74px] px-2 pt-1.5 pb-1 gap-0.5 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0B5ED7] ${
      isActive
        ? 'text-[#0F172A] border-[#0F172A]'
        : 'text-[#52525B] border-transparent hover:text-[#0F172A]'
    }`;

  const labelClass = 'text-[11px] leading-tight font-medium tracking-[-0.01em]';

  const initials = profile?.name
    ? profile.name
        .split(' ')
        .map((part) => part[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : '';

  const meIsActive = activeView === 'profile' || activeView === 'settings';

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-[#E5E7EB]">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-[58px] lg:h-[60px] flex items-center justify-between gap-3 lg:gap-6">
        {/* Left Zone: Brand + Rounded Pill Search Bar */}
        <div className="flex items-center gap-3 lg:gap-4 flex-1 min-w-0 max-w-[460px]">
          <button
            type="button"
            onClick={() => handleNav('feed')}
            className="font-display text-lg font-bold tracking-tight text-[#0B5ED7] whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7] rounded"
          >
            HIIDOCTORS
          </button>

          <form
            role="search"
            onSubmit={handleSearchFormSubmit}
            className="hidden lg:block flex-1 min-w-[180px] max-w-[320px]"
          >
            <label htmlFor="topnav-search" className="sr-only">
              Search doctors, jobs, and organizations
            </label>
            <div className="relative">
              <SearchIcon
                className="w-4 h-4 text-[#0F172A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={2}
                aria-hidden="true"
              />
              <input
                id="topnav-search"
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                onFocus={() => {
                  if (activeView !== 'search' && searchQuery.trim()) {
                    onSearchSubmit(searchQuery);
                  }
                }}
                placeholder="Search"
                className="w-full h-9 pl-10 pr-4 rounded-full border border-[#9CA3AF] bg-white text-sm text-[#0F172A] placeholder:text-[#6B7280] focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 transition-colors"
              />
            </div>
          </form>
        </div>

        {/* Right Zone (Desktop): LinkedIn-style Stacked Symbol Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center h-full shrink-0"
        >
          <button
            type="button"
            onClick={() => handleNav('feed')}
            aria-current={activeView === 'feed' ? 'page' : undefined}
            className={stackedTabClass(activeView === 'feed')}
          >
            {activeView === 'feed' ? (
              <ActiveHomeIcon className="w-[22px] h-[22px] shrink-0" />
            ) : (
              <Home className="w-[21px] h-[21px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span className={labelClass}>Feed</span>
          </button>

          <button
            type="button"
            onClick={() => handleNav('network')}
            aria-current={activeView === 'network' ? 'page' : undefined}
            className={stackedTabClass(activeView === 'network')}
          >
            <Users
              className="w-[21px] h-[21px] shrink-0"
              strokeWidth={activeView === 'network' ? 2.2 : 1.75}
              aria-hidden="true"
            />
            <span className={labelClass}>Network</span>
          </button>

          <button
            type="button"
            onClick={() => handleNav('jobs')}
            aria-current={activeView === 'jobs' ? 'page' : undefined}
            className={stackedTabClass(activeView === 'jobs')}
          >
            <Briefcase
              className="w-[21px] h-[21px] shrink-0"
              strokeWidth={activeView === 'jobs' ? 2.2 : 1.75}
              aria-hidden="true"
            />
            <span className={labelClass}>Jobs</span>
          </button>

          <button
            type="button"
            onClick={() => handleNav('messages')}
            aria-current={activeView === 'messages' ? 'page' : undefined}
            className={stackedTabClass(activeView === 'messages')}
          >
            <span className="relative inline-flex items-center justify-center">
              <MessageCircleMore
                className="w-[21px] h-[21px] shrink-0"
                strokeWidth={activeView === 'messages' ? 2.2 : 1.75}
                aria-hidden="true"
              />
              {unreadMessages > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#CC1016] text-white text-[10px] font-bold leading-[16px] text-center tabular-nums">
                  {formatBadgeCount(unreadMessages)}
                </span>
              )}
            </span>
            <span className={labelClass}>Messaging</span>
          </button>

          <button
            type="button"
            onClick={() => (isSignedIn ? handleNav('notifications') : onSignIn())}
            aria-current={activeView === 'notifications' ? 'page' : undefined}
            aria-label={
              isSignedIn && unreadNotifications > 0
                ? `Notifications, ${unreadNotifications} unread`
                : 'Notifications'
            }
            className={stackedTabClass(activeView === 'notifications')}
          >
            <span className="relative inline-flex items-center justify-center">
              <Bell
                className="w-[21px] h-[21px] shrink-0"
                strokeWidth={activeView === 'notifications' ? 2.2 : 1.75}
                aria-hidden="true"
              />
              {isSignedIn && unreadNotifications > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#CC1016] text-white text-[10px] font-bold leading-[16px] text-center tabular-nums">
                  {formatBadgeCount(unreadNotifications)}
                </span>
              )}
            </span>
            <span className={labelClass}>Notifications</span>
          </button>

          {/* Me / Profile dropdown */}
          <div ref={meMenuRef} className="relative h-full shrink-0">
            <button
              type="button"
              onClick={handleMeClick}
              disabled={authLoading}
              aria-expanded={isSignedIn ? meMenuOpen : undefined}
              aria-haspopup={isSignedIn ? 'menu' : undefined}
              aria-label={isSignedIn ? 'Me menu' : 'Profile and sign in'}
              className={stackedTabClass(meIsActive || meMenuOpen)}
            >
              {isSignedIn && profile?.photoUrl ? (
                <img
                  src={profile.photoUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-[22px] h-[22px] rounded-full object-cover border border-[#CBD5E1] shrink-0"
                />
              ) : isSignedIn && initials ? (
                <span className="w-[22px] h-[22px] rounded-full bg-[#0B5ED7] text-white text-[10px] font-semibold inline-flex items-center justify-center shrink-0">
                  {initials}
                </span>
              ) : (
                <span className="w-[22px] h-[22px] rounded-full bg-[#E5E7EB] text-[#374151] inline-flex items-center justify-center shrink-0">
                  <User className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                </span>
              )}
              <span className={`${labelClass} inline-flex items-center gap-0.5`}>
                <span>Me</span>
                <ChevronDown className="w-3 h-3 shrink-0" strokeWidth={2.2} aria-hidden="true" />
              </span>
            </button>

            {isSignedIn && meMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1 w-56 rounded-xl bg-white border border-[#E5E7EB] shadow-lg py-2 z-50"
              >
                <div className="px-4 py-2 border-b border-[#F1F5F9]">
                  <p className="text-sm font-semibold text-[#0F172A] truncate">
                    {profile?.name || 'Member'}
                  </p>
                  <p className="text-xs text-[#64748B] truncate">
                    {profile?.headline || 'HIIDOCTORS member'}
                  </p>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNav('profile')}
                  className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-[#334155] hover:bg-[#F4F7FB] cursor-pointer text-left"
                >
                  <User className="w-4 h-4 shrink-0" aria-hidden="true" />
                  View Profile
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNav('settings')}
                  className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-[#334155] hover:bg-[#F4F7FB] cursor-pointer text-left"
                >
                  <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Settings
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNav('admin')}
                    className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-[#334155] hover:bg-[#F4F7FB] cursor-pointer text-left"
                  >
                    <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Admin
                  </button>
                )}
                <div className="my-1 border-t border-[#F1F5F9]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMeMenuOpen(false);
                    onSignOut();
                  }}
                  className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer text-left"
                >
                  <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Sign Out
                </button>
              </div>
            )}
          </div>

          {/* Vertical hairline divider */}
          <div className="h-10 w-px bg-[#E5E7EB] mx-2 shrink-0" aria-hidden="true" />

          {/* Blogs (and optional Admin tab for quick access) */}
          <button
            type="button"
            onClick={() => handleNav('blogs')}
            aria-current={activeView === 'blogs' ? 'page' : undefined}
            className={stackedTabClass(activeView === 'blogs')}
          >
            <BookOpen
              className="w-[21px] h-[21px] shrink-0"
              strokeWidth={activeView === 'blogs' ? 2.2 : 1.75}
              aria-hidden="true"
            />
            <span className={labelClass}>Blogs</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => handleNav('admin')}
              aria-current={activeView === 'admin' ? 'page' : undefined}
              className={stackedTabClass(activeView === 'admin')}
            >
              <Shield
                className="w-[21px] h-[21px] shrink-0"
                strokeWidth={activeView === 'admin' ? 2.2 : 1.75}
                aria-hidden="true"
              />
              <span className={labelClass}>Admin</span>
            </button>
          )}
        </nav>

        {/* Compact Mobile Search + Menu Trigger */}
        <div className="flex lg:hidden items-center gap-2 flex-1 justify-end min-w-0">
          <form onSubmit={handleSearchFormSubmit} className="flex-1 max-w-[200px] min-w-0">
            <label htmlFor="topnav-search-mobile" className="sr-only">
              Search
            </label>
            <div className="relative">
              <SearchIcon
                className="w-4 h-4 text-[#0F172A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="topnav-search-mobile"
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder="Search"
                className="w-full h-9 pl-9 pr-3 rounded-full border border-[#9CA3AF] bg-white text-sm text-[#0F172A] placeholder:text-[#6B7280] focus:outline-none focus:border-[#0F172A]"
              />
            </div>
          </form>
          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="p-2 rounded-lg text-[#334155] hover:bg-[#EEF3F8] transition-colors cursor-pointer shrink-0"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Collapsible Mobile Menu */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#E5E7EB] bg-white px-4 py-3 space-y-1">
          {[
            { id: 'feed' as AppView, label: 'Feed', icon: Home, badge: 0 },
            { id: 'network' as AppView, label: 'Network', icon: Users, badge: 0 },
            { id: 'jobs' as AppView, label: 'Jobs', icon: Briefcase, badge: 0 },
            { id: 'messages' as AppView, label: 'Messaging', icon: MessageCircleMore, badge: unreadMessages },
            { id: 'blogs' as AppView, label: 'Blogs', icon: BookOpen, badge: 0 },
          ].map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`flex items-center justify-between w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                  isActive
                    ? 'bg-[#F1F5F9] text-[#0F172A]'
                    : 'text-[#334155] hover:bg-[#F8FAFC]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {item.label}
                </span>
                {item.badge > 0 && (
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#CC1016] text-white text-[11px] font-bold leading-5 text-center tabular-nums">
                    {formatBadgeCount(item.badge)}
                  </span>
                )}
              </button>
            );
          })}

          {isSignedIn ? (
            <>
              <button
                type="button"
                onClick={() => handleNav('notifications')}
                className="flex items-center justify-between w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Notifications
                </span>
                {unreadNotifications > 0 && (
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#CC1016] text-white text-[11px] font-bold leading-5 text-center tabular-nums">
                    {formatBadgeCount(unreadNotifications)}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleNav('profile')}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <User className="w-4 h-4 shrink-0" aria-hidden="true" />
                My Profile
              </button>
              <button
                type="button"
                onClick={() => handleNav('settings')}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
                Settings
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => handleNav('admin')}
                  className="flex items-center gap-2.5 w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Admin
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onSignOut();
                }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                Sign Out
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onSignIn();
                }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />
                Notifications
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onSignIn();
                }}
                className="mt-2 w-full px-4 py-2.5 rounded-full bg-[#0B5ED7] text-white text-sm font-medium cursor-pointer"
              >
                Sign In / Choose Role
              </button>
            </>
          )}
        </div>
      )}
    </header>
  );
}
