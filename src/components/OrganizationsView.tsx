import { useState } from 'react';
import { ArrowLeft, Flag, Globe, MapPin, Plus, Trash2 } from 'lucide-react';
import { formatUserErrorMessage } from '../firebase';
import type {
  FeedPost,
  JobListing,
  Organization,
  PlatformSettings,
  PostComment,
  PublicProfile,
  ReportTargetType,
} from '../types';
import { isEmailAddress, validateJobInput, validateOrgInput } from '../utils/validation';
import { Avatar } from './Avatar';
import { PostCard } from './FeedView';

interface OrganizationsDirectoryProps {
  organizations: Organization[];
  settings: PlatformSettings;
  followedOrgIds: Set<string>;
  isSignedIn: boolean;
  isSuspended?: boolean;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  onSignIn: () => void;
  onOpenOrg: (orgId: string) => void;
  onToggleFollowOrg: (org: Organization) => void;
  onCreateOrg: (input: {
    name: string;
    industry: string;
    description: string;
    location: string;
    website?: string;
  }) => Promise<void>;
}

export function OrganizationsDirectoryView({
  organizations,
  settings,
  followedOrgIds,
  isSignedIn,
  isSuspended = false,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  onSignIn,
  onOpenOrg,
  onToggleFollowOrg,
  onCreateOrg,
}: OrganizationsDirectoryProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [industry, setIndustry] = useState(settings.industries[0] || 'Hospital');
  const [location, setLocation] = useState('');
  const [website, setWebsite] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended || submitting) return;
    const errs = validateOrgInput({ name, industry, description, location, website });
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setSubmitting(true);
    try {
      await onCreateOrg({ name, industry, description, location, website: website || undefined });
      setName('');
      setLocation('');
      setWebsite('');
      setDescription('');
      setShowCreate(false);
    } catch (err) {
      setErrors({ form: formatUserErrorMessage(err, 'Unable to create organization.') });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-[1100px] mx-auto px-4 sm:px-6 py-6 lg:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F172A]">Healthcare Organizations</h1>
          <p className="text-sm text-[#64748B] mt-1">
            Hospitals, clinics, pharmaceutical companies, diagnostic labs, and medical colleges.
          </p>
        </div>
        <button
          type="button"
          disabled={isSuspended}
          onClick={() => (isSignedIn ? setShowCreate((prev) => !prev) : onSignIn())}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] disabled:opacity-50 cursor-pointer whitespace-nowrap self-start"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Create Organization
        </button>
      </div>

      {showCreate && (
        <form onSubmit={handleSubmit} className="bg-white border border-[#DCE4EE] rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">Create Organization Page</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="org-name" className="block text-sm font-medium text-[#0F172A] mb-1">Organization name *</label>
              <input
                id="org-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="City Heart Institute"
                className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
              />
              {errors.name && <p className="text-xs text-[#B91C1C] mt-1">{errors.name}</p>}
            </div>
            <div>
              <label htmlFor="org-industry" className="block text-sm font-medium text-[#0F172A] mb-1">Industry / Category *</label>
              <select
                id="org-industry"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm bg-white focus:outline-none focus:border-[#0B5ED7]"
              >
                {settings.industries.map((ind) => (
                  <option key={ind} value={ind}>{ind}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="org-location" className="block text-sm font-medium text-[#0F172A] mb-1">Location(s) *</label>
              <input
                id="org-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Bangalore, Karnataka"
                className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
              />
              {errors.location && <p className="text-xs text-[#B91C1C] mt-1">{errors.location}</p>}
            </div>
            <div>
              <label htmlFor="org-website" className="block text-sm font-medium text-[#0F172A] mb-1">Website (optional)</label>
              <input
                id="org-website"
                type="url"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
              />
              {errors.website && <p className="text-xs text-[#B91C1C] mt-1">{errors.website}</p>}
            </div>
          </div>
          <div>
            <label htmlFor="org-desc" className="block text-sm font-medium text-[#0F172A] mb-1">Description *</label>
            <textarea
              id="org-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Overview of clinical services, research focus, or specialties..."
              className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
            />
            {errors.description && <p className="text-xs text-[#B91C1C] mt-1">{errors.description}</p>}
          </div>
          {errors.form && <p className="text-xs text-[#B91C1C]">{errors.form}</p>}
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 rounded-lg text-sm font-medium text-[#475569] hover:bg-[#F4F7FB] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Creating...' : 'Create Page'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {organizations.map((org) => {
          const following = followedOrgIds.has(org.orgId);
          return (
            <div key={org.orgId} className="bg-white border border-[#DCE4EE] rounded-xl p-5 flex flex-col">
              <button
                type="button"
                onClick={() => onOpenOrg(org.orgId)}
                className="flex items-start gap-3 text-left mb-3 cursor-pointer"
              >
                <Avatar src={org.logoUrl} name={org.name} size="md" variant="org" />
                <div className="min-w-0">
                  <p className="font-display text-base font-semibold text-[#0F172A] hover:text-[#0B5ED7] truncate">
                    {org.name}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {org.industry} · {org.location.split(',')[0]}
                  </p>
                </div>
              </button>
              <p className="text-sm text-[#475569] line-clamp-3 mb-4 leading-relaxed">
                {org.description}
              </p>
              <div className="mt-auto pt-3 border-t border-[#EEF3F8] flex items-center justify-between gap-3">
                <span className="text-xs text-[#64748B] tabular-nums">
                  {org.followersCount.toLocaleString()} followers
                </span>
                <button
                  type="button"
                  disabled={isSuspended || (!following && !org.isActive)}
                  onClick={() => (isSignedIn ? onToggleFollowOrg(org) : onSignIn())}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50 cursor-pointer ${
                    following
                      ? 'bg-[#EBF3FE] text-[#0B5ED7]'
                      : 'border border-[#CBD5E1] text-[#334155] hover:bg-[#F4F7FB]'
                  }`}
                >
                  {following ? 'Following' : org.isActive ? 'Follow' : 'Suspended'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {hasMore && onLoadMore && (
        <div className="text-center pt-2">
          <button
            type="button"
            disabled={loadingMore}
            onClick={onLoadMore}
            className="px-5 py-2 rounded-lg border border-[#CBD5E1] bg-white text-sm font-medium text-[#334155] hover:bg-[#F4F7FB] disabled:opacity-60 cursor-pointer"
          >
            {loadingMore ? 'Loading organizations...' : 'Load more organizations'}
          </button>
        </div>
      )}
    </main>
  );
}

interface OrganizationDetailViewProps {
  org: Organization;
  orgPosts: FeedPost[];
  orgJobs: JobListing[];
  orgPeople: PublicProfile[];
  isFollowing: boolean;
  isOrgOwnerOrAdmin: boolean;
  isSignedIn: boolean;
  isSuspended?: boolean;
  currentUid: string | null;
  isAdmin: boolean;
  settings: PlatformSettings;
  likedPostIds: Set<string>;
  commentsByPost: Record<string, PostComment[]>;
  onBack: () => void;
  onToggleFollow: () => void;
  onCreateOrgPost: (content: string) => Promise<void>;
  onCreateOrgJob: (input: {
    title: string;
    department: string;
    specialty: string;
    location: string;
    experienceRequired: string;
    description: string;
    applicationLink: string;
  }) => Promise<void>;
  onDeleteJob: (jobId: string) => void;
  onToggleLike: (post: FeedPost) => void;
  onLoadComments: (postId: string) => void;
  onAddComment: (post: FeedPost, content: string) => Promise<void>;
  onDeleteComment?: (post: FeedPost, commentId: string) => void;
  onDeletePost: (postId: string) => void;
  onOpenProfile: (uid: string) => void;
  onReport: (targetType: ReportTargetType, targetId: string, label: string) => void;
}

export function OrganizationDetailView({
  org,
  orgPosts,
  orgJobs,
  orgPeople,
  isFollowing,
  isOrgOwnerOrAdmin,
  isSignedIn,
  isSuspended = false,
  currentUid,
  isAdmin,
  settings,
  likedPostIds,
  commentsByPost,
  onBack,
  onToggleFollow,
  onCreateOrgPost,
  onCreateOrgJob,
  onDeleteJob,
  onToggleLike,
  onLoadComments,
  onAddComment,
  onDeleteComment,
  onDeletePost,
  onOpenProfile,
  onReport,
}: OrganizationDetailViewProps) {
  const [tab, setTab] = useState<'about' | 'posts' | 'jobs' | 'people'>('about');
  const [postContent, setPostContent] = useState('');
  const [postError, setPostError] = useState('');
  const [posting, setPosting] = useState(false);

  const [showJobForm, setShowJobForm] = useState(false);
  const [jobTitle, setJobTitle] = useState('');
  const [jobDept, setJobDept] = useState('');
  const [jobSpec, setJobSpec] = useState(settings.specialties[0] || '');
  const [jobLoc, setJobLoc] = useState(org.location);
  const [jobExp, setJobExp] = useState('');
  const [jobDesc, setJobDesc] = useState('');
  const [jobLink, setJobLink] = useState('');
  const [jobErrors, setJobErrors] = useState<Record<string, string>>({});
  const [jobSubmitting, setJobSubmitting] = useState(false);

  const canManageActiveOrg = isOrgOwnerOrAdmin && org.isActive && !isSuspended;

  const handleOrgPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postContent.trim() || posting || !canManageActiveOrg) return;
    setPostError('');
    setPosting(true);
    try {
      await onCreateOrgPost(postContent.trim());
      setPostContent('');
    } catch (err) {
      setPostError(formatUserErrorMessage(err, 'Unable to publish organization update.'));
    } finally {
      setPosting(false);
    }
  };

  const handleJobSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (jobSubmitting || !canManageActiveOrg) return;
    const errs = validateJobInput({
      title: jobTitle,
      department: jobDept,
      location: jobLoc,
      experienceRequired: jobExp,
      description: jobDesc,
      applicationLink: jobLink,
    });
    setJobErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setJobSubmitting(true);
    try {
      await onCreateOrgJob({
        title: jobTitle,
        department: jobDept,
        specialty: jobSpec,
        location: jobLoc,
        experienceRequired: jobExp,
        description: jobDesc,
        applicationLink: jobLink,
      });
      setJobTitle('');
      setJobDept('');
      setJobExp('');
      setJobDesc('');
      setJobLink('');
      setShowJobForm(false);
    } catch (err) {
      setJobErrors({ form: formatUserErrorMessage(err, 'Unable to publish job listing.') });
    } finally {
      setJobSubmitting(false);
    }
  };

  return (
    <main className="max-w-[1000px] mx-auto px-4 sm:px-6 py-6 lg:py-8 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        All Organizations
      </button>

      <section className="bg-white border border-[#DCE4EE] rounded-xl overflow-hidden">
        <div className="h-36 sm:h-44 bg-[#E2EBF6] overflow-hidden">
          {org.coverUrl && (
            <img
              src={org.coverUrl}
              alt={`${org.name} banner`}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          )}
        </div>
        <div className="px-6 pb-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-10 relative z-10 mb-4">
            <Avatar src={org.logoUrl} name={org.name} size="xl" variant="org" className="ring-4 ring-white" />
            <div className="flex items-center gap-2 pb-1">
              <button
                type="button"
                disabled={isSuspended || (!isFollowing && !org.isActive)}
                onClick={onToggleFollow}
                className={`px-5 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 cursor-pointer ${
                  isFollowing
                    ? 'bg-[#EBF3FE] text-[#0B5ED7] border border-[#0B5ED7]'
                    : 'bg-[#0B5ED7] text-white hover:bg-[#084298]'
                }`}
              >
                {isFollowing ? 'Following' : org.isActive ? 'Follow' : 'Suspended'}
              </button>
              {isSignedIn && (
                <button
                  type="button"
                  aria-label={`Report ${org.name}`}
                  onClick={() => onReport('org', org.orgId, org.name)}
                  className="p-2 rounded-lg border border-[#DCE4EE] text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
                >
                  <Flag className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <h1 className="font-display text-2xl font-bold text-[#0F172A]">{org.name}</h1>
          <p className="text-sm text-[#64748B] mt-1 tabular-nums">
            {org.industry} · {org.location} · {org.followersCount.toLocaleString()} followers
          </p>
          <div className="flex flex-wrap items-center gap-5 text-sm text-[#475569] mt-3">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
              {org.location}
            </span>
            {org.website && (
              <a
                href={org.website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[#0B5ED7] hover:underline"
              >
                <Globe className="w-4 h-4" aria-hidden="true" />
                Visit Website
              </a>
            )}
          </div>
        </div>

        <div role="tablist" aria-label="Organization sections" className="flex items-center gap-6 px-6 border-t border-[#DCE4EE] overflow-x-auto">
          {[
            { id: 'about', label: 'About' },
            { id: 'posts', label: `Posts (${orgPosts.length})` },
            { id: 'jobs', label: `Jobs (${orgJobs.length})` },
            { id: 'people', label: `People (${orgPeople.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id as 'about' | 'posts' | 'jobs' | 'people')}
              className={`py-3.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'border-[#0B5ED7] text-[#0B5ED7]'
                  : 'border-transparent text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {tab === 'about' && (
        <section className="bg-white border border-[#DCE4EE] rounded-xl p-6 space-y-3">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">About {org.name}</h2>
          <p className="text-sm text-[#334155] leading-relaxed">{org.description}</p>
        </section>
      )}

      {!org.isActive && (
        <div
          role="alert"
          className="bg-[#FEF2F2] border border-[#FCA5A5] text-[#991B1B] rounded-xl px-4 py-3 text-sm"
        >
          This organization page is currently suspended. New posts, job listings, and follows are disabled.
        </div>
      )}

      {tab === 'posts' && (
        <div className="space-y-5">
          {canManageActiveOrg && (
            <form onSubmit={handleOrgPost} className="bg-white border border-[#DCE4EE] rounded-xl p-5 space-y-3">
              <label htmlFor="org-post-text" className="block font-display text-sm font-semibold text-[#0F172A]">
                Happening at {org.name}
              </label>
              <textarea
                id="org-post-text"
                rows={3}
                value={postContent}
                onChange={(e) => setPostContent(e.target.value)}
                placeholder={`Share news or announcements from ${org.name}...`}
                className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
              />
              {postError && (
                <p role="alert" className="text-xs text-[#B91C1C]">
                  {postError}
                </p>
              )}
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={posting || !postContent.trim()}
                  className="px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] disabled:opacity-60 cursor-pointer"
                >
                  {posting ? 'Posting...' : 'Publish Update'}
                </button>
              </div>
            </form>
          )}
          {orgPosts.length === 0 ? (
            <div className="bg-white border border-[#DCE4EE] rounded-xl p-10 text-center text-sm text-[#64748B]">
              No organization updates published yet.
            </div>
          ) : (
            orgPosts.map((post) => (
              <PostCard
                key={post.postId}
                post={post}
                isLiked={likedPostIds.has(post.postId)}
                comments={commentsByPost[post.postId] ?? []}
                isSignedIn={isSignedIn}
                isSuspended={isSuspended}
                currentUid={currentUid}
                isAdmin={isAdmin || isOrgOwnerOrAdmin}
                onToggleLike={onToggleLike}
                onLoadComments={onLoadComments}
                onAddComment={onAddComment}
                onDeleteComment={onDeleteComment}
                onDeletePost={onDeletePost}
                onOpenProfile={onOpenProfile}
                onOpenOrg={() => {}}
                onHashtagClick={() => {}}
                onReport={onReport}
              />
            ))
          )}
        </div>
      )}

      {tab === 'jobs' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">
              Open Positions at {org.name}
            </h2>
            {canManageActiveOrg && (
              <button
                type="button"
                onClick={() => setShowJobForm((prev) => !prev)}
                className="px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] cursor-pointer"
              >
                Post Job
              </button>
            )}
          </div>

          {showJobForm && canManageActiveOrg && (
            <form onSubmit={handleJobSubmit} className="bg-white border border-[#DCE4EE] rounded-xl p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="job-title" className="block text-sm font-medium text-[#0F172A] mb-1">Job title *</label>
                  <input
                    id="job-title"
                    type="text"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="Senior Cardiologist"
                    className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm"
                  />
                  {jobErrors.title && <p className="text-xs text-[#B91C1C] mt-1">{jobErrors.title}</p>}
                </div>
                <div>
                  <label htmlFor="job-dept" className="block text-sm font-medium text-[#0F172A] mb-1">Department *</label>
                  <input
                    id="job-dept"
                    type="text"
                    value={jobDept}
                    onChange={(e) => setJobDept(e.target.value)}
                    placeholder="Cardiology"
                    className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm"
                  />
                  {jobErrors.department && <p className="text-xs text-[#B91C1C] mt-1">{jobErrors.department}</p>}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="job-spec" className="block text-sm font-medium text-[#0F172A] mb-1">Specialty</label>
                  <select
                    id="job-spec"
                    value={jobSpec}
                    onChange={(e) => setJobSpec(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm bg-white"
                  >
                    {settings.specialties.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="job-loc" className="block text-sm font-medium text-[#0F172A] mb-1">Location *</label>
                  <input
                    id="job-loc"
                    type="text"
                    value={jobLoc}
                    onChange={(e) => setJobLoc(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="job-exp" className="block text-sm font-medium text-[#0F172A] mb-1">Experience *</label>
                  <input
                    id="job-exp"
                    type="text"
                    value={jobExp}
                    onChange={(e) => setJobExp(e.target.value)}
                    placeholder="5+ years"
                    className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="job-desc" className="block text-sm font-medium text-[#0F172A] mb-1">Description *</label>
                <textarea
                  id="job-desc"
                  rows={3}
                  value={jobDesc}
                  onChange={(e) => setJobDesc(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm"
                />
                {jobErrors.description && <p className="text-xs text-[#B91C1C] mt-1">{jobErrors.description}</p>}
              </div>
              <div>
                <label htmlFor="job-link" className="block text-sm font-medium text-[#0F172A] mb-1">Application link or contact email</label>
                <input
                  id="job-link"
                  type="text"
                  value={jobLink}
                  onChange={(e) => setJobLink(e.target.value)}
                  placeholder="careers@hospital.org or https://..."
                  className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm"
                />
                {jobErrors.applicationLink && (
                  <p className="text-xs text-[#B91C1C] mt-1">{jobErrors.applicationLink}</p>
                )}
              </div>
              {jobErrors.form && <p role="alert" className="text-xs text-[#B91C1C]">{jobErrors.form}</p>}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowJobForm(false)}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={jobSubmitting}
                  className="px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium disabled:opacity-60 cursor-pointer"
                >
                  {jobSubmitting ? 'Publishing...' : 'Publish Job'}
                </button>
              </div>
            </form>
          )}

          {orgJobs.length === 0 ? (
            <div className="bg-white border border-[#DCE4EE] rounded-xl p-10 text-center text-sm text-[#64748B]">
              No open roles listed at {org.name} currently.
            </div>
          ) : (
            orgJobs.map((job) => (
              <div key={job.jobId} className="bg-white border border-[#DCE4EE] rounded-xl p-5 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#0F172A]">{job.title}</h3>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      {job.department} · {job.location} · {job.experienceRequired}
                    </p>
                  </div>
                  {(isOrgOwnerOrAdmin || isAdmin) && (
                    <button
                      type="button"
                      aria-label={`Delete job ${job.title}`}
                      onClick={() => onDeleteJob(job.jobId)}
                      className="p-2 rounded-lg text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="text-sm text-[#475569] leading-relaxed">{job.description}</p>
                {job.applicationLink && (
                  <p className="text-xs text-[#0B5ED7] pt-1">
                    Contact / Apply:{' '}
                    {job.applicationLink.startsWith('https://') ? (
                      <a href={job.applicationLink} target="_blank" rel="noopener noreferrer" className="hover:underline">
                        {job.applicationLink}
                      </a>
                    ) : isEmailAddress(job.applicationLink) ? (
                      <a href={`mailto:${job.applicationLink}`} className="hover:underline">
                        {job.applicationLink}
                      </a>
                    ) : (
                      <span className="text-[#475569]">{job.applicationLink}</span>
                    )}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'people' && (
        <section className="bg-white border border-[#DCE4EE] rounded-xl p-6">
          <h2 className="font-display text-lg font-semibold text-[#0F172A] mb-4">
            Affiliated Professionals
          </h2>
          {orgPeople.length === 0 ? (
            <p className="text-sm text-[#64748B]">No profiles currently list {org.name}.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {orgPeople.map((person) => (
                <button
                  key={person.uid}
                  type="button"
                  onClick={() => onOpenProfile(person.uid)}
                  className="flex items-center gap-3 p-3 rounded-lg border border-[#EEF3F8] hover:border-[#CBD5E1] text-left cursor-pointer"
                >
                  <Avatar src={person.photoUrl} name={person.name} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A] truncate">{person.name}</p>
                    <p className="text-xs text-[#64748B] truncate">
                      {person.currentPosition || person.specialty || 'Member'}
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
