import Link from 'next/link';
import { requireMontessori } from '@/lib/montessori/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { loadCurriculum, schoolLevels, MIGRATION_NOTE } from '@/lib/montessori/data.ts';
import { PROGRAM_LEVELS, isProgramLevel } from '@/lib/domain/montessori.ts';
import { starterLevels } from '@/lib/montessori/starter.ts';
import { PageHeader, Field, Notice, Empty, Badge } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { loadStarter, addArea, saveLesson, toggleLesson } from './actions.ts';

export const metadata = { title: 'Curriculum' };

export default async function CurriculumPage({ searchParams }: { searchParams: Promise<{ level?: string; hidden?: string }> }) {
  const ctx = await requireMontessori();
  const sp = await searchParams;
  const supabase = await supabaseServer();
  const used = await schoolLevels(supabase, ctx.school.id);
  const level = isProgramLevel(sp.level) ? sp.level : used[0];
  const showHidden = sp.hidden === '1';
  const cur = await loadCurriculum(supabase, ctx.school.org_id, level, showHidden);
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
              <h2 className="h2 mb-2">{a.name} <span className="muted text-sm font-normal">· {lessons.filter((l) => !l.archived).length} lessons</span></h2>
              <ul className="divide-y divide-rule">{lessons.map((l) => (
                <li key={l.id} className="py-2">
                  <details>
                    <summary className="flex cursor-pointer flex-wrap items-baseline gap-2">
                      <span className={`font-medium ${l.archived ? 'text-muted line-through' : ''}`}>{l.name}</span>
                      {l.subarea && <span className="muted text-xs">{l.subarea}</span>}
                      {l.archived && <Badge>Hidden</Badge>}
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
              <p className="muted mt-3 text-xs"><Link href={`/curriculum?level=${level}${showHidden ? '' : '&hidden=1'}`} className="underline">{showHidden ? 'Hide hidden lessons' : 'Show hidden lessons'}</Link></p>
            </div>
          </section>
        )}
      </>)}
    </div>
  );
}
