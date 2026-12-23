import type { ConnectionRecord } from '../types';
import { getConnectionId } from './validation';

export type ConnectionRelationshipState =
  | 'self'
  | 'none'
  | 'pending_sent'
  | 'pending_received'
  | 'connected';

export interface ConnectionRelationship {
  state: ConnectionRelationshipState;
  connection: ConnectionRecord | null;
}

export function findConnectionBetween(
  connections: ConnectionRecord[],
  uidA: string | null | undefined,
  uidB: string | null | undefined
): ConnectionRecord | null {
  if (!uidA || !uidB || uidA === uidB) return null;
  const canonicalId = getConnectionId(uidA, uidB);

  for (const conn of connections) {
    if (conn.connectionId === canonicalId) return conn;
    const isDirectMatch =
      (conn.requesterUid === uidA && conn.addresseeUid === uidB) ||
      (conn.requesterUid === uidB && conn.addresseeUid === uidA);
    if (isDirectMatch) return conn;
    if (
      Array.isArray(conn.participantUids) &&
      conn.participantUids.includes(uidA) &&
      conn.participantUids.includes(uidB)
    ) {
      return conn;
    }
  }
  return null;
}

export function getConnectionRelationship(
  connections: ConnectionRecord[],
  currentUid: string | null | undefined,
  targetUid: string | null | undefined
): ConnectionRelationship {
  if (!currentUid || !targetUid) {
    return { state: 'none', connection: null };
  }
  if (currentUid === targetUid) {
    return { state: 'self', connection: null };
  }
  const connection = findConnectionBetween(connections, currentUid, targetUid);
  if (!connection) {
    return { state: 'none', connection: null };
  }
  if (connection.status === 'accepted') {
    return { state: 'connected', connection };
  }
  if (connection.requesterUid === currentUid) {
    return { state: 'pending_sent', connection };
  }
  if (connection.addresseeUid === currentUid) {
    return { state: 'pending_received', connection };
  }
  return { state: 'none', connection: null };
}

export function isAcceptedConnection(
  connections: ConnectionRecord[],
  currentUid: string | null | undefined,
  targetUid: string | null | undefined
): boolean {
  return getConnectionRelationship(connections, currentUid, targetUid).state === 'connected';
}
