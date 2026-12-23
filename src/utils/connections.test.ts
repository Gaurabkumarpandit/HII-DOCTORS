import assert from 'node:assert/strict';
import test from 'node:test';
import type { ConnectionRecord } from '../types';
import {
  findConnectionBetween,
  getConnectionRelationship,
  isAcceptedConnection,
} from './connections';

const sampleConnections: ConnectionRecord[] = [
  {
    connectionId: 'alice_bob',
    requesterUid: 'alice',
    addresseeUid: 'bob',
    participantUids: ['alice', 'bob'],
    status: 'accepted',
  },
  {
    connectionId: 'alice_charlie',
    requesterUid: 'alice',
    addresseeUid: 'charlie',
    participantUids: ['alice', 'charlie'],
    status: 'pending',
  },
  {
    connectionId: 'legacy_reversed_id',
    requesterUid: 'dana',
    addresseeUid: 'alice',
    participantUids: ['dana', 'alice'],
    status: 'pending',
  },
];

test('findConnectionBetween resolves both directions and legacy non-canonical IDs', () => {
  assert.equal(findConnectionBetween(sampleConnections, 'alice', 'bob')?.connectionId, 'alice_bob');
  assert.equal(findConnectionBetween(sampleConnections, 'bob', 'alice')?.connectionId, 'alice_bob');
  assert.equal(findConnectionBetween(sampleConnections, 'alice', 'dana')?.connectionId, 'legacy_reversed_id');
  assert.equal(findConnectionBetween(sampleConnections, 'alice', 'eve'), null);
  assert.equal(findConnectionBetween(sampleConnections, 'alice', 'alice'), null);
});

test('getConnectionRelationship returns self, connected, pending_sent, pending_received, and none', () => {
  assert.equal(getConnectionRelationship(sampleConnections, 'alice', 'alice').state, 'self');
  assert.equal(getConnectionRelationship(sampleConnections, 'alice', 'bob').state, 'connected');
  assert.equal(getConnectionRelationship(sampleConnections, 'bob', 'alice').state, 'connected');
  assert.equal(getConnectionRelationship(sampleConnections, 'alice', 'charlie').state, 'pending_sent');
  assert.equal(getConnectionRelationship(sampleConnections, 'charlie', 'alice').state, 'pending_received');
  assert.equal(getConnectionRelationship(sampleConnections, 'alice', 'dana').state, 'pending_received');
  assert.equal(getConnectionRelationship(sampleConnections, 'alice', 'eve').state, 'none');
});

test('isAcceptedConnection allows messaging only when status is accepted', () => {
  assert.equal(isAcceptedConnection(sampleConnections, 'alice', 'bob'), true);
  assert.equal(isAcceptedConnection(sampleConnections, 'bob', 'alice'), true);
  assert.equal(isAcceptedConnection(sampleConnections, 'alice', 'charlie'), false);
  assert.equal(isAcceptedConnection(sampleConnections, 'alice', 'dana'), false);
  assert.equal(isAcceptedConnection(sampleConnections, 'alice', 'eve'), false);
  assert.equal(isAcceptedConnection(sampleConnections, null, 'bob'), false);
});
