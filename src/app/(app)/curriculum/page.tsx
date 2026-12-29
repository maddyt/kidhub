import Link from 'next/link';
import { requireMontessori } from '@/lib/montessori/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { loadCurriculum, schoolLevels, hasDetails, MIGRATION_NOTE, type Lesson } from '@/lib/montessori/data.ts';
import { PROGRAM_LEVELS, isProgramLevel, ageRangeLabel } from '@/lib/domain/montessori.ts';
import { starterLevels } from '@/lib/montessori/starter.ts';
import { PageHeader, Field, Notice, Empty, Badge } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { loadStarter, addArea, saveLesson, toggleLesson, saveArea, toggleArea } from './actions.ts';

export const metadata = { title: 'Curriculum' };

export default async function CurriculumPage({ searchParams }: { searchParams: Promise<{ level?: string; hidden?: string }> }) {
  const ctx = await requireMontessori();
  const sp = await searchParams;
  const supabase = await supabaseServer();
  const used = await schoolLevels(supabase, ctx.school.id);
  const level = isProgramLevel(sp.level) ? sp.level : used[0];
  const showHidden = sp.hidden === '1';
  const [cur, details] = await Promise.all([loadCurriculum(supabase, ctx.school.org_id, level, showHidden), hasDetails(supabase)]);
  const lessonName = new Map(cur.lessons.map((l) => [l.id, l.name]));
  const years = (m: number | null) => (m == null ? '' : String(Math.round((m / 12) * 2) / 2));
  const levelLabel = PROGRAM_LEVELS.find((l) => l.key === level)!.label;

  return (
    <div className="space-y-5">
      <PageHeader title="Curriculum" subtitle="Your lessons by area, shared by every school in your organization" />
      {cur.missing ? <Notice tone="amber">{MIGRATION_NOTE}</Notice> : (<>
        <nav className="flex flex-wrap gap-2" aria-label="Level">
          {PROGRAM_LEVELS.map((l) => (
            <Link key={l.key} href={`/curriculum?level=${l.key}`} aria-current={l.key === level ? 'page' : undefined}
              className={`chip ${l.key === level ? 'bg-brand text-white' : 'bg-rule text-muted'} ${used.includes(l.key) ? '' : 'opacity-70'}`}>{l.label}</Link>
          ))}
        </nav>

        {cur.areas.length === 0 && (
          <section className="card space-y-3">
            <Empty>No curriculum for {levelLabel} yet.</Empty>
            {ctx.isAdmin && starterLevels().includes(level) && (
              <ActionForm action={loadStarter} className="flex flex-wrap items-center gap-3">
                <input type="hidden" name="level" value={level} />
                <SubmitButton pendingText="Adding…">Start from the KidHub starter list</SubmitButton>
                <span className="muted text-xs">Common lessons with plain-language descriptions for families. You can edit, hide or add to them.</span>
              </ActionForm>
            )}
          </section>
        )}

        {cur.areas.map((a) => {
          const lessons = cur.lessons.filter((l) => l.area_id === a.id);
          return (
            <section key={a.id} className="card">
              <div className="mb-2 flex flex-wrap items-baseline gap-2">
                <h2 className={`h2 ${a.archived ? 'text-muted line-through' : ''}`}>{a.name}</h2>
                <span className="muted text-sm">· {lessons.filter((l) => !l.archived).length} lessons</span>
                {a.archived && <Badge>Hidden</Badge>}
                {ctx.isAdmin && (
                  <details className="ml-auto text-sm">
                    <summary className="cursor-pointer text-xs text-muted hover:underline">Edit area</summary>
                    <div className="mt-2 rounded-lg border border-rule p-3">
                      <ActionForm action={saveArea} className="grid gap-2 sm:grid-cols-4">
                        <input type="hidden" name="id" value={a.id} />
                        <Field label="Name" className="sm:col-span-3"><input name="name" defaultValue={a.name} required className="input" /></Field>
                        <Field label="Order"><input name="sort" type="number" defaultValue={a.sort} className="input" /></Field>
                        <div className="sm:col-span-4"><SubmitButton className="btn-secondary btn-sm">Save area</SubmitButton></div>
                      </ActionForm>
                      <form action={toggleArea} className="mt-1">
                        <input type="hidden" name="id" value={a.id} /><input type="hidden" name="archived" value={String(a.archived)} />
                        <button className="text-xs text-muted hover:underline">{a.archived ? 'Show this area again' : 'Hide this area (keeps its lessons and history)'}</button>
                      </form>
                    </div>
                  </details>
                )}
              </div>
              <ul className="divide-y divide-rule">{lessons.map((l) => (
                <li key={l.id} className="py-2">
                  <details>
                    <summary className="flex cursor-pointer flex-wrap items-baseline gap-2">
                      <span className={`font-medium ${l.archived ? 'text-muted line-through' : ''}`}>{l.name}</span>
                      {l.subarea && <span className="muted text-xs">{l.subarea}</span>}
                      {l.archived && <Badge>Hidden</Badge>}
                      {ageRangeLabel(l.min_age_months, l.max_age_months) && <span className="muted text-xs">{ageRangeLabel(l.min_age_months, l.max_age_months)}</span>}
                      {l.prerequisites.length > 0 && <span className="muted text-xs">after {l.prerequisites.map((p) => lessonName.get(p) ?? 'another lesson').join(', ')}</span>}
                      {l.family_description && <span className="muted w-full text-xs sm:w-auto">{l.family_description}</span>}
                    </summary>
                    {ctx.isAdmin ? (
                      <div className="mt-2 rounded-lg border border-rule p-3">
                        <ActionForm action={saveLesson} className="grid gap-2 sm:grid-cols-6">
                          <input type="hidden" name="id" value={l.id} />
                          <Field label="Name" className="sm:col-span-3"><input name="name" defaultValue={l.name} required className="input" /></Field>
                          <Field label="Group (optional)" className="sm:col-span-2"><input name="subarea" defaultValue={l.subarea ?? ''} className="input" /></Field>
                          <Field label="Order"><input name="sort" type="number" defaultValue={l.sort} className="input" /></Field>
                          <Field label="Description for families" className="sm:col-span-6"><input name="family_description" defaultValue={l.family_description ?? ''} className="input" /></Field>
                          <Field label="Notes for guides (never shown to families)" className="sm:col-span-6"><input name="staff_notes" defaultValue={l.staff_notes ?? ''} className="input" /></Field>
                          {details && <LessonDetails l={l} options={cur.lessons.filter((o) => o.id !== l.id && !o.archived)} areas={cur.areas} years={years} />}
                          <div className="sm:col-span-6"><SubmitButton className="btn-secondary btn-sm">Save lesson</SubmitButton></div>
                        </ActionForm>
                        <form action={toggleLesson} className="mt-1">
                          <input type="hidden" name="id" value={l.id} /><input type="hidden" name="archived" value={String(l.archived)} />
                          <button className="text-xs text-muted hover:underline">{l.archived ? 'Show this lesson again' : 'Hide this lesson (keeps its history)'}</button>
                        </form>
                      </div>
                    ) : l.staff_notes ? <p className="muted mt-1 text-xs">Guide notes: {l.staff_notes}</p> : null}
                  </details>
                </li>
              ))}</ul>
            </section>
          );
        })}

        {ctx.isAdmin && cur.areas.length > 0 && (
          <section className="card grid gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <h2 className="h2 mb-2">Add a lesson</h2>
              <ActionForm action={saveLesson} resetOnSuccess className="grid gap-2 sm:grid-cols-2">
                <Field label="Area"><select name="area_id" className="input">{cur.areas.filter((a) => !a.archived).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
                <Field label="Group (optional)"><input name="subarea" className="input" placeholder="e.g. Decimal system" /></Field>
                <Field label="Name" className="sm:col-span-2"><input name="name" required className="input" /></Field>
                <Field label="Description for families" className="sm:col-span-2"><input name="family_description" className="input" placeholder="One plain sentence: what the child does and why" /></Field>
                <Field label="Notes for guides (never shown to families)" className="sm:col-span-2"><input name="staff_notes" className="input" /></Field>
                <div><SubmitButton>Add lesson</SubmitButton></div>
              </ActionForm>
            </div>
            <div>
              <h2 className="h2 mb-2">Add an area</h2>
              <ActionForm action={addArea} resetOnSuccess className="grid gap-2">
                <input type="hidden" name="level" value={level} />
                <Field label="Area name"><input name="name" required className="input" placeholder="e.g. Peace Education" /></Field>
                <div><SubmitButton className="btn-secondary">Add area</SubmitButton></div>
              </ActionForm>
              <p className="muted mt-3 text-xs"><Link href={`/curriculum?level=${level}${showHidden ? '' : '&hidden=1'}`} className="underline">{showHidden ? 'Stop showing hidden areas and lessons' : 'Show hidden areas and lessons'}</Link></p>
            </div>
          </section>
        )}
      </>)}
    </div>
  );
}

/** Age range, "try at home" and prerequisites (0005_montessori_details.sql). */
function LessonDetails({ l, options, areas, years }: { l: Lesson; options: Lesson[]; areas: { id: string; name: string }[]; years: (m: number | null) => string }) {
  return (
    <>
      <input type="hidden" name="details" value="1" />
      <Field label="Typical age from"><input name="min_age" type="number" step="0.5" min={0} max={18} defaultValue={years(l.min_age_months)} className="input" /></Field>
      <Field label="to (years)"><input name="max_age" type="number" step="0.5" min={0} max={18} defaultValue={years(l.max_age_months)} className="input" /></Field>
      <Field label="Try at home (shown to families)" className="sm:col-span-4"><input name="try_at_home" defaultValue={l.try_at_home ?? ''} maxLength={500} className="input" placeholder="e.g. Let your child pour their own water at dinner" /></Field>
      <Field label="Comes after (prerequisites; Ctrl/⌘-click for several)" className="sm:col-span-6">
        <select name="prerequisites" multiple defaultValue={l.prerequisites} className="input h-28">
          {areas.map((a) => (
            <optgroup key={a.id} label={a.name}>{options.filter((o) => o.area_id === a.id).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</optgroup>
          ))}
        </select>
      </Field>
    </>
  );
}
