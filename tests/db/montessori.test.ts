// Montessori core (0004_montessori.sql): curriculum, lesson records, observations, family visibility.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, freshDbWith, as, addUser, type Db } from './harness.ts';

const U = {
  owner: '00000000-0000-0000-0000-0000000000f1', dir: '00000000-0000-0000-0000-0000000000f2',
  guide: '00000000-0000-0000-0000-0000000000f3', parent: '00000000-0000-0000-0000-0000000000f4',
  otherParent: '00000000-0000-0000-0000-0000000000f5', otherGuide: '00000000-0000-0000-0000-0000000000f6',
  grandma: '00000000-0000-0000-0000-0000000000f7',
};
const ORG = '10000000-0000-0000-0000-0000000000f1', ORG2 = '10000000-0000-0000-0000-0000000000f2';
const S = '20000000-0000-0000-0000-0000000000f1', S2 = '20000000-0000-0000-0000-0000000000f2';
const KID = '40000000-0000-0000-0000-0000000000f1', KID2 = '40000000-0000-0000-0000-0000000000f2', KID3 = '40000000-0000-0000-0000-0000000000f3';
const AREA = '60000000-0000-0000-0000-0000000000f1', AREA2 = '60000000-0000-0000-0000-0000000000f2';
const PINK = '70000000-0000-0000-0000-0000000000f1', BROWN = '70000000-0000-0000-0000-0000000000f2', OTHER_ORG_LESSON = '70000000-0000-0000-0000-0000000000f3';
let db: Db;

before(async () => {
  db = await freshDb();
  for (const [k, id] of Object.entries(U)) await addUser(db, id, k);
  await db.exec(`
    insert into organizations (id, name) values ('${ORG}', 'O'), ('${ORG2}', 'O2');
    insert into org_owners values ('${ORG}', '${U.owner}');
    insert into schools (id, org_id, name, timezone) values ('${S}', '${ORG}', 'S', 'UTC'), ('${S2}', '${ORG2}', 'S2', 'UTC');
    insert into school_staff values ('${S}', '${U.dir}', 'director'), ('${S}', '${U.guide}', 'teacher'), ('${S2}', '${U.otherGuide}', 'teacher');
    insert into children (id, school_id, first_name, last_name) values
      ('${KID}', '${S}', 'Ava', 'A'), ('${KID2}', '${S}', 'Ben', 'B'), ('${KID3}', '${S2}', 'Cy', 'C');
    insert into guardians (child_id, profile_id, access) values
      ('${KID}', '${U.parent}', 'full'), ('${KID2}', '${U.otherParent}', 'full'), ('${KID}', '${U.grandma}', 'video_only');
    insert into curriculum_areas (id, org_id, program_level, name, sort) values
      ('${AREA}', '${ORG}', 'primary', 'Sensorial', 1), ('${AREA2}', '${ORG2}', 'primary', 'Sensorial', 1);
    insert into lessons (id, org_id, area_id, name, sort, family_description, staff_notes) values
      ('${PINK}', '${ORG}', '${AREA}', 'Pink Tower', 1, 'Ten pink cubes that build visual sense of size.', 'Watch for carrying technique'),
      ('${BROWN}', '${ORG}', '${AREA}', 'Brown Stair', 2, 'Ten brown prisms.', null),
      ('${OTHER_ORG_LESSON}', '${ORG2}', '${AREA2}', 'Pink Tower', 1, null, null);
  `);
});

test('every new table has row-level security on', async () => {
  const { rows } = await db.query<any>(`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
  assert.deepEqual(rows.map((r) => r.relname), []);
});

test('curriculum: org staff read, only owners/directors edit, other orgs see nothing', async () => {
  await as(db, U.guide, async (q) => {
    assert.equal((await q('select * from lessons')).rows.length, 2);
    await assert.rejects(q(`insert into lessons (org_id, area_id, name) values ($1, $2, 'X')`, [ORG, AREA]));
  });
  await as(db, U.dir, (q) => q(`insert into lessons (org_id, area_id, name) values ($1, $2, 'Red Rods')`, [ORG, AREA]));
  await as(db, U.owner, (q) => q(`update lessons set sort = 3 where name = 'Red Rods'`));
  await as(db, U.otherGuide, async (q) => assert.deepEqual((await q<any>('select id from lessons')).rows.map((r) => r.id), [OTHER_ORG_LESSON]));
  await as(db, U.parent, async (q) => {
    assert.equal((await q('select * from lessons')).rows.length, 0, 'families never read lessons (staff notes) directly');
    assert.equal((await q('select * from curriculum_areas')).rows.length, 0);
  });
  // A lesson can't be filed under another organization's area.
  await as(db, U.dir, (q) => assert.rejects(q(`insert into lessons (org_id, area_id, name) values ($1, $2, 'Sneaky')`, [ORG, AREA2])));
});

test('lesson records: guides record for their school only, with their org’s lessons', async () => {
  await as(db, U.guide, async (q) => {
    await q(`insert into lesson_records (school_id, child_id, lesson_id, status, recorded_on, guide_id) values
      ($1, $2, $3, 'presented', '2026-12-01', $4), ($1, $2, $3, 'practicing', '2026-12-08', $4), ($1, $5, $3, 'presented', '2026-12-08', $4)`,
      [S, KID, PINK, U.guide, KID2]);
    await assert.rejects(q(`insert into lesson_records (school_id, child_id, lesson_id, status) values ($1, $2, $3, 'presented')`, [S, KID3, PINK]), 'child from another school');
    await assert.rejects(q(`insert into lesson_records (school_id, child_id, lesson_id, status) values ($1, $2, $3, 'presented')`, [S, KID, OTHER_ORG_LESSON]), 'lesson from another org');
    await assert.rejects(q(`insert into lesson_records (school_id, child_id, lesson_id, status) values ($1, $2, $3, 'presented')`, [S2, KID3, OTHER_ORG_LESSON]), 'other school');
  });
  await as(db, U.otherGuide, async (q) => assert.equal((await q('select * from lesson_records')).rows.length, 0));
  await as(db, U.parent, async (q) => assert.equal((await q('select * from lesson_records')).rows.length, 0, 'families use the progress function'));
});

test('family progress: own child only, current status, no staff notes, no planned lessons', async () => {
  await as(db, U.guide, (q) => q(`insert into lesson_records (school_id, child_id, lesson_id, status) values ($1, $2, $3, 'planned')`, [S, KID, BROWN]));
  await as(db, U.parent, async (q) => {
    const rows = (await q<any>('select * from family_child_progress($1)', [KID])).rows;
    assert.deepEqual(rows.map((r) => [r.lesson, r.status]), [['Pink Tower', 'practicing']]);
    assert.equal(Object.keys(rows[0]).includes('staff_notes'), false);
    assert.equal((await q('select * from family_child_progress($1)', [KID2])).rows.length, 0, 'not someone else’s child');
  });
  await as(db, U.grandma, async (q) => assert.equal((await q('select * from family_child_progress($1)', [KID])).rows.length, 0, 'video-only family'));
});

test('observations: private by default; shared and approved ones reach only that child’s family', async () => {
  const ids = await as(db, U.guide, async (q) => {
    const priv = (await q<any>(`insert into observations (school_id, author_id, body) values ($1, $2, 'Private note') returning id`, [S, U.guide])).rows[0].id;
    const shared = (await q<any>(`insert into observations (school_id, author_id, body, shared_with_family) values ($1, $2, 'Built the tower', true) returning id`, [S, U.guide])).rows[0].id;
    const pending = (await q<any>(`insert into observations (school_id, author_id, body, shared_with_family, approved, media_path) values ($1, $2, 'Photo', true, false, $3) returning id`, [S, U.guide, `${S}/obs/p.jpg`])).rows[0].id;
    const group = (await q<any>(`insert into observations (school_id, author_id, body, shared_with_family) values ($1, $2, 'Worked together', true) returning id`, [S, U.guide])).rows[0].id;
    await q(`insert into observation_children values ($1, $2), ($3, $2), ($4, $2), ($5, $2), ($5, $6)`, [priv, KID, shared, pending, group, KID2]);
    await assert.rejects(q(`insert into observation_children values ($1, $2)`, [shared, KID3]), 'child from another school');
    return { priv, shared, pending, group };
  });
  await as(db, U.parent, async (q) => {
    const seen = (await q<any>('select body from observations order by body')).rows.map((r) => r.body);
    assert.deepEqual(seen, ['Built the tower', 'Worked together']);
    const kids = (await q<any>('select child_id from observation_children where observation_id = $1', [ids.group])).rows.map((r) => r.child_id);
    assert.deepEqual(kids, [KID], 'a family never learns which other children an observation mentions');
    await assert.rejects(q(`update observations set body = 'x' where id = $1 returning id`, [ids.shared]).then((r) => { if (!r.rows.length) throw new Error('no rows'); }));
  });
  await as(db, U.otherParent, async (q) => assert.deepEqual((await q<any>('select body from observations')).rows.map((r) => r.body), ['Worked together']));
  await as(db, U.grandma, async (q) => assert.equal((await q('select * from observations')).rows.length, 0));
  await as(db, U.otherGuide, async (q) => assert.equal((await q('select * from observations')).rows.length, 0));
});

test('observation photos: families read only shared, approved ones for their child', async () => {
  const path = `${S}/obs/shared.jpg`;
  await db.query(`insert into storage.objects (bucket_id, name) values ('media', $1), ('media', $2)`, [path, `${S}/obs/p.jpg`]);
  await as(db, U.guide, async (q) => {
    const id = (await q<any>(`insert into observations (school_id, body, shared_with_family, media_path) values ($1, 'With photo', true, $2) returning id`, [S, path])).rows[0].id;
    await q(`insert into observation_children values ($1, $2)`, [id, KID]);
  });
  await as(db, U.parent, async (q) => assert.deepEqual((await q<any>(`select name from storage.objects`)).rows.map((r) => r.name), [path]));
  await as(db, U.otherParent, async (q) => assert.equal((await q(`select name from storage.objects`)).rows.length, 0));
});

test('existing Milestone entries move into shared observations, photos and all', async () => {
  const fresh = await freshDbWith('0004', async (d) => {
    await addUser(d as Db, U.guide, 'guide');
    await d.exec(`
      insert into organizations (id, name) values ('${ORG}', 'O');
      insert into schools (id, org_id, name) values ('${S}', '${ORG}', 'S');
      insert into children (id, school_id, first_name, last_name) values ('${KID}', '${S}', 'Ava', 'A');
      insert into activities (child_id, school_id, type, note, details, photo_path, created_by)
        values ('${KID}', '${S}', 'observation', 'Rolled over!', '{"domain":"gross motor"}', '${S}/${KID}/m.jpg', '${U.guide}'),
               ('${KID}', '${S}', 'meal', null, '{}', null, null);`);
  });
  const obs = (await fresh.query<any>(`select o.body, o.tags, o.shared_with_family, o.media_path, oc.child_id from observations o join observation_children oc on oc.observation_id = o.id`)).rows;
  assert.equal(obs.length, 1);
  assert.equal(obs[0].body, 'Rolled over!');
  assert.deepEqual(obs[0].tags, ['gross motor']);
  assert.equal(obs[0].shared_with_family, true);
  assert.equal(obs[0].child_id, KID);
  assert.deepEqual((await fresh.query<any>(`select type from activities`)).rows.map((r) => r.type), ['meal']);
});

test('lesson prerequisites: same curriculum only, never itself, de-duplicated', async () => {
  await as(db, U.dir, async (q) => {
    await q(`update lessons set prerequisites = array[$1, $1]::uuid[] where id = $2`, [PINK, BROWN]);
    assert.deepEqual((await q<any>(`select prerequisites from lessons where id = $1`, [BROWN])).rows[0].prerequisites, [PINK]);
    await assert.rejects(q(`update lessons set prerequisites = array[$1]::uuid[] where id = $1`, [PINK]), /own prerequisite/);
    await assert.rejects(q(`update lessons set prerequisites = array[$1]::uuid[] where id = $2`, [OTHER_ORG_LESSON, BROWN]), /same curriculum/);
    await assert.rejects(q(`update lessons set min_age_months = 60, max_age_months = 36 where id = $1`, [PINK]));
  });
});

test('guide roles and classroom age range: admins set them, values are checked', async () => {
  await as(db, U.dir, async (q) => {
    await q(`update school_staff set guide_role = 'lead' where profile_id = $1 and school_id = $2`, [U.guide, S]);
    await assert.rejects(q(`update school_staff set guide_role = 'boss' where profile_id = $1`, [U.guide]));
  });
  await as(db, U.guide, async (q) => {
    const r = await q(`update school_staff set guide_role = 'assistant' where profile_id = $1 returning 1`, [U.guide]);
    assert.equal(r.rows.length, 0, 'a guide cannot change their own role label');
  });
});

test('family progress includes the “try at home” idea', async () => {
  await db.query(`update lessons set try_at_home = 'Stack cups from biggest to smallest.' where id = $1`, [PINK]);
  await as(db, U.parent, async (q) => {
    const rows = (await q<any>('select * from family_child_progress($1)', [KID])).rows;
    assert.equal(rows[0].try_at_home, 'Stack cups from biggest to smallest.');
    assert.equal('staff_notes' in rows[0], false);
  });
});
