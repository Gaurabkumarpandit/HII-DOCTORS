import { ArrowLeft, Lock, MessageSquarePlus, Search, Send } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ConnectionRecord, Conversation, DirectMessage, PublicProfile } from '../types';
import { getConnectionRelationship } from '../utils/connections';
import {
  filterConversations,
  formatMessageTimestamp,
  getConversationId,
  getOtherParticipantUid,
  MESSAGE_MAX_LENGTH,
} from '../utils/messaging';
import { formatUserErrorMessage } from '../firebase';
import { Avatar } from './Avatar';

interface MessagingViewProps {
  isSignedIn: boolean;
  isSuspended?: boolean;
  currentUid: string | null;
  currentProfile: PublicProfile | null;
  allProfiles: PublicProfile[];
  connections: ConnectionRecord[];
  connectionsLoading: boolean;
  conversations: Conversation[];
  activeRecipientUid: string | null;
  messages: DirectMessage[];
  onSelectRecipient: (recipientUid: string | null) => void;
  onSendMessage: (recipientUid: string, content: string, conversationExists: boolean) => Promise<void>;
  onConnect: (targetUid: string) => void;
  onAcceptConnection: (conn: ConnectionRecord) => void;
  onNavigateNetwork: () => void;
  onOpenProfile: (uid: string) => void;
  onSignIn: () => void;
}

export function MessagingView({
  isSignedIn,
  isSuspended = false,
  currentUid,
  currentProfile,
  allProfiles,
  connections,
  connectionsLoading,
  conversations,
  activeRecipientUid,
  messages,
  onSelectRecipient,
  onSendMessage,
  onConnect,
  onAcceptConnection,
  onNavigateNetwork,
  onOpenProfile,
  onSignIn,
}: MessagingViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [showNewPicker, setShowNewPicker] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const profileMap = useMemo(() => new Map(allProfiles.map((p) => [p.uid, p])), [allProfiles]);

  const connectedPeerProfiles = useMemo(() => {
    if (!currentUid) return [];
    const acceptedUids = new Set<string>();
    for (const conn of connections) {
      if (conn.status !== 'accepted') continue;
      if (conn.requesterUid === currentUid) acceptedUids.add(conn.addresseeUid);
      else if (conn.addresseeUid === currentUid) acceptedUids.add(conn.requesterUid);
      else if (Array.isArray(conn.participantUids) && conn.participantUids.includes(currentUid)) {
        const other = conn.participantUids.find((u) => u !== currentUid);
        if (other) acceptedUids.add(other);
      }
    }
    return allProfiles.filter((p) => p.isActive && acceptedUids.has(p.uid));
  }, [allProfiles, connections, currentUid]);

  const filteredConversations = useMemo(
    () =>
      currentUid
        ? filterConversations(conversations, currentUid, profileMap, searchQuery)
        : [],
    [conversations, currentUid, profileMap, searchQuery]
  );

  const filteredPeersForPicker = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return connectedPeerProfiles;
    return connectedPeerProfiles.filter((p) =>
      `${p.name} ${p.specialty ?? ''} ${p.headline ?? ''} ${p.location ?? ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [connectedPeerProfiles, searchQuery]);

  const activeConversation = useMemo(() => {
    if (!currentUid || !activeRecipientUid) return null;
    const targetId = getConversationId(currentUid, activeRecipientUid);
    return conversations.find((c) => c.conversationId === targetId) ?? null;
  }, [conversations, currentUid, activeRecipientUid]);

  const activeRelationship = useMemo(
    () => getConnectionRelationship(connections, currentUid, activeRecipientUid),
    [connections, currentUid, activeRecipientUid]
  );
  const canSendToActivePeer = activeRelationship.state === 'connected';

  const activePeer = activeRecipientUid ? profileMap.get(activeRecipientUid) ?? null : null;

  useEffect(() => {
    setSendError(null);
  }, [activeRecipientUid]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, activeRecipientUid]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRecipientUid || !draft.trim() || sending || !canSendToActivePeer || isSuspended) return;
    setSendError(null);
    setSending(true);
    try {
      await onSendMessage(activeRecipientUid, draft, Boolean(activeConversation));
      setDraft('');
    } catch (err) {
      setSendError(formatUserErrorMessage(err, 'Unable to send message.'));
    } finally {
      setSending(false);
    }
  };

  if (!isSignedIn || !currentUid) {
    return (
      <main className="max-w-[900px] mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-[#DCE4EE] rounded-2xl p-8 sm:p-10 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-[#0F172A]">Messaging</h1>
          <p className="text-sm text-[#475569] max-w-md mx-auto leading-relaxed">
            Sign in as a doctor or general user to start direct conversations with physicians,
            specialists, researchers, and members across HIIDOCTORS.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="px-5 py-2.5 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] cursor-pointer"
          >
            Sign In to Message
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6">
      <div className="bg-white border border-[#DCE4EE] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[600px] max-h-[calc(100vh-120px)]">
        {/* Left Pane: Inbox & Directory Picker */}
        <aside
          className={`md:col-span-4 border-r border-[#DCE4EE] flex flex-col min-h-0 ${
            activeRecipientUid ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="p-4 border-b border-[#DCE4EE] space-y-3 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <h1 className="font-display text-lg font-bold text-[#0F172A]">Messaging</h1>
              <button
                type="button"
                onClick={() => setShowNewPicker((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#0B5ED7] hover:bg-[#EBF3FE] cursor-pointer whitespace-nowrap"
              >
                <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
                {showNewPicker ? 'Show Inbox' : 'New Message'}
              </button>
            </div>
            <div className="relative">
              <Search
                className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={showNewPicker ? 'Find a member to message...' : 'Search messages...'}
                aria-label="Search conversations or members"
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] text-sm focus:outline-none focus:bg-white focus:border-[#0B5ED7]"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#EEF3F8]">
            {showNewPicker ? (
              connectionsLoading ? (
                <p className="p-6 text-sm text-[#64748B] text-center">Loading connections...</p>
              ) : filteredPeersForPicker.length === 0 ? (
                <div className="p-6 text-center space-y-3">
                  <p className="text-sm text-[#64748B]">
                    {connectedPeerProfiles.length === 0
                      ? 'You can message members after they accept your connection request.'
                      : 'No matching connected members found.'}
                  </p>
                  {connectedPeerProfiles.length === 0 && (
                    <button
                      type="button"
                      onClick={onNavigateNetwork}
                      className="px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-xs font-medium hover:bg-[#084298] cursor-pointer"
                    >
                      Go to My Network
                    </button>
                  )}
                </div>
              ) : (
                filteredPeersForPicker.map((person) => (
                  <button
                    key={person.uid}
                    type="button"
                    onClick={() => {
                      onSelectRecipient(person.uid);
                      setShowNewPicker(false);
                    }}
                    className={`w-full p-3.5 flex items-center gap-3 text-left hover:bg-[#F4F7FB] transition-colors cursor-pointer ${
                      activeRecipientUid === person.uid ? 'bg-[#EBF3FE]' : ''
                    }`}
                  >
                    <Avatar src={person.photoUrl} name={person.name} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#0F172A] truncate">{person.name}</p>
                      <p className="text-xs text-[#64748B] truncate">
                        {person.specialty ||
                          (person.accountType === 'doctor' ? 'Healthcare Professional' : 'General User')}
                      </p>
                    </div>
                  </button>
                ))
              )
            ) : filteredConversations.length === 0 ? (
              <div className="p-6 space-y-4">
                <p className="text-sm text-[#64748B] text-center">
                  {connectedPeerProfiles.length === 0
                    ? 'No conversations yet. Connect with peers first — messaging unlocks once a request is accepted.'
                    : 'No conversations yet. Choose a connection below to start messaging.'}
                </p>
                {connectedPeerProfiles.length === 0 ? (
                  <div className="text-center">
                    <button
                      type="button"
                      onClick={onNavigateNetwork}
                      className="px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-xs font-medium hover:bg-[#084298] cursor-pointer"
                    >
                      Find Connections
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {connectedPeerProfiles.slice(0, 5).map((person) => (
                      <button
                        key={person.uid}
                        type="button"
                        onClick={() => onSelectRecipient(person.uid)}
                        className="w-full p-2.5 rounded-lg flex items-center gap-3 text-left hover:bg-[#F4F7FB] cursor-pointer"
                      >
                        <Avatar src={person.photoUrl} name={person.name} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#0F172A] truncate">{person.name}</p>
                          <p className="text-xs text-[#64748B] truncate">
                            {person.specialty || person.location || 'Connected'}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const otherUid = getOtherParticipantUid(conv, currentUid);
                const other = profileMap.get(otherUid);
                const isSelected = activeRecipientUid === otherUid;
                return (
                  <button
                    key={conv.conversationId}
                    type="button"
                    onClick={() => onSelectRecipient(otherUid)}
                    className={`w-full p-3.5 flex items-start gap-3 text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#EBF3FE]' : 'hover:bg-[#F4F7FB]'
                    }`}
                  >
                    <Avatar src={other?.photoUrl} name={other?.name || 'Member'} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-sm font-semibold text-[#0F172A] truncate">
                          {other?.name || 'Healthcare Member'}
                        </p>
                        <span className="text-[11px] text-[#64748B] tabular-nums shrink-0">
                          {formatMessageTimestamp(conv.lastMessageAt)}
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B] truncate mt-0.5">
                        {conv.lastSenderUid === currentUid ? 'You: ' : ''}
                        {conv.lastMessage}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Pane: Active Thread */}
        <section
          className={`md:col-span-8 flex flex-col min-h-0 ${
            !activeRecipientUid ? 'hidden md:flex' : 'flex'
          }`}
        >
          {!activeRecipientUid ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <p className="font-display text-lg font-semibold text-[#0F172A]">
                Select a conversation
              </p>
              <p className="mt-1 text-sm text-[#64748B] max-w-sm">
                Choose an existing thread on the left or start a new message with an accepted
                connection on HIIDOCTORS.
              </p>
              <button
                type="button"
                onClick={() => setShowNewPicker(true)}
                className="mt-4 px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] cursor-pointer"
              >
                New Message
              </button>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-4 py-3 border-b border-[#DCE4EE] flex items-center justify-between gap-3 shrink-0 bg-white">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    aria-label="Back to conversations"
                    onClick={() => onSelectRecipient(null)}
                    className="md:hidden p-1.5 rounded-lg text-[#475569] hover:bg-[#F4F7FB] cursor-pointer"
                  >
                    <ArrowLeft className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <Avatar
                    src={activePeer?.photoUrl}
                    name={activePeer?.name || 'Member'}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => activeRecipientUid && onOpenProfile(activeRecipientUid)}
                      className="font-display text-sm font-semibold text-[#0F172A] hover:text-[#0B5ED7] truncate block text-left cursor-pointer"
                    >
                      {activePeer?.name || 'Healthcare Member'}
                    </button>
                    <p className="text-xs text-[#64748B] truncate">
                      {activePeer?.headline ||
                        activePeer?.specialty ||
                        (activePeer?.accountType === 'doctor'
                          ? 'Healthcare Professional'
                          : 'General User')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => activeRecipientUid && onOpenProfile(activeRecipientUid)}
                  className="text-xs font-medium text-[#0B5ED7] hover:underline whitespace-nowrap cursor-pointer"
                >
                  View Profile
                </button>
              </div>

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3 bg-[#F8FAFC]">
                {messages.length === 0 ? (
                  <div className="py-10 text-center text-sm text-[#64748B]">
                    Start the conversation with{' '}
                    <span className="font-medium text-[#0F172A]">
                      {activePeer?.name || 'this member'}
                    </span>
                    . Keep messages respectful and avoid sharing confidential patient details.
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderUid === currentUid;
                    return (
                      <div
                        key={msg.messageId}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                            isMine
                              ? 'bg-[#0B5ED7] text-white rounded-br-sm'
                              : 'bg-white border border-[#DCE4EE] text-[#0F172A] rounded-bl-sm'
                          }`}
                        >
                          {msg.content}
                        </div>
                        <span className="mt-1 px-1 text-[11px] text-[#64748B] tabular-nums">
                          {isMine ? 'You' : msg.senderName}
                          {msg.createdAt ? ` · ${formatMessageTimestamp(msg.createdAt)}` : ''}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={endRef} />
              </div>

              {/* Composer (requires accepted connection and active account; past history remains readable) */}
              {isSuspended ? (
                <div
                  role="status"
                  className="p-4 border-t border-[#DCE4EE] bg-[#FEF2F2] shrink-0 flex items-center gap-2.5 text-xs text-[#991B1B]"
                >
                  <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <p>
                    Your account is currently suspended. Sending new messages is disabled while existing history remains visible.
                  </p>
                </div>
              ) : connectionsLoading ? (
                <div className="p-4 border-t border-[#DCE4EE] bg-white text-center text-xs text-[#64748B]">
                  Checking connection status...
                </div>
              ) : !canSendToActivePeer ? (
                <div
                  role="status"
                  className="p-4 border-t border-[#DCE4EE] bg-[#F8FAFC] shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 text-xs text-[#475569]">
                    <Lock className="w-4 h-4 text-[#64748B] shrink-0 mt-0.5" aria-hidden="true" />
                    <p>
                      {activeRelationship.state === 'pending_sent'
                        ? 'Messaging is unavailable while your connection request is pending. You can send messages once they accept.'
                        : activeRelationship.state === 'pending_received'
                        ? 'Accept this member’s connection request to start messaging.'
                        : 'You can only message accepted connections. Previous conversation history remains visible above.'}
                    </p>
                  </div>
                  {activeRelationship.state === 'pending_received' && activeRelationship.connection && (
                    <button
                      type="button"
                      onClick={() => onAcceptConnection(activeRelationship.connection!)}
                      className="px-3.5 py-2 rounded-lg bg-[#0B5ED7] text-white text-xs font-medium hover:bg-[#084298] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Accept Request
                    </button>
                  )}
                  {activeRelationship.state === 'none' && activeRecipientUid && (
                    <button
                      type="button"
                      onClick={() => onConnect(activeRecipientUid)}
                      className="px-3.5 py-2 rounded-lg border border-[#0B5ED7] text-[#0B5ED7] text-xs font-medium hover:bg-[#EBF3FE] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Connect
                    </button>
                  )}
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit}
                  className="p-3 sm:p-4 border-t border-[#DCE4EE] bg-white shrink-0 space-y-2"
                >
                  {sendError && (
                    <p role="alert" className="text-xs text-[#B91C1C]">
                      {sendError}
                    </p>
                  )}
                  {!currentProfile?.onboardingCompleted && (
                    <p className="text-xs text-[#64748B]">
                      Tip: Complete your profile so recipients can see your role and specialty.
                    </p>
                  )}
                  <div className="flex items-end gap-2">
                    <label htmlFor="dm-composer" className="sr-only">
                      Write a message
                    </label>
                    <textarea
                      id="dm-composer"
                      rows={1}
                      maxLength={MESSAGE_MAX_LENGTH}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSubmit(e);
                        }
                      }}
                      placeholder="Write a message... (Enter to send)"
                      className="flex-1 px-3.5 py-2.5 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7] resize-none max-h-28"
                    />
                    <button
                      type="submit"
                      aria-label="Send message"
                      disabled={sending || !draft.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <Send className="w-4 h-4" aria-hidden="true" />
                      <span className="hidden sm:inline">{sending ? 'Sending...' : 'Send'}</span>
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
