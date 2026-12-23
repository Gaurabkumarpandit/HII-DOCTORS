import { useMemo } from 'react';
import type { ConnectionRecord, Organization, PublicProfile } from '../types';
import { Avatar } from './Avatar';

interface NetworkViewProps {
  isSignedIn: boolean;
  isSuspended?: boolean;
  currentUid: string | null;
  allProfiles: PublicProfile[];
  connections: ConnectionRecord[];
  connectionsLoading?: boolean;
  connectionsError?: string | null;
  onRetryConnections?: () => void;
  profilesLoading?: boolean;
  profilesError?: string | null;
  onRetryProfiles?: () => void;
  hasMoreProfiles?: boolean;
  loadingMoreProfiles?: boolean;
  onLoadMoreProfiles?: () => void;
  orgsLoading?: boolean;
  orgsError?: string | null;
  onRetryOrgs?: () => void;
  hasMoreOrgs?: boolean;
  loadingMoreOrgs?: boolean;
  onLoadMoreOrgs?: () => void;
  suggestedProfiles: PublicProfile[];
  organizations: Organization[];
  followedOrgIds: Set<string>;
  onSignIn: () => void;
  onOpenProfile: (uid: string) => void;
  onOpenOrg: (orgId: string) => void;
  onSendRequest: (targetUid: string) => void;
  onAcceptRequest: (conn: ConnectionRecord) => void;
  onRemoveConnection: (connectionId: string) => void;
  onToggleFollowOrg: (org: Organization) => void;
  onMessage: (targetUid: string) => void;
}

export function NetworkView({
  isSignedIn,
  isSuspended = false,
  currentUid,
  allProfiles,
  connections,
  connectionsLoading = false,
  connectionsError = null,
  onRetryConnections,
  profilesLoading = false,
  profilesError = null,
  onRetryProfiles,
  hasMoreProfiles = false,
  loadingMoreProfiles = false,
  onLoadMoreProfiles,
  orgsLoading = false,
  orgsError = null,
  onRetryOrgs,
  hasMoreOrgs = false,
  loadingMoreOrgs = false,
  onLoadMoreOrgs,
  suggestedProfiles,
  organizations,
  followedOrgIds,
  onSignIn,
  onOpenProfile,
  onOpenOrg,
  onSendRequest,
  onAcceptRequest,
  onRemoveConnection,
  onToggleFollowOrg,
  onMessage,
}: NetworkViewProps) {
  const profileMap = useMemo(() => new Map(allProfiles.map((p) => [p.uid, p])), [allProfiles]);

  const { incoming, outgoing, accepted } = useMemo(() => {
    const nextIncoming: ConnectionRecord[] = [];
    const nextOutgoing: ConnectionRecord[] = [];
    const nextAccepted: ConnectionRecord[] = [];
    for (const c of connections) {
      if (c.status === 'accepted') nextAccepted.push(c);
      else if (c.status === 'pending' && c.addresseeUid === currentUid) nextIncoming.push(c);
      else if (c.status === 'pending' && c.requesterUid === currentUid) nextOutgoing.push(c);
    }
    return { incoming: nextIncoming, outgoing: nextOutgoing, accepted: nextAccepted };
  }, [connections, currentUid]);

  return (
    <main className="max-w-[1100px] mx-auto px-4 sm:px-6 py-5 sm:py-6 lg:py-8 space-y-6 sm:space-y-8">
      <div>
        <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A]">My Network</h1>
        <p className="text-sm text-[#64748B] mt-1">
          Manage mutual connections, pending requests, and suggested healthcare peers.
        </p>
      </div>

      {!isSignedIn && (
        <div className="bg-white border border-[#DCE4EE] rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Sign in to connect with healthcare peers
            </h2>
            <p className="text-sm text-[#64748B] mt-0.5">
              Connection requests and followed organizations sync securely with your account.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="px-4 py-2.5 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] cursor-pointer whitespace-nowrap"
          >
            Sign In with Google
          </button>
        </div>
      )}

      {isSignedIn && connectionsError && (
        <div
          role="alert"
          className="bg-[#FEF2F2] border border-[#FCA5A5] text-[#991B1B] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
        >
          <span>{connectionsError}</span>
          {onRetryConnections && (
            <button
              type="button"
              onClick={onRetryConnections}
              className="px-3.5 py-1.5 rounded-lg bg-white border border-[#FCA5A5] text-[#991B1B] text-xs font-semibold hover:bg-[#FEE2E2] cursor-pointer self-start sm:self-auto"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Incoming Requests */}
      {isSignedIn && (
        <section className="bg-white border border-[#DCE4EE] rounded-xl p-4 sm:p-6">
          <h2 className="font-display text-base font-semibold text-[#0F172A] mb-4">
            Incoming Requests ({incoming.length})
          </h2>
          {connectionsLoading ? (
            <div className="space-y-3 animate-pulse" aria-busy="true">
              <div className="h-12 rounded-lg bg-[#EEF3F8]" />
            </div>
          ) : incoming.length === 0 ? (
            <p className="text-sm text-[#64748B]">No incoming connection requests right now.</p>
          ) : (
            <div className="divide-y divide-[#EEF3F8]">
              {incoming.map((conn) => {
                const person = profileMap.get(conn.requesterUid);
                return (
                  <div key={conn.connectionId} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(conn.requesterUid)}
                      className="flex items-center gap-3 text-left min-w-0 cursor-pointer"
                    >
                      <Avatar src={person?.photoUrl} name={person?.name || 'Member'} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0F172A] truncate">{person?.name || 'Healthcare Member'}</p>
                        <p className="text-xs text-[#64748B] truncate">{person?.headline || person?.specialty || 'Member'}</p>
                      </div>
                    </button>
                    <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        disabled={isSuspended}
                        onClick={() => onAcceptRequest(conn)}
                        className="min-h-[42px] px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={isSuspended}
                        onClick={() => onRemoveConnection(conn.connectionId)}
                        className="min-h-[42px] px-4 py-2 rounded-lg border border-[#CBD5E1] text-[#475569] text-sm font-medium hover:bg-[#F4F7FB] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Accepted Connections & Outgoing */}
      {isSignedIn && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
          <section className="bg-white border border-[#DCE4EE] rounded-xl p-4 sm:p-6">
            <h2 className="font-display text-base font-semibold text-[#0F172A] mb-4">
              Connections ({accepted.length})
            </h2>
            {connectionsLoading ? (
              <div className="space-y-3 animate-pulse" aria-busy="true">
                <div className="h-10 rounded-lg bg-[#EEF3F8]" />
                <div className="h-10 rounded-lg bg-[#EEF3F8]" />
              </div>
            ) : accepted.length === 0 ? (
              <p className="text-sm text-[#64748B]">
                No connections yet. Send a request to someone you know below.
              </p>
            ) : (
              <div className="space-y-3">
                {accepted.map((conn) => {
                  const otherUid = conn.requesterUid === currentUid ? conn.addresseeUid : conn.requesterUid;
                  const person = profileMap.get(otherUid);
                  return (
                    <div key={conn.connectionId} className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenProfile(otherUid)}
                        className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                      >
                        <Avatar src={person?.photoUrl} name={person?.name || 'Member'} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0F172A] truncate">
                            {person?.name || 'Healthcare Member'}
                          </p>
                          <p className="text-xs text-[#64748B] truncate">
                            {person?.specialty || person?.location || 'Member'}
                          </p>
                        </div>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onMessage(otherUid)}
                          className="px-3 py-1.5 rounded-md border border-[#0B5ED7] text-[#0B5ED7] text-xs font-medium hover:bg-[#EBF3FE] cursor-pointer"
                        >
                          Message
                        </button>
                        <button
                          type="button"
                          disabled={isSuspended}
                          onClick={() => onRemoveConnection(conn.connectionId)}
                          className="text-xs font-medium text-[#64748B] hover:text-[#B91C1C] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="bg-white border border-[#DCE4EE] rounded-xl p-4 sm:p-6">
            <h2 className="font-display text-base font-semibold text-[#0F172A] mb-4">
              Outgoing Pending ({outgoing.length})
            </h2>
            {connectionsLoading ? (
              <div className="space-y-3 animate-pulse" aria-busy="true">
                <div className="h-10 rounded-lg bg-[#EEF3F8]" />
              </div>
            ) : outgoing.length === 0 ? (
              <p className="text-sm text-[#64748B]">No pending sent requests.</p>
            ) : (
              <div className="space-y-3">
                {outgoing.map((conn) => {
                  const person = profileMap.get(conn.addresseeUid);
                  return (
                    <div key={conn.connectionId} className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenProfile(conn.addresseeUid)}
                        className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                      >
                        <Avatar src={person?.photoUrl} name={person?.name || 'Member'} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0F172A] truncate">
                            {person?.name || 'Healthcare Member'}
                          </p>
                          <p className="text-xs text-[#64748B] truncate">Pending approval</p>
                        </div>
                      </button>
                      <button
                        type="button"
                        disabled={isSuspended}
                        onClick={() => onRemoveConnection(conn.connectionId)}
                        className="text-xs font-medium text-[#64748B] hover:text-[#B91C1C] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* People You May Know */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            People You May Know
          </h2>
          {profilesError && onRetryProfiles && (
            <button
              type="button"
              onClick={onRetryProfiles}
              className="text-xs font-semibold text-[#0B5ED7] hover:underline cursor-pointer"
            >
              Retry
            </button>
          )}
        </div>
        {profilesError && (
          <div role="alert" className="bg-[#FEF3C7] border border-[#F59E0B]/40 text-[#92400E] rounded-lg px-4 py-2.5 text-xs">
            {profilesError}
          </div>
        )}
        {(profilesLoading && suggestedProfiles.length === 0) || (isSignedIn && connectionsLoading) ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse" aria-busy="true">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white border border-[#DCE4EE] rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-[#E2EBF6] shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-4 w-28 rounded bg-[#E2EBF6]" />
                    <div className="h-3 w-40 max-w-full rounded bg-[#EEF3F8]" />
                  </div>
                </div>
                <div className="h-9 rounded-lg bg-[#EEF3F8]" />
              </div>
            ))}
          </div>
        ) : suggestedProfiles.length === 0 ? (
          <div className="bg-white border border-[#DCE4EE] rounded-xl p-8 text-center text-sm text-[#64748B]">
            No new peer suggestions right now.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
              {suggestedProfiles.map((person) => (
                <div key={person.uid} className="bg-white border border-[#DCE4EE] rounded-xl p-4 flex flex-col">
                  <button
                    type="button"
                    onClick={() => onOpenProfile(person.uid)}
                    className="flex items-start gap-3 text-left mb-2.5 min-w-0 cursor-pointer"
                  >
                    <Avatar src={person.photoUrl} name={person.name} size="md" />
                    <div className="min-w-0">
                      <p className="font-display text-sm font-semibold text-[#0F172A] truncate">
                        {person.name}
                      </p>
                      <p className="text-xs text-[#64748B] mt-0.5 line-clamp-2 break-words">
                        {person.headline || person.specialty || person.location || 'Healthcare Member'}
                      </p>
                    </div>
                  </button>
                  <p className="text-xs text-[#64748B] mb-3 mt-auto">
                    {person.accountType === 'doctor' ? 'Healthcare Professional' : 'General User'}
                    {person.location ? ` · ${person.location.split(',')[0]}` : ''}
                    {' · Self-declared'}
                  </p>
                  <button
                    type="button"
                    disabled={isSignedIn && isSuspended}
                    onClick={() => (isSignedIn ? onSendRequest(person.uid) : onSignIn())}
                    className="w-full min-h-[42px] py-2 rounded-lg border border-[#0B5ED7] text-[#0B5ED7] text-sm font-medium hover:bg-[#EBF3FE] transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Connect
                  </button>
                </div>
              ))}
            </div>
            {hasMoreProfiles && onLoadMoreProfiles && (
              <div className="text-center pt-1">
                <button
                  type="button"
                  disabled={loadingMoreProfiles}
                  onClick={onLoadMoreProfiles}
                  className="px-5 py-2.5 rounded-lg border border-[#CBD5E1] bg-white text-sm font-medium text-[#334155] hover:bg-[#F4F7FB] disabled:opacity-60 cursor-pointer"
                >
                  {loadingMoreProfiles ? 'Loading people...' : 'Load more people'}
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* Suggested Organizations */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            Suggested Organizations
          </h2>
          {orgsError && onRetryOrgs && (
            <button
              type="button"
              onClick={onRetryOrgs}
              className="text-xs font-semibold text-[#0B5ED7] hover:underline cursor-pointer"
            >
              Retry
            </button>
          )}
        </div>
        {orgsError && (
          <div role="alert" className="bg-[#FEF3C7] border border-[#F59E0B]/40 text-[#92400E] rounded-lg px-4 py-2.5 text-xs">
            {orgsError}
          </div>
        )}
        {orgsLoading && organizations.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse" aria-busy="true">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white border border-[#DCE4EE] rounded-xl p-5 space-y-3">
                <div className="h-11 rounded-lg bg-[#E2EBF6]" />
                <div className="h-9 rounded-lg bg-[#EEF3F8]" />
              </div>
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
              {organizations.map((org) => {
                const following = followedOrgIds.has(org.orgId);
                return (
                  <div key={org.orgId} className="bg-white border border-[#DCE4EE] rounded-xl p-4 flex flex-col">
                    <button
                      type="button"
                      onClick={() => onOpenOrg(org.orgId)}
                      className="flex items-start gap-3 text-left mb-2.5 min-w-0 cursor-pointer"
                    >
                      <Avatar src={org.logoUrl} name={org.name} size="md" variant="org" />
                      <div className="min-w-0">
                        <p className="font-display text-sm font-semibold text-[#0F172A] truncate">{org.name}</p>
                        <p className="text-xs text-[#64748B] truncate">
                          {org.industry} · {org.location.split(',')[0]}
                        </p>
                      </div>
                    </button>
                    <p className="text-xs text-[#475569] line-clamp-2 mb-3 mt-auto break-words">
                      {org.description}
                    </p>
                    <button
                      type="button"
                      disabled={isSignedIn && (isSuspended || (org.isActive === false && !following))}
                      onClick={() => (isSignedIn ? onToggleFollowOrg(org) : onSignIn())}
                      className={`w-full min-h-[42px] py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                        following
                          ? 'bg-[#EBF3FE] text-[#0B5ED7]'
                          : 'border border-[#CBD5E1] text-[#334155] hover:bg-[#F4F7FB]'
                      }`}
                    >
                      {following ? 'Following' : 'Follow'}
                    </button>
                  </div>
                );
              })}
            </div>
            {hasMoreOrgs && onLoadMoreOrgs && (
              <div className="text-center pt-1">
                <button
                  type="button"
                  disabled={loadingMoreOrgs}
                  onClick={onLoadMoreOrgs}
                  className="px-5 py-2.5 rounded-lg border border-[#CBD5E1] bg-white text-sm font-medium text-[#334155] hover:bg-[#F4F7FB] disabled:opacity-60 cursor-pointer"
                >
                  {loadingMoreOrgs ? 'Loading organizations...' : 'Load more organizations'}
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}
