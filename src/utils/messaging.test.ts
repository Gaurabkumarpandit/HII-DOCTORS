import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Conversation, DirectMessage, PublicProfile } from '../types';
import {
  buildLastMessagePreview,
  filterConversations,
  getConversationId,
  getOtherParticipantUid,
  mergeMessagePages,
  MESSAGE_MAX_LENGTH,
  sortConversationsByRecent,
  sortMessagesChronologically,
  validateMessageContent,
} from './messaging';

describe('Messaging utilities', () => {
  it('generates canonical symmetric conversation IDs', () => {
    const a = getConversationId('uid_z', 'uid_a');
    const b = getConversationId('uid_a', 'uid_z');
    assert.equal(a, 'uid_a_uid_z');
    assert.equal(a, b);
  });

  it('identifies the other participant accurately', () => {
    const conv: Pick<Conversation, 'participantUids'> = {
      participantUids: ['alice', 'bob'],
    };
    assert.equal(getOtherParticipantUid(conv, 'alice'), 'bob');
    assert.equal(getOtherParticipantUid(conv, 'bob'), 'alice');
  });

  it('validates and sanitizes message content within blueprint bounds', () => {
    assert.equal(validateMessageContent('   ').valid, false);
    const cleaned = validateMessageContent('  Hello <b>doctor</b>  ');
    assert.equal(cleaned.valid, true);
    assert.equal(cleaned.sanitized.includes('<'), false);
    const oversized = validateMessageContent('a'.repeat(MESSAGE_MAX_LENGTH + 50));
    assert.equal(oversized.sanitized.length, MESSAGE_MAX_LENGTH);
  });

  it('truncates lastMessage preview safely', () => {
    const long = 'hello   world '.repeat(60);
    const preview = buildLastMessagePreview(long);
    assert.ok(preview.length <= 400);
    assert.ok(preview.endsWith('...'));
  });

  it('sorts conversations newest-first and messages oldest-first', () => {
    const convs: Conversation[] = [
      { conversationId: 'a_b', participantUids: ['a', 'b'], lastMessage: 'older', lastSenderUid: 'a', lastMessageAt: 1000 },
      { conversationId: 'a_c', participantUids: ['a', 'c'], lastMessage: 'newer', lastSenderUid: 'c', lastMessageAt: 5000 },
    ];
    assert.equal(sortConversationsByRecent(convs)[0].conversationId, 'a_c');

    const msgs: DirectMessage[] = [
      { messageId: 'm2', conversationId: 'a_b', senderUid: 'b', senderName: 'B', content: 'second', createdAt: 2000 },
      { messageId: 'm1', conversationId: 'a_b', senderUid: 'a', senderName: 'A', content: 'first', createdAt: 1000 },
    ];
    assert.equal(sortMessagesChronologically(msgs)[0].messageId, 'm1');
  });

  it('merges paginated older messages with live recent messages without duplicates', () => {
    const older: DirectMessage[] = [
      { messageId: 'm1', conversationId: 'a_b', senderUid: 'a', senderName: 'A', content: 'first', createdAt: 1000 },
      { messageId: 'm2', conversationId: 'a_b', senderUid: 'b', senderName: 'B', content: 'old-copy', createdAt: 2000 },
    ];
    const recent: DirectMessage[] = [
      { messageId: 'm2', conversationId: 'a_b', senderUid: 'b', senderName: 'B', content: 'live-copy', createdAt: 2000 },
      { messageId: 'm3', conversationId: 'a_b', senderUid: 'a', senderName: 'A', content: 'third', createdAt: 3000 },
    ];
    const merged = mergeMessagePages(older, recent);
    assert.deepEqual(merged.map((m) => m.messageId), ['m1', 'm2', 'm3']);
    assert.equal(merged[1].content, 'live-copy');
  });

  it('filters conversations by peer name, specialty, or message preview', () => {
    const profiles = new Map<string, PublicProfile>([
      ['b', { uid: 'b', name: 'Dr. Priya Sharma', specialty: 'Cardiology', accountType: 'doctor', isPublic: true, isActive: true, onboardingCompleted: true }],
      ['c', { uid: 'c', name: 'Ravi Singh', specialty: '', accountType: 'user', isPublic: true, isActive: true, onboardingCompleted: true }],
    ]);
    const convs: Conversation[] = [
      { conversationId: 'a_b', participantUids: ['a', 'b'], lastMessage: 'See you at symposium', lastSenderUid: 'b', lastMessageAt: 2000 },
      { conversationId: 'a_c', participantUids: ['a', 'c'], lastMessage: 'Thanks for connecting', lastSenderUid: 'c', lastMessageAt: 3000 },
    ];
    assert.equal(filterConversations(convs, 'a', profiles, 'cardiology').length, 1);
    assert.equal(filterConversations(convs, 'a', profiles, 'connecting')[0].conversationId, 'a_c');
  });
});
