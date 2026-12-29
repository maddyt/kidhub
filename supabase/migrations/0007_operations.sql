-- KidHub operations parity (PRD milestone M3). Run AFTER 0006_montessori_reports.sql.
-- Paste the whole file into the Supabase SQL editor and Run. Safe to run again.
--
-- F11 Forms and e-signature (signed forms never change), photo consent, health records with expiry dates.
-- F12 Family check-in: a front-door kiosk (family PIN) and a daily QR code families scan with their phone.
-- F13 Video clips on observations (stored like photos; nothing new in the database).
-- F15 Import: imported observations are tagged with their import so an import can be undone.
-- F18 Admissions: public interest page, tours, pipeline, waitlist, enrolment.
-- F19 Translation: a family's language, and their own cache of translations.

-- pgcrypto lives in the "extensions" schema on Supabase.
-- ───────────────────────── F11: forms ─────────────────────────
do $$ begin
  create type form_kind as enum ('general', 'enrollment', 'permission', 'medication', 'photo_consent');
exception when duplicate_object then null; end $$;

create table if not exists form_templates (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools (id) on delete cascade,
  kind form_kind not null default 'general',
  title text not null check (length(title) between 1 and 120),
  intro text check (intro is null or length(intro) <= 4000),
  -- [{ "key": "...", "label": "...", "type": "text" | "long" | "choice" | "date" | "yes_no" | "checkbox",
  --    "options": ["..."]?, "required": bool }]
  fields jsonb not null default '[]'::jsonb check (jsonb_typeof(fields) = 'array'),
  requires_signature boolean not null default true,
  archived boolean not null default false,
  created_by uuid references profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists form_templates_school on form_templates (school_id);
alter table form_templates enable row level security;

create table if not exists form_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools (id) on delete cascade,
  form_id uuid not null references form_templates (id) on delete cascade,
  child_id uuid not null references children (id) on delete cascade,
  due_on date,
  requested_by uuid references profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (form_id, child_id)
);
create index if not exists form_requests_child on form_requests (child_id);
create index if not exists form_requests_school on form_requests (school_id, created_at desc);
alter table form_requests enable row level security;

-- A signed form: the questions and answers exactly as signed. Never changed or deleted (except with the child).
create table if not exists form_responses (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references form_requests (id) on delete cascade,
  school_id uuid not null references schools (id) on delete cascade,
  child_id uuid not null references children (id) on delete cascade,
  kind form_kind not null,
  form_title text not null,
  fields jsonb not null,
  answers jsonb not null check (jsonb_typeof(answers) = 'object'),
  signature_name text check (signature_name is null or length(signature_name) between 2 and 120),
  -- The drawn signature as a JPEG or PNG data URL (kept small by the app).
  signature_image text check (signature_image is null or (length(signature_image) <= 300000
    and (signature_image like 'data:image/jpeg;base64,%' or signature_image like 'data:image/png;base64,%'))),
  signed_by uuid,                  -- no foreign key: the record outlives the account
  signer_name text not null,
  signed_at timestamptz not null default now()
);
create index if not exists form_responses_child on form_responses (child_id, signed_at desc);
alter table form_responses enable row level security;

create or replace function form_school(p_form uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select school_id from form_templates where id = p_form;
$$;
create or replace function form_requested_for_me(p_form uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from form_requests r join guardians g on g.child_id = r.child_id
                 where r.form_id = p_form and g.profile_id = auth.uid() and g.access = 'full');
$$;
create or replace function form_signed(p_request uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from form_responses where request_id = p_request);
$$;
create or replace function form_has_responses(p_form uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from form_responses s join form_requests r on r.id = s.request_id where r.form_id = p_form);
$$;

drop policy if exists form_templates_staff_read on form_templates;
drop policy if exists form_templates_family_read on form_templates;
drop policy if exists form_templates_admin_insert on form_templates;
drop policy if exists form_templates_admin_update on form_templates;
drop policy if exists form_templates_admin_delete on form_templates;
create policy form_templates_staff_read on form_templates for select using (is_staff(school_id));
create policy form_templates_family_read on form_templates for select using (form_requested_for_me(id));
create policy form_templates_admin_insert on form_templates for insert with check (is_admin(school_id));
create policy form_templates_admin_update on form_templates for update using (is_admin(school_id)) with check (is_admin(school_id));
-- A form that anyone has signed is archived, never deleted.
create policy form_templates_admin_delete on form_templates for delete using (is_admin(school_id) and not form_has_responses(id));

drop policy if exists form_requests_staff_read on form_requests;
drop policy if exists form_requests_family_read on form_requests;
drop policy if exists form_requests_admin_insert on form_requests;
drop policy if exists form_requests_admin_update on form_requests;
drop policy if exists form_requests_admin_delete on form_requests;
create policy form_requests_staff_read on form_requests for select using (is_staff(school_id));
create policy form_requests_family_read on form_requests for select using (is_full_guardian(child_id));
create policy form_requests_admin_insert on form_requests for insert
  with check (is_admin(school_id) and child_school(child_id) = school_id and form_school(form_id) = school_id);
create policy form_requests_admin_update on form_requests for update
  using (is_admin(school_id) and not form_signed(id))
  with check (is_admin(school_id) and child_school(child_id) = school_id and form_school(form_id) = school_id);
create policy form_requests_admin_delete on form_requests for delete using (is_admin(school_id) and not form_signed(id));

drop policy if exists form_responses_staff_read on form_responses;
drop policy if exists form_responses_family_read on form_responses;
create policy form_responses_staff_read on form_responses for select using (is_staff(school_id));
create policy form_responses_family_read on form_responses for select using (is_full_guardian(child_id));
-- No insert/update/delete policies: families sign through submit_form(), and nobody edits a signed form.

create or replace function form_responses_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then raise exception 'Signed forms cannot be changed'; end if;
  -- Deleting is allowed only as part of removing the child or the school (the parent rows are already gone).
  if exists (select 1 from form_requests where id = old.request_id) then
    raise exception 'Signed forms cannot be deleted';
  end if;
  return old;
end $$;
drop trigger if exists form_responses_guard on form_responses;
create trigger form_responses_guard before update or delete on form_responses
  for each row execute function form_responses_guard();

-- Photo consent from the latest photo-consent form: null = not answered, false = no photos of this child.
alter table children add column if not exists photo_consent boolean;

-- A full guardian signs a form for their child. Checks required answers and the signature, keeps a copy of
-- the questions as signed, and applies a photo-consent answer to the child.
create or replace function submit_form(p_request uuid, p_answers jsonb, p_signature_name text, p_signature_image text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare r form_requests; t form_templates; f jsonb; v text; who text; new_id uuid;
begin
  select * into r from form_requests where id = p_request for update;
  if not found or not is_full_guardian(r.child_id) then raise exception 'not allowed'; end if;
  if exists (select 1 from form_responses where request_id = p_request) then raise exception 'This form is already signed.'; end if;
  select * into t from form_templates where id = r.form_id;
  if t.archived then raise exception 'This form is no longer in use. Please ask the school.'; end if;
  if jsonb_typeof(coalesce(p_answers, 'null'::jsonb)) <> 'object' then raise exception 'Answers are missing.'; end if;
  for f in select * from jsonb_array_elements(t.fields) loop
    v := nullif(trim(coalesce(p_answers ->> (f ->> 'key'), '')), '');
    if coalesce((f ->> 'required')::boolean, false) and v is null then
      raise exception 'Please answer: %', f ->> 'label';
    end if;
    if v is not null and length(v) > 4000 then raise exception 'An answer is too long: %', f ->> 'label'; end if;
  end loop;
  if t.requires_signature and (length(trim(coalesce(p_signature_name, ''))) < 2 or p_signature_image is null) then
    raise exception 'Please type your full name and sign.';
  end if;
  select coalesce(nullif(full_name, ''), email, 'Family member') into who from profiles where id = auth.uid();
  insert into form_responses (request_id, school_id, child_id, kind, form_title, fields, answers, signature_name, signature_image, signed_by, signer_name)
  values (r.id, r.school_id, r.child_id, t.kind, t.title, t.fields, p_answers,
          nullif(trim(coalesce(p_signature_name, '')), ''), p_signature_image, auth.uid(), coalesce(who, 'Family member'))
  returning id into new_id;
  if t.kind = 'photo_consent' and p_answers ? 'consent' then
    update children set photo_consent = (lower(p_answers ->> 'consent') in ('yes', 'true')) where id = r.child_id;
  end if;
  return new_id;
end $$;
revoke all on function submit_form(uuid, jsonb, text, text) from public, anon;
grant execute on function submit_form(uuid, jsonb, text, text) to authenticated;

-- ───────────────────────── F11.4: health records ─────────────────────────
do $$ begin
  create type health_kind as enum ('immunization', 'physical', 'allergy_plan', 'medication', 'other');
exception when duplicate_object then null; end $$;

create table if not exists health_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools (id) on delete cascade,
  child_id uuid not null references children (id) on delete cascade,
  kind health_kind not null,
  title text not null check (length(title) between 1 and 120),
  issued_on date,
  expires_on date,
  file_path text,
  notes text check (notes is null or length(notes) <= 2000),
  added_by uuid references profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  check (expires_on is null or issued_on is null or expires_on >= issued_on)
);
create index if not exists health_records_child on health_records (child_id, kind);
create index if not exists health_records_school on health_records (school_id, expires_on);
alter table health_records enable row level security;
drop policy if exists health_staff on health_records;
drop policy if exists health_family_read on health_records;
drop policy if exists health_family_insert on health_records;
drop policy if exists health_family_delete on health_records;
create policy health_staff on health_records for all
  using (is_staff(school_id)) with check (is_staff(school_id) and child_school(child_id) = school_id);
create policy health_family_read on health_records for select using (is_full_guardian(child_id));
create policy health_family_insert on health_records for insert
  with check (is_full_guardian(child_id) and added_by = auth.uid() and school_id = child_school(child_id)
              and (file_path is null or file_path like school_id::text || '/health/' || child_id::text || '/%'));
create policy health_family_delete on health_records for delete using (added_by = auth.uid() and is_full_guardian(child_id));

-- Which records every enrolled child needs (alerts when missing or expired).
alter table schools add column if not exists required_health text[] not null default '{immunization,physical}';

-- Health documents: <school_id>/health/<child_id>/<file>. Families upload and read for their own child.
drop policy if exists media_family_health_insert on storage.objects;
drop policy if exists media_family_health_read on storage.objects;
drop policy if exists media_family_health_delete on storage.objects;
create policy media_family_health_insert on storage.objects for insert
  with check (bucket_id = 'media' and (storage.foldername(name))[2] = 'health'
              and is_full_guardian(safe_uuid((storage.foldername(name))[3]))
              and child_school(safe_uuid((storage.foldername(name))[3])) = safe_uuid((storage.foldername(name))[1]));
create policy media_family_health_read on storage.objects for select
  using (bucket_id = 'media' and (storage.foldername(name))[2] = 'health'
         and is_full_guardian(safe_uuid((storage.foldername(name))[3])));
create policy media_family_health_delete on storage.objects for delete
  using (bucket_id = 'media' and (storage.foldername(name))[2] = 'health'
         and exists (select 1 from health_records h where h.file_path = name and h.added_by = auth.uid()));

-- ───────────────────────── F12: family check-in ─────────────────────────
alter table schools add column if not exists kiosk_secret text not null default replace(gen_random_uuid()::text, '-', '');
-- Health questions asked at check-in; any "yes" sends the family to a staff member.
alter table schools add column if not exists checkin_questions text[] not null default '{}';
alter table attendance add column if not exists check_in_method text check (check_in_method is null or check_in_method in ('staff', 'kiosk', 'phone'));
alter table attendance add column if not exists check_out_method text check (check_out_method is null or check_out_method in ('staff', 'kiosk', 'phone'));

-- A front-door tablet. The link holds a secret; only its SHA-256 is stored. Directors can revoke it.
create table if not exists kiosk_devices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools (id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  token_hash text not null unique,
  created_by uuid references profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz,
  -- Wrong PINs: after 10 in 15 minutes the kiosk refuses PINs until the window passes.
  pin_failures integer not null default 0,
  pin_window_start timestamptz
);
alter table kiosk_devices enable row level security;
drop policy if exists kiosk_devices_admin on kiosk_devices;
create policy kiosk_devices_admin on kiosk_devices for all using (is_admin(school_id)) with check (is_admin(school_id));

-- One 6-digit PIN per family member per school, made by the system so it is unique. Only a hash is kept.
create table if not exists family_pins (
  profile_id uuid not null references profiles (id) on delete cascade,
  school_id uuid not null references schools (id) on delete cascade,
  pin_hash text not null,
  created_at timestamptz not null default now(),
  primary key (profile_id, school_id),
  unique (school_id, pin_hash)
);
alter table family_pins enable row level security;
drop policy if exists family_pins_own on family_pins;
create policy family_pins_own on family_pins for select using (profile_id = auth.uid());

create or replace function pin_hash(p_school uuid, p_pin text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(digest(p_school::text || ':' || p_pin, 'sha256'), 'hex');
$$;

-- A full guardian of an enrolled child at the school gets a new PIN (the old one stops working).
create or replace function reset_family_pin(p_school uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v_pin text; tries int := 0;
begin
  if not exists (select 1 from guardians g join children c on c.id = g.child_id
                 where g.profile_id = auth.uid() and g.access = 'full' and c.school_id = p_school and c.status = 'enrolled') then
    raise exception 'not allowed';
  end if;
  loop
    tries := tries + 1;
    v_pin := lpad((('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0');
    exit when not exists (select 1 from family_pins where school_id = p_school and pin_hash = pin_hash(p_school, v_pin));
    if tries > 50 then raise exception 'Could not make a PIN. Please try again.'; end if;
  end loop;
  insert into family_pins (profile_id, school_id, pin_hash) values (auth.uid(), p_school, pin_hash(p_school, v_pin))
  on conflict (profile_id, school_id) do update set pin_hash = excluded.pin_hash, created_at = now();
  return v_pin;
end $$;
revoke all on function reset_family_pin(uuid) from public, anon;
grant execute on function reset_family_pin(uuid) to authenticated;

create or replace function kiosk_device(p_token text) returns kiosk_devices
language sql stable security definer set search_path = public, extensions as $$
  select * from kiosk_devices
  where length(coalesce(p_token, '')) >= 32 and token_hash = encode(digest(p_token, 'sha256'), 'hex') and revoked_at is null;
$$;
revoke all on function kiosk_device(text) from public, anon, authenticated;

-- Today's code in the QR on the kiosk screen. Changes every day (school time) and when the director resets it.
create or replace function school_checkin_code(p_school uuid) returns text
language sql stable security definer set search_path = public, extensions as $$
  select left(encode(hmac((now() at time zone s.timezone)::date::text, s.kiosk_secret, 'sha256'), 'hex'), 24)
  from schools s where s.id = p_school;
$$;
revoke all on function school_checkin_code(uuid) from public, anon, authenticated;

-- What a kiosk shows: the school, its questions and today's QR code. Callable without signing in.
create or replace function kiosk_info(p_token text)
returns table (school_id uuid, school_name text, timezone text, questions text[], device_name text, checkin_code text)
language plpgsql security definer set search_path = public, extensions as $$
declare d kiosk_devices;
begin
  d := kiosk_device(p_token);
  if d.id is null then return; end if;
  update kiosk_devices set last_used_at = now() where id = d.id;
  return query select s.id, s.name, s.timezone, s.checkin_questions, d.name, school_checkin_code(s.id)
    from schools s where s.id = d.school_id;
end $$;

-- Whose PIN this is at the kiosk's school. Counts wrong PINs and locks the kiosk out after 10 in 15 minutes.
-- (Returns null rather than raising, so the failure count is kept.)
create or replace function kiosk_pin_owner(d kiosk_devices, p_pin text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare who uuid; fails int;
begin
  select pin_failures into fails from kiosk_devices
  where id = d.id and pin_window_start > now() - interval '15 minutes';
  if coalesce(fails, 0) >= 10 then return null; end if;
  if coalesce(p_pin, '') ~ '^[0-9]{6}$' then
    select profile_id into who from family_pins where school_id = d.school_id and pin_hash = pin_hash(d.school_id, p_pin);
  end if;
  if who is null then
    update kiosk_devices set
      pin_failures = case when pin_window_start > now() - interval '15 minutes' then pin_failures + 1 else 1 end,
      pin_window_start = case when pin_window_start > now() - interval '15 minutes' then pin_window_start else now() end
    where id = d.id;
  end if;
  return who;
end $$;
revoke all on function kiosk_pin_owner(kiosk_devices, text) from public, anon, authenticated;

-- Children a family member (by PIN) can check in or out at this kiosk, with today's status.
create or replace function kiosk_children(p_token text, p_pin text)
returns table (child_id uuid, first_name text, last_name text, classroom text, state text, guardian_name text)
language plpgsql security definer set search_path = public, extensions as $$
declare d kiosk_devices; who uuid;
begin
  d := kiosk_device(p_token);
  if d.id is null then return; end if;
  who := kiosk_pin_owner(d, p_pin);
  if who is null then return; end if;
  return query
    select c.id, c.first_name, c.last_name, r.name,
           case when a.id is null then 'out' when a.check_out_at is null then 'in' else 'done' end,
           coalesce(nullif(p.full_name, ''), 'Family member')
    from guardians g join children c on c.id = g.child_id
    join schools s on s.id = c.school_id
    join profiles p on p.id = g.profile_id
    left join classrooms r on r.id = c.classroom_id
    left join attendance a on a.child_id = c.id and a.day = (now() at time zone s.timezone)::date
    where g.profile_id = who and g.access = 'full' and c.school_id = d.school_id and c.status = 'enrolled'
    order by c.first_name;
end $$;

-- Check a child in or out for a family member: by PIN at a kiosk, or signed in on their phone with today's code.
-- Check-out uses the approved-pickup rule: a full guardian of the child may pick them up.
create or replace function family_attendance(p_school uuid, p_who uuid, p_child uuid, p_action text, p_health_ok boolean, p_method text)
returns text
language plpgsql security definer set search_path = public as $$
declare s schools; v_day date; who_name text; n int;
begin
  select * into s from schools where id = p_school;
  if not exists (select 1 from guardians g join children c on c.id = g.child_id
                 where g.child_id = p_child and g.profile_id = p_who and g.access = 'full'
                   and c.school_id = p_school and c.status = 'enrolled') then
    raise exception 'not allowed';
  end if;
  v_day := (now() at time zone s.timezone)::date;
  select coalesce(nullif(full_name, ''), 'Family member') into who_name from profiles where id = p_who;
  if p_action = 'in' then
    if cardinality(s.checkin_questions) > 0 and not coalesce(p_health_ok, false) then
      raise exception 'Please see a staff member before checking in.';
    end if;
    insert into attendance (child_id, school_id, day, check_in_by, dropped_off_by, check_in_method)
    values (p_child, p_school, v_day, null, who_name, p_method)
    on conflict (child_id, day) do nothing;
    get diagnostics n = row_count;
    if n = 0 then raise exception 'Already checked in today.'; end if;
    return 'Checked in';
  elsif p_action = 'out' then
    update attendance set check_out_at = now(), check_out_by = null, picked_up_by = who_name, check_out_method = p_method
    where child_id = p_child and day = v_day and check_out_at is null;
    get diagnostics n = row_count;
    if n = 0 then raise exception 'Not checked in today.'; end if;
    return 'Checked out';
  end if;
  raise exception 'Unknown action';
end $$;
revoke all on function family_attendance(uuid, uuid, uuid, text, boolean, text) from public, anon, authenticated;

create or replace function kiosk_check(p_token text, p_pin text, p_child uuid, p_action text, p_health_ok boolean)
returns text
language plpgsql security definer set search_path = public, extensions as $$
declare d kiosk_devices; who uuid;
begin
  d := kiosk_device(p_token);
  if d.id is null then raise exception 'This kiosk link is no longer active.'; end if;
  who := kiosk_pin_owner(d, p_pin);
  if who is null then return null; end if;   -- wrong PIN (counted); the app says so
  return family_attendance(d.school_id, who, p_child, p_action, p_health_ok, 'kiosk');
end $$;

-- From the family's phone after scanning the kiosk QR: the code proves they are at the school today.
create or replace function phone_check(p_school uuid, p_code text, p_child uuid, p_action text, p_health_ok boolean)
returns text
language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if coalesce(p_code, '') = '' or p_code is distinct from school_checkin_code(p_school) then
    raise exception 'This check-in code has expired. Scan the code at the front door again.';
  end if;
  return family_attendance(p_school, auth.uid(), p_child, p_action, p_health_ok, 'phone');
end $$;
create or replace function phone_checkin_questions(p_school uuid, p_code text) returns text[]
language sql stable security definer set search_path = public, extensions as $$
  select checkin_questions from schools where id = p_school and p_code = school_checkin_code(p_school) and is_family_of_school(p_school);
$$;
revoke all on function kiosk_info(text), kiosk_children(text, text), kiosk_check(text, text, uuid, text, boolean) from public;
grant execute on function kiosk_info(text), kiosk_children(text, text), kiosk_check(text, text, uuid, text, boolean) to anon, authenticated;
revoke all on function phone_check(uuid, text, uuid, text, boolean), phone_checkin_questions(uuid, text) from public, anon;
grant execute on function phone_check(uuid, text, uuid, text, boolean), phone_checkin_questions(uuid, text) to authenticated;

-- Directors rotate the QR secret (yesterday's photo of the code already stops working at midnight).
create or replace function reset_checkin_code(p_school uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin(p_school) then raise exception 'not allowed'; end if;
  update schools set kiosk_secret = replace(gen_random_uuid()::text, '-', '') where id = p_school;
end $$;
-- Staff show today's code (on the kiosk screen or printed at the door).
create or replace function staff_checkin_code(p_school uuid) returns text
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not is_staff(p_school) then raise exception 'not allowed'; end if;
  return school_checkin_code(p_school);
end $$;
revoke all on function reset_checkin_code(uuid), staff_checkin_code(uuid) from public, anon;
grant execute on function reset_checkin_code(uuid), staff_checkin_code(uuid) to authenticated;

-- ───────────────────────── F15: import ─────────────────────────
-- Each CSV import is recorded so a director can see it and undo it in one step.
create table if not exists import_batches (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools (id) on delete cascade,
  kind text not null check (kind in ('lessons', 'observations')),
  file_name text check (file_name is null or length(file_name) <= 200),
  rows integer not null default 0,
  created_by uuid references profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
alter table import_batches enable row level security;
drop policy if exists import_batches_admin on import_batches;
create policy import_batches_admin on import_batches for all using (is_admin(school_id)) with check (is_admin(school_id));

alter table observations add column if not exists import_batch uuid references import_batches (id) on delete cascade;
create index if not exists observations_import on observations (import_batch) where import_batch is not null;
alter table lesson_records add column if not exists import_batch uuid references import_batches (id) on delete cascade;
create index if not exists lesson_records_import on lesson_records (import_batch) where import_batch is not null;

-- ───────────────────────── F18: admissions ─────────────────────────
do $$ begin
  create type applicant_stage as enum ('inquiry', 'tour', 'application', 'offer', 'waitlist', 'enrolled', 'declined');
exception when duplicate_object then null; end $$;

alter table schools add column if not exists admissions_open boolean not null default false;
alter table schools add column if not exists admissions_intro text check (admissions_intro is null or length(admissions_intro) <= 2000);

create table if not exists applicants (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools (id) on delete cascade,
  stage applicant_stage not null default 'inquiry',
  child_first text not null check (length(child_first) between 1 and 60),
  child_last text not null check (length(child_last) between 1 and 60),
  birth_date date,
  desired_start date,
  program text check (program is null or length(program) <= 60),
  parent_name text not null check (length(parent_name) between 1 and 120),
  email text not null check (length(email) between 3 and 200 and email like '%@%'),
  phone text check (phone is null or length(phone) <= 40),
  message text check (message is null or length(message) <= 2000),
  waitlist_rank double precision,
  -- The family's private link to see their inquiry and book a tour.
  public_token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  child_id uuid references children (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists applicants_school on applicants (school_id, stage, created_at desc);
alter table applicants enable row level security;
drop policy if exists applicants_admin on applicants;
create policy applicants_admin on applicants for all using (is_admin(school_id)) with check (is_admin(school_id));

create or replace function applicant_school(p_applicant uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select school_id from applicants where id = p_applicant;
$$;

create table if not exists applicant_notes (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references applicants (id) on delete cascade,
  author_id uuid references profiles (id) on delete set null default auth.uid(),
  body text not null check (length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
alter table applicant_notes enable row level security;
drop policy if exists applicant_notes_admin on applicant_notes;
create policy applicant_notes_admin on applicant_notes for all
  using (is_admin(applicant_school(applicant_id))) with check (is_admin(applicant_school(applicant_id)));

create table if not exists tour_slots (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools (id) on delete cascade,
  starts_at timestamptz not null,
  minutes integer not null default 30 check (minutes between 10 and 180),
  capacity integer not null default 3 check (capacity between 1 and 30),
  notes text check (notes is null or length(notes) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists tour_slots_school on tour_slots (school_id, starts_at);
alter table tour_slots enable row level security;
drop policy if exists tour_slots_admin on tour_slots;
create policy tour_slots_admin on tour_slots for all using (is_admin(school_id)) with check (is_admin(school_id));

create table if not exists tour_bookings (
  applicant_id uuid primary key references applicants (id) on delete cascade,   -- one tour per applicant
  slot_id uuid not null references tour_slots (id) on delete cascade,
  booked_at timestamptz not null default now()
);
alter table tour_bookings enable row level security;
drop policy if exists tour_bookings_admin on tour_bookings;
create policy tour_bookings_admin on tour_bookings for all
  using (is_admin(applicant_school(applicant_id))) with check (is_admin(applicant_school(applicant_id)));

-- Public pages (no sign-in). Only schools that switched admissions on answer.
create or replace function admissions_page(p_school uuid)
returns table (school_name text, address text, intro text, programs text[])
language sql stable security definer set search_path = public as $$
  select s.name, s.address, s.admissions_intro,
         coalesce((select array_agg(r.name order by r.name) from classrooms r where r.school_id = s.id), '{}')
  from schools s where s.id = p_school and s.admissions_open;
$$;

create or replace function submit_inquiry(p_school uuid, p_child_first text, p_child_last text, p_birth_date date,
  p_desired_start date, p_program text, p_parent_name text, p_email text, p_phone text, p_message text)
returns text
language plpgsql security definer set search_path = public as $$
declare v_token text;
begin
  if not exists (select 1 from schools where id = p_school and admissions_open) then raise exception 'This school is not taking inquiries online.'; end if;
  if length(trim(coalesce(p_child_first, ''))) = 0 or length(trim(coalesce(p_child_last, ''))) = 0 or length(trim(coalesce(p_parent_name, ''))) = 0 then
    raise exception 'Please fill in the names.';
  end if;
  if coalesce(p_email, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Please enter a valid email address.'; end if;
  if p_birth_date is not null and (p_birth_date > current_date or p_birth_date < current_date - 365 * 13) then
    raise exception 'Please check the date of birth.';
  end if;
  insert into applicants (school_id, child_first, child_last, birth_date, desired_start, program, parent_name, email, phone, message)
  values (p_school, left(trim(p_child_first), 60), left(trim(p_child_last), 60), p_birth_date, p_desired_start,
          nullif(left(trim(coalesce(p_program, '')), 60), ''), left(trim(p_parent_name), 120), lower(trim(p_email)),
          nullif(left(trim(coalesce(p_phone, '')), 40), ''), nullif(left(trim(coalesce(p_message, '')), 2000), ''))
  returning public_token into v_token;
  return v_token;
end $$;

create or replace function applicant_status(p_token text)
returns table (school_id uuid, school_name text, child_first text, stage applicant_stage, tour_at timestamptz, tour_minutes int, address text, timezone text)
language sql stable security definer set search_path = public as $$
  select a.school_id, s.name, a.child_first, a.stage, t.starts_at, t.minutes, s.address, s.timezone
  from applicants a join schools s on s.id = a.school_id
  left join tour_bookings b on b.applicant_id = a.id left join tour_slots t on t.id = b.slot_id
  where length(coalesce(p_token, '')) >= 32 and a.public_token = p_token;
$$;

create or replace function open_tours(p_token text)
returns table (slot_id uuid, starts_at timestamptz, minutes int, seats_left int)
language sql stable security definer set search_path = public as $$
  select t.id, t.starts_at, t.minutes, t.capacity - (select count(*)::int from tour_bookings b where b.slot_id = t.id)
  from tour_slots t join applicants a on a.school_id = t.school_id
  where length(coalesce(p_token, '')) >= 32 and a.public_token = p_token
    and t.starts_at > now() + interval '2 hours'
    and t.capacity > (select count(*) from tour_bookings b where b.slot_id = t.id)
  order by t.starts_at limit 40;
$$;

create or replace function book_tour(p_token text, p_slot uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a applicants; t tour_slots;
begin
  select * into a from applicants where length(coalesce(p_token, '')) >= 32 and public_token = p_token;
  if not found or a.stage in ('enrolled', 'declined') then raise exception 'not allowed'; end if;
  select * into t from tour_slots where id = p_slot and school_id = a.school_id for update;
  if not found or t.starts_at <= now() + interval '2 hours' then raise exception 'That tour time is not available.'; end if;
  if (select count(*) from tour_bookings b where b.slot_id = t.id and b.applicant_id <> a.id) >= t.capacity then
    raise exception 'That tour just filled up. Please choose another time.';
  end if;
  insert into tour_bookings (applicant_id, slot_id) values (a.id, t.id)
  on conflict (applicant_id) do update set slot_id = excluded.slot_id, booked_at = now();
  if a.stage = 'inquiry' then update applicants set stage = 'tour', updated_at = now() where id = a.id; end if;
end $$;

create or replace function cancel_tour(p_token text) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from tour_bookings b using applicants a
  where b.applicant_id = a.id and length(coalesce(p_token, '')) >= 32 and a.public_token = p_token;
end $$;
revoke all on function admissions_page(uuid), submit_inquiry(uuid, text, text, date, date, text, text, text, text, text),
  applicant_status(text), open_tours(text), book_tour(text, uuid), cancel_tour(text) from public;
grant execute on function admissions_page(uuid), submit_inquiry(uuid, text, text, date, date, text, text, text, text, text),
  applicant_status(text), open_tours(text), book_tour(text, uuid), cancel_tour(text) to anon, authenticated;

-- Accept an applicant: a new enrolled child in the chosen classroom and a family invitation for the parent's email.
-- Runs with the caller's own permissions (directors), all or nothing.
create or replace function enroll_applicant(p_applicant uuid, p_classroom uuid, p_start date)
returns table (child_id uuid, invite_token text)
language plpgsql security invoker set search_path = public as $$
declare a applicants; v_child uuid; v_token text;
begin
  select * into a from applicants where id = p_applicant for update;
  if not found or not is_admin(a.school_id) then raise exception 'not allowed'; end if;
  if a.child_id is not null then raise exception 'Already enrolled.'; end if;
  if p_classroom is not null and not exists (select 1 from classrooms where id = p_classroom and school_id = a.school_id) then
    raise exception 'Choose a classroom at this school.';
  end if;
  insert into children (school_id, classroom_id, first_name, last_name, birth_date, status, start_date)
  values (a.school_id, p_classroom, a.child_first, a.child_last, a.birth_date, 'enrolled', coalesce(p_start, a.desired_start))
  returning id into v_child;
  insert into invitations (school_id, role, email, child_id, relationship, access, created_by)
  values (a.school_id, 'guardian', a.email, v_child, 'parent', 'full', auth.uid())
  returning token into v_token;
  update applicants set stage = 'enrolled', child_id = v_child, updated_at = now() where id = a.id;
  return query select v_child, v_token;
end $$;
revoke all on function enroll_applicant(uuid, uuid, date) from public, anon;
grant execute on function enroll_applicant(uuid, uuid, date) to authenticated;

-- ───────────────────────── F19: translation ─────────────────────────
alter table profiles add column if not exists language text check (language is null or language ~ '^[a-z]{2}(-[A-Z]{2})?$');

create table if not exists translations (
  profile_id uuid not null references profiles (id) on delete cascade default auth.uid(),
  source_hash text not null,
  lang text not null,
  body text not null check (length(body) <= 20000),
  created_at timestamptz not null default now(),
  primary key (profile_id, source_hash, lang)
);
alter table translations enable row level security;
drop policy if exists translations_own on translations;
create policy translations_own on translations for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());

-- ───────────────────────── Audit (0002 pattern) ─────────────────────────
-- Signed forms (form_responses) are insert-only and are their own record, so they are not copied into the log.
do $$
declare t text;
begin
  if exists (select 1 from pg_proc where proname = 'audit_trigger') then
    foreach t in array array['form_templates', 'form_requests', 'health_records', 'kiosk_devices', 'applicants'] loop
      execute format('drop trigger if exists audit_%1$s on %1$I', t);
      execute format('create trigger audit_%1$s after insert or update or delete on %1$I for each row execute function audit_trigger()', t);
    end loop;
  end if;
end $$;
