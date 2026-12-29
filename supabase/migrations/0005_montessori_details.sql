-- KidHub Montessori details (rounds out PRD milestone M1). Run AFTER 0004_montessori.sql.
-- Paste the whole file into the Supabase SQL editor and Run. Safe to run again.
--
-- F2.3  Lessons: prerequisites (other lessons in the same organization), "try at home" idea for families.
--       (Typical age range uses lessons.min_age_months / max_age_months from 0004.)
-- F1.2  Lead / Assistant Guide on staff (a label; permissions still come from the staff role).
-- F1.3  Age range per classroom, e.g. "3–6".

alter table lessons add column if not exists prerequisites uuid[] not null default '{}';
alter table lessons add column if not exists try_at_home text;
alter table lessons drop constraint if exists lessons_try_at_home_len;
alter table lessons add constraint lessons_try_at_home_len check (try_at_home is null or length(try_at_home) <= 500);
alter table lessons drop constraint if exists lessons_age_range;
alter table lessons add constraint lessons_age_range check (
  (min_age_months is null or min_age_months between 0 and 216) and (max_age_months is null or max_age_months between 0 and 216)
  and (min_age_months is null or max_age_months is null or min_age_months <= max_age_months));

-- Prerequisites must be other lessons of the same organization (no self-reference, no other org's lessons).
create or replace function lessons_check_prerequisites() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.id = any(new.prerequisites) then
    raise exception 'A lesson cannot be its own prerequisite';
  end if;
  if exists (select 1 from unnest(new.prerequisites) p
             where not exists (select 1 from lessons l where l.id = p and l.org_id = new.org_id)) then
    raise exception 'Prerequisites must be lessons in the same curriculum';
  end if;
  new.prerequisites := array(select distinct unnest(new.prerequisites));
  return new;
end $$;
drop trigger if exists lessons_prerequisites on lessons;
create trigger lessons_prerequisites before insert or update of prerequisites, org_id on lessons
  for each row execute function lessons_check_prerequisites();

alter table school_staff add column if not exists guide_role text;
alter table school_staff drop constraint if exists school_staff_guide_role_check;
alter table school_staff add constraint school_staff_guide_role_check check (guide_role is null or guide_role in ('lead', 'assistant'));

alter table classrooms add column if not exists age_range text;
alter table classrooms drop constraint if exists classrooms_age_range_len;
alter table classrooms add constraint classrooms_age_range_len check (age_range is null or length(age_range) <= 20);

-- Families' progress view also returns the "try at home" idea (never staff notes).
drop function if exists family_child_progress(uuid);
create function family_child_progress(p_child uuid)
returns table (area text, lesson text, family_description text, try_at_home text, status lesson_status, recorded_on date)
language sql stable security definer set search_path = public as $$
  select a.name, l.name, l.family_description, l.try_at_home, r.status, r.recorded_on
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
