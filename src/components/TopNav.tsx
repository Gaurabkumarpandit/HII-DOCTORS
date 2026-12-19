import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import type { AppView, PublicProfile } from '../types';

interface TopNavProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  isSignedIn: boolean;
  isAdmin: boolean;
  profile: PublicProfile | null;
  unreadNotifications: number;
  onSignIn: () => void;
  onSignOut: () => void;
  authLoading: boolean;
}

export function TopNav({
  activeView,
  onNavigate,
  isSignedIn,
  isAdmin,
  profile,
  unreadNotifications,
  onSignIn,
  onSignOut,
  authLoading,
}: TopNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { id: AppView; label: string }[] = [
    { id: 'feed', label: 'Feed' },
    { id: 'network', label: 'Network' },
    { id: 'search', label: 'Search' },
    { id: 'organizations', label: 'Organizations' },
    { id: 'jobs', label: 'Jobs' },
  ];

  if (isAdmin) {
    navItems.push({ id: 'admin', label: 'Admin' });
  }

  const handleNav = (id: AppView) => {
    setMobileOpen(false);
    onNavigate(id);
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-[#DCE4EE]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => handleNav(isSignedIn || activeView !== 'landing' ? 'feed' : 'landing')}
          className="font-display text-lg font-bold tracking-tight text-[#0B5ED7] whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7] rounded"
        >
          HIIDOCTORS
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
          {navItems.map((item) => {
            const isActive =
              activeView === item.id ||
              (item.id === 'organizations' && activeView === 'org-detail');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7] ${
                  isActive
                    ? 'text-[#0B5ED7] border-[#0B5ED7]'
                    : 'text-[#475569] border-transparent hover:text-[#0F172A] hover:border-[#CBD5E1]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="hidden md:flex items-center shrink-0">
          {isSignedIn ? (
            <button
              type="button"
              onClick={() => handleNav('profile')}
              className="px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7] focus-visible:ring-offset-2"
            >
              {profile?.name ? profile.name.split(' ')[0] : 'My Profile'}
              {unreadNotifications > 0 ? ` (${unreadNotifications})` : ''}
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authLoading}
              className="px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7] focus-visible:ring-offset-2"
            >
              {authLoading ? 'Signing in...' : 'Sign In'}
            </button>
          )}
        </div>

        {/* Mobile Menu Trigger */}
        <button
          type="button"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden p-2 rounded-lg text-[#334155] hover:bg-[#EEF3F8] transition-colors cursor-pointer shrink-0"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Collapsible Mobile Menu */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#DCE4EE] bg-white px-4 py-3 space-y-1">
          {navItems.map((item) => {
            const isActive =
              activeView === item.id ||
              (item.id === 'organizations' && activeView === 'org-detail');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                  isActive
                    ? 'bg-[#EBF3FE] text-[#0B5ED7]'
                    : 'text-[#334155] hover:bg-[#F4F7FB]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          {isSignedIn && (
            <>
              <button
                type="button"
                onClick={() => handleNav('notifications')}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#334155] hover:bg-[#F4F7FB] cursor-pointer"
              >
                Notifications{unreadNotifications > 0 ? ` (${unreadNotifications})` : ''}
              </button>
              <button
                type="button"
                onClick={() => handleNav('profile')}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#334155] hover:bg-[#F4F7FB] cursor-pointer"
              >
                My Profile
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
          )}
          {!isSignedIn && (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onSignIn();
              }}
              className="mt-2 w-full px-4 py-2.5 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium cursor-pointer"
            >
              Sign In with Google
            </button>
          )}
        </div>
      )}
    </header>
  );
}
