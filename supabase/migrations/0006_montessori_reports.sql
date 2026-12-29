-- KidHub Montessori reporting and families (PRD milestone M2). Run AFTER 0005_montessori_details.sql.
-- Paste the whole file into the Supabase SQL editor and Run. Safe to run again.
--
-- F7  Progress reports: templates per program level, reports with a Draft → Ready → Approved → Published
--     workflow, staff comments, immutable published versions (a correction is a new version).
-- F5  Weekly lesson plans (staff only).
-- F9  Family journal: home notes from families, seen by the child's family and the school's staff.
-- F10 School calendar, with a private subscribe link per family.
-- F8  Conferences: slots, family booking and questions, private notes, shared summary.

-- ───────────────────────── F7: progress reports ─────────────────────────
create table if not exists report_templates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  program_level text not null,
  name text not null check (length(name) between 1 and 120),
  -- [{ "key": "...", "title": "...", "kind": "area" | "text", "area": "<area name>"?, "prompt": "..."? }]
  sections jsonb not null default '[]'::jsonb check (jsonb_typeof(sections) = 'array'),
  family_note boolean not null default true,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (org_id, program_level, name)
);
alter table report_templates enable row level security;
drop policy if exists report_templates_read on report_templates;
drop policy if exists report_templates_write on report_templates;
create policy report_templates_read on report_templates for select using (is_org_staff(org_id));
create policy report_templates_write on report_templates for all using (is_org_admin(org_id)) with check (is_org_admin(org_id));

do $$ begin
  create type report_status as enum ('draft', 'ready', 'approved', 'published');
exception when duplicate_object then null; end $$;

create table if not exists progress_reports (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools (id) on delete cascade,
  child_id uuid not null references children (id) on delete cascade,
  template_id uuid references report_templates (id) on delete set null,
  title text not null check (length(title) between 1 and 120),
  period_start date not null,
  period_end date not null check (period_end >= period_start),
  status report_status not null default 'draft',
  -- { "sections": [{ "key", "title", "kind", "narrative", "ai": bool, "summary": { "presented": [...], "practicing": [...], "mastered": [...] } }],
  --   "family_note": "...", "family_note_ai": bool, "photos": ["<storage path>", ...] }
  content jsonb not null default '{}'::jsonb,
  version integer not null default 1,
  previous_id uuid references progress_reports (id) on delete set null,
  author_id uuid references profiles (id) on delete set null,
  approved_by uuid references profiles (id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists progress_reports_child on progress_reports (child_id, period_end desc);
create index if not exists progress_reports_school on progress_reports (school_id, period_end desc);
alter table progress_reports enable row level security;

-- Only the child's school; only directors approve or publish; published reports never change.
create or replace function progress_reports_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    -- A published report is kept, except when its child or school is being deleted (a cascade: by then
    -- the parent row is already gone), e.g. a family's records removed on request or the demo reset.
    if old.status = 'published' and exists (select 1 from children where id = old.child_id) then
      raise exception 'Published reports cannot be deleted';
    end if;
    return old;
  end if;
  if child_school(new.child_id) is distinct from new.school_id then
    raise exception 'The child is not at this school';
  end if;
  if tg_op = 'UPDATE' and old.status = 'published' then
    raise exception 'Published reports cannot be changed. Create a correction instead.';
  end if;
  if new.status in ('approved', 'published') and auth.uid() is not null and not is_admin(new.school_id)
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    raise exception 'Only the head of school can approve or publish reports';
  end if;
  if new.status = 'published' then
    new.published_at := coalesce(new.published_at, now());
    new.approved_by := coalesce(new.approved_by, auth.uid());
  end if;
  if new.status = 'approved' then new.approved_by := coalesce(auth.uid(), new.approved_by); end if;
  if new.previous_id is not null and not exists (
    select 1 from progress_reports p where p.id = new.previous_id and p.child_id = new.child_id and p.status = 'published') then
    raise exception 'A correction must follow a published report for the same child';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists progress_reports_guard on progress_reports;
create trigger progress_reports_guard before insert or update or delete on progress_reports
  for each row execute function progress_reports_guard();

drop policy if exists progress_reports_staff on progress_reports;
drop policy if exists progress_reports_family on progress_reports;
create policy progress_reports_staff on progress_reports for all using (is_staff(school_id)) with check (is_staff(school_id));
-- Families (full guardians) read published reports only.
create policy progress_reports_family on progress_reports for select using (status = 'published' and is_full_guardian(child_id));

create table if not exists report_comments (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references progress_reports (id) on delete cascade,
  author_id uuid not null references profiles (id) on delete cascade default auth.uid(),
  body text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists report_comments_report on report_comments (report_id, created_at);
alter table report_comments enable row level security;
create or replace function report_school(p_report uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select school_id from progress_reports where id = p_report;
$$;
drop policy if exists report_comments_staff on report_comments;
create policy report_comments_staff on report_comments for all
  using (is_staff(report_school(report_id)))
  with check (is_staff(report_school(report_id)) and author_id = auth.uid());

-- ───────────────────────── F5: weekly lesson plans ─────────────────────────
create table if not exists lesson_plans (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools (id) on delete cascade,
  child_id uuid not null references children (id) on delete cascade,
  lesson_id uuid not null references lessons (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  guide_id uuid references profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (child_id, lesson_id, week_start)
);
create index if not exists lesson_plans_week on lesson_plans (school_id, week_start);
alter table lesson_plans enable row level security;
drop policy if exists lesson_plans_staff on lesson_plans;
create policy lesson_plans_staff on lesson_plans for all
  using (is_staff(school_id))
  with check (is_staff(school_id) and child_school(child_id) = school_id
              and exists (select 1 from lessons l join schools s on s.org_id = l.org_id where l.id = lesson_id and s.id = school_id));

-- ───────────────────────── F9: family journal ─────────────────────────
create table if not exists home_notes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools (id) on delete cascade,
  child_id uuid not null references children (id) on delete cascade,
  author_id uuid not null references profiles (id) on delete cascade default auth.uid(),
  body text not null check (length(body) between 1 and 2000),
  media_path text,
  created_at timestamptz not null default now()
);
create index if not exists home_notes_child on home_notes (child_id, created_at desc);
create index if not exists home_notes_school on home_notes (school_id, created_at desc);
alter table home_notes enable row level security;
drop policy if exists home_notes_staff_read on home_notes;
drop policy if exists home_notes_family_read on home_notes;
drop policy if exists home_notes_family_write on home_notes;
drop policy if exists home_notes_family_delete on home_notes;
create policy home_notes_staff_read on home_notes for select using (is_staff(school_id));
create policy home_notes_family_read on home_notes for select using (is_full_guardian(child_id));
create policy home_notes_family_write on home_notes for insert
  with check (is_full_guardian(child_id) and author_id = auth.uid() and school_id = child_school(child_id)
              and (media_path is null or media_path like school_id::text || '/home/' || child_id::text || '/%'));
create policy home_notes_family_delete on home_notes for delete using (author_id = auth.uid());

-- Photos on home notes: <school_id>/home/<child_id>/<file>. Families upload and read for their own child;
-- staff access comes from media_staff_all (0001).
drop policy if exists media_family_home_insert on storage.objects;
drop policy if exists media_family_home_read on storage.objects;
drop policy if exists media_family_home_delete on storage.objects;
create policy media_family_home_insert on storage.objects for insert
  with check (bucket_id = 'media' and (storage.foldername(name))[2] = 'home'
              and is_full_guardian(safe_uuid((storage.foldername(name))[3]))
              and child_school(safe_uuid((storage.foldername(name))[3])) = safe_uuid((storage.foldername(name))[1]));
create policy media_family_home_read on storage.objects for select
  using (bucket_id = 'media' and (storage.foldername(name))[2] = 'home'
         and is_full_guardian(safe_uuid((storage.foldername(name))[3])));
-- A family removes its own photo (before deleting the journal entry that points to it).
create policy media_family_home_delete on storage.objects for delete
  using (bucket_id = 'media' and (storage.foldername(name))[2] = 'home'
         and exists (select 1 from home_notes n where n.media_path = name and n.author_id = auth.uid()));

-- ───────────────────────── F10: school calendar ─────────────────────────
do $$ begin
  create type event_kind as enum ('event', 'closure', 'conference', 'deadline');
exception when duplicate_object then null; end $$;

create table if not exists calendar_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools (id) on delete cascade,
  classroom_id uuid references classrooms (id) on delete cascade,   -- null = whole school
  kind event_kind not null default 'event',
  title text not null check (length(title) between 1 and 120),
  starts_on date not null,
  ends_on date not null,
  start_time time,                                                  -- null = all day
  end_time time,
  notes text check (notes is null or length(notes) <= 2000),
  created_by uuid references profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create index if not exists calendar_events_school on calendar_events (school_id, starts_on);
alter table calendar_events enable row level security;

create or replace function family_in_room(p_room uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from guardians g join children c on c.id = g.child_id
                 where c.classroom_id = p_room and g.profile_id = auth.uid());
$$;
drop policy if exists calendar_staff_read on calendar_events;
drop policy if exists calendar_admin_write on calendar_events;
drop policy if exists calendar_family_read on calendar_events;
create policy calendar_staff_read on calendar_events for select using (is_staff(school_id));
create policy calendar_admin_write on calendar_events for all
  using (is_admin(school_id))
  with check (is_admin(school_id) and (classroom_id is null or exists (select 1 from classrooms r where r.id = classroom_id and r.school_id = calendar_events.school_id)));
create policy calendar_family_read on calendar_events for select
  using (is_family_of_school(school_id) and (classroom_id is null or family_in_room(classroom_id)));

-- Private subscribe link: one secret token per person. Reading the feed needs only the token.
create table if not exists calendar_tokens (
  profile_id uuid primary key references profiles (id) on delete cascade default auth.uid(),
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now()
);
alter table calendar_tokens enable row level security;
drop policy if exists calendar_tokens_own on calendar_tokens;
create policy calendar_tokens_own on calendar_tokens for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());

-- The events a token's owner can see (as staff or as family), for the .ics feed. Callable without signing in.
create or replace function calendar_feed(p_token text)
returns table (id uuid, school text, kind event_kind, title text, starts_on date, ends_on date, start_time time, end_time time, notes text, timezone text)
language sql stable security definer set search_path = public as $$
  with me as (select profile_id from calendar_tokens where token = p_token and length(p_token) >= 32)
  select e.id, s.name, e.kind, e.title, e.starts_on, e.ends_on, e.start_time, e.end_time, e.notes, s.timezone
  from calendar_events e join schools s on s.id = e.school_id, me
  where e.starts_on >= current_date - 60
    and (
      exists (select 1 from school_staff ss where ss.school_id = e.school_id and ss.profile_id = me.profile_id)
      or exists (select 1 from org_owners o where o.org_id = s.org_id and o.profile_id = me.profile_id)
      or exists (select 1 from guardians g join children c on c.id = g.child_id
                 where g.profile_id = me.profile_id and c.school_id = e.school_id
                   and (e.classroom_id is null or c.classroom_id = e.classroom_id))
    )
  order by e.starts_on, e.start_time nulls first;
$$;
revoke all on function calendar_feed(text) from public;
grant execute on function calendar_feed(text) to anon, authenticated;

-- ───────────────────────── F8: conferences ─────────────────────────
create table if not exists conference_slots (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools (id) on delete cascade,
  classroom_id uuid references classrooms (id) on delete set null,
  guide_id uuid references profiles (id) on delete set null,
  starts_at timestamptz not null,
  minutes integer not null default 20 check (minutes between 5 and 120),
  location text check (location is null or length(location) <= 300),   -- room, or a video-call link
  child_id uuid references children (id) on delete set null,           -- booked for this child
  booked_by uuid references profiles (id) on delete set null,
  booked_at timestamptz,
  family_questions text check (family_questions is null or length(family_questions) <= 2000),
  created_at timestamptz not null default now()
);
create index if not exists conference_slots_school on conference_slots (school_id, starts_at);
alter table conference_slots enable row level security;
drop policy if exists conference_slots_staff on conference_slots;
drop policy if exists conference_slots_family on conference_slots;
create policy conference_slots_staff on conference_slots for all using (is_staff(school_id)) with check (is_staff(school_id));
-- Families see open slots in their child's classroom (or school-wide ones) and the slots booked for their own child.
create policy conference_slots_family on conference_slots for select
  using ((child_id is null and starts_at > now() and is_family_of_school(school_id) and (classroom_id is null or family_in_room(classroom_id)))
         or (child_id is not null and is_full_guardian(child_id)));

-- Families book, change questions and cancel only through these checked functions.
create or replace function book_conference(p_slot uuid, p_child uuid, p_questions text default null) returns void
language plpgsql security definer set search_path = public as $$
declare s conference_slots;
begin
  if not is_full_guardian(p_child) then raise exception 'not allowed'; end if;
  select * into s from conference_slots where id = p_slot for update;
  if not found or s.school_id <> child_school(p_child) then raise exception 'That time is not available'; end if;
  if s.classroom_id is not null and s.classroom_id <> (select classroom_id from children where id = p_child) then raise exception 'That time is not available'; end if;
  if s.child_id is not null or s.starts_at <= now() then raise exception 'That time was just taken. Please choose another.'; end if;
  if exists (select 1 from conference_slots where child_id = p_child and starts_at > now()) then
    raise exception 'You already have a conference booked. Cancel it first to choose another time.';
  end if;
  update conference_slots set child_id = p_child, booked_by = auth.uid(), booked_at = now(),
    family_questions = nullif(left(trim(coalesce(p_questions, '')), 2000), '') where id = p_slot;
end $$;

create or replace function set_conference_questions(p_slot uuid, p_questions text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update conference_slots set family_questions = nullif(left(trim(coalesce(p_questions, '')), 2000), '')
  where id = p_slot and child_id is not null and is_full_guardian(child_id) and starts_at > now();
  if not found then raise exception 'not allowed'; end if;
end $$;

create or replace function cancel_conference(p_slot uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update conference_slots set child_id = null, booked_by = null, booked_at = null, family_questions = null
  where id = p_slot and child_id is not null and is_full_guardian(child_id) and starts_at > now();
  if not found then raise exception 'not allowed'; end if;
end $$;
revoke all on function book_conference(uuid, uuid, text), set_conference_questions(uuid, text), cancel_conference(uuid) from public, anon;
grant execute on function book_conference(uuid, uuid, text), set_conference_questions(uuid, text), cancel_conference(uuid) to authenticated;

create or replace function conference_school(p_slot uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select school_id from conference_slots where id = p_slot;
$$;
create or replace function conference_child(p_slot uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select child_id from conference_slots where id = p_slot;
$$;

-- Private notes: staff only.
create table if not exists conference_notes (
  slot_id uuid primary key references conference_slots (id) on delete cascade,
  notes text not null default '' check (length(notes) <= 10000),
  updated_at timestamptz not null default now()
);
alter table conference_notes enable row level security;
drop policy if exists conference_notes_staff on conference_notes;
create policy conference_notes_staff on conference_notes for all
  using (is_staff(conference_school(slot_id))) with check (is_staff(conference_school(slot_id)));

-- Shared summary and agreed next steps: staff write; the child's family reads once shared.
create table if not exists conference_summaries (
  slot_id uuid primary key references conference_slots (id) on delete cascade,
  summary text not null default '' check (length(summary) <= 5000),
  next_steps text not null default '' check (length(next_steps) <= 3000),
  shared boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table conference_summaries enable row level security;
drop policy if exists conference_summaries_staff on conference_summaries;
drop policy if exists conference_summaries_family on conference_summaries;
create policy conference_summaries_staff on conference_summaries for all
  using (is_staff(conference_school(slot_id))) with check (is_staff(conference_school(slot_id)));
create policy conference_summaries_family on conference_summaries for select
  using (shared and is_full_guardian(conference_child(slot_id)));

-- ───────────────────────── Audit (0002 pattern) ─────────────────────────
do $$
declare t text;
begin
  if exists (select 1 from pg_proc where proname = 'audit_trigger') then
    foreach t in array array['progress_reports', 'home_notes', 'conference_slots'] loop
      execute format('drop trigger if exists audit_%1$s on %1$I', t);
      execute format('create trigger audit_%1$s after insert or update or delete on %1$I for each row execute function audit_trigger()', t);
    end loop;
  end if;
end $$;
