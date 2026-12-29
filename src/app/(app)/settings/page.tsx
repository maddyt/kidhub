import Link from 'next/link';
import { requireAdmin } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { US_TIMEZONES } from '@/lib/timezones.ts';
import { PageHeader, Field, Notice } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { Icon } from '@/components/icons.tsx';
import { updateSchool, saveClassroom, deleteClassroom, addSchool, updateMontessori } from './actions.ts';
import { PROGRAM_LEVELS, STATUSES, DEFAULT_LABELS, resolveSettings } from '@/lib/domain/montessori.ts';

export const metadata = { title: 'Settings' };

const AGE_DEFAULTS = 'Typical licensing ratios: infants 1:4, toddlers 1:6, preschool 1:10, school-age 1:15. Check your state’s rules.';

function ClassroomFields({ r, montessori = false, details = false }: { r?: any; montessori?: boolean; details?: boolean }) {
  return (
    <div className="grid gap-2 sm:grid-cols-6">
      {r && <input type="hidden" name="id" value={r.id} />}
      <Field label="Name" className="sm:col-span-2"><input name="name" defaultValue={r?.name} required className="input" /></Field>
      <Field label="Age group">
        <select name="age_group" defaultValue={r?.age_group ?? 'preschool'} className="input">
          <option value="infant">Infant</option><option value="toddler">Toddler</option><option value="preschool">Preschool</option><option value="school_age">School age</option>
        </select>
      </Field>
      <Field label="Ratio 1:"><input name="ratio" type="number" min={1} defaultValue={r?.ratio ?? 10} className="input" /></Field>
      <Field label="Capacity"><input name="capacity" type="number" min={1} defaultValue={r?.capacity ?? ''} className="input" /></Field>
      <div />
      <Field label="Diaper every (min)" className="sm:col-span-2"><input name="diaper_interval_min" type="number" min={15} placeholder="e.g. 120" defaultValue={r?.diaper_interval_min ?? ''} className="input" /></Field>
      <Field label="Bottle every (min)" className="sm:col-span-2"><input name="bottle_interval_min" type="number" min={15} placeholder="e.g. 180" defaultValue={r?.bottle_interval_min ?? ''} className="input" /></Field>
      {montessori && (
        <Field label="Montessori level" className="sm:col-span-2">
          <select name="program_level" defaultValue={r?.program_level ?? ''} className="input">
            <option value="">Not set</option>
            {PROGRAM_LEVELS.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}
          </select>
        </Field>
      )}
      {montessori && details && (
        <Field label="Ages"><input name="age_range" defaultValue={r?.age_range ?? ''} maxLength={20} placeholder="e.g. 3–6" className="input" /></Field>
      )}
    </div>
  );
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const ctx = await requireAdmin();
  const { welcome } = await searchParams;
  const supabase = await supabaseServer();
  const [{ data: rooms }, { count: kids }, { count: staff }] = await Promise.all([
    supabase.from('classrooms').select('*').eq('school_id', ctx.school.id).order('name'),
    supabase.from('children').select('id', { count: 'exact', head: true }).eq('school_id', ctx.school.id),
    supabase.from('school_staff').select('profile_id', { count: 'exact', head: true }).eq('school_id', ctx.school.id),
  ]);
  const s = ctx.school;
  const m = resolveSettings(s.program_type, s.montessori);
  // Classroom age range needs 0005_montessori_details.sql.
  const details = m.enabled && !(await supabase.from('classrooms').select('age_range').limit(1)).error;
  const steps = [
    { done: (rooms ?? []).length > 0, text: 'Add your classrooms (below)', href: '#classrooms' },
    { done: (kids ?? 0) > 0, text: 'Add children', href: '/children' },
    { done: (staff ?? 0) > 0, text: 'Invite teachers and directors', href: '/staff' },
    { done: false, text: 'Open a child and create an invitation link for their parents', href: '/children' },
    { done: false, text: 'Set up tuition plans', href: '/billing' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" subtitle={s.name} />
      {(welcome || steps.some((x) => !x.done)) && (
        <section className="card">
          <h2 className="h2 mb-2">{welcome ? 'Welcome! Here’s how to get started' : 'Getting started'}</h2>
          <ol className="space-y-1 text-sm">{steps.map((x, i) => (
            <li key={i} className="flex items-center gap-1.5">
              {x.done ? <Icon name="check" className="text-ok" /> : <span className="inline-block h-3 w-3 rounded-sm border border-rule" aria-hidden />}
              <Link href={x.href} className="hover:underline">{x.text}</Link>
            </li>
          ))}</ol>
        </section>
      )}

      <section className="card">
        <h2 className="h2 mb-3">School</h2>
        <ActionForm action={updateSchool} className="grid gap-3 sm:grid-cols-2">
          <Field label="Name"><input name="name" defaultValue={s.name} required className="input" /></Field>
          <Field label="Address"><input name="address" defaultValue={s.address ?? ''} className="input" /></Field>
          <Field label="Time zone">
            <select name="timezone" defaultValue={s.timezone} className="input">
              {US_TIMEZONES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              {!US_TIMEZONES.some(([v]) => v === s.timezone) && <option value={s.timezone}>{s.timezone}</option>}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Opens"><input name="opens_at" type="time" defaultValue={s.opens_at.slice(0, 5)} className="input" /></Field>
            <Field label="Closes"><input name="closes_at" type="time" defaultValue={s.closes_at.slice(0, 5)} className="input" /></Field>
          </div>
          <label className="text-sm sm:col-span-2"><input type="checkbox" name="require_photo_approval" defaultChecked={s.require_photo_approval} /> Teachers’ photos need director approval before families see them</label>
          <div><SubmitButton>Save school</SubmitButton></div>
        </ActionForm>
      </section>

      <section className="card" id="montessori">
        <h2 className="h2 mb-1">Montessori</h2>
        <p className="muted mb-3">Turns on lessons and the progress matrix, observations and the curriculum library for this school, and uses your terms throughout. Progress is recorded per child and per lesson: there are no grades, scores or comparisons between children.</p>
        <ActionForm action={updateMontessori} className="grid gap-3">
          <label className="text-sm font-medium"><input type="checkbox" name="enabled" defaultChecked={m.enabled} /> This is a Montessori school</label>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="What you call teachers"><input name="staff_title" defaultValue={m.staffTitle} className="input" placeholder="Guide" /></Field>
            <Field label="What you call classrooms"><input name="room_term" defaultValue={m.roomTerm} className="input" placeholder="Classroom, Community, Environment…" /></Field>
            <Field label="Lesson-coverage reminder after (school days)"><input name="coverage_days" type="number" min={3} max={60} defaultValue={m.coverageDays} className="input" /></Field>
          </div>
          <div>
            <div className="label">Progress labels</div>
            <div className="grid gap-2 sm:grid-cols-5">{STATUSES.map((st) => (
              <Field key={st} label={DEFAULT_LABELS[st]}><input name={`label_${st}`} defaultValue={m.labels[st]} className="input" /></Field>
            ))}</div>
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <label><input type="checkbox" name="use_planned" defaultChecked={m.usePlanned} /> Use “{m.labels.planned}” for lessons you intend to give</label>
            <label><input type="checkbox" name="use_represent" defaultChecked={m.useRepresent} /> Use “{m.labels.represent}”</label>
          </div>
          <div><SubmitButton>Save Montessori settings</SubmitButton></div>
        </ActionForm>
        {m.enabled && <p className="muted mt-2 text-xs">Set each classroom’s Montessori level below so the right curriculum shows up. Manage lessons in <Link href="/curriculum" className="underline">Curriculum</Link>.</p>}
      </section>

      <section className="card" id="classrooms">
        <h2 className="h2 mb-1">Classrooms</h2>
        <p className="muted mb-3">{AGE_DEFAULTS} Diaper/bottle intervals drive the care timers; leave blank for older children.</p>
        <div className="space-y-4">
          {(rooms ?? []).map((r) => (
            <div key={r.id} className="rounded-lg border border-rule p-3">
              <ActionForm action={saveClassroom}><ClassroomFields r={r} montessori={m.enabled} details={details} />
                <div className="mt-2 flex gap-2"><SubmitButton className="btn-secondary btn-sm">Save</SubmitButton></div>
              </ActionForm>
              <form action={deleteClassroom} className="mt-1"><input type="hidden" name="id" value={r.id} /><button className="text-xs text-muted hover:text-danger">Delete classroom</button></form>
            </div>
          ))}
          <div className="rounded-lg border border-dashed border-rule p-3">
            <div className="label">New classroom</div>
            <ActionForm action={saveClassroom} resetOnSuccess><ClassroomFields montessori={m.enabled} details={details} /><div className="mt-2"><SubmitButton>Add classroom</SubmitButton></div></ActionForm>
          </div>
        </div>
      </section>

      {ctx.role === 'owner' && (
        <section className="card">
          <h2 className="h2 mb-2">Add another school</h2>
          <Notice>Each school has its own classrooms, staff, families and billing. As owner you see all of them and can switch from the menu.</Notice>
          <ActionForm action={addSchool} className="mt-3 grid gap-2 sm:grid-cols-3">
            <Field label="School name"><input name="name" required className="input" /></Field>
            <Field label="Time zone"><select name="timezone" defaultValue={s.timezone} className="input">{US_TIMEZONES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <div className="flex items-end"><SubmitButton>Add school</SubmitButton></div>
          </ActionForm>
        </section>
      )}
    </div>
  );
}
