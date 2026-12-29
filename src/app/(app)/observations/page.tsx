import Link from 'next/link';
import { requireMontessori } from '@/lib/montessori/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { loadCurriculum, schoolLevels, isMissingSchema, MIGRATION_NOTE } from '@/lib/montessori/data.ts';
import { loadRoom, kidLabel } from '@/lib/montessori/classroom.ts';
import { signPhotos } from '@/lib/data/media.ts';
import { SUGGESTED_TAGS, INFANT_TAGS } from '@/lib/domain/montessori.ts';
import { PageHeader, Field, Notice, Empty, Badge } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { ChildPicker } from '@/components/ChildPicker.tsx';
import { Icon } from '@/components/icons.tsx';
import { addObservation, setShared, deleteObservation } from './actions.ts';
import { Media } from '@/components/Media.tsx';
import { VideoPicker } from '@/components/VideoPicker.tsx';
import { isVideoPath } from '@/lib/domain/media-kind.ts';

export const metadata = { title: 'Observations' };

export default async function ObservationsPage({ searchParams }: { searchParams: Promise<{ classroom?: string; child?: string }> }) {
  const ctx = await requireMontessori();
  const sp = await searchParams;
  const supabase = await supabaseServer();
  const { rooms, room, children } = await loadRoom(supabase, ctx.school.id, ctx.school.org_id, sp.classroom);
  const level = room?.program_level ?? (await schoolLevels(supabase, ctx.school.id))[0];
  const child = children.find((c) => c.id === sp.child);

  // Observations about children in this classroom (or one child), newest first.
  const ids = child ? [child.id] : children.map((c) => c.id);
  const links = ids.length
    ? await supabase.from('observation_children').select('observation_id, child_id').in('child_id', ids).limit(2000)
    : { data: [], error: null };
  if (isMissingSchema(links.error)) return (<div><PageHeader title="Observations" /><Notice tone="amber">{MIGRATION_NOTE}</Notice></div>);
  const obsIds = [...new Set((links.data ?? []).map((l: any) => l.observation_id as string))];
  const [obs, cur, authors] = await Promise.all([
    obsIds.length ? supabase.from('observations').select('id, observed_at, body, tags, lesson_id, shared_with_family, approved, media_path, author_id')
      .in('id', obsIds).order('observed_at', { ascending: false }).limit(60) : Promise.resolve({ data: [] as any[] }),
    loadCurriculum(supabase, ctx.school.org_id, level),
    supabase.from('school_staff').select('profile_id, profile:profiles(full_name)').eq('school_id', ctx.school.id),
  ]);
  const all = await supabase.from('observation_children').select('observation_id, child_id').in('observation_id', (obs.data ?? []).map((o: any) => o.id));
  const kidsOf = new Map<string, string[]>();
  for (const l of all.data ?? []) kidsOf.set(l.observation_id, [...(kidsOf.get(l.observation_id) ?? []), l.child_id]);
  const kidName = new Map(children.map((c) => [c.id, kidLabel(c)]));
  const lessonName = new Map(cur.lessons.map((l) => [l.id, l.name]));
  const author = new Map((authors.data ?? []).map((a: any) => [a.profile_id, (Array.isArray(a.profile) ? a.profile[0] : a.profile)?.full_name as string]));
  const urls = await signPhotos(supabase, (obs.data ?? []).map((o: any) => o.media_path));
  const base = room ? `/observations?classroom=${room.id}` : '/observations';

  return (
    <div className="space-y-5">
      <PageHeader title="Observations" subtitle="What you notice: concentration, choices, independence, friendships. Private to staff unless you share it." />

      {rooms.length > 1 && (
        <nav className="flex flex-wrap items-center gap-2" aria-label={ctx.m.roomTerm}><span className="label mb-0">{ctx.m.roomTerm}</span>{rooms.map((r) => (
          <Link key={r.id} href={`/observations?classroom=${r.id}`} aria-current={r.id === room?.id ? 'page' : undefined}
            className={`chip ${r.id === room?.id ? 'bg-brand text-white' : 'bg-rule text-muted'}`}>{r.name}</Link>
        ))}</nav>
      )}

      <section className="card">
        <h2 className="h2 mb-3">New observation</h2>
        <ActionForm action={addObservation} resetOnSuccess className="grid gap-3">
          <ChildPicker kids={children.map((c) => ({ id: c.id, label: kidLabel(c) }))} preselect={child ? [child.id] : []} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Photo (optional)">
              <input name="photo" type="file" accept="image/*" capture="environment" className="input py-1.5" />
            </Field>
            <Field label="Or a video clip (up to 60 seconds)"><VideoPicker schoolId={ctx.school.id} /></Field>
          </div>
          <Field label="What did you observe?"><textarea name="body" rows={3} required maxLength={5000} className="input" placeholder="Describe what the child did and said, without judgement." /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tags (comma-separated)">
              <input name="tags" list="obs-tags" className="input" placeholder={level === 'nido' || level === 'toddler' ? 'movement, language' : 'concentration, independence'} />
              <datalist id="obs-tags">{(level === 'nido' || level === 'toddler' ? [...INFANT_TAGS, ...SUGGESTED_TAGS] : SUGGESTED_TAGS).map((t) => <option key={t} value={t} />)}</datalist>
            </Field>
            <Field label="Related lesson (optional)">
              <select name="lesson_id" className="input" defaultValue="">
                <option value="">None</option>
                {cur.areas.map((a) => (
                  <optgroup key={a.id} label={a.name}>{cur.lessons.filter((l) => l.area_id === a.id).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>
                ))}
              </select>
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <SubmitButton pendingText="Saving…">Save observation</SubmitButton>
            <label className="text-sm"><input type="checkbox" name="share" /> Share with the family</label>
            <span className="muted text-xs">Families only see observations you share, and never see other children’s names. A shared photo is seen by the families of every child you chose.</span>
          </div>
        </ActionForm>
      </section>

      <section className="card">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="h2">{child ? `About ${kidLabel(child)}` : 'Recent observations'}</h2>
          <form className="flex items-center gap-2" action="/observations">
            {room && <input type="hidden" name="classroom" value={room.id} />}
            <select name="child" defaultValue={child?.id ?? ''} className="input py-1 text-sm" aria-label="Show observations about">
              <option value="">Everyone</option>
              {children.map((c) => <option key={c.id} value={c.id}>{kidLabel(c)}</option>)}
            </select>
            <button className="btn-secondary btn-sm">Show</button>
          </form>
        </div>
        {(obs.data ?? []).length === 0 ? <Empty>No observations yet.</Empty> : (
          <ul className="divide-y divide-rule">{(obs.data ?? []).map((o: any) => (
            <li key={o.id} className="flex gap-3 py-3">
              <Media path={o.media_path} url={urls.get(o.media_path)} className={isVideoPath(o.media_path) ? 'w-48 shrink-0 rounded-lg' : 'h-20 w-20 shrink-0 rounded-lg object-cover'} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                  {(kidsOf.get(o.id) ?? []).map((k) => <Link key={k} href={`${base}${base.includes('?') ? '&' : '?'}child=${k}`} className="font-medium text-ink hover:underline">{kidName.get(k) ?? 'Child'}</Link>)}
                  <span>· {new Date(o.observed_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: ctx.school.timezone })}</span>
                  {author.get(o.author_id) && <span>· {author.get(o.author_id)}</span>}
                  {o.shared_with_family ? <Badge tone="green"><Icon name="family" /> Shared</Badge> : <Badge><Icon name="lock" /> Private</Badge>}
                  {!o.approved && <Badge tone="amber">Photo awaiting approval</Badge>}
                </div>
                <p className="mt-1 whitespace-pre-line text-sm">{o.body}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  {o.lesson_id && lessonName.get(o.lesson_id) && <Badge tone="brand">{lessonName.get(o.lesson_id)}</Badge>}
                  {(o.tags ?? []).map((t: string) => <Badge key={t}>{t}</Badge>)}
                  <form action={setShared} className="ml-auto"><input type="hidden" name="id" value={o.id} /><input type="hidden" name="shared" value={String(o.shared_with_family)} />
                    <button className="text-xs text-muted hover:underline">{o.shared_with_family ? 'Make private' : 'Share with family'}</button></form>
                  <form action={deleteObservation}><input type="hidden" name="id" value={o.id} /><button className="text-xs text-muted hover:text-danger">Delete</button></form>
                </div>
              </div>
            </li>
          ))}</ul>
        )}
      </section>
    </div>
  );
}
