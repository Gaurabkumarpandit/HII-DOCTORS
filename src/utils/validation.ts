import type { PublicProfile, Organization, JobListing, FeedPost } from '../types';

export const LIMITS = {
  NAME_MIN: 2,
  NAME_MAX: 100,
  HEADLINE_MAX: 160,
  POSITION_MAX: 120,
  ORG_NAME_MAX: 140,
  EDUCATION_MAX: 200,
  COLLEGE_MAX: 160,
  ABOUT_MAX: 2000,
  ACHIEVEMENTS_MAX: 1000,
  LOCATION_MAX: 120,
  POST_MAX: 3000,
  COMMENT_MAX: 1000,
  JOB_DESC_MAX: 2500,
  REPORT_REASON_MIN: 4,
  REPORT_REASON_MAX: 500,
  LIST_MAX: 10,
  URL_MAX: 500,
} as const;

export const SURGICAL_OR_PROCEDURAL_SPECIALTIES = [
  'Cardiology',
  'Interventional Cardiology',
  'Neurosurgery',
  'General Surgery',
  'Orthopedic Surgery',
  'Cardiac Surgery',
  'Plastic Surgery',
  'Ophthalmology',
  'Gastroenterology',
  'Obstetrics & Gynecology',
  'Urology',
  'ENT (Otolaryngology)',
  'Oncology',
] as const;

export function isValidIdString(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

export function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > LIMITS.URL_MAX) return false;
  return trimmed.startsWith('https://') || trimmed.startsWith('/src/assets/images/');
}

export function isSafeExternalUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > 300) return false;
  return trimmed.startsWith('https://');
}

export function isEmailAddress(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 300) return false;
  return /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(trimmed);
}

export function isSafeApplicationLink(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.length > 300) return false;
  return trimmed.startsWith('https://') || isEmailAddress(trimmed);
}

export function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function sanitizePlainText(input: string, maxLen: number): string {
  return input
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function parseCommaTags(input: string, maxItems = 10): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of input.split(',')) {
    const clean = sanitizePlainText(part, 60);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= maxItems) break;
  }
  return result;
}

export function extractHashtags(content: string, maxItems = 10): string[] {
  const regex = /#([a-zA-Z0-9_]{2,32})/g;
  const seen = new Set<string>();
  const tags: string[] = [];
  let match: RegExpExecArray | null = regex.exec(content);
  while (match !== null) {
    const tag = match[1];
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      tags.push(tag);
      if (tags.length >= maxItems) break;
    }
    match = regex.exec(content);
  }
  return tags;
}

export function showsClinicalMetricsForSpecialty(
  specialty: string | undefined,
  subSpecialties: string[] = []
): boolean {
  const combined = [specialty ?? '', ...subSpecialties].map((s) => s.toLowerCase()).join(' ');
  if (!combined.trim()) return false;
  if (SURGICAL_OR_PROCEDURAL_SPECIALTIES.some((s) => combined.includes(s.toLowerCase()))) {
    return true;
  }
  return /surg|procedur|interven|endoscop|cath|ortho|cardio|neuro|ophthalm/.test(combined);
}

export function getConnectionId(uidA: string, uidB: string): string {
  const sorted = [uidA.trim(), uidB.trim()].sort();
  return `${sorted[0]}_${sorted[1]}`;
}

export function getFollowId(followerUid: string, targetType: 'user' | 'org', targetId: string): string {
  return `${followerUid.trim()}_${targetType}_${targetId.trim()}`;
}

export function validateDoctorStep1(input: {
  name: string;
  headline: string;
  currentPosition: string;
  currentOrganization: string;
  specialty: string;
  experienceYears: string;
  education: string;
  college: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (input.name.trim().length < LIMITS.NAME_MIN) {
    errors.name = 'Full name must be at least 2 characters.';
  }
  if (!input.headline.trim()) {
    errors.headline = 'Enter a professional headline.';
  } else if (input.headline.trim().length > LIMITS.HEADLINE_MAX) {
    errors.headline = `Headline must be under ${LIMITS.HEADLINE_MAX} characters.`;
  }
  if (!input.currentPosition.trim()) {
    errors.currentPosition = 'Enter your current position or title.';
  }
  if (!input.currentOrganization.trim()) {
    errors.currentOrganization = 'Enter your hospital, clinic, or organization.';
  }
  if (!input.specialty.trim()) {
    errors.specialty = 'Select a primary medical specialty.';
  }
  const exp = Number(input.experienceYears);
  if (input.experienceYears === '' || Number.isNaN(exp) || exp < 0 || exp > 80) {
    errors.experienceYears = 'Enter valid years of experience (0–80).';
  }
  if (!input.education.trim()) {
    errors.education = 'Enter your educational qualifications (e.g., MBBS, MD).';
  }
  if (!input.college.trim()) {
    errors.college = 'Enter your medical college or university.';
  }
  return errors;
}

export function validateGeneralUserOnboarding(input: {
  name: string;
  age: string;
  location: string;
  linkedinUrl: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (input.name.trim().length < LIMITS.NAME_MIN) {
    errors.name = 'Full name must be at least 2 characters.';
  }
  if (input.age.trim()) {
    const num = Number(input.age);
    if (Number.isNaN(num) || num < 13 || num > 120) {
      errors.age = 'Age must be between 13 and 120.';
    }
  }
  if (!input.location.trim()) {
    errors.location = 'Enter your city or state.';
  }
  if (input.linkedinUrl.trim() && !isSafeExternalUrl(input.linkedinUrl)) {
    errors.linkedinUrl = 'Enter a valid URL starting with https://';
  }
  return errors;
}

export function validateDoctorOptionalFields(input: {
  photoUrl?: string;
  coverUrl?: string;
  contactWebsite?: string;
  surgeriesCount?: string;
  proceduresCount?: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (input.photoUrl?.trim() && !isSafeMediaUrl(input.photoUrl)) {
    errors.photoUrl = 'Profile photo URL must start with https://';
  }
  if (input.coverUrl?.trim() && !isSafeMediaUrl(input.coverUrl)) {
    errors.coverUrl = 'Cover image URL must start with https://';
  }
  if (input.contactWebsite?.trim() && !isSafeExternalUrl(input.contactWebsite)) {
    errors.contactWebsite = 'Website URL must start with https://';
  }
  if (input.surgeriesCount?.trim()) {
    const n = Number(input.surgeriesCount);
    if (!Number.isFinite(n) || n < 0 || n > 500000) {
      errors.surgeriesCount = 'Enter a valid count between 0 and 500,000.';
    }
  }
  if (input.proceduresCount?.trim()) {
    const n = Number(input.proceduresCount);
    if (!Number.isFinite(n) || n < 0 || n > 500000) {
      errors.proceduresCount = 'Enter a valid count between 0 and 500,000.';
    }
  }
  return errors;
}

export function validateOrgInput(input: {
  name: string;
  industry: string;
  description: string;
  location: string;
  website: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (input.name.trim().length < 2) errors.name = 'Organization name is required.';
  if (!input.industry.trim()) errors.industry = 'Select an industry category.';
  if (input.description.trim().length < 10) {
    errors.description = 'Add a short description (at least 10 characters).';
  }
  if (!input.location.trim()) errors.location = 'Enter at least one location.';
  if (input.website.trim() && !isSafeExternalUrl(input.website)) {
    errors.website = 'Website must start with https://';
  }
  return errors;
}

export function validateJobInput(input: {
  title: string;
  department: string;
  location: string;
  experienceRequired: string;
  description: string;
  applicationLink: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (input.title.trim().length < 2) errors.title = 'Job title is required.';
  if (input.department.trim().length < 2) errors.department = 'Department is required.';
  if (input.location.trim().length < 2) errors.location = 'Location is required.';
  if (!input.experienceRequired.trim()) errors.experienceRequired = 'Experience requirement is required.';
  if (input.description.trim().length < 10) errors.description = 'Provide a brief role description.';
  if (input.applicationLink.trim() && !isSafeApplicationLink(input.applicationLink)) {
    errors.applicationLink = 'Enter a valid https:// link or email address.';
  }
  return errors;
}

export function formatRelativeDate(value: string | number | { toDate?: () => Date } | undefined): string {
  if (!value) return 'Just now';
  let date: Date;
  if (typeof value === 'object' && value !== null && typeof value.toDate === 'function') {
    date = value.toDate();
  } else {
    date = new Date(value as string | number);
  }
  if (Number.isNaN(date.getTime())) return 'Recently';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function filterPeople(
  profiles: PublicProfile[],
  filters: {
    query: string;
    specialty: string;
    location: string;
    minExperience: number;
    accountType: 'all' | 'doctor' | 'user';
    education: string;
    organization: string;
  }
): PublicProfile[] {
  const q = filters.query.trim().toLowerCase();
  const loc = filters.location.trim().toLowerCase();
  const edu = filters.education.trim().toLowerCase();
  const org = filters.organization.trim().toLowerCase();

  return profiles.filter((p) => {
    if (!p.isActive) return false;
    if (filters.accountType !== 'all' && p.accountType !== filters.accountType) return false;
    if (filters.specialty && (p.specialty ?? '').toLowerCase() !== filters.specialty.toLowerCase()) {
      const hasSub = (p.subSpecialties ?? []).some((s) => s.toLowerCase() === filters.specialty.toLowerCase());
      if (!hasSub) return false;
    }
    if (filters.minExperience > 0 && (p.experienceYears ?? 0) < filters.minExperience) return false;
    if (loc && !(p.location ?? '').toLowerCase().includes(loc)) return false;
    if (edu && !`${p.education ?? ''} ${p.college ?? ''}`.toLowerCase().includes(edu)) return false;
    if (org && !(p.currentOrganization ?? '').toLowerCase().includes(org)) return false;
    if (q) {
      const haystack = [
        p.name,
        p.headline,
        p.specialty,
        p.currentOrganization,
        p.education,
        p.college,
        p.location,
        ...(p.subSpecialties ?? []),
        ...(p.skills ?? []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function filterOrganizations(
  orgs: Organization[],
  filters: { query: string; industry: string; location: string }
): Organization[] {
  const q = filters.query.trim().toLowerCase();
  const loc = filters.location.trim().toLowerCase();
  return orgs.filter((o) => {
    if (!o.isActive) return false;
    if (filters.industry && o.industry.toLowerCase() !== filters.industry.toLowerCase()) return false;
    if (loc && !o.location.toLowerCase().includes(loc)) return false;
    if (q) {
      const hay = `${o.name} ${o.industry} ${o.description} ${o.location}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function filterJobs(
  jobs: JobListing[],
  filters: { query: string; specialty: string; location: string; orgName: string }
): JobListing[] {
  const q = filters.query.trim().toLowerCase();
  const loc = filters.location.trim().toLowerCase();
  const org = filters.orgName.trim().toLowerCase();
  return jobs.filter((j) => {
    if (!j.isActive) return false;
    if (filters.specialty && (j.specialty ?? j.department).toLowerCase() !== filters.specialty.toLowerCase()) {
      return false;
    }
    if (loc && !j.location.toLowerCase().includes(loc)) return false;
    if (org && !j.orgName.toLowerCase().includes(org)) return false;
    if (q) {
      const hay = `${j.title} ${j.orgName} ${j.department} ${j.location} ${j.specialty ?? ''} ${j.description}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function filterFeedPosts(
  posts: FeedPost[],
  hashtagFilter: string,
  query: string
): FeedPost[] {
  const tag = hashtagFilter.replace(/^#/, '').trim().toLowerCase();
  const q = query.trim().toLowerCase();
  return posts.filter((post) => {
    if (!post.isActive) return false;
    if (tag) {
      const inList = (post.hashtags ?? []).some((h) => h.toLowerCase() === tag);
      const inText = post.content.toLowerCase().includes(`#${tag}`);
      if (!inList && !inText) return false;
    }
    if (q) {
      const hay = `${post.authorName} ${post.authorHeadline ?? ''} ${post.orgName ?? ''} ${post.content}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function rankSuggestedProfiles(
  allProfiles: PublicProfile[],
  currentProfile: PublicProfile | null,
  connectedOrPendingUids: Set<string>
): PublicProfile[] {
  const candidates = allProfiles.filter(
    (p) => p.isActive && (!currentProfile || p.uid !== currentProfile.uid) && !connectedOrPendingUids.has(p.uid)
  );
  if (!currentProfile) return candidates.slice(0, 6);

  return [...candidates]
    .sort((a, b) => {
      const score = (p: PublicProfile) => {
        let s = 0;
        if (currentProfile.specialty && p.specialty && p.specialty === currentProfile.specialty) s += 3;
        if (
          currentProfile.location &&
          p.location &&
          p.location.toLowerCase().includes(currentProfile.location.split(',')[0].trim().toLowerCase())
        ) {
          s += 2;
        }
        if (p.accountType === 'doctor') s += 1;
        return s;
      };
      return score(b) - score(a);
    })
    .slice(0, 6);
}

export function computeTrendingHashtags(posts: FeedPost[], limit = 6): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const p of posts) {
    if (!p.isActive) continue;
    const tags = p.hashtags?.length ? p.hashtags : extractHashtags(p.content);
    for (const raw of tags) {
      const clean = raw.replace(/^#/, '');
      counts.set(clean, (counts.get(clean) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, limit);
}

export function buildGdprExportPayload(data: {
  profile: PublicProfile | null;
  email: string | null;
  posts: FeedPost[];
  connectionsCount: number;
  followsCount: number;
}): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      platform: 'HIIDOCTORS',
      notice: 'All professional profile attributes are self-declared.',
      accountEmail: data.email,
      profile: data.profile,
      authoredPosts: data.posts.map((p) => ({
        postId: p.postId,
        content: p.content,
        hashtags: p.hashtags ?? [],
        likesCount: p.likesCount,
        commentsCount: p.commentsCount,
      })),
      connectionsCount: data.connectionsCount,
      followsCount: data.followsCount,
    },
    null,
    2
  );
}
