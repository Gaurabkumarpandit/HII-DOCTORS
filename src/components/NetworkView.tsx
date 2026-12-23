import type { ConnectionRecord, Organization, PublicProfile } from '../types';
import { Avatar } from './Avatar';

interface NetworkViewProps {
  isSignedIn: boolean;
  isSuspended?: boolean;
  currentUid: string | null;
  allProfiles: PublicProfile[];
  connections: ConnectionRecord[];
  connectionsLoading?: boolean;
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
  const profileMap = new Map(allProfiles.map((p) => [p.uid, p]));

  const incoming = connections.filter(
    (c) => c.status === 'pending' && c.addresseeUid === currentUid
  );
  const outgoing = connections.filter(
    (c) => c.status === 'pending' && c.requesterUid === currentUid
  );
  const accepted = connections.filter((c) => c.status === 'accepted');

  return (
    <main className="max-w-[1100px] mx-auto px-4 sm:px-6 py-6 lg:py-8 space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F172A]">My Network</h1>
        <p className="text-sm text-[#64748B] mt-1">
          Manage mutual connections, pending requests, and suggested healthcare peers.
        </p>
      </div>

      {!isSignedIn && (
        <div className="bg-white border border-[#DCE4EE] rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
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
            className="px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] cursor-pointer whitespace-nowrap"
          >
            Sign In with Google
          </button>
        </div>
      )}

      {/* Incoming Requests */}
      {isSignedIn && (
        <section className="bg-white border border-[#DCE4EE] rounded-xl p-6">
          <h2 className="font-display text-base font-semibold text-[#0F172A] mb-4">
            Incoming Requests ({incoming.length})
          </h2>
          {incoming.length === 0 ? (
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
                      className="flex items-center gap-3 text-left cursor-pointer"
                    >
                      <Avatar src={person?.photoUrl} name={person?.name || 'Member'} size="md" />
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">{person?.name || 'Healthcare Member'}</p>
                        <p className="text-xs text-[#64748B]">{person?.headline || person?.specialty || 'Member'}</p>
                      </div>
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isSuspended}
                        onClick={() => onAcceptRequest(conn)}
                        className="px-4 py-1.5 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={isSuspended}
                        onClick={() => onRemoveConnection(conn.connectionId)}
                        className="px-4 py-1.5 rounded-lg border border-[#CBD5E1] text-[#475569] text-sm font-medium hover:bg-[#F4F7FB] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white border border-[#DCE4EE] rounded-xl p-6">
            <h2 className="font-display text-base font-semibold text-[#0F172A] mb-4">
              Connections ({accepted.length})
            </h2>
            {accepted.length === 0 ? (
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
                            {person?.name || otherUid}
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
                          className="px-3 py-1 rounded-md border border-[#0B5ED7] text-[#0B5ED7] text-xs font-medium hover:bg-[#EBF3FE] cursor-pointer"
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

          <section className="bg-white border border-[#DCE4EE] rounded-xl p-6">
            <h2 className="font-display text-base font-semibold text-[#0F172A] mb-4">
              Outgoing Pending ({outgoing.length})
            </h2>
            {outgoing.length === 0 ? (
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
                            {person?.name || conn.addresseeUid}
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
      <section>
        <h2 className="font-display text-lg font-semibold text-[#0F172A] mb-4">
          People You May Know
        </h2>
        {isSignedIn && connectionsLoading ? (
          <p className="text-sm text-[#64748B]">Loading network suggestions...</p>
        ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {suggestedProfiles.map((person) => (
            <div key={person.uid} className="bg-white border border-[#DCE4EE] rounded-xl p-5 flex flex-col">
              <button
                type="button"
                onClick={() => onOpenProfile(person.uid)}
                className="flex items-start gap-3 text-left mb-3 cursor-pointer"
              >
                <Avatar src={person.photoUrl} name={person.name} size="md" />
                <div className="min-w-0">
                  <p className="font-display text-sm font-semibold text-[#0F172A] truncate">
                    {person.name}
                  </p>
                  <p className="text-xs text-[#64748B] mt-0.5 line-clamp-2">
                    {person.headline || person.specialty || person.location || 'Healthcare Member'}
                  </p>
                </div>
              </button>
              <p className="text-xs text-[#64748B] mb-4 mt-auto">
                {person.accountType === 'doctor' ? 'Healthcare Professional' : 'General User'}
                {person.location ? ` · ${person.location.split(',')[0]}` : ''}
              </p>
              <button
                type="button"
                disabled={isSignedIn && isSuspended}
                onClick={() => (isSignedIn ? onSendRequest(person.uid) : onSignIn())}
                className="w-full py-2 rounded-lg border border-[#0B5ED7] text-[#0B5ED7] text-sm font-medium hover:bg-[#EBF3FE] transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                Connect
              </button>
            </div>
          ))}
        </div>
        )}
      </section>

      {/* Suggested Organizations */}
      <section>
        <h2 className="font-display text-lg font-semibold text-[#0F172A] mb-4">
          Suggested Organizations
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
                    <p className="font-display text-sm font-semibold text-[#0F172A] truncate">{org.name}</p>
                    <p className="text-xs text-[#64748B]">
                      {org.industry} · {org.location.split(',')[0]}
                    </p>
                  </div>
                </button>
                <p className="text-xs text-[#475569] line-clamp-2 mb-4 mt-auto">
                  {org.description}
                </p>
                <button
                  type="button"
                  disabled={isSignedIn && (isSuspended || (org.isActive === false && !following))}
                  onClick={() => (isSignedIn ? onToggleFollowOrg(org) : onSignIn())}
                  className={`w-full py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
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
      </section>
    </main>
  );
}
