// Progress reports (src/lib/domain/reports.ts): lesson summaries, wording checks, workflow and periods.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assembleSummary, scanReportText, scanReport, templateWarnings, allowedMoves, defaultTerms, defaultSections,
  parseSections, latestVersions, slug,
} from '../src/lib/domain/reports.ts';

const lessons = new Map([
  ['pt', { name: 'Pink Tower', area: 'Sensorial' }],
  ['bs', { name: 'Brown Stair', area: 'Sensorial' }],
  ['sp', { name: 'Sandpaper Letters', area: 'Language' }],
  ['pw', { name: 'Pouring Water', area: 'Practical Life' }],
]);

test('summary uses each lesson’s latest status inside the period', () => {
  const s = assembleSummary([
    { lesson_id: 'pt', status: 'presented', recorded_on: '2027-01-05' },
    { lesson_id: 'pt', status: 'practicing', recorded_on: '2027-02-01' },
    { lesson_id: 'pt', status: 'mastered', recorded_on: '2027-03-01' },
    { lesson_id: 'bs', status: 'presented', recorded_on: '2027-03-02' },
    { lesson_id: 'sp', status: 'practicing', recorded_on: '2026-12-30' }, // before the period
    { lesson_id: 'pw', status: 'planned', recorded_on: '2027-02-02' },     // planned never shows
  ], lessons, '2027-01-01', '2027-06-30');
  assert.deepEqual(s.get('Sensorial'), { presented: ['Brown Stair'], practicing: [], mastered: ['Pink Tower'] });
  assert.equal(s.has('Language'), false);
  assert.equal(s.has('Practical Life'), false);
});

test('needs re-presentation reads as presented; same-day ties go to the later entry', () => {
  const s = assembleSummary([
    { lesson_id: 'sp', status: 'practicing', recorded_on: '2027-02-01', created_at: '2027-02-01T09:00:00Z' },
    { lesson_id: 'sp', status: 'represent', recorded_on: '2027-02-01', created_at: '2027-02-01T10:00:00Z' },
  ], lessons, '2027-01-01', '2027-06-30');
  assert.deepEqual(s.get('Language'), { presented: ['Sandpaper Letters'], practicing: [], mastered: [] });
});

test('wording check flags grades, comparisons and diagnoses', () => {
  for (const bad of [
    'She is ahead of her peers in math.', 'He scored 8/10 on the test.', 'Below average for his age.',
    'Meets expectations in Sensorial.', 'Possible speech delay.', 'A gifted reader.', 'She ranked first.',
    'Grade: B+', 'May have ADHD.', 'Better than other children at pouring.',
  ]) assert.ok(scanReportText(bad).length > 0, bad);
});

test('wording check leaves ordinary Montessori writing alone', () => {
  for (const ok of [
    'Mia chose the Pink Tower every morning and built it with great care.',
    'He has begun addition with the golden beads and the stamp game.',
    'She explored the colour spectrum with the Color Tablets.',
    'Theo enjoys working beside friends and offers help with sweeping.',
    'She is practicing the Brown Stair and noticed the smallest prism.',
    'He moved to the next lesson in the sequence.',
  ]) assert.deepEqual(scanReportText(ok), [], ok);
});

test('scanReport reports where wording was found', () => {
  const r = scanReport({ sections: [{ key: 'm', title: 'Mathematics', kind: 'area', narrative: 'Above average for her age.' }], family_note: 'Possible delay.' });
  assert.deepEqual(r.map((x) => x.where), ['Mathematics', 'Family note']);
});

test('template warnings catch rating scales', () => {
  const w = templateWarnings([{ key: 'a', title: 'Math rating (1-5)', kind: 'text' }, { key: 'b', title: 'Sensorial', kind: 'area' }]);
  assert.equal(w.length, 1);
  assert.match(w[0], /Math rating/);
});

test('workflow: guides send for review; only heads approve and publish', () => {
  assert.deepEqual(allowedMoves('draft', false), ['ready']);
  assert.deepEqual(allowedMoves('ready', false), ['draft']);
  assert.deepEqual(allowedMoves('approved', false), []);
  assert.deepEqual(allowedMoves('ready', true), ['draft', 'approved']);
  assert.deepEqual(allowedMoves('approved', true), ['draft', 'published']);
  assert.deepEqual(allowedMoves('published', true), []);
});

test('default terms follow the school year', () => {
  assert.deepEqual(defaultTerms('2027-03-10').map((t) => t.title), ['Fall 2026 progress report', 'Spring 2027 progress report']);
  assert.deepEqual(defaultTerms('2026-09-01')[0], { title: 'Fall 2026 progress report', start: '2026-08-01', end: '2026-12-31' });
});

test('default sections: one per area plus social-emotional', () => {
  const s = defaultSections(['Practical Life', 'Sensorial']);
  assert.deepEqual(s.map((x) => x.title), ['Practical Life', 'Sensorial', 'Social and emotional growth']);
  assert.equal(s[0].kind, 'area');
  assert.equal(defaultSections(['Grace and Courtesy']).length, 1);
});

test('parseSections drops junk and keeps keys unique', () => {
  const s = parseSections([{ title: 'Language', kind: 'area' }, { title: 'Language', kind: 'area' }, { title: '' }, 'x', null]);
  assert.equal(s.length, 2);
  assert.notEqual(s[0].key, s[1].key);
  assert.equal(s[0].area, 'Language');
  assert.deepEqual(parseSections('nope'), []);
  assert.equal(slug('Grace & Courtesy!'), 'grace-courtesy');
});

test('families see only the newest published version', () => {
  const v = latestVersions([{ id: 'a', previous_id: null }, { id: 'b', previous_id: 'a' }, { id: 'c', previous_id: null }]);
  assert.deepEqual(v.map((r) => r.id), ['b', 'c']);
});

test('mondayOf finds the week start', async () => {
  const { mondayOf } = await import('../src/lib/domain/time.ts');
  assert.equal(mondayOf('2027-03-10'), '2027-03-08'); // Wednesday
  assert.equal(mondayOf('2027-03-08'), '2027-03-08'); // Monday
  assert.equal(mondayOf('2027-03-14'), '2027-03-08'); // Sunday
  assert.equal(mondayOf('2027-01-01'), '2026-12-28'); // across a year
});
