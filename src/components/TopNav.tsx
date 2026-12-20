import {
  BookOpen,
  Briefcase,
  Home,
  Menu,
  MessageCircle,
  Search as SearchIcon,
  Shield,
  User,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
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

  const handleNav = (id: AppView) => {
    setMobileOpen(false);
    onNavigate(id);
  };

  const handleSearchFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setMobileOpen(false);
    onSearchSubmit(searchQuery);
  };

  const navBtnClass = (isActive: boolean) =>
    `inline-flex items-center gap-1.5 px-2.5 py-2 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7] rounded-t ${
      isActive
        ? 'text-[#0B5ED7] border-[#0B5ED7]'
        : 'text-[#475569] border-transparent hover:text-[#0F172A] hover:border-[#CBD5E1]'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-[#DCE4EE]">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 lg:gap-4">
        {/* Brand */}
        <button
          type="button"
          onClick={() => handleNav('feed')}
          className="font-display text-lg font-bold tracking-tight text-[#0B5ED7] whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7] rounded"
        >
          HIIDOCTORS
        </button>

        {/* Desktop LinkedIn-Style Top Section: Feed, Network, Jobs, Search Bar, Messaging, Profile, Blogs */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center flex-1 justify-between gap-2 min-w-0 ml-2"
        >
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => handleNav('feed')}
              className={navBtnClass(activeView === 'feed')}
            >
              <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Feed</span>
            </button>
            <button
              type="button"
              onClick={() => handleNav('network')}
              className={navBtnClass(activeView === 'network')}
            >
              <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Network</span>
            </button>
            <button
              type="button"
              onClick={() => handleNav('jobs')}
              className={navBtnClass(activeView === 'jobs')}
            >
              <Briefcase className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Jobs</span>
            </button>
          </div>

          {/* Inline Search Bar */}
          <form
            role="search"
            onSubmit={handleSearchFormSubmit}
            className="flex-1 max-w-[300px] mx-2 min-w-[160px]"
          >
            <label htmlFor="topnav-search" className="sr-only">
              Search doctors, jobs, and organizations
            </label>
            <div className="relative">
              <SearchIcon
                className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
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
                placeholder="Search doctors, jobs, orgs..."
                className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-[#DCE4EE] bg-[#F4F7FB] text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#0B5ED7] focus:ring-2 focus:ring-[#0B5ED7]/15"
              />
            </div>
          </form>

          {/* Right Group: Messaging, Profile, Blogs (+ optional Admin) */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => handleNav('messages')}
              className={navBtnClass(activeView === 'messages')}
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Messaging</span>
              {unreadMessages > 0 && (
                <span className="ml-0.5 text-xs font-mono font-semibold text-[#0B5ED7] tabular-nums">
                  ({unreadMessages})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => (isSignedIn ? handleNav('profile') : onSignIn())}
              disabled={authLoading}
              className={navBtnClass(activeView === 'profile')}
            >
              <User className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isSignedIn
                  ? profile?.name
                    ? profile.name.split(' ')[0]
                    : 'Profile'
                  : 'Profile'}
              </span>
              {isSignedIn && unreadNotifications > 0 && (
                <span className="ml-0.5 text-xs font-mono font-semibold text-[#0B5ED7] tabular-nums">
                  ({unreadNotifications})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleNav('blogs')}
              className={navBtnClass(activeView === 'blogs')}
            >
              <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Blogs</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => handleNav('admin')}
                className={navBtnClass(activeView === 'admin')}
              >
                <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Admin</span>
              </button>
            )}
          </div>
        </nav>

        {/* Compact Mobile Search + Menu Trigger */}
        <div className="flex lg:hidden items-center gap-2 flex-1 justify-end min-w-0">
          <form onSubmit={handleSearchFormSubmit} className="flex-1 max-w-[220px] min-w-0">
            <label htmlFor="topnav-search-mobile" className="sr-only">
              Search
            </label>
            <div className="relative">
              <SearchIcon
                className="w-4 h-4 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="topnav-search-mobile"
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder="Search..."
                className="w-full pl-8 pr-2 py-1.5 rounded-lg border border-[#DCE4EE] bg-[#F4F7FB] text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#0B5ED7]"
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
        <div className="lg:hidden border-t border-[#DCE4EE] bg-white px-4 py-3 space-y-1">
          {[
            { id: 'feed' as AppView, label: 'Feed', icon: Home },
            { id: 'network' as AppView, label: 'Network', icon: Users },
            { id: 'jobs' as AppView, label: 'Jobs', icon: Briefcase },
            { id: 'search' as AppView, label: 'Search Directory', icon: SearchIcon },
            {
              id: 'messages' as AppView,
              label: unreadMessages > 0 ? `Messaging (${unreadMessages})` : 'Messaging',
              icon: MessageCircle,
            },
            { id: 'blogs' as AppView, label: 'Blogs', icon: BookOpen },
          ].map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`flex items-center gap-2.5 w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                  isActive
                    ? 'bg-[#EBF3FE] text-[#0B5ED7]'
                    : 'text-[#334155] hover:bg-[#F4F7FB]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}

          {isAdmin && (
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className="flex items-center gap-2.5 w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#334155] hover:bg-[#F4F7FB] cursor-pointer"
            >
              <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
              Admin
            </button>
          )}

          {isSignedIn ? (
            <>
              <button
                type="button"
                onClick={() => handleNav('profile')}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#334155] hover:bg-[#F4F7FB] cursor-pointer"
              >
                <User className="w-4 h-4 shrink-0" aria-hidden="true" />
                My Profile
              </button>
              <button
                type="button"
                onClick={() => handleNav('notifications')}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#334155] hover:bg-[#F4F7FB] cursor-pointer"
              >
                Notifications{unreadNotifications > 0 ? ` (${unreadNotifications})` : ''}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onSignOut();
                }}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
              >
                Sign Out
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onSignIn();
              }}
              className="mt-2 w-full px-4 py-2.5 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium cursor-pointer"
            >
              Sign In / Choose Role
            </button>
          )}
        </div>
      )}
    </header>
  );
}
