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

test('starter curriculum: Primary and Toddler, unique names, every lesson described for families', () => {
  assert.deepEqual(starterLevels().sort(), ['primary', 'toddler']);
  for (const level of starterLevels()) {
    const areas = starterFor(level);
    assert.ok(areas.length >= 5);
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
