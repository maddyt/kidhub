-- KidHub Montessori core (PRD-MONTESSORI milestone M1). Run AFTER 0001–0003.
-- Paste the whole file into the Supabase SQL editor and Run. Safe to run again: it skips what already exists.
--
-- F1  Montessori mode and terminology (per school), program level (per classroom)
-- F2  Curriculum library (per organization): areas and lessons
-- F3  Lesson records (append-friendly history; current status = latest record)
-- F4  Observations (private by default, shareable with families), linked to children and lessons
--     Existing "Milestone" care-log entries are moved into observations.

-- ───────────────────────── F1 ─────────────────────────
alter table schools add column if not exists program_type text not null default 'general';
alter table schools drop constraint if exists schools_program_type_check;
alter table schools add constraint schools_program_type_check check (program_type in ('general', 'montessori'));
-- {"staff_title": "Guide", "labels": {"presented": "Presented", ...}, "use_planned": false, "use_represent": true}
alter table schools add column if not exists montessori jsonb not null default '{}'::jsonb;

alter table classrooms add column if not exists program_level text;
alter table classrooms drop constraint if exists classrooms_program_level_check;
alter table classrooms add constraint classrooms_program_level_check
  check (program_level is null or program_level in ('nido', 'toddler', 'primary', 'lower_elementary', 'upper_elementary'));

-- ───────────────────────── Access helpers ─────────────────────────
-- Staff (any role) at any school of the organization.
create or replace function is_org_staff(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from schools s where s.org_id = p_org and school_role(s.id) is not null);
$$;

-- Owner of the organization, or a director at one of its schools.
create or replace function is_org_admin(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from schools s where s.org_id = p_org and school_role(s.id) in ('owner', 'director'));
$$;

-- ───────────────────────── F2: curriculum ─────────────────────────
create table if not exists curriculum_areas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  program_level text not null check (program_level in ('nido', 'toddler', 'primary', 'lower_elementary', 'upper_elementary')),
  name text not null check (length(name) between 1 and 80),
  sort integer not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (org_id, program_level, name)
);

create table if not exists lessons (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  area_id uuid not null references curriculum_areas (id) on delete cascade,
  subarea text,
  name text not null check (length(name) between 1 and 120),
  sort integer not null default 0,
  min_age_months integer,
  max_age_months integer,
  family_description text,                 -- plain language, shown to families
  staff_notes text,                        -- never shown to families
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (area_id, name)
);
create index if not exists lessons_area_sort on lessons (area_id, sort);

-- ───────────────────────── F3: lesson records ─────────────────────────
do $$ begin
  create type lesson_status as enum ('planned', 'presented', 'practicing', 'mastered', 'represent');
exception when duplicate_object then null; end $$;

create table if not exists lesson_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools (id) on delete cascade,
  child_id uuid not null references children (id) on delete cascade,
  lesson_id uuid not null references lessons (id) on delete cascade,
  status lesson_status not null,
  recorded_on date not null default current_date,
  guide_id uuid references profiles (id) on delete set null,
  note text check (note is null or length(note) <= 2000),
  batch_id uuid,                           -- one entry recorded for several children at once
  created_at timestamptz not null default now()
);
create index if not exists lesson_records_child on lesson_records (child_id, lesson_id, recorded_on desc, created_at desc);
create index if not exists lesson_records_school_day on lesson_records (school_id, recorded_on desc);
create index if not exists lesson_records_batch on lesson_records (batch_id);

-- ───────────────────────── F4: observations ─────────────────────────
create table if not exists observations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools (id) on delete cascade,
  author_id uuid references profiles (id) on delete set null,
  observed_at timestamptz not null default now(),
  body text not null check (length(body) between 1 and 5000),
  tags text[] not null default '{}',
  lesson_id uuid references lessons (id) on delete set null,
  shared_with_family boolean not null default false,   -- private by default
  approved boolean not null default true,              -- false while a photo awaits director approval
  media_path text,
  created_at timestamptz not null default now()
);
create index if not exists observations_school_time on observations (school_id, observed_at desc);

create table if not exists observation_children (
  observation_id uuid not null references observations (id) on delete cascade,
  child_id uuid not null references children (id) on delete cascade,
  primary key (observation_id, child_id)
);
create index if not exists observation_children_child on observation_children (child_id);

create or replace function observation_school(p_obs uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select school_id from observations where id = p_obs;
$$;

-- A family member may see this observation (shared, approved, about one of their children).
create or replace function can_family_see_observation(p_obs uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from observations o join observation_children oc on oc.observation_id = o.id
    where o.id = p_obs and o.shared_with_family and o.approved and is_full_guardian(oc.child_id));
$$;

-- ───────────────────────── RLS ─────────────────────────
alter table curriculum_areas enable row level security;
alter table lessons enable row level security;
alter table lesson_records enable row level security;
alter table observations enable row level security;
alter table observation_children enable row level security;

drop policy if exists areas_read on curriculum_areas;
drop policy if exists areas_write on curriculum_areas;
create policy areas_read on curriculum_areas for select using (is_org_staff(org_id));
create policy areas_write on curriculum_areas for all using (is_org_admin(org_id)) with check (is_org_admin(org_id));

drop policy if exists lessons_read on lessons;
drop policy if exists lessons_write on lessons;
create policy lessons_read on lessons for select using (is_org_staff(org_id));
create policy lessons_write on lessons for all using (is_org_admin(org_id))
  with check (is_org_admin(org_id) and org_id = (select a.org_id from curriculum_areas a where a.id = area_id));

-- Families never read lesson records or staff notes directly; they use family_child_progress().
drop policy if exists lesson_records_staff on lesson_records;
create policy lesson_records_staff on lesson_records for all using (is_staff(school_id))
  with check (is_staff(school_id) and child_school(child_id) = school_id
              and (select l.org_id from lessons l where l.id = lesson_id) = (select s.org_id from schools s where s.id = school_id));

drop policy if exists observations_staff on observations;
drop policy if exists observations_family on observations;
create policy observations_staff on observations for all using (is_staff(school_id)) with check (is_staff(school_id));
create policy observations_family on observations for select using (can_family_see_observation(id));

drop policy if exists obs_children_staff on observation_children;
drop policy if exists obs_children_family on observation_children;
create policy obs_children_staff on observation_children for all
  using (is_staff(observation_school(observation_id)))
  with check (is_staff(observation_school(observation_id)) and child_school(child_id) = observation_school(observation_id));
-- Families see only the rows for their own children (never which other children an observation mentions).
create policy obs_children_family on observation_children for select
  using (is_full_guardian(child_id) and can_family_see_observation(observation_id));

-- Photos attached to observations: stored under <school_id>/obs/…; staff access comes from media_staff_all (0001).
drop policy if exists media_family_read_observation on storage.objects;
create policy media_family_read_observation on storage.objects for select
  using (bucket_id = 'media' and exists (
    select 1 from observations o where o.media_path = storage.objects.name and can_family_see_observation(o.id)));

-- ───────────────────────── Family-facing progress ─────────────────────────
-- A child's current status per lesson, for that child's full guardians: lesson names and family
-- descriptions only (no staff notes, no guide names, no "planned"), newest status first.
create or replace function family_child_progress(p_child uuid)
returns table (area text, lesson text, family_description text, status lesson_status, recorded_on date)
language sql stable security definer set search_path = public as $$
  select a.name, l.name, l.family_description, r.status, r.recorded_on
  from (
    select distinct on (lesson_id) lesson_id, status, recorded_on
    from lesson_records where child_id = p_child
    order by lesson_id, recorded_on desc, created_at desc
  ) r
  join lessons l on l.id = r.lesson_id
  join curriculum_areas a on a.id = l.area_id
  where is_full_guardian(p_child) and r.status <> 'planned'
  order by a.sort, l.sort;
$$;

-- ───────────────────────── Audit (0002 pattern) ─────────────────────────
do $$
declare t text;
begin
  if exists (select 1 from pg_proc where proname = 'audit_trigger') then
    foreach t in array array['lesson_records', 'observations'] loop
      execute format('drop trigger if exists audit_%1$s on %1$I', t);
      execute format('create trigger audit_%1$s after insert or update or delete on %1$I for each row execute function audit_trigger()', t);
    end loop;
  end if;
end $$;

-- ───────────────────────── Move "Milestone" entries into observations ─────────────────────────
-- They were visible to families once approved, so they stay shared.
insert into observations (id, school_id, author_id, observed_at, body, tags, shared_with_family, approved, media_path, created_at)
select a.id, a.school_id, a.created_by, a.occurred_at, coalesce(nullif(a.note, ''), 'Milestone'),
       case when a.details ->> 'domain' is not null then array[a.details ->> 'domain'] else '{}' end,
       true, a.approved, a.photo_path, a.created_at
from activities a
where a.type = 'observation'
on conflict (id) do nothing;

insert into observation_children (observation_id, child_id)
select a.id, a.child_id from activities a where a.type = 'observation'
on conflict do nothing;

-- Their photos stay readable to families through media_family_read_observation.
delete from activities where type = 'observation';
