import { Briefcase, Home, MessageCircleMore, User, Users } from 'lucide-react';
import type { AppView, PublicProfile } from '../types';
import {
  MOBILE_BOTTOM_NAV_ITEMS,
  resolveActiveBottomTab,
  type BottomNavTabId,
} from '../utils/mobileNav';

interface MobileBottomNavProps {
  activeView: AppView;
  isSignedIn: boolean;
  profile: PublicProfile | null;
  unreadMessages: number;
  onNavigate: (view: AppView) => void;
}

function formatBadgeCount(count: number): string {
  return count > 99 ? '99+' : String(count);
}

const ICONS: Record<BottomNavTabId, typeof Home> = {
  feed: Home,
  network: Users,
  jobs: Briefcase,
  messages: MessageCircleMore,
  profile: User,
};

function getInitials(name: string): string {
  return name
    .replace(/^Dr\.?\s+/i, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] ?? '')
    .join('')
    .toUpperCase();
}

export function MobileBottomNav({
  activeView,
  isSignedIn,
  profile,
  unreadMessages,
  onNavigate,
}: MobileBottomNavProps) {
  const activeTab = resolveActiveBottomTab(activeView);

  return (
    <nav
      aria-label="Mobile navigation"
      className="lg:hidden fixed inset-x-0 bottom-0 z-40 bg-white/95 backdrop-blur-sm border-t border-[#DCE4EE] pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_10px_rgba(15,23,42,0.05)]"
    >
      <div className="grid grid-cols-5 h-14 max-w-[640px] mx-auto">
        {MOBILE_BOTTOM_NAV_ITEMS.map((item) => {
          const Icon = ICONS[item.id];
          const isActive = activeTab === item.id;
          const showMessageBadge = item.id === 'messages' && isSignedIn && unreadMessages > 0;
          const showProfileAvatar = item.id === 'profile' && isSignedIn && profile;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={isActive ? 'page' : undefined}
              aria-label={
                showMessageBadge
                  ? `${item.label}, ${unreadMessages} unread`
                  : item.label
              }
              className={`relative flex flex-col items-center justify-center gap-0.5 min-w-0 px-1 py-1.5 transition-colors cursor-pointer active:bg-[#F1F5F9] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0B5ED7] ${
                isActive ? 'text-[#0B5ED7]' : 'text-[#52525B]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-3 h-0.5 rounded-b bg-[#0B5ED7]"
                />
              )}
              <span className="relative inline-flex items-center justify-center w-6 h-6">
                {showProfileAvatar && profile.photoUrl ? (
                  <img
                    src={profile.photoUrl}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className={`w-5 h-5 rounded-full object-cover ${
                      isActive ? 'ring-2 ring-[#0B5ED7]' : 'border border-[#CBD5E1]'
                    }`}
                  />
                ) : showProfileAvatar && profile.name ? (
                  <span
                    className={`w-5 h-5 rounded-full text-[9px] font-bold inline-flex items-center justify-center ${
                      isActive
                        ? 'bg-[#0B5ED7] text-white'
                        : 'bg-[#E2EBF6] text-[#1E3A5F]'
                    }`}
                  >
                    {getInitials(profile.name) || 'U'}
                  </span>
                ) : (
                  <Icon
                    className="w-[21px] h-[21px] shrink-0"
                    strokeWidth={isActive ? 2.3 : 1.75}
                    aria-hidden="true"
                  />
                )}
                {showMessageBadge && (
                  <span className="absolute -top-1 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[#CC1016] text-white text-[10px] font-bold leading-[16px] text-center tabular-nums">
                    {formatBadgeCount(unreadMessages)}
                  </span>
                )}
              </span>
              <span
                className={`text-[10px] leading-tight truncate max-w-full ${
                  isActive ? 'font-semibold' : 'font-medium'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
