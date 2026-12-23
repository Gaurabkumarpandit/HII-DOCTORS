import { ArrowLeft, Lock, MessageSquarePlus, Search, Send, User } from 'lucide-react';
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
import {
  computeVisualViewportVars,
  formatMessagingPeerSubtitle,
  shouldLockBodyForMobileThread,
} from '../utils/mobileViewport';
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
  conversationsError?: string | null;
  onRetryConversations?: () => void;
  activeRecipientUid: string | null;
  messages: DirectMessage[];
  messagesLoading?: boolean;
  messagesError?: string | null;
  onRetryMessages?: () => void;
  hasOlderMessages?: boolean;
  loadingOlderMessages?: boolean;
  onLoadOlderMessages?: () => void;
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
  conversationsError = null,
  onRetryConversations,
  activeRecipientUid,
  messages,
  messagesLoading = false,
  messagesError = null,
  onRetryMessages,
  hasOlderMessages = false,
  loadingOlderMessages = false,
  onLoadOlderMessages,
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
  const threadSectionRef = useRef<HTMLElement | null>(null);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const prevScrollHeightRef = useRef<number | null>(null);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window === 'undefined' ? 1024 : window.innerWidth
  );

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
  const mobileThreadActive = shouldLockBodyForMobileThread({
    viewportWidth,
    activeRecipientUid,
    isSignedIn: Boolean(isSignedIn && currentUid),
  });

  useEffect(() => {
    setSendError(null);
    isNearBottomRef.current = true;
  }, [activeRecipientUid]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Track Android Chrome's dynamic viewport & virtual keyboard height without triggering React re-renders
  useEffect(() => {
    if (!mobileThreadActive || typeof window === 'undefined') return;

    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverscroll = document.documentElement.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overscrollBehavior = 'none';

    const syncViewport = () => {
      const el = threadSectionRef.current;
      const vv = window.visualViewport;
      const metrics = vv ? { height: vv.height, offsetTop: vv.offsetTop } : null;
      const vars = computeVisualViewportVars(metrics, window.innerHeight);
      if (el) {
        el.style.setProperty('--vv-height', vars.heightPx);
        el.style.setProperty('--vv-offset-top', vars.offsetTopPx);
      }
      if (isNearBottomRef.current && messageListRef.current) {
        messageListRef.current.scrollTop = messageListRef.current.scrollHeight;
      }
    };

    syncViewport();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);

    return () => {
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overscrollBehavior = prevHtmlOverscroll;
      if (threadSectionRef.current) {
        threadSectionRef.current.style.removeProperty('--vv-height');
        threadSectionRef.current.style.removeProperty('--vv-offset-top');
      }
    };
  }, [mobileThreadActive]);

  useEffect(() => {
    const el = messageListRef.current;
    if (!el) {
      endRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
      return;
    }
    if (prevScrollHeightRef.current !== null) {
      const delta = el.scrollHeight - prevScrollHeightRef.current;
      el.scrollTop = Math.max(0, el.scrollTop + delta);
      prevScrollHeightRef.current = null;
      return;
    }
    if (isNearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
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
    <main
      className={`max-w-[1200px] mx-auto ${
        activeRecipientUid
          ? 'p-0 md:px-6 md:py-6'
          : 'px-3 sm:px-6 py-4 sm:py-6'
      }`}
    >
      <div
        className={`bg-white grid grid-cols-1 md:grid-cols-12 md:h-[calc(100dvh-112px)] md:min-h-[520px] md:max-h-[820px] ${
          activeRecipientUid
            ? 'md:border md:border-[#DCE4EE] md:rounded-2xl md:overflow-hidden'
            : 'border border-[#DCE4EE] rounded-2xl overflow-hidden h-[calc(100dvh-152px-env(safe-area-inset-bottom))] min-h-[340px] max-h-[820px]'
        }`}
      >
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
                className="inline-flex items-center gap-1.5 min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#0B5ED7] hover:bg-[#EBF3FE] cursor-pointer whitespace-nowrap"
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
                className="w-full pl-9 pr-3 py-2 min-h-[42px] rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] text-base sm:text-sm focus:outline-none focus:bg-white focus:border-[#0B5ED7]"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#EEF3F8]">
            {conversationsError && (
              <div
                role="alert"
                className="m-3 p-3 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] text-xs text-[#991B1B] flex flex-col gap-2"
              >
                <p>{conversationsError}</p>
                {onRetryConversations && (
                  <button
                    type="button"
                    onClick={onRetryConversations}
                    className="self-start px-3 py-1 rounded bg-white border border-[#FCA5A5] text-[#991B1B] font-medium hover:bg-[#FEE2E2] cursor-pointer"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}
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
          ref={threadSectionRef}
          className={`md:col-span-8 flex flex-col min-h-0 overflow-hidden bg-white ${
            !activeRecipientUid
              ? 'hidden md:flex'
              : 'flex fixed inset-x-0 top-[var(--vv-offset-top,0px)] h-[var(--vv-height,100dvh)] z-50 md:static md:inset-auto md:top-auto md:h-auto md:z-auto'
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
              <div className="px-2.5 sm:px-4 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 md:py-3 border-b border-[#DCE4EE] flex items-center gap-2 sm:gap-3 shrink-0 bg-white">
                <button
                  type="button"
                  aria-label="Back to conversations"
                  onClick={() => onSelectRecipient(null)}
                  className="md:hidden shrink-0 inline-flex items-center justify-center w-9 h-9 -ml-0.5 rounded-lg text-[#475569] hover:bg-[#F4F7FB] active:bg-[#EBF3FE] cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5" aria-hidden="true" />
                </button>
                <Avatar
                  src={activePeer?.photoUrl}
                  name={activePeer?.name || 'Member'}
                  size="sm"
                />
                <div className="flex-1 min-w-0 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => activeRecipientUid && onOpenProfile(activeRecipientUid)}
                    className="font-display text-sm font-semibold text-[#0F172A] hover:text-[#0B5ED7] truncate block w-full max-w-full text-left leading-snug cursor-pointer"
                  >
                    {activePeer?.name || 'Healthcare Member'}
                  </button>
                  <p className="text-[11px] sm:text-xs text-[#64748B] truncate leading-tight">
                    <span className="sm:hidden">
                      {formatMessagingPeerSubtitle(activePeer, true)}
                    </span>
                    <span className="hidden sm:inline">
                      {formatMessagingPeerSubtitle(activePeer, false)}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => activeRecipientUid && onOpenProfile(activeRecipientUid)}
                  aria-label={`View profile of ${activePeer?.name || 'Healthcare Member'}`}
                  title="View Profile"
                  className="shrink-0 inline-flex items-center justify-center w-9 h-9 sm:w-auto sm:h-auto sm:px-2 sm:py-1 rounded-lg border border-[#DCE4EE] sm:border-0 text-[#0B5ED7] hover:bg-[#EBF3FE] sm:hover:bg-transparent sm:hover:underline text-xs font-medium whitespace-nowrap cursor-pointer"
                >
                  <User className="w-4 h-4 sm:hidden" aria-hidden="true" />
                  <span className="hidden sm:inline">View Profile</span>
                </button>
              </div>

              {/* Message Feed */}
              <div
                ref={messageListRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
                }}
                className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-3.5 sm:px-5 py-3.5 sm:py-4 space-y-3 bg-[#F8FAFC]"
              >
                {messagesError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B] flex items-center justify-between gap-3"
                  >
                    <span>{messagesError}</span>
                    {onRetryMessages && (
                      <button
                        type="button"
                        onClick={onRetryMessages}
                        className="px-2.5 py-1 rounded bg-white border border-[#FCA5A5] font-semibold hover:bg-[#FEE2E2] cursor-pointer shrink-0"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}

                {hasOlderMessages && onLoadOlderMessages && messages.length > 0 && (
                  <div className="flex justify-center pb-1">
                    <button
                      type="button"
                      disabled={loadingOlderMessages}
                      onClick={() => {
                        if (messageListRef.current) {
                          prevScrollHeightRef.current = messageListRef.current.scrollHeight;
                          isNearBottomRef.current = false;
                        }
                        onLoadOlderMessages();
                      }}
                      className="min-h-[38px] px-4 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-medium text-[#334155] hover:bg-[#F4F7FB] disabled:opacity-60 cursor-pointer"
                    >
                      {loadingOlderMessages ? 'Loading older messages...' : 'Load older messages'}
                    </button>
                  </div>
                )}

                {messagesLoading && messages.length === 0 ? (
                  <div className="space-y-3 animate-pulse py-2" aria-busy="true" aria-label="Loading messages">
                    <div className="flex justify-start">
                      <div className="h-10 w-48 rounded-2xl bg-[#E2EBF6]" />
                    </div>
                    <div className="flex justify-end">
                      <div className="h-10 w-44 rounded-2xl bg-[#C7DCF9]" />
                    </div>
                    <div className="flex justify-start">
                      <div className="h-12 w-56 rounded-2xl bg-[#E2EBF6]" />
                    </div>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="py-10 px-4 text-center space-y-2">
                    <p className="text-sm font-medium text-[#0F172A]">No messages yet</p>
                    <p className="text-xs sm:text-sm text-[#64748B] max-w-sm mx-auto leading-relaxed">
                      Start the conversation with{' '}
                      <span className="font-medium text-[#0F172A]">
                        {activePeer?.name || 'this member'}
                      </span>
                      . Keep messages respectful and avoid sharing confidential patient details.
                    </p>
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
                          className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-3.5 sm:px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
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
                  className="px-3.5 sm:px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:py-4 border-t border-[#DCE4EE] bg-[#FEF2F2] shrink-0 flex items-center gap-2.5 text-xs text-[#991B1B]"
                >
                  <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <p>
                    Your account is currently suspended. Sending new messages is disabled while existing history remains visible.
                  </p>
                </div>
              ) : connectionsLoading ? (
                <div className="px-3.5 sm:px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:py-4 border-t border-[#DCE4EE] bg-white shrink-0 text-center text-xs text-[#64748B]">
                  Checking connection status...
                </div>
              ) : !canSendToActivePeer ? (
                <div
                  role="status"
                  className="px-3.5 sm:px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:py-4 border-t border-[#DCE4EE] bg-[#F8FAFC] shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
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
                  className="px-3 sm:px-4 pt-2.5 sm:pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-4 border-t border-[#DCE4EE] bg-white shrink-0 space-y-2"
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
                      onFocus={() => {
                        window.setTimeout(() => {
                          if (isNearBottomRef.current && messageListRef.current) {
                            messageListRef.current.scrollTop = messageListRef.current.scrollHeight;
                          }
                        }, 180);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSubmit(e);
                        }
                      }}
                      placeholder="Write a message..."
                      className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg border border-[#CBD5E1] text-base sm:text-sm leading-snug focus:outline-none focus:border-[#0B5ED7] resize-none max-h-28"
                    />
                    <button
                      type="submit"
                      aria-label="Send message"
                      disabled={sending || !draft.trim()}
                      className="inline-flex items-center justify-center gap-1.5 w-11 h-11 sm:w-auto sm:h-auto sm:px-4 sm:py-2.5 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] disabled:opacity-50 cursor-pointer shrink-0"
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
