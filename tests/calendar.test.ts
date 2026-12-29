// School calendar feed (src/lib/domain/calendar.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIcs, icsEscape, icsFold, eventWhen } from '../src/lib/domain/calendar.ts';
import { localToUtc } from '../src/lib/domain/time.ts';

const base = { id: 'e1', school: 'Bright Star', kind: 'event' as const, notes: null, timezone: 'America/Chicago', start_time: null, end_time: null };

test('all-day events end the day after (exclusive) and closures say so', () => {
  const ics = buildIcs([{ ...base, kind: 'closure', title: 'Winter break', starts_on: '2027-12-20', ends_on: '2027-12-31' }], 'Cal', new Date('2027-01-01T00:00:00Z'));
  assert.match(ics, /DTSTART;VALUE=DATE:20271220\r\n/);
  assert.match(ics, /DTEND;VALUE=DATE:20280101\r\n/);
  assert.match(ics, /SUMMARY:Closed: Winter break/);
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /END:VCALENDAR\r\n$/);
});

test('timed events are converted from the school time zone to UTC, across DST', () => {
  const ics = buildIcs([{ ...base, title: 'Picnic', starts_on: '2027-06-01', ends_on: '2027-06-01', start_time: '09:00:00', end_time: '11:30:00' }], 'Cal');
  assert.match(ics, /DTSTART:20270601T140000Z/); // CDT = UTC-5
  assert.match(ics, /DTEND:20270601T163000Z/);
  assert.equal(localToUtc('2027-01-15', '09:00', 'America/Chicago').toISOString(), '2027-01-15T15:00:00.000Z'); // CST = UTC-6
});

test('text is escaped and long lines folded', () => {
  assert.equal(icsEscape('a,b;c\\d\ne'), 'a\\,b\\;c\\\\d\\ne');
  const folded = icsFold('DESCRIPTION:' + 'x'.repeat(200));
  assert.ok(folded.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75));
  assert.equal(folded.replace(/\r\n /g, ''), 'DESCRIPTION:' + 'x'.repeat(200));
  const multi = icsFold('SUMMARY:' + 'é'.repeat(60));
  assert.ok(multi.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75));
});

test('eventWhen formats ranges and times', () => {
  const fmt = (d: string) => d.slice(5);
  assert.equal(eventWhen({ starts_on: '2027-06-01', ends_on: '2027-06-01', start_time: '09:00:00', end_time: '13:30:00' }, fmt), '06-01 · 9am–1:30pm');
  assert.equal(eventWhen({ starts_on: '2027-12-20', ends_on: '2027-12-31', start_time: null, end_time: null }, fmt), '12-20 – 12-31');
});
