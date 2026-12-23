import assert from 'node:assert/strict';
import test from 'node:test';
import { areRoutesEqual, buildRouteSearch, parseRouteFromSearch } from './navigation';

test('parseRouteFromSearch defaults to feed on empty or unknown view', () => {
  assert.deepEqual(parseRouteFromSearch(''), { view: 'feed' });
  assert.deepEqual(parseRouteFromSearch('?view=unknown'), { view: 'feed' });
});

test('parseRouteFromSearch handles all primary and contextual routes', () => {
  assert.deepEqual(parseRouteFromSearch('?view=network'), { view: 'network' });
  assert.deepEqual(parseRouteFromSearch('?view=jobs'), { view: 'jobs' });
  assert.deepEqual(parseRouteFromSearch('?view=blogs'), { view: 'blogs', blogSlug: null });
  assert.deepEqual(parseRouteFromSearch('?blog=cardiology-guide'), {
    view: 'blogs',
    blogSlug: 'cardiology-guide',
  });
  assert.deepEqual(parseRouteFromSearch('?view=profile&uid=doc_123'), {
    view: 'profile',
    profileUid: 'doc_123',
  });
  assert.deepEqual(parseRouteFromSearch('?view=org-detail&org=org_1'), {
    view: 'org-detail',
    orgId: 'org_1',
  });
  assert.deepEqual(parseRouteFromSearch('?view=org-detail'), { view: 'organizations' });
  assert.deepEqual(parseRouteFromSearch('?view=messages&to=doc_2'), {
    view: 'messages',
    recipientUid: 'doc_2',
  });
  assert.deepEqual(parseRouteFromSearch('?view=search&q=cardiology'), {
    view: 'search',
    searchQuery: 'cardiology',
  });
});

test('buildRouteSearch round-trips cleanly and prevents duplicate history', () => {
  assert.equal(buildRouteSearch({ view: 'feed' }), '');
  assert.equal(buildRouteSearch({ view: 'blogs', blogSlug: 'my-post' }), '?blog=my-post');
  assert.equal(buildRouteSearch({ view: 'profile', profileUid: 'u1' }), '?view=profile&uid=u1');
  assert.equal(buildRouteSearch({ view: 'messages', recipientUid: 'u2' }), '?view=messages&to=u2');
  assert.equal(buildRouteSearch({ view: 'search', searchQuery: '  neuro ' }), '?view=search&q=neuro');
  assert.equal(areRoutesEqual({ view: 'search', searchQuery: 'neuro' }, { view: 'search', searchQuery: ' neuro ' }), true);
  assert.equal(areRoutesEqual({ view: 'feed' }, { view: 'network' }), false);
});
