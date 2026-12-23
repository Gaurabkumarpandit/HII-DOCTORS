import { useState } from 'react';
import { ExternalLink, Flag, Globe, MapPin, Pencil } from 'lucide-react';
import type { ConnectionRecord, FeedPost, PostComment, PublicProfile, ReportTargetType } from '../types';
import { Avatar } from './Avatar';
import { PostCard } from './FeedView';

const EMPTY_COMMENTS: PostComment[] = [];

interface ProfileViewProps {
  profile: PublicProfile;
  isOwnProfile: boolean;
  isSignedIn: boolean;
  isSuspended?: boolean;
  currentUid: string | null;
  isAdmin: boolean;
  connection: ConnectionRecord | null;
  connectionsLoading?: boolean;
  isFollowing: boolean;
  authoredPosts: FeedPost[];
  connections: PublicProfile[];
  likedPostIds: Set<string>;
  commentsByPost: Record<string, PostComment[]>;
  onEditProfile: () => void;
  onConnect: (targetUid: string) => void;
  onAcceptConnection: (conn: ConnectionRecord) => void;
  onRemoveConnection?: (connectionId: string) => void;
  onToggleFollow: (targetUid: string) => void;
  onToggleLike: (post: FeedPost) => void;
  onLoadComments: (postId: string) => void;
  onAddComment: (post: FeedPost, content: string) => Promise<void>;
  onDeleteComment?: (post: FeedPost, commentId: string) => Promise<void> | void;
  onDeletePost: (postId: string) => void;
  onOpenProfile: (uid: string) => void;
  onOpenOrg: (orgId: string) => void;
  onReport: (targetType: ReportTargetType, targetId: string, label: string) => void;
  onMessage: (targetUid: string) => void;
}

export function ProfileSkeleton() {
  return (
    <main
      aria-busy="true"
      aria-label="Loading profile"
      className="max-w-[1000px] mx-auto px-4 sm:px-6 py-6 lg:py-8 space-y-6"
    >
      <section className="bg-white border border-[#DCE4EE] rounded-xl overflow-hidden animate-pulse">
        <div className="h-36 sm:h-48 bg-[#E2EBF6]" />
        <div className="px-6 pb-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 relative z-10 mb-4">
            <div className="w-24 h-24 rounded-full bg-[#DCE4EE] ring-4 ring-white shrink-0" />
            <div className="h-9 w-28 rounded-lg bg-[#E2EBF6]" />
          </div>
          <div className="h-7 w-52 max-w-full rounded bg-[#E2EBF6]" />
          <div className="h-4 w-72 max-w-full rounded bg-[#EEF3F8] mt-2.5" />
          <div className="h-4 w-60 max-w-full rounded bg-[#EEF3F8] mt-2" />
        </div>
        <div className="flex items-center gap-6 px-6 py-3.5 border-t border-[#DCE4EE]">
          <div className="h-4 w-24 rounded bg-[#E2EBF6]" />
          <div className="h-4 w-16 rounded bg-[#EEF3F8]" />
          <div className="h-4 w-24 rounded bg-[#EEF3F8]" />
        </div>
      </section>
      <section className="bg-white border border-[#DCE4EE] rounded-xl p-6 space-y-3 animate-pulse">
        <div className="h-5 w-20 rounded bg-[#E2EBF6]" />
        <div className="h-4 w-full rounded bg-[#EEF3F8]" />
        <div className="h-4 w-4/5 rounded bg-[#EEF3F8]" />
      </section>
    </main>
  );
}

export function ProfileView({
  profile,
  isOwnProfile,
  isSignedIn,
  isSuspended = false,
  currentUid,
  isAdmin,
  connection,
  connectionsLoading = false,
  isFollowing,
  authoredPosts,
  connections,
  likedPostIds,
  commentsByPost,
  onEditProfile,
  onConnect,
  onAcceptConnection,
  onRemoveConnection,
  onToggleFollow,
  onToggleLike,
  onLoadComments,
  onAddComment,
  onDeleteComment,
  onDeletePost,
  onOpenProfile,
  onOpenOrg,
  onReport,
  onMessage,
}: ProfileViewProps) {
  const [activeTab, setActiveTab] = useState<'posts' | 'about' | 'connections'>('about');

  const isDoctor = profile.accountType === 'doctor';
  const hasMetrics =
    isDoctor &&
    (profile.surgeriesCount !== undefined ||
      profile.proceduresCount !== undefined ||
      profile.otherMetricsCount !== undefined);

  const displayedConnectionsCount =
    isOwnProfile && !connectionsLoading
      ? connections.length
      : connections.length || profile.connectionsCount || 0;

  const renderConnectionButton = () => {
    if (isOwnProfile) {
      return (
        <button
          type="button"
          onClick={onEditProfile}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#CBD5E1] bg-white text-sm font-medium text-[#0F172A] hover:bg-[#F4F7FB] cursor-pointer whitespace-nowrap"
        >
          <Pencil className="w-4 h-4" aria-hidden="true" />
          Edit Profile
        </button>
      );
    }

    const isConnected = connection?.status === 'accepted';
    const isPendingSent = connection?.status === 'pending' && connection.requesterUid === currentUid;
    const isPendingReceived = connection?.status === 'pending' && connection.addresseeUid === currentUid;

    let connectionControls = (
      <button
        type="button"
        disabled={isSignedIn && isSuspended}
        onClick={() => onConnect(profile.uid)}
        className="px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
      >
        Connect
      </button>
    );

    if (isSignedIn && connectionsLoading) {
      connectionControls = (
        <span className="px-4 py-2 rounded-lg bg-[#EEF3F8] text-[#64748B] text-sm font-medium whitespace-nowrap">
          Loading...
        </span>
      );
    } else if (isConnected) {
      connectionControls = (
        <>
          <span className="px-4 py-2 rounded-lg bg-[#EEF3F8] text-[#334155] text-sm font-medium whitespace-nowrap">
            Connected
          </span>
          <button
            type="button"
            onClick={() => onMessage(profile.uid)}
            className="px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] cursor-pointer whitespace-nowrap"
          >
            Message
          </button>
          {onRemoveConnection && connection && (
            <button
              type="button"
              disabled={isSuspended}
              onClick={() => onRemoveConnection(connection.connectionId)}
              className="px-3 py-2 rounded-lg border border-[#CBD5E1] text-[#64748B] text-sm font-medium hover:text-[#B91C1C] hover:border-[#FCA5A5] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              Remove
            </button>
          )}
        </>
      );
    } else if (isPendingSent && connection) {
      connectionControls = (
        <>
          <span className="px-4 py-2 rounded-lg bg-[#EEF3F8] text-[#475569] text-sm font-medium whitespace-nowrap">
            Pending
          </span>
          {onRemoveConnection && (
            <button
              type="button"
              disabled={isSuspended}
              onClick={() => onRemoveConnection(connection.connectionId)}
              className="px-3 py-2 rounded-lg border border-[#CBD5E1] text-[#475569] text-sm font-medium hover:bg-[#F4F7FB] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              Cancel
            </button>
          )}
        </>
      );
    } else if (isPendingReceived && connection) {
      connectionControls = (
        <>
          <button
            type="button"
            disabled={isSuspended}
            onClick={() => onAcceptConnection(connection)}
            className="px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
          >
            Accept
          </button>
          {onRemoveConnection && (
            <button
              type="button"
              disabled={isSuspended}
              onClick={() => onRemoveConnection(connection.connectionId)}
              className="px-4 py-2 rounded-lg border border-[#CBD5E1] text-[#475569] text-sm font-medium hover:bg-[#F4F7FB] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              Reject
            </button>
          )}
        </>
      );
    }

    return (
      <div className="flex flex-wrap items-center gap-2">
        {connectionControls}
        <button
          type="button"
          disabled={isSignedIn && isSuspended}
          onClick={() => onToggleFollow(profile.uid)}
          className={`px-4 py-2 rounded-lg text-sm font-medium border disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap ${
            isFollowing
              ? 'border-[#0B5ED7] bg-[#EBF3FE] text-[#0B5ED7]'
              : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F4F7FB]'
          }`}
        >
          {isFollowing ? 'Following' : 'Follow'}
        </button>
        {isSignedIn && !isSuspended && (
          <button
            type="button"
            aria-label={`Report ${profile.name}`}
            onClick={() => onReport('user', profile.uid, profile.name)}
            className="p-2 rounded-lg border border-[#DCE4EE] text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
          >
            <Flag className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>
    );
  };

  return (
    <main className="max-w-[1000px] mx-auto px-4 sm:px-6 py-6 lg:py-8 space-y-6">
      {/* Header Card */}
      <section className="bg-white border border-[#DCE4EE] rounded-xl overflow-hidden">
        <div className="h-28 sm:h-44 bg-gradient-to-br from-[#DCE8F7] via-[#E8F0FA] to-[#F1F5F9] relative overflow-hidden">
          {profile.coverUrl && (
            <img
              src={profile.coverUrl}
              alt={`${profile.name} cover`}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          )}
        </div>

        <div className="px-4 sm:px-6 pb-5 sm:pb-6">
          <div className="flex flex-wrap items-end justify-between gap-3 -mt-10 sm:-mt-12 relative z-10 mb-3 sm:mb-4">
            <Avatar
              src={profile.photoUrl}
              name={profile.name}
              size="xl"
              className="ring-4 ring-white !w-20 !h-20 sm:!w-24 sm:!h-24 !text-xl sm:!text-2xl"
            />
            <div className="pb-0.5 sm:pb-1">{renderConnectionButton()}</div>
          </div>

          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A] break-words">
            {profile.name || 'Member'}
          </h1>
          {profile.headline && (
            <p className="text-sm sm:text-base text-[#334155] mt-0.5 sm:mt-1 break-words">{profile.headline}</p>
          )}
          <div className="space-y-1 mt-2 text-xs sm:text-sm text-[#64748B]">
            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span>{isDoctor ? 'Healthcare Professional' : 'General User'}</span>
              {profile.specialty && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{profile.specialty}</span>
                </>
              )}
              {profile.experienceYears !== undefined && isDoctor && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{profile.experienceYears} yrs exp</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>Self-declared</span>
            </p>
            <p className="tabular-nums">{displayedConnectionsCount} connections</p>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-[#475569] mt-2.5 sm:mt-3">
            {profile.location && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
                {profile.location}
              </span>
            )}
            {profile.contactWebsite && (
              <a
                href={profile.contactWebsite}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[#0B5ED7] hover:underline"
              >
                <Globe className="w-4 h-4" aria-hidden="true" />
                Website
              </a>
            )}
            {profile.linkedinUrl && (
              <a
                href={profile.linkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[#0B5ED7] hover:underline"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                LinkedIn Profile
              </a>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Profile sections"
          className="flex items-center gap-3 sm:gap-6 px-3 sm:px-6 border-t border-[#DCE4EE] overflow-x-auto"
        >
          {[
            { id: 'about', label: 'About' },
            { id: 'posts', label: `Posts (${authoredPosts.length})` },
            { id: 'connections', label: `Connections (${displayedConnectionsCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id as 'about' | 'posts' | 'connections')}
              className={`min-h-[44px] py-2.5 sm:py-3.5 text-xs sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'border-[#0B5ED7] text-[#0B5ED7]'
                  : 'border-transparent text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {tab.id === 'about' ? (
                <>
                  <span className="sm:hidden">About</span>
                  <span className="hidden sm:inline">About &amp; Details</span>
                </>
              ) : (
                tab.label
              )}
            </button>
          ))}
        </div>
      </section>

      {activeTab === 'about' && (
        <div className="space-y-4 sm:space-y-5">
          {/* Self-declared Snapshot for Doctor Profiles: Speciality & Location */}
          {isDoctor && (profile.specialty || profile.location || profile.currentOrganization || profile.experienceYears !== undefined) && (
            <section className="bg-white border border-[#DCE4EE] rounded-xl p-4 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                <h2 className="font-display text-base sm:text-lg font-semibold text-[#0F172A]">
                  Overview
                </h2>
                <span className="text-[11px] text-[#64748B]">Self-declared</span>
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#EEF3F8] text-sm">
                {profile.specialty && (
                  <div className="py-2.5 first:pt-0 last:pb-0 sm:py-0 sm:pr-5">
                    <dt className="text-xs text-[#64748B]">Speciality</dt>
                    <dd className="font-semibold text-[#0F172A] mt-0.5 break-words">
                      {profile.specialty}
                    </dd>
                  </div>
                )}
                {profile.location && (
                  <div className="py-2.5 first:pt-0 last:pb-0 sm:py-0 sm:px-5">
                    <dt className="text-xs text-[#64748B]">Location</dt>
                    <dd className="font-semibold text-[#0F172A] mt-0.5 break-words">
                      {profile.location}
                    </dd>
                  </div>
                )}
                {(profile.currentOrganization || profile.experienceYears !== undefined) && (
                  <div className="py-2.5 first:pt-0 last:pb-0 sm:py-0 sm:pl-5">
                    <dt className="text-xs text-[#64748B]">
                      {profile.currentOrganization ? 'Current practice' : 'Experience'}
                    </dt>
                    <dd className="font-semibold text-[#0F172A] mt-0.5 break-words">
                      {profile.currentOrganization || `${profile.experienceYears} years (self-declared)`}
                    </dd>
                  </div>
                )}
              </dl>
            </section>
          )}

          {/* Professional Summary / About */}
          <section className="bg-white border border-[#DCE4EE] rounded-xl p-4 sm:p-6 space-y-3">
            <h2 className="font-display text-base sm:text-lg font-semibold text-[#0F172A]">
              {isDoctor ? 'Professional Summary' : 'About'}
            </h2>
            <p className="text-sm text-[#334155] leading-relaxed whitespace-pre-wrap break-words">
              {profile.about || 'No summary added yet.'}
            </p>
            {!isDoctor && (profile.age || profile.gender) && (
              <p className="text-sm text-[#64748B] pt-2 border-t border-[#EEF3F8]">
                {profile.age ? `Age ${profile.age}` : ''}
                {profile.age && profile.gender ? ' · ' : ''}
                {profile.gender || ''}
              </p>
            )}
          </section>

          {/* Clinical Metrics (self-reported) */}
          {hasMetrics && (
            <section className="bg-white border border-[#DCE4EE] rounded-xl p-4 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
                <h2 className="font-display text-base sm:text-lg font-semibold text-[#0F172A]">
                  Clinical Volume
                </h2>
                <span className="text-[11px] text-[#64748B]">Self-reported · Not externally verified</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                {profile.surgeriesCount !== undefined && (
                  <div>
                    <p className="font-mono text-2xl font-medium text-[#0F172A] tabular-nums">
                      {profile.surgeriesCount.toLocaleString()}
                    </p>
                    <p className="text-sm text-[#475569] mt-0.5">Surgeries performed (self-reported)</p>
                  </div>
                )}
                {profile.proceduresCount !== undefined && (
                  <div>
                    <p className="font-mono text-2xl font-medium text-[#0F172A] tabular-nums">
                      {profile.proceduresCount.toLocaleString()}
                    </p>
                    <p className="text-sm text-[#475569] mt-0.5">Procedures performed (self-reported)</p>
                  </div>
                )}
                {profile.otherMetricsCount !== undefined && (
                  <div>
                    <p className="font-mono text-2xl font-medium text-[#0F172A] tabular-nums">
                      {profile.otherMetricsCount.toLocaleString()}
                    </p>
                    <p className="text-sm text-[#475569] mt-0.5">
                      {profile.otherMetricsLabel || 'Cases reviewed'} (self-reported)
                    </p>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Experience */}
          {isDoctor && (profile.currentPosition || profile.currentOrganization || (profile.previousExperience?.length ?? 0) > 0) && (
            <section className="bg-white border border-[#DCE4EE] rounded-xl p-4 sm:p-6 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-base sm:text-lg font-semibold text-[#0F172A]">
                  Experience
                </h2>
                <span className="text-[11px] text-[#64748B]">Self-declared</span>
              </div>
              <div className="space-y-3 text-sm">
                {(profile.currentPosition || profile.currentOrganization) && (
                  <div className="pb-3 border-b border-[#EEF3F8]">
                    <p className="font-semibold text-[#0F172A] break-words">
                      {profile.currentPosition || 'Clinician'}
                    </p>
                    <p className="text-[#475569] break-words">
                      {profile.currentOrganization ? `${profile.currentOrganization} · Current` : 'Current'}
                    </p>
                  </div>
                )}
                {(profile.previousExperience ?? []).map((item, idx) => (
                  <p key={idx} className="text-[#475569] break-words">{item}</p>
                ))}
              </div>
            </section>
          )}

          {/* Education */}
          {isDoctor && (profile.education || profile.college) && (
            <section className="bg-white border border-[#DCE4EE] rounded-xl p-4 sm:p-6 space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-base sm:text-lg font-semibold text-[#0F172A]">
                  Education
                </h2>
                <span className="text-[11px] text-[#64748B]">Self-declared</span>
              </div>
              {profile.education && (
                <p className="text-sm font-semibold text-[#0F172A] break-words">{profile.education}</p>
              )}
              {profile.college && (
                <p className="text-sm text-[#475569] break-words">{profile.college}</p>
              )}
            </section>
          )}

          {/* Expertise & Languages */}
          {isDoctor && (profile.subSpecialties?.length || profile.skills?.length || profile.languages?.length) ? (
            <section className="bg-white border border-[#DCE4EE] rounded-xl p-4 sm:p-6 space-y-4">
              <h2 className="font-display text-base sm:text-lg font-semibold text-[#0F172A]">
                Expertise
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5 text-sm">
                {profile.subSpecialties && profile.subSpecialties.length > 0 && (
                  <div>
                    <h3 className="text-xs font-medium text-[#64748B] mb-1">
                      Sub-specialties
                    </h3>
                    <p className="text-[#334155] leading-relaxed break-words">
                      {profile.subSpecialties.join(' · ')}
                    </p>
                  </div>
                )}
                {profile.skills && profile.skills.length > 0 && (
                  <div>
                    <h3 className="text-xs font-medium text-[#64748B] mb-1">
                      Skills &amp; areas of focus
                    </h3>
                    <p className="text-[#334155] leading-relaxed break-words">
                      {profile.skills.join(' · ')}
                    </p>
                  </div>
                )}
                {profile.languages && profile.languages.length > 0 && (
                  <div>
                    <h3 className="text-xs font-medium text-[#64748B] mb-1">
                      Languages spoken
                    </h3>
                    <p className="text-[#334155] leading-relaxed break-words">
                      {profile.languages.join(' · ')}
                    </p>
                  </div>
                )}
              </div>
            </section>
          ) : null}

          {/* Achievements */}
          {profile.achievements && (
            <section className="bg-white border border-[#DCE4EE] rounded-xl p-4 sm:p-6 space-y-2">
              <h2 className="font-display text-base sm:text-lg font-semibold text-[#0F172A]">
                Achievements
              </h2>
              <p className="text-sm text-[#334155] leading-relaxed whitespace-pre-wrap break-words">
                {profile.achievements}
              </p>
            </section>
          )}
        </div>
      )}

      {activeTab === 'posts' && (
        <div className="space-y-5">
          {authoredPosts.length === 0 ? (
            <div className="bg-white border border-[#DCE4EE] rounded-xl p-10 text-center">
              <p className="text-sm text-[#64748B]">
                {isOwnProfile
                  ? 'You have no posts yet — share an update from the Feed.'
                  : `${profile.name} hasn’t shared any posts yet.`}
              </p>
            </div>
          ) : (
            authoredPosts.map((post) => (
              <PostCard
                key={post.postId}
                post={post}
                isLiked={likedPostIds.has(post.postId)}
                comments={commentsByPost[post.postId] ?? EMPTY_COMMENTS}
                isSignedIn={isSignedIn}
                isSuspended={isSuspended}
                currentUid={currentUid}
                isAdmin={isAdmin}
                onToggleLike={onToggleLike}
                onLoadComments={onLoadComments}
                onAddComment={onAddComment}
                onDeleteComment={onDeleteComment}
                onDeletePost={onDeletePost}
                onOpenProfile={onOpenProfile}
                onOpenOrg={onOpenOrg}
                onHashtagClick={() => {}}
                onReport={onReport}
              />
            ))
          )}
        </div>
      )}

      {activeTab === 'connections' && (
        <section className="bg-white border border-[#DCE4EE] rounded-xl p-6">
          <h2 className="font-display text-lg font-semibold text-[#0F172A] mb-4">Connections</h2>
          {connections.length === 0 ? (
            <p className="text-sm text-[#64748B]">
              {isOwnProfile
                ? 'No connections listed yet.'
                : 'Connections list is private.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {connections.map((conn) => (
                <button
                  key={conn.uid}
                  type="button"
                  onClick={() => onOpenProfile(conn.uid)}
                  className="flex items-center gap-3 p-3 rounded-lg border border-[#EEF3F8] hover:border-[#CBD5E1] text-left cursor-pointer"
                >
                  <Avatar src={conn.photoUrl} name={conn.name} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A] truncate">{conn.name}</p>
                    <p className="text-xs text-[#64748B] truncate">
                      {conn.headline || conn.specialty || conn.location || 'Member'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  );
}
