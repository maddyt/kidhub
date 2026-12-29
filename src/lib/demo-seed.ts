// The demo: Bright Star Children's Montessori plus a second campus, with fictional children, families,
// staff records and a realistic day of
// check-ins and care entries, invoices, cameras and messages. Used by the "Set up demo" page
// (/demo/setup) and by `npm run seed:demo`. Safe to re-run: it replaces the previous demo.
import type { SupabaseClient } from '@supabase/supabase-js';
import { DEMO_ACCOUNTS, DEMO_KIOSK_PIN } from './demo.ts';
import { dayIn, dayBounds, addDays, localToUtc, mondayOf } from './domain/time.ts';
import { assembleSummary, defaultSections, defaultTerms, type ReportContent } from './domain/reports.ts';
import { installStarter } from './montessori/install.ts';
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { STARTER_FORMS } from './domain/forms.ts';

const ORG = 'Bright Star Children’s Montessori (demo)';
const SCHOOL_1 = 'Bright Star Children’s Montessori';
// Earlier demo organization names, removed on reset so an old demo never lingers.
const PREVIOUS_ORGS = ['Little Oaks Learning (demo)'];
const TZ = 'America/Los_Angeles';
const EXTRA_STAFF = [
  { email: 'maria.demo@example.com', name: 'Maria Lopez' },
  { email: 'sam.demo@example.com', name: 'Sam Patel' },
  { email: 'jordan.demo@example.com', name: 'Jordan Lee' }, // a parent awaiting video approval
];

function check<T>(r: { data: T; error: any }, what: string): NonNullable<T> {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data as NonNullable<T>;
}

/** Deletes the demo organization (cascading to all its data) and the demo accounts. */
export async function removeDemo(db: SupabaseClient) {
  const { data: orgs } = await db.from('organizations').select('id').in('name', [ORG, ...PREVIOUS_ORGS]);
  const orgIds = (orgs ?? []).map((o) => o.id);
  const { data: schools } = orgIds.length ? await db.from('schools').select('id').in('org_id', orgIds) : { data: [] };
  for (const id of orgIds) check(await db.from('organizations').delete().eq('id', id), 'delete org');
  // Audit history of fictional demo data isn't worth keeping (table exists once 0002_security.sql is applied).
  const schoolIds = (schools ?? []).map((x) => x.id);
  if (schoolIds.length) await db.from('audit_events').delete().in('school_id', schoolIds);
  const emails = new Set([...DEMO_ACCOUNTS.map((a) => a.email), ...EXTRA_STAFF.map((s) => s.email)]);
  for (let page = 1; page < 20; page++) {
    const { data } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    const users = data?.users ?? [];
    for (const u of users) if (u.email && emails.has(u.email)) await db.auth.admin.deleteUser(u.id);
    if (users.length < 1000) break;
  }
}

async function user(db: SupabaseClient, email: string, full_name: string, pw: string) {
  const r = await db.auth.admin.createUser({ email, password: pw, email_confirm: true, user_metadata: { full_name } });
  if (r.error || !r.data.user) throw new Error(`create ${email}: ${r.error?.message}`);
  await db.from('profiles').update({ full_name }).eq('id', r.data.user.id);
  return r.data.user.id;
}

/** A small illustrated "photo" (SVG) so the demo has pictures without shipping real children's photos. */
function drawing(hue: number, label: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
<rect width="800" height="600" fill="hsl(${hue} 70% 92%)"/><circle cx="640" cy="120" r="70" fill="#F6C343"/>
<rect x="120" y="330" width="120" height="120" rx="8" fill="hsl(${hue} 65% 55%)"/><rect x="250" y="330" width="120" height="120" rx="8" fill="hsl(${(hue + 120) % 360} 65% 55%)"/>
<rect x="185" y="200" width="120" height="120" rx="8" fill="hsl(${(hue + 240) % 360} 65% 55%)"/><rect y="450" width="800" height="150" fill="#8BC48A"/>
<text x="400" y="560" font-family="sans-serif" font-size="36" text-anchor="middle" fill="#1F4D41">${label}</text></svg>`;
}

/** Replaces any existing demo with a fresh one dated today. Uses a service-role client. */
export async function seedDemo(db: SupabaseClient, password: string): Promise<{ children: number }> {
  if (password.length < 8) throw new Error('DEMO_PASSWORD must be at least 8 characters.');
  await removeDemo(db);

  const now = new Date();
  const today = dayIn(TZ, now);
  const ago = (min: number) => new Date(now.getTime() - min * 60000).toISOString();
  const dayStart = dayBounds(today, TZ).start.getTime();
  // Clamp "minutes ago" so nothing lands before today's local midnight, whatever time the seed runs.
  const agoToday = (min: number) => new Date(Math.max(dayStart + 60000, now.getTime() - min * 60000)).toISOString();

  const id: Record<string, string> = {};
  for (const a of DEMO_ACCOUNTS) id[a.key] = await user(db, a.email, a.name, password);
  for (const s of EXTRA_STAFF) id[s.email] = await user(db, s.email, s.name, crypto.randomUUID());

  const brightStar = check(await db.rpc('create_organization', { p_owner: id.owner, p_org_name: ORG, p_school_name: SCHOOL_1, p_timezone: TZ }), 'org') as string;
  const { data: org } = await db.from('schools').select('org_id').eq('id', brightStar).single();
  check(await db.from('schools').update({ require_photo_approval: true }).eq('id', brightStar), 'school');
  const river = check(await db.from('schools').insert({ org_id: org!.org_id, name: 'Riverside campus', timezone: TZ, address: '45 River Rd' }).select('id').single(), 'school 2').id;

  check(await db.from('school_staff').insert([
    { school_id: brightStar, profile_id: id.director, role: 'director' },
    { school_id: brightStar, profile_id: id.teacher, role: 'teacher' },
    { school_id: brightStar, profile_id: id['maria.demo@example.com'], role: 'teacher' },
    { school_id: river, profile_id: id['sam.demo@example.com'], role: 'director' },
  ]), 'staff');

  const rooms = check(await db.from('classrooms').insert([
    { school_id: brightStar, name: 'Infants', age_group: 'infant', ratio: 4, capacity: 8, diaper_interval_min: 120, bottle_interval_min: 180 },
    { school_id: brightStar, name: 'Toddlers', age_group: 'toddler', ratio: 6, capacity: 12, diaper_interval_min: 150 },
    { school_id: brightStar, name: 'Preschool', age_group: 'preschool', ratio: 10, capacity: 20 },
    { school_id: river, name: 'Toddlers', age_group: 'toddler', ratio: 6, capacity: 12, diaper_interval_min: 150 },
    { school_id: river, name: 'Pre-K', age_group: 'preschool', ratio: 10, capacity: 20 },
  ]).select('id, school_id, name'), 'classrooms');
  const room = (school: string, name: string) => rooms.find((r) => r.school_id === school && r.name === name)!.id;

  const yearsAgo = (y: number, m = 0) => addDays(today, -Math.round(y * 365 + m * 30.4));
  const kidRows = [
    // Bright Star: Infants
    ['Aarav', 'Shah', brightStar, room(brightStar, 'Infants'), yearsAgo(0, 9), null],
    ['Leo', 'Martinez', brightStar, room(brightStar, 'Infants'), yearsAgo(0, 7), null],
    ['Nora', 'Kim', brightStar, room(brightStar, 'Infants'), yearsAgo(0, 11), 'Dairy (formula only)'],
    ['Eli', 'Johnson', brightStar, room(brightStar, 'Infants'), yearsAgo(1, 1), null],
    // Bright Star: Toddlers
    ...['Ava Brooks', 'Mateo Garcia', 'Zoe Chen', 'Liam Walker', 'Isla Patel', 'Noah Rivera', 'Maya Thompson'].map((n, i) =>
      [n.split(' ')[0], n.split(' ')[1], brightStar, room(brightStar, 'Toddlers'), yearsAgo(1, 6 + i), i === 2 ? 'Peanuts (EpiPen in office)' : null]),
    // Bright Star: Preschool
    ['Mira', 'Shah', brightStar, room(brightStar, 'Preschool'), yearsAgo(4, 2), null],
    ...['Owen Davis', 'Lucy Nguyen', 'Ezra Cohen', 'Hazel Wright', 'Kai Robinson'].map((n, i) =>
      [n.split(' ')[0], n.split(' ')[1], brightStar, room(brightStar, 'Preschool'), yearsAgo(3, 4 + i), i === 1 ? 'Eggs' : null]),
    // Riverside
    ...['Ruby Scott', 'Theo Adams', 'Ivy Baker', 'Felix Hall', 'Luna Young'].map((n, i) =>
      [n.split(' ')[0], n.split(' ')[1], river, room(river, 'Toddlers'), yearsAgo(1, 8 + i), null]),
    ...['Jack Allen', 'Stella King', 'Miles Green', 'Aria Hill', 'Ezekiel Moore', 'Clara Lewis'].map((n, i) =>
      [n.split(' ')[0], n.split(' ')[1], river, room(river, 'Pre-K'), yearsAgo(4, i), null]),
  ] as const;
  const kids = check(await db.from('children').insert(kidRows.map(([first_name, last_name, school_id, classroom_id, birth_date, allergies]) => ({
    first_name, last_name, school_id, classroom_id, birth_date, allergies, status: 'enrolled', start_date: addDays(today, -200),
    medical_notes: allergies?.startsWith('Peanuts') ? 'Epinephrine auto-injector in the front office. Call parent after use.' : null,
  }))).select('id, first_name, last_name, school_id, classroom_id'), 'children');
  const kid = (first: string, last: string) => kids.find((k) => k.first_name === first && k.last_name === last)!;
  const aarav = kid('Aarav', 'Shah'), mira = kid('Mira', 'Shah'), zoe = kid('Zoe', 'Chen');

  check(await db.from('children').insert([
    { school_id: brightStar, first_name: 'Henry', last_name: 'Ortiz', status: 'waitlist', classroom_id: room(brightStar, 'Infants'), birth_date: yearsAgo(0, 3) },
    { school_id: brightStar, first_name: 'Willow', last_name: 'Price', status: 'waitlist', classroom_id: room(brightStar, 'Toddlers'), birth_date: yearsAgo(1, 4) },
    { school_id: river, first_name: 'Oscar', last_name: 'Reed', status: 'waitlist', classroom_id: room(river, 'Pre-K'), birth_date: yearsAgo(3, 9) },
  ]), 'waitlist');

  check(await db.from('guardians').insert([
    { child_id: aarav.id, profile_id: id.parent, relationship: 'mother', access: 'full', video_approved: true },
    { child_id: mira.id, profile_id: id.parent, relationship: 'mother', access: 'full', video_approved: true },
    { child_id: aarav.id, profile_id: id.grandparent, relationship: 'grandfather', access: 'video_only', video_approved: true },
    { child_id: zoe.id, profile_id: id['jordan.demo@example.com'], relationship: 'father', access: 'full', video_approved: false },
  ]), 'guardians');
  check(await db.from('pickups').insert([
    { child_id: aarav.id, name: 'Raj Shah', relationship: 'father', phone: '(555) 201-3344', can_pickup: true, is_emergency_contact: true },
    { child_id: mira.id, name: 'Raj Shah', relationship: 'father', phone: '(555) 201-3344', can_pickup: true, is_emergency_contact: true },
    { child_id: mira.id, name: 'Anita Desai', relationship: 'aunt', phone: '(555) 410-9921', can_pickup: false, is_emergency_contact: true },
    { child_id: zoe.id, name: 'Wei Chen', relationship: 'mother', phone: '(555) 777-1200', can_pickup: true, is_emergency_contact: true },
  ]), 'pickups');

  // Attendance: most children are in. One Toddler was never checked out yesterday (an alert to resolve).
  const present = kids.filter((_, i) => i % 7 !== 6);
  check(await db.from('attendance').insert(present.map((k, i) => ({
    child_id: k.id, school_id: k.school_id, day: today, check_in_at: agoToday(240 - (i % 5) * 15), check_in_by: id.teacher,
    dropped_off_by: k.id === aarav.id || k.id === mira.id ? 'Priya Shah' : null,
  }))), 'attendance');
  const liam = kid('Liam', 'Walker');
  check(await db.from('attendance').insert({ child_id: liam.id, school_id: brightStar, day: addDays(today, -1),
    check_in_at: new Date(dayBounds(addDays(today, -1), TZ).start.getTime() + 8 * 3.6e6).toISOString(), check_in_by: id.teacher }), 'stale attendance');

  // Shifts: Infants covered; Toddlers has 7 children but only one teacher (1:6) → ratio alert.
  check(await db.from('shifts').insert([
    { school_id: brightStar, profile_id: id.teacher, classroom_id: room(brightStar, 'Infants'), clock_in_at: agoToday(250) },
    { school_id: brightStar, profile_id: id['maria.demo@example.com'], classroom_id: room(brightStar, 'Toddlers'), clock_in_at: agoToday(250) },
    { school_id: brightStar, profile_id: id.director, classroom_id: null, clock_in_at: agoToday(260) },
    { school_id: river, profile_id: id['sam.demo@example.com'], classroom_id: room(river, 'Pre-K'), clock_in_at: agoToday(250) },
  ]), 'shifts');

  // Upload two illustrated "photos".
  const upload = async (child: { id: string; school_id: string }, hue: number, label: string) => {
    const path = `${child.school_id}/${child.id}/${crypto.randomUUID()}.svg`;
    check(await db.storage.from('media').upload(path, new Blob([drawing(hue, label)], { type: 'image/svg+xml' }), { contentType: 'image/svg+xml' }), 'upload');
    return path;
  };
  const photo1 = await upload(aarav, 150, 'Tummy time with blocks!');
  const photo2 = await upload(mira, 30, 'Building a tower');
  const photoPending = await upload(mira, 260, 'Art time (awaiting approval)');

  // Montessori tables exist once 0004_montessori.sql has been run; until then the demo seeds as before.
  const montessori = !(await db.from('curriculum_areas').select('id').limit(1)).error;
  const act = (child: { id: string; school_id: string }, type: string, min: number, details: object = {}, note: string | null = null, extra: object = {}) =>
    ({ child_id: child.id, school_id: child.school_id, type, occurred_at: agoToday(min), details, note, created_by: id.teacher, ...extra });
  const leo = kid('Leo', 'Martinez'), nora = kid('Nora', 'Kim'), eli = kid('Eli', 'Johnson');
  check(await db.from('activities').insert([
    act(aarav, 'bottle', 200, { ounces: 5, contents: 'breast milk' }),
    act(aarav, 'diaper', 190, { kind: 'wet' }),
    act(aarav, 'nap_start', 150), act(aarav, 'nap_end', 95),
    act(aarav, 'photo', 80, {}, 'Tummy time with blocks!', { photo_path: photo1 }),
    act(aarav, 'diaper', 60, { kind: 'BM' }),
    act(aarav, 'bottle', 45, { ounces: 4, contents: 'breast milk' }),
    act(aarav, 'observation', 30, { domain: 'gross motor' }, 'Rolled from tummy to back twice on his own!'),
    act(leo, 'bottle', 170, { ounces: 6, contents: 'formula' }), act(leo, 'diaper', 165, { kind: 'wet' }), // diaper overdue
    act(nora, 'bottle', 120, { ounces: 5, contents: 'formula' }), act(nora, 'diaper', 70, { kind: 'wet' }), act(nora, 'nap_start', 25),
    act(eli, 'meal', 140, { meal_type: 'am snack', amount: 'most', food: 'banana, puffs' }), act(eli, 'diaper', 100, { kind: 'wet + BM' }),
    act(mira, 'meal', 180, { meal_type: 'breakfast', amount: 'all', food: 'oatmeal, berries' }),
    act(mira, 'potty', 120, { kind: 'success' }),
    act(mira, 'photo', 90, {}, 'Mira built the tallest tower in class today.', { photo_path: photo2 }),
    act(mira, 'photo', 40, {}, 'Painting with watercolors', { photo_path: photoPending, approved: false }),
    act(mira, 'observation', 35, { domain: 'language' }, 'Retold "The Very Hungry Caterpillar" in order to her friends.'),
    act(mira, 'meal', 20, { meal_type: 'lunch', amount: 'some', food: 'pasta, peas' }),
    ...present.filter((k) => k.classroom_id === room(brightStar, 'Toddlers')).map((k, i) => act(k, 'diaper', 60 + i * 10, { kind: 'wet' })),
    // Rows differ in which optional fields they set; let the others take column defaults (e.g. approved = true).
  ].filter((a) => !(montessori && a.type === 'observation')), { defaultToNull: false }), 'activities');

  check(await db.from('messages').insert([
    { school_id: brightStar, child_id: aarav.id, sender_id: id.parent, body: 'Morning! Aarav was up a lot last night, so he may want an early nap.', created_at: agoToday(230) },
    { school_id: brightStar, child_id: aarav.id, sender_id: id.teacher, body: 'Thanks for letting us know! He went down at 9:30 and slept nearly an hour.', created_at: agoToday(90) },
    { school_id: brightStar, child_id: mira.id, sender_id: id.director, body: 'Reminder: Mira’s class field trip form is due Friday.', created_at: agoToday(300) },
  ]), 'messages');

  check(await db.from('announcements').insert([
    { school_id: brightStar, kind: 'info', title: 'Picture day is Friday', body: 'Photographers arrive at 9am. Order forms are in your child’s cubby.', created_by: id.director },
    { school_id: brightStar, kind: 'closure', title: 'Closed Monday for staff training', body: 'Both campuses are closed next Monday for CPR recertification.', created_by: id.owner },
    { school_id: river, kind: 'closure', title: 'Closed Monday for staff training', body: 'Both campuses are closed next Monday for CPR recertification.', created_by: id.owner },
  ]), 'announcements');

  // Billing: monthly plans; last month mostly paid on time, a few overdue.
  const first = (offsetMonths: number) => { const d = new Date(`${today.slice(0, 7)}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + offsetMonths); return d.toISOString().slice(0, 10); };
  const tuition = (k: { classroom_id: string | null }) => {
    const n = rooms.find((r) => r.id === k.classroom_id)?.name;
    return n === 'Infants' ? 185000 : n === 'Toddlers' ? 160000 : 135000;
  };
  check(await db.from('billing_plans').insert(kids.map((k) => ({
    school_id: k.school_id, child_id: k.id, description: 'Monthly tuition', amount_cents: tuition(k), frequency: 'monthly', next_bill_date: first(1), due_days: 5,
  }))), 'plans');
  const overdue = new Set([kid('Owen', 'Davis').id, kid('Felix', 'Hall').id, kid('Noah', 'Rivera').id]);
  const invoices = kids.flatMap((k, i) => [-2, -1, 0].map((m) => {
    const issued = first(m), due = addDays(issued, 5);
    const unpaid = m === 0 ? (due >= today || overdue.has(k.id)) : (m === -1 && k.id === kid('Felix', 'Hall').id);
    const late = i % 6 === 0;
    return {
      school_id: k.school_id, child_id: k.id, description: `Monthly tuition (${issued})`, amount_cents: tuition(k), issued_on: issued, due_on: due,
      status: unpaid ? 'open' : 'paid', paid_at: unpaid ? null : `${addDays(due, late ? 4 : -1)}T17:00:00Z`, paid_method: unpaid ? null : i % 3 ? 'ACH' : 'card',
    };
  }));
  check(await db.from('invoices').insert(invoices), 'invoices');

  check(await db.from('certifications').insert([
    { school_id: brightStar, profile_id: id.teacher, name: 'Pediatric CPR', expires_on: addDays(today, 20) },
    { school_id: brightStar, profile_id: id.teacher, name: 'First Aid', expires_on: addDays(today, 300) },
    { school_id: brightStar, profile_id: id.director, name: 'Director credential', expires_on: addDays(today, 500) },
    { school_id: brightStar, profile_id: id['maria.demo@example.com'], name: 'Pediatric CPR', expires_on: addDays(today, 180) },
    { school_id: river, profile_id: id['sam.demo@example.com'], name: 'First Aid', expires_on: addDays(today, -12) },
  ]), 'certs');

  // Public test streams stand in for classroom cameras. Demo windows are always open.
  const cams = check(await db.from('cameras').insert([
    { school_id: brightStar, classroom_id: room(brightStar, 'Infants'), name: 'Infant room', stream_url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8' },
    { school_id: brightStar, classroom_id: null, name: 'Playground', stream_url: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8' },
    { school_id: brightStar, classroom_id: room(brightStar, 'Preschool'), name: 'Preschool room', stream_url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8' },
  ]).select('id'), 'cameras');
  check(await db.from('video_windows').insert(cams.map((c) => ({ camera_id: c.id, days: [0, 1, 2, 3, 4, 5, 6], start_time: '00:00', end_time: '23:59:59' }))), 'windows');

  if (montessori) {
    await seedMontessori(db, {
      orgId: org!.org_id, school: brightStar, today, now,
      rooms: { infants: room(brightStar, 'Infants'), toddlers: room(brightStar, 'Toddlers'), primary: room(brightStar, 'Preschool') },
      kids: kids.filter((k) => k.school_id === brightStar), guides: [id.teacher, id['maria.demo@example.com'], id.director], parent: id.parent,
    });
  }

  await seedOperations(db, { school: brightStar, today, now, parent: id.parent, director: id.director, kids: kids.filter((k) => k.school_id === brightStar),
    preschool: room(brightStar, 'Preschool') });

  return { children: kids.length };
}

/** A small grayscale PNG of a handwritten-looking squiggle, for the demo's signed forms. */
function signaturePng(seed: number): string {
  const w = 240, h = 70, raw = Buffer.alloc((w + 1) * h, 255);
  for (let y = 0; y < h; y++) raw[y * (w + 1)] = 0; // filter byte "none" per row
  const dot = (x: number, y: number) => { for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const X = Math.round(x) + dx, Y = Math.round(y) + dy; if (X >= 0 && X < w && Y >= 0 && Y < h) raw[Y * (w + 1) + 1 + X] = 30; } };
  for (let t = 0; t < 1; t += 0.0015) dot(15 + t * 205, 38 + Math.sin(t * (18 + seed) + seed) * 14 * Math.sin(t * 3.1) - (t > 0.8 ? (t - 0.8) * 40 : 0));
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    let c = ~0; for (const b of body) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
    const crc = Buffer.alloc(4); crc.writeUInt32BE(~c >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 0;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  return `data:image/png;base64,${png.toString('base64')}`;
}

/**
 * Operations (0007_operations.sql): forms with a few signed, health records with gaps for the dashboard,
 * check-in questions and the demo parent's PIN, and an admissions pipeline. Skipped before 0007 is run.
 */
async function seedOperations(db: SupabaseClient, o: {
  school: string; today: string; now: Date; parent: string; director: string; preschool: string;
  kids: { id: string; first_name: string; last_name: string; classroom_id: string | null }[];
}) {
  const probe = await db.from('form_templates').select('id').limit(1);
  if (probe.error) return;
  const kid = (first: string) => o.kids.find((k) => k.first_name === first)!;
  const hoursAgo = (h: number) => new Date(o.now.getTime() - h * 3600e3).toISOString();

  // Forms: the four ready-made ones; the field trip goes to Preschool, photo consent to everyone.
  const forms = check(await db.from('form_templates').insert(STARTER_FORMS.map((f) => ({ school_id: o.school, ...f, fields: f.fields, created_by: o.director })))
    .select('id, kind, title, fields'), 'forms');
  const trip = forms.find((f) => f.kind === 'permission')!, photo = forms.find((f) => f.kind === 'photo_consent')!;
  const preschool = o.kids.filter((k) => k.classroom_id === o.preschool);
  const tripReqs = check(await db.from('form_requests').insert(preschool.map((k) => ({ school_id: o.school, form_id: trip.id, child_id: k.id, due_on: addDays(o.today, 5), requested_by: o.director, created_at: hoursAgo(72) })))
    .select('id, child_id'), 'trip requests');
  const photoReqs = check(await db.from('form_requests').insert(o.kids.map((k) => ({ school_id: o.school, form_id: photo.id, child_id: k.id, due_on: addDays(o.today, -3), requested_by: o.director, created_at: hoursAgo(24 * 20) })))
    .select('id, child_id'), 'photo requests');
  const sign = async (req: { id: string; child_id: string }, f: typeof trip, answers: Record<string, string>, signer: string, at: number, seed: number) =>
    check(await db.from('form_responses').insert({ request_id: req.id, school_id: o.school, child_id: req.child_id, kind: f.kind, form_title: f.title, fields: f.fields,
      answers, signature_name: signer, signature_image: signaturePng(seed), signed_by: null, signer_name: signer, signed_at: hoursAgo(at) }), 'signed form');
  // Mira's field trip form is left for the demo parent to sign.
  const tripSigners: Record<string, string> = { Lucy: 'Linh Nguyen', Ezra: 'Dana Cohen', Hazel: 'Tom Wright' };
  for (const r of tripReqs) { const k = o.kids.find((x) => x.id === r.child_id)!; if (tripSigners[k.first_name]) await sign(r, trip, { may_attend: 'yes', notes: k.first_name === 'Lucy' ? 'Please pack her sun hat.' : '' }, tripSigners[k.first_name], 20 + k.first_name.length, k.first_name.length); }
  // Photo consent: most families said yes; Owen's family said no (so his photos can't be posted); a few haven't answered.
  for (const r of photoReqs) {
    const k = o.kids.find((x) => x.id === r.child_id)!;
    if (['Ava', 'Mateo', 'Kai', 'Nora'].includes(k.first_name)) continue;
    const consent = k.first_name === 'Owen' ? 'no' : 'yes';
    const signer = k.last_name === 'Shah' ? 'Priya Shah' : `${k.first_name === 'Owen' ? 'Rachel' : 'Parent'} ${k.last_name}`;
    await sign(r, photo, { consent }, signer, 24 * 15 - k.first_name.length, k.first_name.length + 3);
    await db.from('children').update({ photo_consent: consent === 'yes' }).eq('id', k.id);
  }

  // Health records: immunizations and a physical are required; a few are missing, expiring or expired.
  check(await db.from('schools').update({ required_health: ['immunization', 'physical'], checkin_questions: [
    'Has your child had a fever of 100.4°F or higher in the last 24 hours?',
    'Has your child vomited or had diarrhea in the last 24 hours?',
  ], admissions_open: true, admissions_intro: 'Thank you for your interest in Bright Star! Tell us a little about your family. We’ll reply within two school days and invite you for a tour.' }).eq('id', o.school), 'school settings');
  const health: Record<string, unknown>[] = [];
  o.kids.forEach((k, i) => {
    if (k.first_name !== 'Leo') health.push({ school_id: o.school, child_id: k.id, kind: 'immunization', title: 'Immunization record', issued_on: addDays(o.today, -150 - i), expires_on: null, added_by: o.director });
    if (!['Leo', 'Isla'].includes(k.first_name)) {
      const expires = k.first_name === 'Noah' ? addDays(o.today, -6) : k.first_name === 'Hazel' ? addDays(o.today, 18) : addDays(o.today, 200 + i * 3);
      health.push({ school_id: o.school, child_id: k.id, kind: 'physical', title: 'Annual physical', issued_on: addDays(expires, -365), expires_on: expires, added_by: k.last_name === 'Shah' ? o.parent : o.director });
    }
  });
  health.push({ school_id: o.school, child_id: kid('Zoe').id, kind: 'allergy_plan', title: 'Peanut allergy action plan', issued_on: addDays(o.today, -40), expires_on: addDays(o.today, 325), notes: 'EpiPen in the front office.', added_by: o.director });
  check(await db.from('health_records').insert(health), 'health records');

  // Check-in: the demo parent's PIN, and some of this morning's arrivals came through the kiosk.
  await db.from('family_pins').insert({ profile_id: o.parent, school_id: o.school, pin_hash: createHash('sha256').update(`${o.school}:${DEMO_KIOSK_PIN}`).digest('hex') });
  await db.from('attendance').update({ check_in_method: 'kiosk' }).eq('school_id', o.school).eq('day', o.today).in('child_id', o.kids.filter((_, i) => i % 3 === 0).map((k) => k.id));

  // Admissions: inquiries at every stage, tour times next week (one booked), a ranked waitlist.
  const start = (months: number) => addDays(o.today, months * 30);
  const apps = check(await db.from('applicants').insert([
    { school_id: o.school, stage: 'inquiry', child_first: 'Sofia', child_last: 'Alvarez', birth_date: addDays(o.today, -365 * 3 - 40), desired_start: start(3), program: 'Preschool', parent_name: 'Carmen Alvarez', email: 'carmen.alvarez@example.com', phone: '555-0110', message: 'We are moving to the area in the spring. Do you have part-time places?', created_at: hoursAgo(5) },
    { school_id: o.school, stage: 'inquiry', child_first: 'Benji', child_last: 'Okafor', birth_date: addDays(o.today, -300), desired_start: start(2), program: 'Infants', parent_name: 'Ada Okafor', email: 'ada.okafor@example.com', created_at: hoursAgo(30) },
    { school_id: o.school, stage: 'tour', child_first: 'Hana', child_last: 'Sato', birth_date: addDays(o.today, -365 * 2 - 100), desired_start: start(1), program: 'Toddlers', parent_name: 'Yuki Sato', email: 'yuki.sato@example.com', created_at: hoursAgo(24 * 6) },
    { school_id: o.school, stage: 'offer', child_first: 'Leah', child_last: 'Friedman', birth_date: addDays(o.today, -365 * 3 - 200), desired_start: start(1), program: 'Preschool', parent_name: 'Ben Friedman', email: 'ben.friedman@example.com', created_at: hoursAgo(24 * 21) },
    { school_id: o.school, stage: 'waitlist', waitlist_rank: 1000, child_first: 'Max', child_last: 'Becker', birth_date: addDays(o.today, -400), desired_start: start(4), program: 'Toddlers', parent_name: 'Anna Becker', email: 'anna.becker@example.com', created_at: hoursAgo(24 * 40) },
    { school_id: o.school, stage: 'waitlist', waitlist_rank: 2000, child_first: 'Ruby', child_last: 'Lam', birth_date: addDays(o.today, -200), desired_start: start(5), program: 'Infants', parent_name: 'Kevin Lam', email: 'kevin.lam@example.com', created_at: hoursAgo(24 * 35) },
  ]).select('id, child_first'), 'applicants');
  const app = (first: string) => apps.find((a) => a.child_first === first)!.id;
  const nextWeek = mondayOf(addDays(o.today, 7));
  const slots = check(await db.from('tour_slots').insert([
    { school_id: o.school, starts_at: localToUtc(nextWeek, '09:30', TZ).toISOString(), minutes: 30, capacity: 3 },
    { school_id: o.school, starts_at: localToUtc(addDays(nextWeek, 2), '09:30', TZ).toISOString(), minutes: 30, capacity: 3 },
    { school_id: o.school, starts_at: localToUtc(addDays(nextWeek, 3), '15:30', TZ).toISOString(), minutes: 45, capacity: 2 },
  ]).select('id'), 'tour slots');
  check(await db.from('tour_bookings').insert({ applicant_id: app('Hana'), slot_id: slots[0].id }), 'tour booking');
  check(await db.from('applicant_notes').insert([
    { applicant_id: app('Leah'), author_id: o.director, body: 'Lovely tour. Offered a 5-day Primary place starting next month; waiting to hear back.', created_at: hoursAgo(24 * 7) },
    { applicant_id: app('Max'), author_id: o.director, body: 'Needs full-time toddler place. Sibling of a former student.', created_at: hoursAgo(24 * 40) },
  ]), 'applicant notes');
}

/** n school days (Mon–Fri) before `day`. */
function weekdaysBack(day: string, n: number): string {
  let d = day;
  while (n > 0) { d = addDays(d, -1); const w = new Date(`${d}T12:00:00Z`).getUTCDay(); if (w !== 0 && w !== 6) n--; }
  return d;
}

/**
 * Bright Star as a Montessori school: classroom levels, the starter curriculum, about eight weeks of lesson
 * records for Primary and Toddlers, and observations (some shared with families, some private).
 * Kai's last new presentation is 16 school days back, so the dashboard shows the lesson-coverage reminder.
 */
async function seedMontessori(db: SupabaseClient, o: {
  orgId: string; school: string; today: string; now: Date;
  rooms: { infants: string; toddlers: string; primary: string };
  kids: { id: string; first_name: string; last_name: string; classroom_id: string | null }[]; guides: string[]; parent: string;
}) {
  check(await db.from('schools').update({ program_type: 'montessori', montessori: { staff_title: 'Guide', coverage_days: 10, use_represent: true } }).eq('id', o.school), 'montessori school');
  for (const [room, level] of [[o.rooms.infants, 'nido'], [o.rooms.toddlers, 'toddler'], [o.rooms.primary, 'primary']] as const) {
    check(await db.from('classrooms').update({ program_level: level }).eq('id', room), 'classroom level');
  }
  // Extras from 0005_montessori_details.sql (ignored when it hasn't been run): ages per room, Lead / Assistant Guide.
  for (const [room, ages] of [[o.rooms.infants, '0–15 mo'], [o.rooms.toddlers, '15 mo–3'], [o.rooms.primary, '3–6']] as const) {
    await db.from('classrooms').update({ age_range: ages }).eq('id', room);
  }
  await db.from('school_staff').update({ guide_role: 'lead' }).eq('school_id', o.school).eq('profile_id', o.guides[0]);
  await db.from('school_staff').update({ guide_role: 'assistant' }).eq('school_id', o.school).eq('profile_id', o.guides[1]);
  for (const level of ['primary', 'toddler'] as const) {
    const r = await installStarter(db, o.orgId, level);
    if (r.error) throw new Error(`Seeding curriculum: ${r.error}`);
  }
  const { data: areas } = await db.from('curriculum_areas').select('id, name, program_level, sort').eq('org_id', o.orgId).order('sort');
  const { data: lessons } = await db.from('lessons').select('id, area_id, name, sort').eq('org_id', o.orgId).order('sort');
  const inArea = (level: string, area: string) => {
    const a = (areas ?? []).find((x) => x.program_level === level && x.name === area)!;
    return (lessons ?? []).filter((l) => l.area_id === a.id);
  };
  const lessonId = (level: string, area: string, name: string) => inArea(level, area).find((l) => l.name === name)!.id;

  const rows: Record<string, unknown>[] = [];
  const rec = (child: string, lesson: string, status: string, back: number, guide: string, note: string | null = null) => {
    if (back < 0) return;
    rows.push({ school_id: o.school, child_id: child, lesson_id: lesson, status, recorded_on: weekdaysBack(o.today, back), guide_id: guide, note,
      created_at: new Date(`${weekdaysBack(o.today, back)}T17:00:00Z`).toISOString() });
  };

  // Primary: each child works through the first few lessons of every area, at their own pace.
  const primary = o.kids.filter((k) => k.classroom_id === o.rooms.primary);
  const PRIMARY_AREAS = ['Practical Life', 'Grace and Courtesy', 'Sensorial', 'Language', 'Mathematics', 'Cultural'];
  primary.forEach((k, c) => {
    const extra = k.first_name === 'Kai' ? 16 : 0;      // Kai: nothing new for 16 school days
    const ahead = k.first_name === 'Mira' ? 3 : 0;       // Mira (the demo parent's child) has the richest history
    PRIMARY_AREAS.forEach((area, a) => {
      const ls = inArea('primary', area);
      const depth = Math.min(ls.length, 2 + ((c * 3 + a * 5) % 3) + ahead);
      // Cultural has had no new presentations for about a month, so the Lessons page shows the planning note.
      const last = 1 + ((c + a) % 7) + extra + (area === 'Cultural' ? 22 : 0);
      for (let j = 0; j < depth; j++) {
        const presented = last + (depth - 1 - j) * 6;
        const guide = o.guides[(c + j) % 2];
        rec(k.id, ls[j].id, 'presented', presented, guide);
        if (j < depth - 1) {
          rec(k.id, ls[j].id, 'practicing', presented - 2, guide);
          if (presented - 8 > extra) rec(k.id, ls[j].id, 'mastered', presented - 8, guide);
        }
      }
    });
  });
  const owen = primary.find((k) => k.first_name === 'Owen');
  if (owen) {
    const beads = lessonId('primary', 'Mathematics', 'Golden beads: introduction');
    rec(owen.id, beads, 'presented', 9, o.guides[0]);
    rec(owen.id, beads, 'represent', 3, o.guides[0], 'Lost interest after counting units; re-present with smaller quantities.');
  }

  // Toddlers: a couple of recent lessons each, so the whole room counts as using lesson records.
  const toddlers = o.kids.filter((k) => k.classroom_id === o.rooms.toddlers);
  toddlers.forEach((k, i) => {
    const self = inArea('toddler', 'Care of Self'), env = inArea('toddler', 'Care of the Environment');
    rec(k.id, self[i % self.length].id, 'presented', 2 + (i % 5), o.guides[1]);
    rec(k.id, self[i % self.length].id, 'practicing', 1 + (i % 3), o.guides[1]);
    rec(k.id, env[i % env.length].id, 'presented', 6 + (i % 4), o.guides[1]);
  });
  // Infants (Nido) don't use lesson records in the demo, so they never trigger the reminder.

  for (let i = 0; i < rows.length; i += 500) check(await db.from('lesson_records').insert(rows.slice(i, i + 500)), 'lesson records');

  // Observations: private by default; families see only the ones shared with them.
  const kid = (first: string) => o.kids.find((k) => k.first_name === first)!;
  const hoursAgo = (h: number) => new Date(o.now.getTime() - h * 3.6e6).toISOString();
  const obsPhoto = async (hue: number, label: string) => {
    const path = `${o.school}/obs/${crypto.randomUUID()}.svg`;
    check(await db.storage.from('media').upload(path, new Blob([drawing(hue, label)], { type: 'image/svg+xml' }), { contentType: 'image/svg+xml' }), 'upload');
    return path;
  };
  const obs: { kids: string[]; body: string; tags: string[]; lesson?: string; shared: boolean; at: string; author: string; photo?: string; pending?: boolean }[] = [
    { kids: ['Mira'], shared: true, at: hoursAgo(1), author: o.guides[0], tags: ['concentration', 'language'], lesson: lessonId('primary', 'Language', 'Moveable alphabet'),
      body: 'Worked with the moveable alphabet for about 40 minutes, building “cat”, “sun” and “map”. She sounded out each word, then put the box back on the shelf without being asked.' },
    { kids: ['Mira'], shared: true, at: hoursAgo(26), author: o.guides[0], tags: ['language'], body: 'Retold “The Very Hungry Caterpillar” in order to her friends during circle.' },
    { kids: ['Mira', 'Lucy'], shared: true, at: hoursAgo(50), author: o.guides[1], tags: ['social', 'grace and courtesy'], lesson: lessonId('primary', 'Sensorial', 'Pink Tower'), photo: await obsPhoto(330, 'The Pink Tower'),
      body: 'Built the Pink Tower together, taking turns choosing the next cube. When it toppled they rebuilt it calmly and laughed.' },
    { kids: ['Owen'], shared: false, at: hoursAgo(28), author: o.guides[0], tags: ['concentration'], lesson: lessonId('primary', 'Mathematics', 'Golden beads: introduction'),
      body: 'Chose the golden beads three times this week but wandered off after counting the units. Try a smaller quantity and invite a friend.' },
    { kids: ['Kai'], shared: false, at: hoursAgo(4), author: o.guides[1], tags: ['choice of work'],
      body: 'Spent most of the work cycle watching others at the sensorial shelf. Offer him a new presentation tomorrow morning.' },
    { kids: ['Zoe'], shared: true, at: hoursAgo(5), author: o.guides[1], tags: ['independence', 'fine motor'], photo: await obsPhoto(200, 'Pouring water'), pending: true,
      body: 'Poured water from the small pitcher into her glass, noticed a spill and wiped it with the cloth, all by herself.' },
    { kids: ['Aarav'], shared: true, at: hoursAgo(0.5), author: o.guides[0], tags: ['gross motor'], body: 'Rolled from tummy to back twice on his own!' },
  ];
  for (const x of obs) {
    const row = check(await db.from('observations').insert({
      school_id: o.school, author_id: x.author, observed_at: x.at, body: x.body, tags: x.tags, lesson_id: x.lesson ?? null, shared_with_family: x.shared,
      media_path: x.photo ?? null, approved: !x.pending,
    }).select('id').single(), 'observation');
    check(await db.from('observation_children').insert(x.kids.map((n) => ({ observation_id: row.id, child_id: kid(n).id }))), 'observation children');
  }

  await seedReportsAndFamily(db, { ...o, records: rows as any[], lessons: lessons ?? [], areas: areas ?? [] });
}

/**
 * Milestone 2 (0006_montessori_reports.sql): a report template, this term's progress reports at every stage,
 * weekly plans, home journal entries, the school calendar and conferences. Skipped before 0006 is run.
 */
async function seedReportsAndFamily(db: SupabaseClient, o: {
  orgId: string; school: string; today: string; now: Date; rooms: { infants: string; toddlers: string; primary: string };
  kids: { id: string; first_name: string; last_name: string; classroom_id: string | null }[]; guides: string[]; parent: string;
  records: { child_id: string; lesson_id: string; status: any; recorded_on: string; created_at: string }[];
  lessons: { id: string; area_id: string; name: string; sort: number }[]; areas: { id: string; name: string; program_level: string; sort: number }[];
}) {
  const probe = await db.from('progress_reports').select('id').limit(1);
  if (probe.error) return; // 0006 not run yet: the rest of the demo still works.
  const [lead, assistant, head] = o.guides;
  const kid = (first: string) => o.kids.find((k) => k.first_name === first);
  const primaryAreas = o.areas.filter((a) => a.program_level === 'primary').sort((a, b) => a.sort - b.sort);
  const areaName = new Map(o.areas.map((a) => [a.id, a.name]));
  const lessonMap = new Map(o.lessons.map((l) => [l.id, { name: l.name, area: areaName.get(l.area_id) ?? '' }]));
  const sections = defaultSections(primaryAreas.map((a) => a.name));
  check(await db.from('report_templates').insert({ org_id: o.orgId, program_level: 'primary', name: 'Progress report', sections, family_note: true }), 'template');
  const { data: tpl } = await db.from('report_templates').select('id').eq('org_id', o.orgId).eq('program_level', 'primary').single();

  // This term's reports, at every stage of review.
  const terms = defaultTerms(o.today);
  const term = terms.find((t) => o.today >= t.start && o.today <= t.end) ?? terms[0];
  const content = (childId: string, text: Record<string, string>, note: string): ReportContent => {
    const sums = assembleSummary(o.records.filter((r) => r.child_id === childId), lessonMap, term.start, term.end);
    return {
      sections: sections.map((s) => ({ key: s.key, title: s.title, kind: s.kind, narrative: text[s.key] ?? text._default ?? '',
        ...(s.kind === 'area' ? { summary: sums.get(s.area ?? s.title) ?? { presented: [], practicing: [], mastered: [] } } : {}) })),
      family_note: note, photos: [],
    };
  };
  const MIRA: Record<string, string> = {
    'practical-life': 'Mira moves through the Practical Life shelf with real purpose. She carries trays with both hands, pours carefully, and wipes up any spill without being reminded. Her concentration during pouring work often lasts twenty minutes.',
    'grace-and-courtesy': 'Mira greets friends at the door and has become a gentle helper for newer children, showing them where materials belong. She waits for her turn and asks, “May I watch?” before joining someone else’s work.',
    'sensorial': 'Mira loves the Pink Tower and the Brown Stair and builds them with care, noticing when a cube or prism is out of order. She has started grading the Color Tablets by shade.',
    'language': 'Language is where Mira shines this term. She traces the Sandpaper Letters, says their sounds, and has begun building short words with the Moveable Alphabet, such as “cat”, “sun” and “map”.',
    'mathematics': 'Mira counts with the Number Rods and matches quantities to the Sandpaper Numerals. She is curious about the golden beads and often watches older friends at work with them.',
    'cultural': 'Mira enjoys the globe and the puzzle maps and asks many questions about animals and where they live.',
    'social-emotional': 'Mira is kind, confident and increasingly independent. She chooses her own work, follows it through, and returns materials to the shelf ready for the next person.',
  };
  const generic = (name: string): Record<string, string> => ({ _default: `${name} has been working steadily in this area and returns to favourite materials with growing concentration.` });
  const reports: { first: string; status: string; text: Record<string, string>; note: string }[] = [
    { first: 'Mira', status: 'published', text: MIRA, note: 'It has been a joy to watch Mira grow this term. She is building words with the Moveable Alphabet and is proud to read them back. At home, try a “sound hunt”: pick a sound like /m/ and look for things that begin with it around the house.' },
    { first: 'Lucy', status: 'approved', text: generic('Lucy'), note: 'Lucy has settled beautifully into the classroom and works with care and focus.' },
    { first: 'Owen', status: 'ready', text: generic('Owen'), note: 'Owen is full of curiosity and has found friends to work beside.' },
    { first: 'Kai', status: 'draft', text: {}, note: '' },
  ];
  for (const r of reports) {
    const k = kid(r.first);
    if (!k) continue;
    const row = check(await db.from('progress_reports').insert({
      school_id: o.school, child_id: k.id, template_id: tpl?.id ?? null, title: term.title, period_start: term.start, period_end: term.end,
      status: r.status, content: content(k.id, r.text, r.note), author_id: lead,
      approved_by: r.status === 'approved' || r.status === 'published' ? head : null,
      published_at: r.status === 'published' ? new Date(o.now.getTime() - 2 * 864e5).toISOString() : null,
    }).select('id').single(), 'report');
    if (r.first === 'Owen') check(await db.from('report_comments').insert({ report_id: row.id, author_id: lead, body: 'Ready for your review. I kept the Mathematics section short; happy to add more.' }), 'comment');
    if (r.first === 'Lucy') check(await db.from('report_comments').insert({ report_id: row.id, author_id: head, body: 'Lovely report. Approved; I’ll publish it with the rest of the class on Friday.' }), 'comment');
  }

  // This week's plans: the next lesson in Language and Mathematics for a few children.
  const week = mondayOf(o.today);
  const plans: Record<string, unknown>[] = [];
  for (const first of ['Mira', 'Owen', 'Kai', 'Lucy']) {
    const k = kid(first);
    if (!k) continue;
    const done = new Set(o.records.filter((r) => r.child_id === k.id).map((r) => r.lesson_id));
    for (const area of ['Language', 'Mathematics']) {
      const a = primaryAreas.find((x) => x.name === area);
      const next = o.lessons.filter((l) => l.area_id === a?.id && !done.has(l.id)).sort((x, y) => x.sort - y.sort)[0];
      if (next) plans.push({ school_id: o.school, child_id: k.id, lesson_id: next.id, week_start: week, guide_id: lead });
    }
  }
  if (plans.length) check(await db.from('lesson_plans').insert(plans), 'plans');

  // Home journal, from the demo parent.
  const hoursAgo = (h: number) => new Date(o.now.getTime() - h * 3.6e6).toISOString();
  const home = [
    { first: 'Mira', at: hoursAgo(14), body: 'Mira set the table for dinner all by herself and poured water for everyone. She was so proud!' },
    { first: 'Mira', at: hoursAgo(60), body: 'She found the letter “m” on the cereal box and said “mmm, like Mira”.' },
    { first: 'Aarav', at: hoursAgo(20), body: 'Aarav slept poorly last night (new tooth coming in). He may want an early nap today.' },
  ];
  for (const h of home) { const k = kid(h.first); if (k) check(await db.from('home_notes').insert({ school_id: o.school, child_id: k.id, author_id: o.parent, body: h.body, created_at: h.at }), 'home note'); }

  // The school calendar.
  const d = (n: number) => addDays(o.today, n);
  check(await db.from('calendar_events').insert([
    { school_id: o.school, kind: 'event', title: 'Primary walk to the library', classroom_id: o.rooms.primary, starts_on: d(5), ends_on: d(5), start_time: '09:30', end_time: '11:00', notes: 'Please send comfortable shoes.', created_by: head },
    { school_id: o.school, kind: 'conference', title: 'Family conference week', starts_on: d(7), ends_on: d(11), notes: 'Book a time with your child’s guide under Conferences.', created_by: head },
    { school_id: o.school, kind: 'closure', title: 'Staff training day (school closed)', starts_on: d(12), ends_on: d(12), created_by: head },
    { school_id: o.school, kind: 'event', title: 'Family picnic in the garden', starts_on: d(19), ends_on: d(19), start_time: '11:00', end_time: '13:00', notes: 'Bring a blanket; we’ll provide lemonade.', created_by: head },
    { school_id: o.school, kind: 'event', title: 'Toddler music morning', classroom_id: o.rooms.toddlers, starts_on: d(8), ends_on: d(8), start_time: '10:00', end_time: '10:45', created_by: head },
    { school_id: o.school, kind: 'deadline', title: 'Re-enrollment forms due', starts_on: d(25), ends_on: d(25), created_by: head },
  ]), 'calendar');

  // Conferences: six Primary times next week (Mira booked), and a past one with a shared summary.
  let day = d(7);
  while ([0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay())) day = addDays(day, 1);
  const first = localToUtc(day, '15:00', TZ).getTime();
  const slots = check(await db.from('conference_slots').insert(Array.from({ length: 6 }, (_, i) => ({
    school_id: o.school, classroom_id: o.rooms.primary, guide_id: lead, starts_at: new Date(first + i * 25 * 60000).toISOString(), minutes: 20, location: 'Primary classroom',
  }))).select('id, starts_at').order('starts_at'), 'slots');
  const mira = kid('Mira');
  if (mira && slots[1]) {
    check(await db.from('conference_slots').update({ child_id: mira.id, booked_by: o.parent, booked_at: hoursAgo(30),
      family_questions: 'How is Mira doing with friends? And what can we do at home to support her reading?' }).eq('id', slots[1].id), 'booking');
    const past = check(await db.from('conference_slots').insert({
      school_id: o.school, classroom_id: o.rooms.primary, guide_id: lead, starts_at: localToUtc(weekdaysBack(o.today, 25), '15:30', TZ).toISOString(),
      minutes: 20, location: 'Primary classroom', child_id: mira.id, booked_by: o.parent, booked_at: hoursAgo(24 * 40),
    }).select('id').single(), 'past conference');
    check(await db.from('conference_notes').insert({ slot_id: past.id, notes: 'Parents mentioned bedtime has been hard since the new baby. Watch for tiredness in the afternoon.' }), 'conference notes');
    check(await db.from('conference_summaries').insert({ slot_id: past.id, shared: true,
      summary: 'We talked about how Mira has settled into the Primary classroom and her love of the Sensorial materials. She chooses her work confidently and is starting to show interest in letters and sounds.',
      next_steps: 'At school: Sandpaper Letters and the first Moveable Alphabet lessons. At home: read together daily and play “I spy” with beginning sounds.' }), 'conference summary');
  }
}
