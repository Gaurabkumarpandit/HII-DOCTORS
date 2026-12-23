import type { Conversation, DirectMessage, PublicProfile } from '../types';
import { sanitizePlainText } from './validation';

export const MESSAGE_MAX_LENGTH = 2000;
export const LAST_MESSAGE_MAX_LENGTH = 400;

export function getConversationId(uidA: string, uidB: string): string {
  const cleanA = uidA.trim();
  const cleanB = uidB.trim();
  const sorted = [cleanA, cleanB].sort();
  return `${sorted[0]}_${sorted[1]}`;
}

export function getOtherParticipantUid(
  conversation: Pick<Conversation, 'participantUids'>,
  currentUid: string
): string {
  return conversation.participantUids.find((uid) => uid !== currentUid) ?? conversation.participantUids[0];
}

export function validateMessageContent(raw: string): {
  valid: boolean;
  sanitized: string;
  error?: string;
} {
  const sanitized = sanitizePlainText(raw, MESSAGE_MAX_LENGTH);
  if (!sanitized) {
    return { valid: false, sanitized: '', error: 'Write a message before sending.' };
  }
  return { valid: true, sanitized };
}

export function buildLastMessagePreview(content: string): string {
  const clean = content.replace(/\s+/g, ' ').trim();
  if (clean.length <= LAST_MESSAGE_MAX_LENGTH) return clean;
  return `${clean.slice(0, LAST_MESSAGE_MAX_LENGTH - 3).trimEnd()}...`;
}

function toEpochMs(value: string | number | { toDate?: () => Date } | undefined): number {
  if (!value) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'object' && typeof value.toDate === 'function') {
    return value.toDate().getTime();
  }
  if (typeof value !== 'string') return 0;
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function sortConversationsByRecent(conversations: Conversation[]): Conversation[] {
  return [...conversations].sort(
    (a, b) => toEpochMs(b.lastMessageAt ?? b.updatedAt) - toEpochMs(a.lastMessageAt ?? a.updatedAt)
  );
}

export function sortMessagesChronologically(messages: DirectMessage[]): DirectMessage[] {
  return [...messages].sort((a, b) => toEpochMs(a.createdAt) - toEpochMs(b.createdAt));
}

/**
 * Merges paginated older messages with the live newest-window messages without duplicates,
 * always returning messages in oldest-to-newest chronological order for chat rendering.
 */
export function mergeMessagePages(
  olderMessages: DirectMessage[],
  liveRecentMessages: DirectMessage[]
): DirectMessage[] {
  const map = new Map<string, DirectMessage>();
  for (const msg of olderMessages) {
    map.set(msg.messageId, msg);
  }
  // Live window takes precedence for matching IDs (e.g. resolved serverTimestamp)
  for (const msg of liveRecentMessages) {
    map.set(msg.messageId, msg);
  }
  return sortMessagesChronologically(Array.from(map.values()));
}

export function filterConversations(
  conversations: Conversation[],
  currentUid: string,
  profileMap: Map<string, PublicProfile>,
  query: string
): Conversation[] {
  const q = query.trim().toLowerCase();
  const sorted = sortConversationsByRecent(conversations);
  if (!q) return sorted;
  return sorted.filter((conv) => {
    const otherUid = getOtherParticipantUid(conv, currentUid);
    const other = profileMap.get(otherUid);
    const haystack = [
      other?.name ?? '',
      other?.headline ?? '',
      other?.specialty ?? '',
      other?.currentOrganization ?? '',
      conv.lastMessage,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function formatMessageTimestamp(
  value: string | number | { toDate?: () => Date } | undefined
): string {
  const ms = toEpochMs(value);
  if (!ms) return '';
  const dt = new Date(ms);
  const now = new Date();
  const sameDay =
    dt.getFullYear() === now.getFullYear() &&
    dt.getMonth() === now.getMonth() &&
    dt.getDate() === now.getDate();
  if (sameDay) {
    return dt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
