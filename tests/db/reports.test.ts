// Montessori reporting and families (0006_montessori_reports.sql): reports, plans, home notes, calendar, conferences.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, as, addUser, type Db } from './harness.ts';

const U = {
  owner: '00000000-0000-0000-0000-0000000000a1', dir: '00000000-0000-0000-0000-0000000000a2',
  guide: '00000000-0000-0000-0000-0000000000a3', parent: '00000000-0000-0000-0000-0000000000a4',
  otherParent: '00000000-0000-0000-0000-0000000000a5', otherGuide: '00000000-0000-0000-0000-0000000000a6',
  grandma: '00000000-0000-0000-0000-0000000000a7',
};
const ORG = '10000000-0000-0000-0000-0000000000a1', ORG2 = '10000000-0000-0000-0000-0000000000a2';
const S = '20000000-0000-0000-0000-0000000000a1', S2 = '20000000-0000-0000-0000-0000000000a2';
const ROOM = '30000000-0000-0000-0000-0000000000a1', ROOM2 = '30000000-0000-0000-0000-0000000000a2';
const KID = '40000000-0000-0000-0000-0000000000a1', KID2 = '40000000-0000-0000-0000-0000000000a2', KID3 = '40000000-0000-0000-0000-0000000000a3';
const AREA = '60000000-0000-0000-0000-0000000000a1', PINK = '70000000-0000-0000-0000-0000000000a1';
let db: Db;

before(async () => {
  db = await freshDb();
  for (const [k, id] of Object.entries(U)) await addUser(db, id, k);
  await db.exec(`
    insert into organizations (id, name) values ('${ORG}', 'O'), ('${ORG2}', 'O2');
    insert into org_owners values ('${ORG}', '${U.owner}');
    insert into schools (id, org_id, name, timezone) values ('${S}', '${ORG}', 'S', 'UTC'), ('${S2}', '${ORG2}', 'S2', 'UTC');
    insert into school_staff values ('${S}', '${U.dir}', 'director'), ('${S}', '${U.guide}', 'teacher'), ('${S2}', '${U.otherGuide}', 'teacher');
    insert into classrooms (id, school_id, name) values ('${ROOM}', '${S}', 'Primary'), ('${ROOM2}', '${S}', 'Toddlers');
    insert into children (id, school_id, classroom_id, first_name, last_name) values
      ('${KID}', '${S}', '${ROOM}', 'Ava', 'A'), ('${KID2}', '${S}', '${ROOM2}', 'Ben', 'B'), ('${KID3}', '${S2}', null, 'Cy', 'C');
    insert into guardians (child_id, profile_id, access) values
      ('${KID}', '${U.parent}', 'full'), ('${KID2}', '${U.otherParent}', 'full'), ('${KID}', '${U.grandma}', 'video_only');
    insert into curriculum_areas (id, org_id, program_level, name, sort) values ('${AREA}', '${ORG}', 'primary', 'Sensorial', 1);
    insert into lessons (id, org_id, area_id, name, sort) values ('${PINK}', '${ORG}', '${AREA}', 'Pink Tower', 1);
  `);
});

test('every new table has row-level security on', async () => {
  const { rows } = await db.query<any>(`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
  assert.deepEqual(rows.map((r) => r.relname), []);
});

test('report templates: org staff read, only admins write', async () => {
  await as(db, U.dir, (q) => q(`insert into report_templates (org_id, program_level, name, sections) values ($1, 'primary', 'Spring', '[{"key":"sensorial","title":"Sensorial","kind":"area","area":"Sensorial"}]')`, [ORG]));
  await as(db, U.guide, async (q) => {
    assert.equal((await q('select * from report_templates')).rows.length, 1);
    await assert.rejects(q(`insert into report_templates (org_id, program_level, name) values ($1, 'primary', 'X')`, [ORG]));
  });
  await as(db, U.otherGuide, async (q) => assert.equal((await q('select * from report_templates')).rows.length, 0));
  await as(db, U.parent, async (q) => assert.equal((await q('select * from report_templates')).rows.length, 0));
});

let REPORT = '';
test('reports: guide drafts and marks ready; only the head approves and publishes; families see published only', async () => {
  await as(db, U.guide, async (q) => {
    REPORT = (await q<any>(`insert into progress_reports (school_id, child_id, title, period_start, period_end, content, author_id)
      values ($1, $2, 'Spring report', '2027-01-04', '2027-05-28', '{"sections":[{"key":"s","title":"Sensorial","narrative":"Loves the Pink Tower."}]}', $3) returning id`, [S, KID, U.guide])).rows[0].id;
    await assert.rejects(q(`insert into progress_reports (school_id, child_id, title, period_start, period_end) values ($1, $2, 'X', '2027-01-01', '2027-02-01')`, [S, KID3]), 'child of another school');
  });
  await as(db, U.parent, async (q) => assert.equal((await q('select * from progress_reports')).rows.length, 0, 'drafts are hidden from families'));
  await as(db, U.guide, async (q) => {
    await q(`update progress_reports set status = 'ready' where id = $1`, [REPORT]);
    await assert.rejects(q(`update progress_reports set status = 'approved' where id = $1`, [REPORT]), /head of school/);
    await assert.rejects(q(`update progress_reports set status = 'published' where id = $1`, [REPORT]), /head of school/);
    await q(`insert into report_comments (report_id, body) values ($1, 'Ready for you to read.')`, [REPORT]);
  });
  await as(db, U.dir, async (q) => {
    await q(`update progress_reports set status = 'approved' where id = $1`, [REPORT]);
    await q(`update progress_reports set status = 'published' where id = $1`, [REPORT]);
    const r = (await q<any>('select approved_by, published_at from progress_reports where id = $1', [REPORT])).rows[0];
    assert.equal(r.approved_by, U.dir); assert.ok(r.published_at);
    await assert.rejects(q(`update progress_reports set title = 'Changed' where id = $1`, [REPORT]), /cannot be changed/);
    await assert.rejects(q(`delete from progress_reports where id = $1`, [REPORT]), /cannot be deleted/);
  });
  await as(db, U.parent, async (q) => {
    assert.equal((await q('select * from progress_reports')).rows.length, 1);
    assert.equal((await q('select * from report_comments')).rows.length, 0, 'families never see staff comments');
    assert.equal((await q(`update progress_reports set title = 'x' where id = $1 returning id`, [REPORT])).rows.length, 0, 'families cannot edit');
  });
  await as(db, U.grandma, async (q) => assert.equal((await q('select * from progress_reports')).rows.length, 0, 'video-only sub-users see no reports'));
  await as(db, U.otherParent, async (q) => assert.equal((await q('select * from progress_reports')).rows.length, 0));
  await as(db, U.otherGuide, async (q) => assert.equal((await q('select * from progress_reports')).rows.length, 0));
});

test('a correction is a new version that follows a published report of the same child', async () => {
  await as(db, U.guide, async (q) => {
    await q(`insert into progress_reports (school_id, child_id, title, period_start, period_end, version, previous_id)
      values ($1, $2, 'Spring report', '2027-01-04', '2027-05-28', 2, $3)`, [S, KID, REPORT]);
    await assert.rejects(q(`insert into progress_reports (school_id, child_id, title, period_start, period_end, version, previous_id)
      values ($1, $2, 'Spring report', '2027-01-04', '2027-05-28', 2, $3)`, [S, KID2, REPORT]), /correction/);
  });
});

test('lesson plans are staff-only and limited to the school’s own children and curriculum', async () => {
  await as(db, U.guide, async (q) => {
    await q(`insert into lesson_plans (school_id, child_id, lesson_id, week_start) values ($1, $2, $3, '2027-01-04')`, [S, KID, PINK]);
    await assert.rejects(q(`insert into lesson_plans (school_id, child_id, lesson_id, week_start) values ($1, $2, $3, '2027-01-05')`, [S, KID, PINK]), 'week starts on Monday');
    await assert.rejects(q(`insert into lesson_plans (school_id, child_id, lesson_id, week_start) values ($1, $2, $3, '2027-01-11')`, [S, KID3, PINK]));
  });
  await as(db, U.parent, async (q) => assert.equal((await q('select * from lesson_plans')).rows.length, 0));
  await as(db, U.otherGuide, async (q) => assert.equal((await q('select * from lesson_plans')).rows.length, 0));
});

test('home notes: the family writes for their own child; staff and that family read; nobody else', async () => {
  await as(db, U.parent, async (q) => {
    await q(`insert into home_notes (school_id, child_id, body) values ($1, $2, 'Slept poorly last night.')`, [S, KID]);
    await assert.rejects(q(`insert into home_notes (school_id, child_id, body) values ($1, $2, 'x')`, [S, KID2]), 'not their child');
    await assert.rejects(q(`insert into home_notes (school_id, child_id, body, media_path) values ($1, $2, 'x', $3)`, [S, KID, `${S}/${KID2}/a.jpg`]), 'photo path must be under their child');
  });
  await as(db, U.grandma, (q) => assert.rejects(q(`insert into home_notes (school_id, child_id, body) values ($1, $2, 'x')`, [S, KID])));
  await as(db, U.guide, async (q) => {
    assert.equal((await q('select * from home_notes')).rows.length, 1);
    await assert.rejects(q(`insert into home_notes (school_id, child_id, body) values ($1, $2, 'x')`, [S, KID]));
  });
  await as(db, U.otherParent, async (q) => assert.equal((await q('select * from home_notes')).rows.length, 0));
  await as(db, U.otherGuide, async (q) => assert.equal((await q('select * from home_notes')).rows.length, 0));
});

test('home-note photos: families upload and read only under their own child’s folder', async () => {
  await as(db, U.parent, async (q) => {
    await q(`insert into storage.objects (bucket_id, name) values ('media', $1)`, [`${S}/home/${KID}/a.jpg`]);
    await assert.rejects(q(`insert into storage.objects (bucket_id, name) values ('media', $1)`, [`${S}/home/${KID2}/b.jpg`]));
    await assert.rejects(q(`insert into storage.objects (bucket_id, name) values ('media', $1)`, [`${S}/${KID}/c.jpg`]));
    assert.equal((await q('select name from storage.objects')).rows.length, 1);
  });
  await as(db, U.otherParent, async (q) => assert.equal((await q('select name from storage.objects')).rows.length, 0));
  await as(db, U.guide, async (q) => assert.equal((await q(`select name from storage.objects where name like '%/home/%'`)).rows.length, 1));
});

test('home-note photos: a family deletes a photo only while its own entry points to it', async () => {
  const path = `${S}/home/${KID}/del.jpg`;
  await as(db, U.parent, async (q) => {
    await q(`insert into storage.objects (bucket_id, name) values ('media', $1)`, [path]);
    // No entry yet: the delete matches nothing.
    assert.equal((await q(`delete from storage.objects where name = $1 returning name`, [path])).rows.length, 0);
    await q(`insert into home_notes (school_id, child_id, body, media_path) values ($1, $2, 'Painting', $3)`, [S, KID, path]);
  });
  // Another guardian of the same child can't delete it.
  await as(db, U.grandma, async (q) => assert.equal((await q(`delete from storage.objects where name = $1 returning name`, [path])).rows.length, 0));
  await as(db, U.parent, async (q) => assert.equal((await q(`delete from storage.objects where name = $1 returning name`, [path])).rows.length, 1));
});

test('calendar: admins write; families see school-wide and their own classroom’s events; private feed by token', async () => {
  await as(db, U.dir, async (q) => {
    await q(`insert into calendar_events (school_id, title, starts_on, ends_on, kind) values ($1, 'Winter break', '2027-12-20', '2027-12-31', 'closure')`, [S]);
    await q(`insert into calendar_events (school_id, classroom_id, title, starts_on, ends_on) values ($1, $2, 'Primary picnic', '2027-06-01', '2027-06-01')`, [S, ROOM]);
    await q(`insert into calendar_events (school_id, classroom_id, title, starts_on, ends_on) values ($1, $2, 'Toddler music', '2027-06-02', '2027-06-02')`, [S, ROOM2]);
    await assert.rejects(q(`insert into calendar_events (school_id, title, starts_on, ends_on) values ($1, 'Backwards', '2027-06-02', '2027-06-01')`, [S]));
  });
  await as(db, U.guide, (q) => assert.rejects(q(`insert into calendar_events (school_id, title, starts_on, ends_on) values ($1, 'x', '2027-06-02', '2027-06-02')`, [S])));
  await as(db, U.parent, async (q) => {
    const titles = (await q<any>('select title from calendar_events order by title')).rows.map((r) => r.title);
    assert.deepEqual(titles, ['Primary picnic', 'Winter break']);
    const token = (await q<any>('insert into calendar_tokens default values returning token')).rows[0].token;
    assert.ok(token.length >= 32);
    const feed = (await q<any>('select title from calendar_feed($1) order by title', [token])).rows.map((r) => r.title);
    assert.deepEqual(feed, ['Primary picnic', 'Winter break']);
    assert.equal((await q('select * from calendar_feed($1)', ['short'])).rows.length, 0);
  });
  await as(db, U.otherParent, async (q) => assert.deepEqual((await q<any>('select title from calendar_events order by title')).rows.map((r) => r.title), ['Toddler music', 'Winter break']));
  await as(db, U.otherGuide, async (q) => assert.equal((await q('select * from calendar_events')).rows.length, 0));
  await as(db, U.otherParent, async (q) => assert.equal((await q('select * from calendar_tokens')).rows.length, 0, 'tokens are private'));
});

test('conferences: families book through checked functions; private notes stay private; summary shown once shared', async () => {
  let slot = '', slot2 = '', roomSlot = '';
  await as(db, U.guide, async (q) => {
    slot = (await q<any>(`insert into conference_slots (school_id, starts_at, location) values ($1, now() + interval '2 days', 'Primary room') returning id`, [S])).rows[0].id;
    slot2 = (await q<any>(`insert into conference_slots (school_id, starts_at) values ($1, now() + interval '3 days') returning id`, [S])).rows[0].id;
    roomSlot = (await q<any>(`insert into conference_slots (school_id, classroom_id, starts_at) values ($1, $2, now() + interval '4 days') returning id`, [S, ROOM2])).rows[0].id;
  });
  await as(db, U.parent, async (q) => {
    assert.equal((await q('select * from conference_slots')).rows.length, 2, 'open slots for the school and their room only');
    assert.equal((await q(`update conference_slots set child_id = $1 where id = $2 returning id`, [KID, slot])).rows.length, 0);
    assert.equal((await q<any>('select child_id from conference_slots where id = $1', [slot])).rows[0].child_id, null, 'direct writes do nothing');
    await assert.rejects(q('select book_conference($1, $2)', [slot, KID2]), /not allowed/);
    await assert.rejects(q('select book_conference($1, $2)', [roomSlot, KID]), /not available/);
    await q(`select book_conference($1, $2, 'How is she settling in?')`, [slot, KID]);
    await assert.rejects(q('select book_conference($1, $2)', [slot2, KID]), /already have/);
  });
  await as(db, U.otherParent, async (q) => {
    await assert.rejects(q('select book_conference($1, $2)', [slot, KID2]), /taken|not available/);
    assert.ok(!(await q<any>('select id from conference_slots')).rows.some((r) => r.id === slot), 'another family’s booking is hidden');
  });
  await as(db, U.guide, async (q) => {
    assert.equal((await q<any>('select family_questions from conference_slots where id = $1', [slot])).rows[0].family_questions, 'How is she settling in?');
    await q(`insert into conference_notes (slot_id, notes) values ($1, 'Private: discuss with head first.')`, [slot]);
    await q(`insert into conference_summaries (slot_id, summary, next_steps) values ($1, 'Lovely talk.', 'Practice pouring at home.')`, [slot]);
  });
  await as(db, U.parent, async (q) => {
    assert.equal((await q('select * from conference_notes')).rows.length, 0);
    assert.equal((await q('select * from conference_summaries')).rows.length, 0, 'not shared yet');
  });
  await as(db, U.guide, (q) => q('update conference_summaries set shared = true where slot_id = $1', [slot]));
  await as(db, U.parent, async (q) => {
    assert.equal((await q<any>('select next_steps from conference_summaries')).rows[0].next_steps, 'Practice pouring at home.');
    await q('select cancel_conference($1)', [slot]);
    assert.equal((await q('select * from conference_summaries')).rows.length, 0, 'cancelled: no longer their slot');
  });
  await as(db, U.otherParent, (q) => assert.rejects(q('select cancel_conference($1)', [slot2]), /not allowed/));
});

// Runs last: it deletes the fixtures the other tests use.
test('deleting the organization (e.g. the demo reset) removes published reports with it', async () => {
  const published = (await db.query<any>(`select count(*)::int n from progress_reports where status = 'published'`)).rows[0].n;
  assert.ok(published > 0, 'fixture has a published report');
  await assert.rejects(db.query(`delete from progress_reports where status = 'published'`), /cannot be deleted/, 'still blocked directly');
  await db.query(`delete from organizations where id = $1`, [ORG]);
  assert.equal((await db.query<any>('select count(*)::int n from progress_reports')).rows[0].n, 0);
});
