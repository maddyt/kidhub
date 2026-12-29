// Operations parity (0007_operations.sql): forms and signatures, health records, family check-in, admissions, translations.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, as, addUser, type Db } from './harness.ts';

const U = {
  owner: '00000000-0000-0000-0000-0000000000b1', dir: '00000000-0000-0000-0000-0000000000b2',
  guide: '00000000-0000-0000-0000-0000000000b3', parent: '00000000-0000-0000-0000-0000000000b4',
  otherParent: '00000000-0000-0000-0000-0000000000b5', otherDir: '00000000-0000-0000-0000-0000000000b6',
  grandma: '00000000-0000-0000-0000-0000000000b7',
};
const ORG = '10000000-0000-0000-0000-0000000000b1', ORG2 = '10000000-0000-0000-0000-0000000000b2';
const S = '20000000-0000-0000-0000-0000000000b1', S2 = '20000000-0000-0000-0000-0000000000b2';
const ROOM = '30000000-0000-0000-0000-0000000000b1', ROOM2 = '30000000-0000-0000-0000-0000000000b2';
const KID = '40000000-0000-0000-0000-0000000000b1', KID2 = '40000000-0000-0000-0000-0000000000b2', KID3 = '40000000-0000-0000-0000-0000000000b3';
const KIOSK = 'k'.repeat(40);
let db: Db;

before(async () => {
  db = await freshDb();
  for (const [k, id] of Object.entries(U)) await addUser(db, id, k);
  await db.exec(`
    insert into organizations (id, name) values ('${ORG}', 'O'), ('${ORG2}', 'O2');
    insert into org_owners values ('${ORG}', '${U.owner}');
    insert into schools (id, org_id, name, timezone) values ('${S}', '${ORG}', 'S', 'UTC'), ('${S2}', '${ORG2}', 'S2', 'UTC');
    insert into school_staff values ('${S}', '${U.dir}', 'director'), ('${S}', '${U.guide}', 'teacher'), ('${S2}', '${U.otherDir}', 'director');
    insert into classrooms (id, school_id, name) values ('${ROOM}', '${S}', 'Primary'), ('${ROOM2}', '${S2}', 'Other');
    insert into children (id, school_id, classroom_id, first_name, last_name) values
      ('${KID}', '${S}', '${ROOM}', 'Ava', 'A'), ('${KID2}', '${S}', '${ROOM}', 'Ben', 'B'), ('${KID3}', '${S2}', '${ROOM2}', 'Cy', 'C');
    insert into guardians (child_id, profile_id, access) values
      ('${KID}', '${U.parent}', 'full'), ('${KID2}', '${U.otherParent}', 'full'), ('${KID}', '${U.grandma}', 'video_only');
  `);
});

const one = async (q: Db['query'], sql: string, p: unknown[] = []) => (await q<any>(sql, p)).rows[0];
const count = async (q: Db['query'], sql: string, p: unknown[] = []) => Number((await q<any>(sql, p)).rows[0].n);

test('every new table has row-level security on', async () => {
  const { rows } = await db.query<any>(`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
  assert.deepEqual(rows.map((r) => r.relname), []);
});

test('forms: directors write and assign; families see and sign only their own child’s; signed forms never change', async () => {
  const fields = JSON.stringify([
    { key: 'trip_ok', label: 'May your child go?', type: 'yes_no', required: true },
    { key: 'notes', label: 'Anything else?', type: 'long', required: false },
  ]);
  const form = await as(db, U.dir, async (q) => (await one(q,
    `insert into form_templates (school_id, kind, title, fields) values ($1, 'permission', 'Zoo trip', $2) returning id`, [S, fields])).id);
  await assert.rejects(as(db, U.guide, (q) => q(`insert into form_templates (school_id, title) values ($1, 'x')`, [S])), /row-level security/);
  await assert.rejects(as(db, U.otherDir, (q) => q(`insert into form_requests (school_id, form_id, child_id) values ($1, $2, $3)`, [S, form, KID])), /row-level security/);
  // Another school's child can't be assigned.
  await assert.rejects(as(db, U.dir, (q) => q(`insert into form_requests (school_id, form_id, child_id) values ($1, $2, $3)`, [S, form, KID3])), /row-level security/);
  const [req, req2] = await as(db, U.dir, async (q) => [
    (await one(q, `insert into form_requests (school_id, form_id, child_id, due_on) values ($1, $2, $3, current_date + 7) returning id`, [S, form, KID])).id,
    (await one(q, `insert into form_requests (school_id, form_id, child_id) values ($1, $2, $3) returning id`, [S, form, KID2])).id,
  ]);

  await as(db, U.parent, async (q) => {
    assert.equal(await count(q, 'select count(*) n from form_requests'), 1, 'parent sees only their child’s request');
    assert.equal(await count(q, 'select count(*) n from form_templates'), 1, 'and the form it is for');
    await assert.rejects(q(`select submit_form($1, '{}', 'P', 'data:image/png;base64,AA')`, [req2]), /not allowed/);
    await assert.rejects(q(`select submit_form($1, '{"notes":"hi"}', 'Pat Parent', 'data:image/png;base64,AA')`, [req]), /Please answer: May your child go\?/);
    await assert.rejects(q(`select submit_form($1, '{"trip_ok":"yes"}', '', null)`, [req]), /type your full name and sign/);
    await q(`select submit_form($1, '{"trip_ok":"yes"}', 'Pat Parent', 'data:image/png;base64,AA')`, [req]);
    await assert.rejects(q(`select submit_form($1, '{"trip_ok":"no"}', 'Pat Parent', 'data:image/png;base64,AA')`, [req]), /already signed/);
    const r = await one(q, 'select form_title, signer_name, answers from form_responses');
    assert.equal(r.form_title, 'Zoo trip'); assert.equal(r.signer_name, 'parent'); assert.equal(r.answers.trip_ok, 'yes');
  });
  await as(db, U.grandma, async (q) => {
    assert.equal(await count(q, 'select count(*) n from form_requests'), 0, 'video-only family sees no forms');
    await assert.rejects(q(`select submit_form($1, '{"trip_ok":"yes"}', 'Gran', 'data:image/png;base64,AA')`, [req]), /not allowed/);
  });
  await as(db, U.guide, async (q) => assert.equal(await count(q, 'select count(*) n from form_responses'), 1, 'staff read signed forms'));
  await as(db, U.otherParent, async (q) => assert.equal(await count(q, 'select count(*) n from form_responses'), 0));

  // Immutable, even for the owner and even directly in the database.
  await as(db, U.dir, async (q) => {
    await q(`update form_responses set answers = '{"trip_ok":"no"}'`);  // no update policy: changes nothing
    assert.equal((await one(q, 'select answers from form_responses')).answers.trip_ok, 'yes');
    await q('delete from form_requests where id = $1', [req]);          // a signed request can't be removed
    assert.equal(await count(q, 'select count(*) n from form_requests where id = $1', [req]), 1);
    await q('delete from form_templates where id = $1', [form]);        // nor a form anyone signed
    assert.equal(await count(q, 'select count(*) n from form_templates where id = $1', [form]), 1);
    await q('delete from form_requests where id = $1', [req2]);         // an unsigned one can
    assert.equal(await count(q, 'select count(*) n from form_requests where id = $1', [req2]), 0);
  });
  await assert.rejects(db.query(`update form_responses set answers = '{}'`), /cannot be changed/);
  await assert.rejects(db.query(`delete from form_responses`), /cannot be deleted/);
});

test('photo consent: a "no" on the photo-consent form marks the child', async () => {
  const req = await as(db, U.dir, async (q) => {
    const f = (await one(q, `insert into form_templates (school_id, kind, title, fields, requires_signature) values ($1, 'photo_consent', 'Photos',
      '[{"key":"consent","label":"May we share photos?","type":"yes_no","required":true}]', false) returning id`, [S])).id;
    return (await one(q, `insert into form_requests (school_id, form_id, child_id) values ($1, $2, $3) returning id`, [S, f, KID])).id;
  });
  await as(db, U.parent, (q) => q(`select submit_form($1, '{"consent":"no"}', null, null)`, [req]));
  assert.equal((await one(db.query.bind(db), 'select photo_consent from children where id = $1', [KID])).photo_consent, false);
});

test('health records: staff manage; the family adds and reads their own child’s; documents stay in their folder', async () => {
  await as(db, U.guide, (q) => q(`insert into health_records (school_id, child_id, kind, title, expires_on) values ($1, $2, 'physical', 'Annual physical', current_date + 200)`, [S, KID]));
  await as(db, U.parent, async (q) => {
    await q(`insert into health_records (school_id, child_id, kind, title, file_path) values ($1, $2, 'immunization', 'Shots', $3)`, [S, KID, `${S}/health/${KID}/a.pdf`]);
    await assert.rejects(q(`insert into health_records (school_id, child_id, kind, title, file_path) values ($1, $2, 'other', 'x', $3)`, [S, KID, `${S}/obs/a.pdf`]), /row-level security/);
    await assert.rejects(q(`insert into health_records (school_id, child_id, kind, title) values ($1, $2, 'other', 'x')`, [S, KID2]), /row-level security/);
    assert.equal(await count(q, 'select count(*) n from health_records'), 2);
    await q(`insert into storage.objects (bucket_id, name) values ('media', $1)`, [`${S}/health/${KID}/a.pdf`]);
    await assert.rejects(q(`insert into storage.objects (bucket_id, name) values ('media', $1)`, [`${S}/health/${KID2}/b.pdf`]), /row-level security/);
    // The family can't delete what staff added.
    await q(`delete from health_records where kind = 'physical'`);
    assert.equal(await count(q, `select count(*) n from health_records where kind = 'physical'`), 1);
  });
  await as(db, U.otherParent, async (q) => {
    assert.equal(await count(q, 'select count(*) n from health_records'), 0);
    assert.equal(await count(q, `select count(*) n from storage.objects where name like '%/health/%'`), 0);
  });
  await as(db, U.grandma, async (q) => assert.equal(await count(q, 'select count(*) n from health_records'), 0));
});

test('kiosk: a family PIN checks their own children in and out; wrong PINs lock the kiosk; staff-only device setup', async () => {
  await db.query(`insert into kiosk_devices (school_id, name, token_hash) values ($1, 'Front door', encode(digest($2, 'sha256'), 'hex'))`, [S, KIOSK]);
  await as(db, U.guide, async (q) => assert.equal(await count(q, 'select count(*) n from kiosk_devices'), 0, 'teachers don’t manage kiosks'));
  await as(db, U.dir, async (q) => assert.equal(await count(q, 'select count(*) n from kiosk_devices'), 1));

  const pin = await as(db, U.parent, async (q) => (await one(q, 'select reset_family_pin($1) p', [S])).p as string);
  assert.match(pin, /^[0-9]{6}$/);
  await as(db, U.grandma, (q) => assert.rejects(q('select reset_family_pin($1)', [S]), /not allowed/));
  await as(db, U.parent, (q) => assert.rejects(q('select reset_family_pin($1)', [S2]), /not allowed/));
  // Only a hash is stored.
  assert.notEqual((await one(db.query.bind(db), 'select pin_hash from family_pins')).pin_hash, pin);

  await as(db, null, async (q) => {
    assert.equal((await one(q, 'select school_name from kiosk_info($1)', [KIOSK])).school_name, 'S');
    assert.equal(await count(q, 'select count(*) n from kiosk_info($1)', ['x'.repeat(40)]), 0, 'unknown device');
    const kids = (await q<any>('select * from kiosk_children($1, $2)', [KIOSK, pin])).rows;
    assert.deepEqual(kids.map((k) => [k.first_name, k.state]), [['Ava', 'out']]);
    assert.equal((await one(q, `select kiosk_check($1, $2, $3, 'in', true) r`, [KIOSK, pin, KID])).r, 'Checked in');
    await assert.rejects(q(`select kiosk_check($1, $2, $3, 'in', true)`, [KIOSK, pin, KID]), /Already checked in/);
    await assert.rejects(q(`select kiosk_check($1, $2, $3, 'in', true)`, [KIOSK, pin, KID2]), /not allowed/, 'not their child');
    assert.equal((await one(q, `select kiosk_check($1, $2, $3, 'out', true) r`, [KIOSK, pin, KID])).r, 'Checked out');
    assert.equal((await one(q, 'select state from kiosk_children($1, $2)', [KIOSK, pin])).state, 'done');
    // Anonymous callers can't touch the tables directly.
    assert.equal(await count(q, 'select count(*) n from attendance'), 0);
  });
  const a = await one(db.query.bind(db), 'select dropped_off_by, picked_up_by, check_in_method, check_out_method from attendance where child_id = $1', [KID]);
  assert.deepEqual([a.dropped_off_by, a.picked_up_by, a.check_in_method, a.check_out_method], ['parent', 'parent', 'kiosk', 'kiosk']);

  // Health questions: a "yes" (not ok) stops check-in.
  await db.query(`update schools set checkin_questions = '{"Fever in the last 24 hours?"}' where id = $1`, [S]);
  await db.query('delete from attendance');
  await as(db, null, (q) => assert.rejects(q(`select kiosk_check($1, $2, $3, 'in', false)`, [KIOSK, pin, KID]), /see a staff member/));
  await db.query(`update schools set checkin_questions = '{}' where id = $1`, [S]);

  // Ten wrong PINs lock the kiosk, even for the right PIN, until the window passes.
  await as(db, null, async (q) => {
    for (let i = 0; i < 10; i++) {
      const wrong = String((Number(pin) + 1 + i) % 1000000).padStart(6, '0');
      assert.equal(await count(q, 'select count(*) n from kiosk_children($1, $2)', [KIOSK, wrong]), 0);
    }
    assert.equal(await count(q, 'select count(*) n from kiosk_children($1, $2)', [KIOSK, pin]), 0, 'locked');
    assert.equal((await one(q, `select kiosk_check($1, $2, $3, 'in', true) r`, [KIOSK, pin, KID])).r, null, 'locked for check-in too');
  });
  await db.query(`update kiosk_devices set pin_window_start = now() - interval '16 minutes'`);
  await as(db, null, async (q) => assert.equal(await count(q, 'select count(*) n from kiosk_children($1, $2)', [KIOSK, pin]), 1, 'unlocked later'));

  // A revoked device stops working.
  await db.query('update kiosk_devices set revoked_at = now()');
  await as(db, null, async (q) => assert.equal(await count(q, 'select count(*) n from kiosk_children($1, $2)', [KIOSK, pin]), 0));
  // Internal helpers aren't callable from the API.
  await as(db, null, (q) => assert.rejects(q(`select family_attendance($1, $2, $3, 'in', true, 'kiosk')`, [S, U.parent, KID]), /permission denied/));
  await as(db, U.parent, (q) => assert.rejects(q('select school_checkin_code($1)', [S]), /permission denied/));
});

test('phone check-in: needs today’s code from the door and a full guardian', async () => {
  await db.query('delete from attendance');
  const code = await as(db, U.guide, async (q) => (await one(q, 'select staff_checkin_code($1) c', [S])).c as string);
  await as(db, U.otherDir, (q) => assert.rejects(q('select staff_checkin_code($1)', [S]), /not allowed/));
  await as(db, U.parent, async (q) => {
    await assert.rejects(q(`select phone_check($1, 'nope', $2, 'in', true)`, [S, KID]), /expired/);
    assert.equal((await one(q, `select phone_check($1, $2, $3, 'in', true) r`, [S, code, KID])).r, 'Checked in');
    await assert.rejects(q(`select phone_check($1, $2, $3, 'in', true)`, [S, code, KID2]), /not allowed/);
  });
  await as(db, U.grandma, (q) => assert.rejects(q(`select phone_check($1, $2, $3, 'out', true)`, [S, code, KID]), /not allowed/));
  assert.equal((await one(db.query.bind(db), 'select check_in_method m from attendance')).m, 'phone');
  // Resetting the code makes the old one stop working.
  await as(db, U.dir, (q) => q('select reset_checkin_code($1)', [S]));
  await as(db, U.parent, (q) => assert.rejects(q(`select phone_check($1, $2, $3, 'out', true)`, [S, code, KID]), /expired/));
  await as(db, U.guide, (q) => assert.rejects(q('select reset_checkin_code($1)', [S]), /not allowed/));
});

test('admissions: public inquiry only when open; tours by private link; directors manage and enrol', async () => {
  await as(db, null, (q) => assert.rejects(q(`select submit_inquiry($1, 'Dee', 'D', null, null, null, 'Pat', 'pat@x.com', null, null)`, [S]), /not taking inquiries/));
  await db.query('update schools set admissions_open = true where id = $1', [S]);
  const token = await as(db, null, async (q) => {
    assert.equal((await one(q, 'select school_name from admissions_page($1)', [S])).school_name, 'S');
    assert.equal(await count(q, 'select count(*) n from admissions_page($1)', [S2]), 0, 'closed school shows nothing');
    await assert.rejects(q(`select submit_inquiry($1, 'Dee', 'D', null, null, null, 'Pat', 'not-an-email', null, null)`, [S]), /valid email/);
    const t = (await one(q, `select submit_inquiry($1, 'Dee', 'D', '2023-01-01', null, 'Primary', 'Pat', 'Pat@X.com', null, 'Hi') t`, [S])).t as string;
    assert.equal(await count(q, 'select count(*) n from applicants'), 0, 'the public can’t list applicants');
    return t;
  });
  await as(db, U.guide, async (q) => assert.equal(await count(q, 'select count(*) n from applicants'), 0, 'teachers don’t see admissions'));
  await as(db, U.otherDir, async (q) => assert.equal(await count(q, 'select count(*) n from applicants'), 0));
  const slot = await as(db, U.dir, async (q) => {
    const a = await one(q, 'select email, stage from applicants');
    assert.deepEqual([a.email, a.stage], ['pat@x.com', 'inquiry']);
    return (await one(q, `insert into tour_slots (school_id, starts_at, capacity) values ($1, now() + interval '3 days', 1) returning id`, [S])).id;
  });
  await as(db, null, async (q) => {
    assert.equal(await count(q, 'select count(*) n from open_tours($1)', [token]), 1);
    assert.equal(await count(q, 'select count(*) n from open_tours($1)', ['z'.repeat(40)]), 0);
    await q('select book_tour($1, $2)', [token, slot]);
    const st = await one(q, 'select stage, tour_at from applicant_status($1)', [token]);
    assert.equal(st.stage, 'tour'); assert.ok(st.tour_at);
    assert.equal(await count(q, 'select count(*) n from open_tours($1)', [token]), 0, 'full now');
  });
  // A second family can't take the full slot.
  const token2 = await as(db, null, async (q) => (await one(q, `select submit_inquiry($1, 'Eve', 'E', null, null, null, 'Sam', 'sam@x.com', null, null) t`, [S])).t);
  await as(db, null, (q) => assert.rejects(q('select book_tour($1, $2)', [token2, slot]), /filled up/));
  await as(db, null, (q) => q('select cancel_tour($1)', [token]));
  await as(db, null, (q) => q('select book_tour($1, $2)', [token2, slot]));

  // Enrol: a child and a family invitation, all at once; only directors.
  const app = (await one(db.query.bind(db), `select id from applicants where child_first = 'Dee'`)).id;
  await as(db, U.guide, (q) => assert.rejects(q('select * from enroll_applicant($1, $2, null)', [app, ROOM]), /not allowed/));
  await as(db, U.dir, async (q) => {
    await assert.rejects(q('select * from enroll_applicant($1, $2, null)', [app, ROOM2]), /classroom at this school/);
    const r = await one(q, 'select * from enroll_applicant($1, $2, current_date)', [app, ROOM]);
    assert.ok(r.child_id && r.invite_token);
    const c = await one(q, 'select first_name, status, classroom_id from children where id = $1', [r.child_id]);
    assert.deepEqual([c.first_name, c.status, c.classroom_id], ['Dee', 'enrolled', ROOM]);
    assert.equal((await one(q, 'select email from invitations where token = $1', [r.invite_token])).email, 'pat@x.com');
    assert.equal((await one(q, 'select stage from applicants where id = $1', [app])).stage, 'enrolled');
    await assert.rejects(q('select * from enroll_applicant($1, $2, null)', [app, ROOM]), /Already enrolled/);
  });
});

test('translations and language: each person sees only their own', async () => {
  await as(db, U.parent, async (q) => {
    await q(`update profiles set language = 'es' where id = $1`, [U.parent]);
    await q(`insert into translations (source_hash, lang, body) values ('h', 'es', 'Hola')`);
    await assert.rejects(q(`insert into translations (profile_id, source_hash, lang, body) values ($1, 'h', 'es', 'Malo')`, [U.otherParent]), /row-level security/);
  });
  await as(db, U.otherParent, async (q) => assert.equal(await count(q, 'select count(*) n from translations'), 0));
  await assert.rejects(db.query(`update profiles set language = 'Spanish' where id = $1`, [U.parent]), /check constraint/);
});

test('imports: directors record a batch; deleting it undoes every imported row', async () => {
  const [batch, lesson] = await as(db, U.dir, async (q) => {
    const b = (await one(q, `insert into import_batches (school_id, kind, rows) values ($1, 'lessons', 2) returning id`, [S])).id;
    const area = (await one(q, `insert into curriculum_areas (org_id, program_level, name) values ($1, 'primary', 'Imported') returning id`, [ORG])).id;
    const l = (await one(q, `insert into lessons (org_id, area_id, name) values ($1, $2, 'Pink tower') returning id`, [ORG, area])).id;
    await q(`insert into lesson_records (school_id, child_id, lesson_id, status, recorded_on, import_batch) values ($1, $2, $3, 'presented', '2025-09-01', $4), ($1, $5, $3, 'mastered', '2025-10-01', $4)`, [S, KID, l, b, KID2]);
    const o = (await one(q, `insert into observations (school_id, body, import_batch) values ($1, 'Imported note', $2) returning id`, [S, b])).id;
    await q(`insert into observation_children values ($1, $2)`, [o, KID]);
    return [b, l];
  });
  await assert.rejects(as(db, U.guide, (q) => q(`insert into import_batches (school_id, kind) values ($1, 'lessons')`, [S])), /row-level security/);
  assert.equal(await as(db, U.otherDir, (q) => count(q, `select count(*) n from import_batches`)), 0);
  await as(db, U.dir, (q) => q(`delete from import_batches where id = $1`, [batch]));
  assert.equal(await count(db.query.bind(db), `select count(*) n from lesson_records where lesson_id = $1`, [lesson]), 0);
  assert.equal(await count(db.query.bind(db), `select count(*) n from observations where body = 'Imported note'`), 0);
});

test('the update runs again without errors', async () => {
  const { readFileSync } = await import('node:fs');
  await db.exec(readFileSync(new URL('../../supabase/migrations/0007_operations.sql', import.meta.url), 'utf8'));
});
