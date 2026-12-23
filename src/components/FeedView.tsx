import { memo, useRef, useState } from 'react';
import { Flag, MessageSquare, Send, ThumbsUp, Trash2 } from 'lucide-react';
import { formatUserErrorMessage } from '../firebase';
import type { FeedPost, Organization, PostComment, PublicProfile, ReportTargetType } from '../types';
import { getCollapsedPostPreview, shouldCollapseLongPost } from '../utils/mobileNav';
import { formatRelativeDate } from '../utils/validation';
import { Avatar } from './Avatar';

const EMPTY_COMMENTS: PostComment[] = [];

interface PostCardProps {
  post: FeedPost;
  isLiked: boolean;
  comments: PostComment[];
  isSignedIn: boolean;
  isSuspended?: boolean;
  currentUid: string | null;
  isAdmin: boolean;
  onToggleLike: (post: FeedPost) => void;
  onLoadComments: (postId: string) => void;
  onAddComment: (post: FeedPost, content: string) => Promise<void>;
  onDeleteComment?: (post: FeedPost, commentId: string) => void;
  onDeletePost: (postId: string) => void;
  onOpenProfile: (uid: string) => void;
  onOpenOrg: (orgId: string) => void;
  onHashtagClick: (tag: string) => void;
  onReport: (targetType: ReportTargetType, targetId: string, label: string) => void;
}

export const PostCard = memo(function PostCard({
  post,
  isLiked,
  comments,
  isSignedIn,
  isSuspended = false,
  currentUid,
  isAdmin,
  onToggleLike,
  onLoadComments,
  onAddComment,
  onDeleteComment,
  onDeletePost,
  onOpenProfile,
  onOpenOrg,
  onHashtagClick,
  onReport,
}: PostCardProps) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [showAllComments, setShowAllComments] = useState(false);
  const [expandedText, setExpandedText] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentError, setCommentError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const commentsLoadedRef = useRef(false);

  const canDelete = Boolean(currentUid && !isSuspended && (post.authorUid === currentUid || isAdmin));
  const isLongPost = shouldCollapseLongPost(post.content);
  const displayedContent = isLongPost && !expandedText
    ? getCollapsedPostPreview(post.content)
    : post.content;

  const handleToggleComments = () => {
    const next = !commentsOpen;
    setCommentsOpen(next);
    if (next && !commentsLoadedRef.current) {
      commentsLoadedRef.current = true;
      onLoadComments(post.postId);
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) {
      setCommentError('Suspended accounts cannot comment.');
      return;
    }
    const trimmed = commentText.trim();
    if (!trimmed) return;
    setCommentError('');
    setSubmitting(true);
    try {
      await onAddComment(post, trimmed);
      setCommentText('');
      setCommentsOpen(true);
    } catch (err) {
      setCommentError(formatUserErrorMessage(err, 'Unable to post comment right now.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAuthorClick = () => {
    if (post.authorAccountType === 'org' && post.orgId) {
      onOpenOrg(post.orgId);
    } else {
      onOpenProfile(post.authorUid);
    }
  };

  const renderContent = (text: string) => {
    const tokens = text.split(/(#[a-zA-Z0-9_]{2,32})/g);
    return tokens.map((part, idx) => {
      if (part.startsWith('#')) {
        const tag = part.slice(1);
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onHashtagClick(tag)}
            className="text-[#0B5ED7] hover:underline font-medium cursor-pointer"
          >
            {part}
          </button>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  const visibleComments = showAllComments ? comments : comments.slice(0, 2);

  return (
    <article className="bg-white border border-[#DCE4EE] rounded-xl p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2.5 sm:gap-3 mb-3">
        <button
          type="button"
          onClick={handleAuthorClick}
          className="flex items-start gap-3 text-left min-w-0 flex-1 cursor-pointer group"
        >
          <Avatar
            src={post.authorPhotoUrl}
            name={post.authorName}
            size="md"
            variant={post.authorAccountType === 'org' ? 'org' : 'person'}
          />
          <div className="min-w-0 flex-1">
            <p className="font-display text-sm font-semibold text-[#0F172A] group-hover:text-[#0B5ED7] transition-colors truncate">
              {post.authorName}
            </p>
            <p className="text-xs text-[#64748B] truncate">
              {post.authorHeadline || (post.authorAccountType === 'doctor' ? 'Healthcare Professional' : 'Member')}
            </p>
            <p className="text-[11px] sm:text-xs text-[#64748B] mt-0.5 tabular-nums truncate">
              {formatRelativeDate(post.createdAt)}
              {post.authorAccountType === 'org' ? ' · Organization' : ' · Self-declared'}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          {isSignedIn && (
            <button
              type="button"
              aria-label={`Report post by ${post.authorName}`}
              onClick={() => onReport('post', post.postId, `Post by ${post.authorName}`)}
              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
            >
              <Flag className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              aria-label={`Delete post by ${post.authorName}`}
              onClick={() => onDeletePost(post.postId)}
              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="mb-3.5 sm:mb-4">
        <p className="text-[15px] text-[#1E293B] leading-[1.6] whitespace-pre-wrap break-words">
          {renderContent(displayedContent)}
        </p>
        {isLongPost && (
          <button
            type="button"
            onClick={() => setExpandedText((prev) => !prev)}
            className="mt-1 py-1 -ml-1 px-1 text-xs font-semibold text-[#0B5ED7] hover:underline cursor-pointer rounded"
          >
            {expandedText ? 'Show less' : 'See more'}
          </button>
        )}
      </div>

      <div className="flex items-center justify-between text-xs text-[#64748B] pb-2 sm:pb-2.5 border-b border-[#EEF3F8] tabular-nums">
        <span>{post.likesCount} {post.likesCount === 1 ? 'like' : 'likes'}</span>
        <button
          type="button"
          onClick={handleToggleComments}
          className="py-1 -mr-1 px-1 hover:text-[#0F172A] hover:underline cursor-pointer rounded"
        >
          {Math.max(post.commentsCount, comments.length)}{' '}
          {Math.max(post.commentsCount, comments.length) === 1 ? 'comment' : 'comments'}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1.5 sm:gap-2 pt-1.5 sm:pt-2">
        <button
          type="button"
          aria-pressed={isLiked}
          disabled={isSuspended}
          onClick={() => onToggleLike(post)}
          className={`inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[42px] px-2 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
            isLiked
              ? 'bg-[#EBF3FE] text-[#0B5ED7]'
              : 'text-[#475569] hover:bg-[#F4F7FB] hover:text-[#0F172A]'
          }`}
        >
          <ThumbsUp className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{isLiked ? 'Liked' : 'Like'}</span>
        </button>
        <button
          type="button"
          aria-expanded={commentsOpen}
          onClick={handleToggleComments}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[42px] px-2 py-2 rounded-lg text-sm font-medium text-[#475569] hover:bg-[#F4F7FB] hover:text-[#0F172A] transition-colors cursor-pointer"
        >
          <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Comment</span>
        </button>
      </div>

      {commentsOpen && (
        <div className="pt-4 mt-2 border-t border-[#EEF3F8] space-y-3">
          {visibleComments.map((c) => {
            const canDeleteComment = Boolean(
              onDeleteComment && currentUid && !isSuspended && (c.authorUid === currentUid || isAdmin)
            );
            return (
              <div key={c.commentId} className="flex items-start gap-2.5">
                <Avatar src={c.authorPhotoUrl} name={c.authorName} size="xs" />
                <div className="flex-1 bg-[#F4F7FB] rounded-lg px-3 py-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(c.authorUid)}
                      className="text-xs font-semibold text-[#0F172A] hover:text-[#0B5ED7] cursor-pointer"
                    >
                      {c.authorName}
                    </button>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-[#64748B] tabular-nums">
                        {formatRelativeDate(c.createdAt)}
                      </span>
                      {canDeleteComment && (
                        <button
                          type="button"
                          aria-label={`Delete comment by ${c.authorName}`}
                          onClick={() => onDeleteComment!(post, c.commentId)}
                          className="text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-[#334155] mt-0.5 leading-snug">{c.content}</p>
                </div>
              </div>
            );
          })}
          {comments.length > 2 && !showAllComments && (
            <button
              type="button"
              onClick={() => setShowAllComments(true)}
              className="text-xs font-medium text-[#0B5ED7] hover:underline cursor-pointer"
            >
              View all {comments.length} comments
            </button>
          )}
          <form onSubmit={handleCommentSubmit} className="space-y-1.5 pt-1">
            <div className="flex items-center gap-2">
              <label htmlFor={`comment-${post.postId}`} className="sr-only">
                Write a comment on {post.authorName}’s post
              </label>
              <input
                id={`comment-${post.postId}`}
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={
                  isSuspended
                    ? 'Commenting is disabled for suspended accounts'
                    : isSignedIn
                    ? 'Add a comment...'
                    : 'Sign in to add a comment...'
                }
                disabled={!isSignedIn || isSuspended || submitting}
                className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-[#CBD5E1] text-base sm:text-sm focus:outline-none focus:border-[#0B5ED7] disabled:bg-[#F4F7FB]"
              />
              <button
                type="submit"
                aria-label="Send comment"
                disabled={!isSignedIn || isSuspended || submitting || !commentText.trim()}
                className="w-10 h-10 inline-flex items-center justify-center rounded-lg bg-[#0B5ED7] text-white hover:bg-[#084298] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            {commentError && (
              <p role="alert" className="text-xs text-[#B91C1C]">
                {commentError}
              </p>
            )}
          </form>
        </div>
      )}
    </article>
  );
});

interface FeedViewProps {
  profile: PublicProfile | null;
  isSignedIn: boolean;
  isAdmin: boolean;
  isSuspended?: boolean;
  posts: FeedPost[];
  likedPostIds: Set<string>;
  commentsByPost: Record<string, PostComment[]>;
  suggestedProfiles: PublicProfile[];
  suggestedOrgs: Organization[];
  followedOrgIds: Set<string>;
  trendingHashtags: { tag: string; count: number }[];
  hashtagFilter: string;
  unreadNotifications: number;
  connectionsCount: number;
  connectionsLoading?: boolean;
  loading: boolean;
  feedError?: string | null;
  onRetryFeed?: () => void;
  hasMorePosts?: boolean;
  loadingMorePosts?: boolean;
  onLoadMorePosts?: () => void;
  onSetHashtagFilter: (tag: string) => void;
  onCreatePost: (content: string) => Promise<void>;
  onToggleLike: (post: FeedPost) => void;
  onLoadComments: (postId: string) => void;
  onAddComment: (post: FeedPost, content: string) => Promise<void>;
  onDeleteComment?: (post: FeedPost, commentId: string) => void;
  onDeletePost: (postId: string) => void;
  onOpenProfile: (uid: string) => void;
  onOpenOrg: (orgId: string) => void;
  onConnect: (uid: string) => void;
  onToggleFollowOrg: (org: Organization) => void;
  onNavigate: (view: 'profile' | 'network' | 'messages' | 'notifications' | 'organizations' | 'settings') => void;
  onSignIn: () => void;
  onReport: (targetType: ReportTargetType, targetId: string, label: string) => void;
}

export function FeedView({
  profile,
  isSignedIn,
  isAdmin,
  isSuspended = false,
  posts,
  likedPostIds,
  commentsByPost,
  suggestedProfiles,
  suggestedOrgs,
  followedOrgIds,
  trendingHashtags,
  hashtagFilter,
  unreadNotifications,
  connectionsCount,
  connectionsLoading = false,
  loading,
  feedError = null,
  onRetryFeed,
  hasMorePosts = false,
  loadingMorePosts = false,
  onLoadMorePosts,
  onSetHashtagFilter,
  onCreatePost,
  onToggleLike,
  onLoadComments,
  onAddComment,
  onDeleteComment,
  onDeletePost,
  onOpenProfile,
  onOpenOrg,
  onConnect,
  onToggleFollowOrg,
  onNavigate,
  onSignIn,
  onReport,
}: FeedViewProps) {
  const [composerText, setComposerText] = useState('');
  const [postError, setPostError] = useState('');
  const [posting, setPosting] = useState(false);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onSignIn();
      return;
    }
    if (isSuspended) {
      setPostError('Posting is disabled while your account is suspended.');
      return;
    }
    const trimmed = composerText.trim();
    if (!trimmed) {
      setPostError('Write something to share with your network.');
      return;
    }
    setPostError('');
    setPosting(true);
    try {
      await onCreatePost(trimmed);
      setComposerText('');
    } catch (err) {
      setPostError(formatUserErrorMessage(err, 'Unable to publish update.'));
    } finally {
      setPosting(false);
    }
  };

  return (
    <main className="max-w-[1200px] mx-auto px-3.5 sm:px-6 py-4 sm:py-6 lg:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
        {/* Left Sidebar: Mini Profile & Workspace Links */}
        <aside className="order-2 lg:order-1 lg:col-span-3 space-y-4">
          <div className="bg-white border border-[#DCE4EE] rounded-xl p-5">
            {isSignedIn && profile ? (
              <>
                <div className="flex items-center gap-3 mb-4">
                  <Avatar src={profile.photoUrl} name={profile.name} size="md" />
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onNavigate('profile')}
                      className="font-display text-sm font-semibold text-[#0F172A] hover:text-[#0B5ED7] truncate block text-left cursor-pointer"
                    >
                      {profile.name}
                    </button>
                    <p className="text-xs text-[#64748B] truncate">
                      {profile.headline || profile.location || 'Member'}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 py-3 border-t border-b border-[#EEF3F8] mb-3 text-xs">
                  <div>
                    <p className="text-[#64748B]">Connections</p>
                    <p className="font-mono text-base font-medium text-[#0F172A] tabular-nums">
                      {connectionsCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">Notifications</p>
                    <p className="font-mono text-base font-medium text-[#0F172A] tabular-nums">
                      {unreadNotifications}
                    </p>
                  </div>
                </div>
                <div className="space-y-1 text-sm">
                  <button
                    type="button"
                    onClick={() => onNavigate('profile')}
                    className="block w-full text-left px-2.5 py-2 rounded-lg text-[#334155] hover:bg-[#F4F7FB] font-medium cursor-pointer"
                  >
                    My Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('messages')}
                    className="block w-full text-left px-2.5 py-2 rounded-lg text-[#334155] hover:bg-[#F4F7FB] font-medium cursor-pointer"
                  >
                    Messaging
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('notifications')}
                    className="block w-full text-left px-2.5 py-2 rounded-lg text-[#334155] hover:bg-[#F4F7FB] font-medium cursor-pointer"
                  >
                    Notifications{unreadNotifications > 0 ? ` (${unreadNotifications})` : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('organizations')}
                    className="block w-full text-left px-2.5 py-2 rounded-lg text-[#334155] hover:bg-[#F4F7FB] font-medium cursor-pointer"
                  >
                    Create Organization
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('settings')}
                    className="block w-full text-left px-2.5 py-2 rounded-lg text-[#334155] hover:bg-[#F4F7FB] font-medium cursor-pointer"
                  >
                    Privacy & Account
                  </button>
                </div>
              </>
            ) : (
              <div>
                <h2 className="font-display text-base font-semibold text-[#0F172A] mb-1.5">
                  Join the Network
                </h2>
                <p className="text-sm text-[#64748B] leading-relaxed mb-4">
                  Sign in with Google to create your self-declared profile, share updates, connect with peers, and follow organizations.
                </p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] transition-colors cursor-pointer"
                >
                  Sign In with Google
                </button>
              </div>
            )}
          </div>
          <p className="px-1 text-xs text-[#64748B] leading-relaxed">
            All clinical titles, qualifications, and procedural metrics on HIIDOCTORS are self-declared. No verification or medical advice is provided.
          </p>
        </aside>

        {/* Center Feed */}
        <section className="order-1 lg:order-2 lg:col-span-6 space-y-4 sm:space-y-5">
          {/* Post Composer */}
          <form onSubmit={handlePublish} className="bg-white border border-[#DCE4EE] rounded-xl p-3.5 sm:p-5">
            <div className="flex items-start gap-3">
              {isSignedIn && profile && (
                <Avatar src={profile.photoUrl} name={profile.name} size="sm" className="hidden sm:flex mt-0.5" />
              )}
              <div className="flex-1 min-w-0">
                <label htmlFor="feed-composer" className="block font-display text-sm font-semibold text-[#0F172A] mb-1.5 sm:mb-2">
                  Share an update
                </label>
                <textarea
                  id="feed-composer"
                  rows={composerText.trim() ? 3 : 2}
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  disabled={isSuspended}
                  placeholder={
                    isSuspended
                      ? 'Posting is disabled while your account is suspended.'
                      : 'What do you want to talk about? Add #hashtags...'
                  }
                  className="w-full px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-lg border border-[#CBD5E1] text-base sm:text-sm leading-relaxed focus:outline-none focus:border-[#0B5ED7] resize-none sm:resize-y disabled:bg-[#F4F7FB]"
                />
              </div>
            </div>
            {postError && (
              <p role="alert" className="text-xs text-[#B91C1C] mt-2">
                {postError}
              </p>
            )}
            <div className="flex items-center justify-between gap-3 mt-2.5 pt-2.5 sm:mt-3 sm:pt-3 border-t border-[#EEF3F8]">
              <p className="text-[11px] sm:text-xs text-[#64748B]">
                Text-only updates · Use #hashtags
              </p>
              <button
                type="submit"
                disabled={posting || isSuspended}
                className="px-5 py-2 min-h-[38px] rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] disabled:opacity-60 transition-colors cursor-pointer shrink-0"
              >
                {posting ? 'Publishing...' : 'Post'}
              </button>
            </div>
          </form>

          {feedError && (
            <div
              role="alert"
              className="bg-[#FEF3C7] border border-[#F59E0B]/40 text-[#92400E] rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm"
            >
              <span>{feedError}</span>
              {onRetryFeed && (
                <button
                  type="button"
                  onClick={onRetryFeed}
                  className="px-3.5 py-1.5 rounded-lg bg-white border border-[#F59E0B]/50 text-[#92400E] text-xs font-semibold hover:bg-[#FEF9C3] cursor-pointer self-start sm:self-auto"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          {/* Active Hashtag Filter */}
          {hashtagFilter && (
            <div className="flex items-center justify-between bg-[#EBF3FE] border border-[#C7DCF9] rounded-lg px-4 py-2.5 text-sm">
              <span className="text-[#0F172A] truncate">
                Filtering by <span className="font-semibold text-[#0B5ED7]">#{hashtagFilter}</span>
              </span>
              <button
                type="button"
                onClick={() => onSetHashtagFilter('')}
                className="text-xs font-medium text-[#0B5ED7] hover:underline cursor-pointer shrink-0 ml-3"
              >
                Clear filter
              </button>
            </div>
          )}

          {/* Post List */}
          {loading && posts.length === 0 ? (
            <div className="space-y-4" aria-busy="true" aria-label="Loading feed posts">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-white border border-[#DCE4EE] rounded-xl p-4 sm:p-5 animate-pulse space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-full bg-[#E2EBF6] shrink-0" />
                    <div className="space-y-1.5 flex-1">
                      <div className="h-3.5 w-36 bg-[#E2EBF6] rounded" />
                      <div className="h-3 w-52 max-w-full bg-[#EEF3F8] rounded" />
                    </div>
                  </div>
                  <div className="h-4 w-full bg-[#EEF3F8] rounded" />
                  <div className="h-4 w-4/5 bg-[#EEF3F8] rounded" />
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#EEF3F8]">
                    <div className="h-9 bg-[#EEF3F8] rounded-lg" />
                    <div className="h-9 bg-[#EEF3F8] rounded-lg" />
                  </div>
                </div>
              ))}
            </div>
          ) : posts.length === 0 ? (
            <div className="bg-white border border-[#DCE4EE] rounded-xl p-10 text-center">
              <h3 className="font-display text-base font-semibold text-[#0F172A] mb-1">
                No posts available
              </h3>
              <p className="text-sm text-[#64748B] mb-4">
                {hashtagFilter
                  ? `No updates matched #${hashtagFilter} yet.`
                  : 'Find connections or organizations to follow, or share the first update.'}
              </p>
              {hashtagFilter ? (
                <button
                  type="button"
                  onClick={() => onSetHashtagFilter('')}
                  className="px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium cursor-pointer"
                >
                  Show All Posts
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('network')}
                  className="px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium cursor-pointer"
                >
                  Build Your Network
                </button>
              )}
            </div>
          ) : (
            <>
              {posts.map((post) => (
                <PostCard
                  key={post.postId}
                  post={post}
                  isLiked={likedPostIds.has(post.postId)}
                  comments={commentsByPost[post.postId] ?? EMPTY_COMMENTS}
                  isSignedIn={isSignedIn}
                  isSuspended={isSuspended}
                  currentUid={profile?.uid ?? null}
                  isAdmin={isAdmin}
                  onToggleLike={onToggleLike}
                  onLoadComments={onLoadComments}
                  onAddComment={onAddComment}
                  onDeleteComment={onDeleteComment}
                  onDeletePost={onDeletePost}
                  onOpenProfile={onOpenProfile}
                  onOpenOrg={onOpenOrg}
                  onHashtagClick={onSetHashtagFilter}
                  onReport={onReport}
                />
              ))}
              {hasMorePosts && onLoadMorePosts && (
                <div className="text-center pt-2">
                  <button
                    type="button"
                    disabled={loadingMorePosts}
                    onClick={onLoadMorePosts}
                    className="px-5 py-2 rounded-lg border border-[#CBD5E1] bg-white text-sm font-medium text-[#334155] hover:bg-[#F4F7FB] disabled:opacity-60 cursor-pointer"
                  >
                    {loadingMorePosts ? 'Loading posts...' : 'Load more posts'}
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        {/* Right Sidebar: Suggestions & Trending Topics */}
        <aside className="order-3 lg:col-span-3 space-y-5">
          {/* People you may know */}
          <div className="bg-white border border-[#DCE4EE] rounded-xl p-5">
            <h2 className="font-display text-sm font-semibold text-[#0F172A] mb-4">
              Build Your Network
            </h2>
            {isSignedIn && connectionsLoading ? (
              <p className="text-xs text-[#64748B]">Loading suggestions...</p>
            ) : suggestedProfiles.length === 0 ? (
              <p className="text-xs text-[#64748B]">No new suggestions right now.</p>
            ) : (
              <div className="space-y-4">
                {suggestedProfiles.slice(0, 3).map((person) => (
                  <div key={person.uid} className="flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(person.uid)}
                      className="shrink-0 cursor-pointer"
                    >
                      <Avatar src={person.photoUrl} name={person.name} size="sm" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onOpenProfile(person.uid)}
                        className="text-sm font-semibold text-[#0F172A] hover:text-[#0B5ED7] truncate block text-left w-full cursor-pointer"
                      >
                        {person.name}
                      </button>
                      <p className="text-xs text-[#64748B] truncate mb-2">
                        {person.specialty || person.location || 'Healthcare Network'}
                      </p>
                      <button
                        type="button"
                        disabled={isSuspended}
                        onClick={() => (isSignedIn ? onConnect(person.uid) : onSignIn())}
                        className="px-3 py-1 rounded-md border border-[#0B5ED7] text-[#0B5ED7] text-xs font-medium hover:bg-[#EBF3FE] disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        Connect
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Organizations to follow */}
          <div className="bg-white border border-[#DCE4EE] rounded-xl p-5">
            <h2 className="font-display text-sm font-semibold text-[#0F172A] mb-4">
              Organizations
            </h2>
            <div className="space-y-4">
              {suggestedOrgs.slice(0, 3).map((org) => {
                const following = followedOrgIds.has(org.orgId);
                return (
                  <div key={org.orgId} className="flex items-start gap-2.5">
                    <Avatar src={org.logoUrl} name={org.name} size="sm" variant="org" />
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onOpenOrg(org.orgId)}
                        className="text-sm font-semibold text-[#0F172A] hover:text-[#0B5ED7] truncate block text-left w-full cursor-pointer"
                      >
                        {org.name}
                      </button>
                      <p className="text-xs text-[#64748B] truncate mb-2">
                        {org.industry} · {org.location.split(',')[0]}
                      </p>
                      <button
                        type="button"
                        disabled={isSuspended || (!following && !org.isActive)}
                        onClick={() => (isSignedIn ? onToggleFollowOrg(org) : onSignIn())}
                        className={`px-3 py-1 rounded-md text-xs font-medium disabled:opacity-50 transition-colors cursor-pointer ${
                          following
                            ? 'bg-[#EBF3FE] text-[#0B5ED7]'
                            : 'border border-[#CBD5E1] text-[#334155] hover:bg-[#F4F7FB]'
                        }`}
                      >
                        {following ? 'Following' : 'Follow'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Trending Hashtags */}
          {trendingHashtags.length > 0 && (
            <div className="bg-white border border-[#DCE4EE] rounded-xl p-5">
              <h2 className="font-display text-sm font-semibold text-[#0F172A] mb-3">
                Trending Topics
              </h2>
              <div className="divide-y divide-[#EEF3F8]">
                {trendingHashtags.map((item) => (
                  <button
                    key={item.tag}
                    type="button"
                    onClick={() => onSetHashtagFilter(item.tag)}
                    className="w-full py-2 flex items-center justify-between text-left hover:text-[#0B5ED7] transition-colors cursor-pointer"
                  >
                    <span className="text-sm font-medium text-[#1E293B]">#{item.tag}</span>
                    <span className="font-mono text-xs text-[#64748B] tabular-nums">
                      {item.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
