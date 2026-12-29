import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, guessMapping, mappingProblem, parseDate, parseStatus, matchChild, matchLesson } from '../src/lib/ops/importer.ts';

test('CSV parsing: quotes, commas and newlines inside fields, CRLF, BOM, tabs', () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"x, y","he said ""hi"""\r\n\r\n"multi\nline",z'), [['a', 'b'], ['x, y', 'he said "hi"'], ['multi\nline', 'z']]);
  assert.deepEqual(parseCsv('a\tb\n1\t2'), [['a', 'b'], ['1', '2']]);
  assert.deepEqual(parseCsv('a;b\n1;2'), [['a', 'b'], ['1', '2']]);
});

test('column guesses and checks', () => {
  const m = guessMapping('lessons', ['Student Name', 'Lesson', 'Area', 'Status', 'Date']);
  assert.deepEqual([m.child, m.lesson, m.area, m.status, m.date], [0, 1, 2, 3, 4]);
  assert.equal(mappingProblem('lessons', m), null);
  const m2 = guessMapping('observations', ['First Name', 'Last Name', 'Date', 'Observation']);
  assert.deepEqual([m2.child, m2.first, m2.last, m2.body], [null, 0, 1, 3]);
  assert.match(mappingProblem('lessons', { child: 0, lesson: null, status: 1, date: 2 }) ?? '', /Lesson/);
});

test('dates and statuses from other systems', () => {
  assert.equal(parseDate('2025-09-04'), '2025-09-04');
  assert.equal(parseDate('9/4/2025'), '2025-09-04');
  assert.equal(parseDate('04.09.2025'), '2025-09-04');
  assert.equal(parseDate('2/30/2025'), null);
  assert.equal(parseDate('soon'), null);
  assert.equal(parseStatus('Presented'), 'presented');
  assert.equal(parseStatus('Practicing'), 'practicing');
  assert.equal(parseStatus('M'), 'mastered');
  assert.equal(parseStatus('Mastered '), 'mastered');
  assert.equal(parseStatus('banana'), null);
});

test('matching children and lessons', () => {
  const kids = [{ id: '1', first_name: 'Zoë', last_name: 'Park' }, { id: '2', first_name: 'Ava', last_name: 'Smith' }, { id: '3', first_name: 'Ava', last_name: 'Jones' }];
  assert.equal(matchChild(kids, 'Zoe Park', null, null)?.id, '1');
  assert.equal(matchChild(kids, 'Smith, Ava', null, null)?.id, '2');
  assert.equal(matchChild(kids, null, 'Ava', 'J')?.id, '3');
  assert.equal(matchChild(kids, 'Ava', null, null), null);
  assert.equal(matchChild(kids, 'Zoe', null, null)?.id, '1');
  const lessons = [{ id: 'a', name: 'Pink Tower', area: 'Sensorial' }, { id: 'b', name: 'Sandpaper letters', area: 'Language' }, { id: 'c', name: 'Sandpaper Letters', area: 'Other' }];
  assert.equal(matchLesson(lessons, 'pink tower', null)?.id, 'a');
  assert.equal(matchLesson(lessons, 'Sandpaper letters', null), null);
  assert.equal(matchLesson(lessons, 'Sandpaper letters', 'language')?.id, 'b');
});
