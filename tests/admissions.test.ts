import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankBetween, waitlistOrder, isStage } from '../src/lib/ops/admissions.ts';

test('waitlist ranks and order', () => {
  assert.equal(rankBetween(null, null), 1000);
  assert.equal(rankBetween(null, 1000), 0);
  assert.equal(rankBetween(1000, null), 2000);
  assert.equal(rankBetween(1000, 2000), 1500);
  const rows = [
    { id: 'c', waitlist_rank: null, created_at: '2026-01-01' },
    { id: 'b', waitlist_rank: 2000, created_at: '2026-03-01' },
    { id: 'a', waitlist_rank: 1000, created_at: '2026-04-01' },
    { id: 'd', waitlist_rank: null, created_at: '2025-12-01' },
  ];
  assert.deepEqual(waitlistOrder(rows).map((r) => r.id), ['a', 'b', 'd', 'c']);
  assert.ok(isStage('waitlist') && !isStage('nope'));
});
