// Montessori record keeping (src/lib/domain/montessori.ts) and the lesson-coverage reminder in alerts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveSettings, activeStatuses, currentStatuses, statusKey, statusMarks, schoolDaysBetween, coverageGaps, parseTags, DEFAULT_LABELS,
} from '../src/lib/domain/montessori.ts';
import { starterFor, starterLevels } from '../src/lib/montessori/starter.ts';
import { buildAlerts, type Snapshot } from '../src/lib/domain/alerts.ts';

test('settings: defaults, custom labels and bad input', () => {
  const d = resolveSettings('general', null);
  assert.equal(d.enabled, false);
  assert.equal(d.staffTitle, 'Guide');
  assert.deepEqual(d.labels, DEFAULT_LABELS);
  assert.equal(d.coverageDays, 10);
  const c = resolveSettings('montessori', { staff_title: ' Directress ', labels: { practicing: 'Working', mastered: '  ', bogus: 'x' }, use_planned: true, use_represent: false, coverage_days: 999 });
  assert.equal(c.enabled, true);
  assert.equal(c.staffTitle, 'Directress');
  assert.equal(c.labels.practicing, 'Working');
  assert.equal(c.labels.mastered, 'Mastered', 'blank label falls back');
  assert.equal(c.coverageDays, 10, 'out-of-range threshold falls back');
  assert.deepEqual(activeStatuses(c), ['planned', 'presented', 'practicing', 'mastered']);
  assert.deepEqual(activeStatuses(d), ['presented', 'practicing', 'mastered', 'represent']);
});

test('matrix marks are unique even when labels start alike', () => {
  const m = statusMarks(resolveSettings('montessori', {}));
  assert.equal(m.presented, 'P');
  assert.equal(m.practicing, 'Pr');
  assert.equal(m.mastered, 'M');
  assert.equal(m.represent, 'N');
  assert.equal(new Set(Object.values(m)).size, 5);
  const w = statusMarks(resolveSettings('montessori', { labels: { practicing: 'Working', represent: 'Re-present' } }));
  assert.deepEqual([w.presented, w.practicing, w.represent], ['P', 'W', 'R']);
});

test('current status is the latest record by date, then by entry time', () => {
  const recs = [
    { child_id: 'a', lesson_id: 'x', status: 'presented' as const, recorded_on: '2026-12-01', created_at: '2026-12-01T10:00:00Z' },
    { child_id: 'a', lesson_id: 'x', status: 'mastered' as const, recorded_on: '2026-12-10', created_at: '2026-12-10T10:00:00Z' },
    // Back-dated correction entered later but for an earlier day: doesn't win.
    { child_id: 'a', lesson_id: 'x', status: 'practicing' as const, recorded_on: '2026-12-05', created_at: '2026-12-20T10:00:00Z' },
    { child_id: 'a', lesson_id: 'y', status: 'presented' as const, recorded_on: '2026-12-03', created_at: '2026-12-03T09:00:00Z' },
    { child_id: 'a', lesson_id: 'y', status: 'practicing' as const, recorded_on: '2026-12-03', created_at: '2026-12-03T15:00:00Z' },
  ];
  const cur = currentStatuses(recs);
  assert.equal(cur.get(statusKey('a', 'x'))!.status, 'mastered');
  assert.equal(cur.get(statusKey('a', 'y'))!.status, 'practicing');
  assert.equal(cur.size, 2);
});

test('school days skip weekends', () => {
  assert.equal(schoolDaysBetween('2026-12-04', '2026-12-07'), 1); // Fri → Mon
  assert.equal(schoolDaysBetween('2026-12-07', '2026-12-21'), 10);
  assert.equal(schoolDaysBetween('2026-12-21', '2026-12-07'), 0);
});

test('coverage gaps: only schools in use, children past the threshold or with nothing recorded', () => {
  const gaps = coverageGaps({
    children: [{ id: 'a', school_id: 's' }, { id: 'b', school_id: 's' }, { id: 'c', school_id: 's' }, { id: 'd', school_id: 'idle' }],
    lastPresented: new Map([['a', '2026-12-18'], ['b', '2026-12-01']]),
    schools: new Map([['s', { today: '2026-12-21', coverageDays: 10, inUse: true }], ['idle', { today: '2026-12-21', coverageDays: 10, inUse: false }]]),
  });
  assert.deepEqual(gaps.map((g) => [g.child_id, g.schoolDays]), [['b', 14], ['c', null]]);
});

test('tags are trimmed, lower-cased and de-duplicated', () => {
  assert.deepEqual(parseTags(' Concentration, independence ,concentration,, '), ['concentration', 'independence']);
});

test('starter curriculum: Nido, Toddler and Primary, unique names, every lesson described for families', () => {
  assert.deepEqual(starterLevels().sort(), ['nido', 'primary', 'toddler']);
  for (const level of starterLevels()) {
    const areas = starterFor(level);
    assert.ok(areas.length >= (level === 'nido' ? 4 : 5));
    assert.equal(new Set(areas.map((a) => a.name)).size, areas.length);
    for (const a of areas) {
      assert.equal(new Set(a.lessons.map((l) => l.name)).size, a.lessons.length, `${a.name} has duplicate lessons`);
      for (const l of a.lessons) assert.ok(l.family.length > 10 && l.family.length < 160, `${l.name} needs a short family description`);
    }
  }
  assert.deepEqual(starterFor('upper_elementary'), []);
});

function snap(lessons: Snapshot['lessons']): Snapshot {
  return {
    now: new Date('2026-12-21T18:00:00Z'),
    schools: [{ id: 's', name: 'Bright Star', timezone: 'America/Los_Angeles', closes_at: '18:00' }],
    classrooms: [], openAttendance: [], activitiesToday: [], openShifts: [], openInvoices: [], certifications: [], pendingPhotos: [], pendingVideoApprovals: [],
    children: [
      { id: 'a', school_id: 's', classroom_id: 'primary', first_name: 'Ava', last_name: 'Adams' },
      { id: 'b', school_id: 's', classroom_id: 'primary', first_name: 'Ben', last_name: 'Brown' },
      { id: 'i', school_id: 's', classroom_id: 'infants', first_name: 'Ivy', last_name: 'Ito' },
    ],
    lessons,
  };
}

test('lesson-coverage reminder: one per school, skips classrooms not using lesson records', () => {
  const alerts = buildAlerts(snap({
    schools: [{ id: 's', coverageDays: 10, inUse: true }],
    lastPresented: [{ child_id: 'a', day: '2026-12-18' }, { child_id: 'b', day: '2026-11-30' }],
    recentlyRecorded: ['a'],
  }));
  const l = alerts.filter((a) => a.category === 'learning');
  assert.equal(l.length, 1);
  assert.equal(l[0].title, 'Ben B. hasn’t had a new lesson in a while');
  assert.match(l[0].detail, /Ben B\. \(15 days\)/);
  assert.doesNotMatch(l[0].detail, /Ivy/, 'infant room has no lesson records, so no reminder');
  assert.equal(l[0].severity, 'info');
  assert.equal(buildAlerts(snap(undefined)).filter((a) => a.category === 'learning').length, 0);
});

test('ageRangeLabel and yearsToMonths', async () => {
  const { ageRangeLabel, yearsToMonths } = await import('../src/lib/domain/montessori.ts');
  assert.equal(ageRangeLabel(30, 48), '2½–4 yrs');
  assert.equal(ageRangeLabel(36, null), '3+ yrs');
  assert.equal(ageRangeLabel(null, 6), 'up to ½ yrs');
  assert.equal(ageRangeLabel(null, null), null);
  assert.equal(yearsToMonths('2.5'), 30);
  assert.equal(yearsToMonths(''), null);
  assert.equal(yearsToMonths('40'), null);
});

test('areaActivity counts presentations (not practice) per area since a date', async () => {
  const { areaActivity } = await import('../src/lib/domain/montessori.ts');
  const lessonArea = new Map([['l1', 'A'], ['l2', 'B']]);
  const recs = [
    { child_id: 'k1', lesson_id: 'l1', status: 'presented' as const, recorded_on: '2026-12-01' },
    { child_id: 'k2', lesson_id: 'l1', status: 'represent' as const, recorded_on: '2026-12-02' },
    { child_id: 'k1', lesson_id: 'l1', status: 'practicing' as const, recorded_on: '2026-12-03' },
    { child_id: 'k1', lesson_id: 'l2', status: 'presented' as const, recorded_on: '2026-10-01' },
  ];
  const out = areaActivity(recs, lessonArea, ['A', 'B', 'C'], '2026-11-15');
  assert.deepEqual(out, [{ area_id: 'A', presentations: 2, children: 2 }, { area_id: 'B', presentations: 0, children: 0 }, { area_id: 'C', presentations: 0, children: 0 }]);
});

test('readyForNext: prerequisites all mastered, lesson not started', async () => {
  const { readyForNext } = await import('../src/lib/domain/montessori.ts');
  const lessons = [
    { id: 'a', prerequisites: [] }, { id: 'b', prerequisites: ['a'] }, { id: 'c', prerequisites: ['a', 'x'] },
    { id: 'd', prerequisites: ['a'] }, { id: 'e', prerequisites: ['a'], archived: true },
  ];
  const st: Record<string, any> = { a: 'mastered', x: 'practicing', d: 'presented' };
  assert.deepEqual(readyForNext(lessons, (id) => st[id]), ['b']);
});

test('starter details refer only to real starter lessons', async () => {
  const { STARTER_DETAILS, starterFor } = await import('../src/lib/montessori/starter.ts');
  for (const [level, details] of Object.entries(STARTER_DETAILS)) {
    const names = new Set(starterFor(level as any).flatMap((a) => a.lessons.map((l) => l.name)));
    for (const [name, d] of Object.entries(details!)) {
      assert.ok(names.has(name), `${level}: ${name}`);
      for (const p of d.after ?? []) assert.ok(names.has(p), `${level}: ${name} after ${p}`);
      if (d.ages) assert.ok(d.ages[0] <= d.ages[1]);
    }
  }
});

test('resolveSettings: room term defaults to Classroom', async () => {
  const { resolveSettings } = await import('../src/lib/domain/montessori.ts');
  assert.equal(resolveSettings('montessori', {}).roomTerm, 'Classroom');
  assert.equal(resolveSettings('montessori', { room_term: ' Community ' }).roomTerm, 'Community');
});
