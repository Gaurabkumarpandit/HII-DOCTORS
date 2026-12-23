export type { AdminAccess, AdminRole } from './utils/adminAuth';
export type AccountType = 'doctor' | 'user';
export type AuthorAccountType = 'doctor' | 'user' | 'org';
export type ConnectionStatus = 'pending' | 'accepted';
export type ReportStatus = 'open' | 'resolved' | 'dismissed';
export type ReportTargetType = 'post' | 'user' | 'org' | 'job';
export type NotificationType =
  | 'connection_request'
  | 'connection_accept'
  | 'post_comment'
  | 'post_like'
  | 'job_posted'
  | 'org_follow'
  | 'message';
export type ReferenceType = 'post' | 'profile' | 'org' | 'job' | 'network' | 'messages';

export interface PublicProfile {
  uid: string;
  name: string;
  accountType: AccountType;
  isPublic: boolean;
  isActive: boolean;
  onboardingCompleted: boolean;
  photoUrl?: string;
  coverUrl?: string;
  headline?: string;
  currentPosition?: string;
  currentOrganization?: string;
  specialty?: string;
  subSpecialties?: string[];
  experienceYears?: number;
  education?: string;
  college?: string;
  languages?: string[];
  about?: string;
  achievements?: string;
  surgeriesCount?: number;
  proceduresCount?: number;
  otherMetricsLabel?: string;
  otherMetricsCount?: number;
  skills?: string[];
  previousExperience?: string[];
  contactWebsite?: string;
  age?: number;
  gender?: string;
  location?: string;
  linkedinUrl?: string;
  connectionsCount?: number;
  followersCount?: number;
  createdAt?: string | number | { toDate?: () => Date };
  updatedAt?: string | number | { toDate?: () => Date };
  isSeed?: boolean;
}

export interface Organization {
  orgId: string;
  name: string;
  industry: string;
  description: string;
  location: string;
  website?: string;
  logoUrl?: string;
  coverUrl?: string;
  ownerUid: string;
  followersCount: number;
  isPublic: boolean;
  isActive: boolean;
  createdAt?: string | number | { toDate?: () => Date };
  updatedAt?: string | number | { toDate?: () => Date };
  isSeed?: boolean;
}

export interface PostComment {
  commentId: string;
  postId: string;
  authorUid: string;
  authorName: string;
  authorHeadline?: string;
  authorPhotoUrl?: string;
  content: string;
  createdAt?: string | number | { toDate?: () => Date };
}

export interface FeedPost {
  postId: string;
  authorUid: string;
  authorName: string;
  authorHeadline?: string;
  authorPhotoUrl?: string;
  authorAccountType: AuthorAccountType;
  orgId?: string;
  orgName?: string;
  content: string;
  hashtags?: string[];
  likesCount: number;
  commentsCount: number;
  lastCommentId?: string;
  isPublic: boolean;
  isActive: boolean;
  createdAt?: string | number | { toDate?: () => Date };
  updatedAt?: string | number | { toDate?: () => Date };
  isSeed?: boolean;
}

export interface ConnectionRecord {
  connectionId: string;
  requesterUid: string;
  addresseeUid: string;
  participantUids: string[];
  status: ConnectionStatus;
  createdAt?: string | number | { toDate?: () => Date };
  updatedAt?: string | number | { toDate?: () => Date };
}

export interface JobListing {
  jobId: string;
  orgId: string;
  orgName: string;
  title: string;
  department: string;
  location: string;
  specialty?: string;
  experienceRequired: string;
  description: string;
  applicationLink?: string;
  createdByUid: string;
  isPublic: boolean;
  isActive: boolean;
  createdAt?: string | number | { toDate?: () => Date };
  updatedAt?: string | number | { toDate?: () => Date };
  isSeed?: boolean;
}

export interface AppNotification {
  notifId: string;
  recipientUid: string;
  actorUid: string;
  actorName: string;
  type: NotificationType;
  referenceId: string;
  referenceType: ReferenceType;
  message: string;
  isRead: boolean;
  createdAt?: string | number | { toDate?: () => Date };
}

export interface ModerationReport {
  reportId: string;
  reporterUid: string;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  reason: string;
  status: ReportStatus;
  createdAt?: string | number | { toDate?: () => Date };
  updatedAt?: string | number | { toDate?: () => Date };
}

export interface PlatformSettings {
  specialties: string[];
  industries: string[];
}

export interface Conversation {
  conversationId: string;
  participantUids: [string, string];
  lastMessage: string;
  lastSenderUid: string;
  lastMessageAt?: string | number | { toDate?: () => Date };
  createdAt?: string | number | { toDate?: () => Date };
  updatedAt?: string | number | { toDate?: () => Date };
}

export interface DirectMessage {
  messageId: string;
  conversationId: string;
  senderUid: string;
  senderName: string;
  content: string;
  createdAt?: string | number | { toDate?: () => Date };
}

export type AppView =
  | 'feed'
  | 'network'
  | 'search'
  | 'organizations'
  | 'org-detail'
  | 'jobs'
  | 'messages'
  | 'blogs'
  | 'onboarding'
  | 'profile'
  | 'notifications'
  | 'settings'
  | 'admin'
  | 'privacy'
  | 'terms'
  | 'cookies';
