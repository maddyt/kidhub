import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFields, collectAnswers, requestState, healthState, healthSummary, STARTER_FORMS, parseFields, formFingerprint } from '../src/lib/domain/forms.ts';

test('buildFields: drops blank rows, makes unique keys, checks choices', () => {
  const r = buildFields([
    { label: 'Name?', type: 'text', options: '', required: true },
    { label: '', type: 'text', options: '', required: false },
    { label: 'Name?', type: 'long', options: '', required: false },
    { label: 'Size', type: 'choice', options: 'S, M, , L, M', required: false },
    { label: 'Bad type', type: 'script', options: '', required: false },
  ]);
  assert.equal(r.error, undefined);
  assert.deepEqual(r.fields.map((f) => f.key), ['name', 'name_2', 'size', 'bad_type']);
  assert.deepEqual(r.fields[2].options, ['S', 'M', 'L']);
  assert.equal(r.fields[3].type, 'text');
  assert.match(buildFields([{ label: 'Pick', type: 'choice', options: 'only', required: false }]).error!, /two choices/);
  assert.match(buildFields([]).error!, /at least one/);
});

test('collectAnswers: required, yes/no, choices and checkboxes', () => {
  const fields = parseFields([
    { key: 'ok', label: 'OK?', type: 'yes_no', required: true },
    { key: 'size', label: 'Size', type: 'choice', options: ['S', 'M'], required: false },
    { key: 'agree', label: 'Agree', type: 'checkbox', required: true },
    { key: 'd', label: 'Day', type: 'date', required: false },
  ]);
  const get = (m: Record<string, string>) => (k: string) => m[k] ?? null;
  assert.match(collectAnswers(fields, get({ ok: 'maybe', agree: 'on' })).error!, /Please answer: OK\?/);
  assert.match(collectAnswers(fields, get({ ok: 'yes' })).error!, /Agree/);
  assert.match(collectAnswers(fields, get({ ok: 'yes', agree: 'on', d: '5/1/2026' })).error!, /Check the date/);
  const ok = collectAnswers(fields, get({ ok: 'no', size: 'XL', agree: 'on' }));
  assert.deepEqual(ok, { answers: { ok: 'no', agree: 'yes' } });
});

test('requestState and healthState follow dates', () => {
  const today = '2026-12-29';
  assert.equal(requestState({ due_on: null, signed_at: '2026-12-01' }, today), 'signed');
  assert.equal(requestState({ due_on: '2026-12-28' }, today), 'overdue');
  assert.equal(requestState({ due_on: '2027-01-03' }, today), 'due');
  assert.equal(requestState({ due_on: '2027-03-01' }, today), 'open');
  assert.equal(healthState([], 'physical', today).state, 'missing');
  assert.equal(healthState([{ kind: 'physical', expires_on: '2026-12-01' }], 'physical', today).state, 'expired');
  assert.equal(healthState([{ kind: 'physical', expires_on: '2026-12-01' }, { kind: 'physical', expires_on: '2027-01-10' }], 'physical', today).state, 'expiring');
  assert.equal(healthState([{ kind: 'physical', expires_on: '2026-01-01' }, { kind: 'physical', expires_on: null }], 'physical', today).state, 'ok');
});

test('healthSummary counts per school and kind', () => {
  const kids = [{ id: 'a', school_id: 's' }, { id: 'b', school_id: 's' }, { id: 'c', school_id: 't' }];
  const recs = [{ child_id: 'a', kind: 'immunization', expires_on: null }, { child_id: 'b', kind: 'immunization', expires_on: '2026-01-01' }];
  const out = healthSummary(kids, recs, new Map([['s', ['immunization', 'physical']], ['t', []]]), '2026-12-29');
  assert.deepEqual(out, [
    { school_id: 's', kind: 'immunization', missing: 0, expired: 1, expiring: 0 },
    { school_id: 's', kind: 'physical', missing: 2, expired: 0, expiring: 0 },
  ]);
});

test('starter forms are valid and the photo-consent form has the consent key', async () => {
  for (const f of STARTER_FORMS) {
    assert.ok(f.fields.length > 0);
    assert.equal(new Set(f.fields.map((x) => x.key)).size, f.fields.length);
  }
  assert.ok(STARTER_FORMS.find((f) => f.kind === 'photo_consent')!.fields.some((f) => f.key === 'consent' && f.type === 'yes_no'));
  const a = await formFingerprint({ id: '1', form_title: 'T', fields: [], answers: { a: 'b' }, signature_name: 'X', signed_at: 'now' });
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.notEqual(a, await formFingerprint({ id: '1', form_title: 'T', fields: [], answers: { a: 'c' }, signature_name: 'X', signed_at: 'now' }));
});
