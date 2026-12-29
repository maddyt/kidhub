import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseQuestions, healthOk, isKioskToken, isPin, isCheckinCode } from '../src/lib/ops/kiosk.ts';

test('kiosk input checks', () => {
  assert.ok(isKioskToken('a'.repeat(64)));
  assert.ok(!isKioskToken('A'.repeat(64)) && !isKioskToken('a'.repeat(63)));
  assert.ok(isPin('012345') && !isPin('12345') && !isPin('12345a'));
  assert.ok(isCheckinCode('0123456789abcdef01234567') && !isCheckinCode('xyz'));
});

test('health questions and answers', () => {
  assert.deepEqual(parseQuestions(' Fever?\n\n  Vomiting   in 24h? \n'), ['Fever?', 'Vomiting in 24h?']);
  assert.equal(parseQuestions(Array.from({ length: 9 }, (_, i) => `Q${i}`).join('\n')).length, 6);
  assert.equal(healthOk([], []), true);
  assert.equal(healthOk(['a', 'b'], ['no', 'no']), true);
  assert.equal(healthOk(['a', 'b'], ['no', 'yes']), false);
  assert.equal(healthOk(['a', 'b'], ['no']), null);
  assert.equal(healthOk(['a'], ['maybe']), null);
});
