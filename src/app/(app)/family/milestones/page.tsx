import { requireFamily } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { loadFamilyChildren } from '@/lib/data/family.ts';
import { signPhotos } from '@/lib/data/media.ts';
import { resolveSettings, type LessonStatus } from '@/lib/domain/montessori.ts';
import { formatDate } from '@/lib/domain/time.ts';
import { PageHeader, Badge, Empty } from '@/components/ui.tsx';
import { Icon } from '@/components/icons.tsx';

export const metadata = { title: 'Learning & milestones' };

interface Item { key: string; child_id: string; at: string; note: string | null; tags: string[]; photo: string | null; kind: 'observation' | 'photo' }

/**
 * A child's portfolio for their family: shared observations, approved photos and (at Montessori schools)
 * the lessons they've been working on. Never grades, scores or comparisons with other children.
 */
export default async function Milestones() {
  const ctx = await requireFamily();
  const supabase = await supabaseServer();
  const kids = (await loadFamilyChildren(supabase, ctx)).filter((k) => k.access === 'full');
  const ids = kids.map((k) => k.id);

  const [acts, links, schools] = await Promise.all([
    // 'observation' entries only exist here until 0004_montessori.sql moves them into observations.
    supabase.from('activities').select('id, child_id, type, occurred_at, note, details, photo_path')
      .in('child_id', ids).in('type', ['observation', 'photo']).order('occurred_at', { ascending: false }).limit(120),
    supabase.from('observation_children').select('observation_id, child_id').in('child_id', ids),
    supabase.from('schools').select('*').in('id', [...new Set(kids.map((k) => k.school_id))]),
  ]);
  const obsIds = [...new Set((links.data ?? []).map((l) => l.observation_id as string))];
  const { data: obs } = obsIds.length
    ? await supabase.from('observations').select('id, observed_at, body, tags, media_path').in('id', obsIds).order('observed_at', { ascending: false }).limit(120)
    : { data: [] as any[] };

  const items: Item[] = [
    ...(acts.data ?? []).map((a: any): Item => ({
      key: a.id, child_id: a.child_id, at: a.occurred_at, note: a.note, photo: a.photo_path,
      tags: a.type === 'observation' ? [String(a.details?.domain ?? 'milestone')] : [], kind: a.type === 'observation' ? 'observation' : 'photo',
    })),
    ...(obs ?? []).flatMap((o: any) => (links.data ?? []).filter((l) => l.observation_id === o.id).map((l): Item => ({
      key: `${o.id}:${l.child_id}`, child_id: l.child_id, at: o.observed_at, note: o.body, photo: o.media_path, tags: o.tags ?? [], kind: 'observation',
    }))),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const urls = await signPhotos(supabase, items.map((i) => i.photo));
  const name = new Map(kids.map((k) => [k.id, k.first_name]));

  // Lessons, for children at Montessori schools.
  const settings = new Map((schools.data ?? []).map((s: any) => [s.id, resolveSettings(s.program_type, s.montessori)]));
  const progress = await Promise.all(kids.filter((k) => settings.get(k.school_id)?.enabled).map(async (k) => {
    const { data } = await supabase.rpc('family_child_progress', { p_child: k.id });
    return { kid: k, rows: (data ?? []) as { area: string; lesson: string; family_description: string | null; try_at_home?: string | null; status: LessonStatus; recorded_on: string }[] };
  }));
  const familyLabel = (schoolId: string, st: LessonStatus) => st === 'represent' ? 'Revisiting' : settings.get(schoolId)!.labels[st];
  const tone = (st: LessonStatus) => st === 'mastered' ? 'green' : st === 'practicing' || st === 'represent' ? 'amber' : 'brand';

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Learning & milestones" subtitle="What your child is exploring, shared by their teachers" />

      {progress.filter((p) => p.rows.length).map(({ kid, rows }) => {
        const areas = [...new Set(rows.map((r) => r.area))];
        const recent = [...rows].sort((a, b) => b.recorded_on.localeCompare(a.recorded_on)).slice(0, 4);
        return (
          <section key={kid.id} className="card">
            <h2 className="h2 mb-1">{kid.first_name}’s work</h2>
            <p className="muted mb-3 text-sm">Lately: {recent.map((r) => r.lesson).join(', ')}. Every child moves through the materials at their own pace.</p>
            <div className="grid gap-4 sm:grid-cols-2">{areas.map((a) => (
              <div key={a}>
                <div className="label">{a}</div>
                <ul className="space-y-1.5 text-sm">{rows.filter((r) => r.area === a).map((r) => (
                  <li key={r.lesson}>
                    <div className="flex items-center gap-2"><span className="flex-1 font-medium">{r.lesson}</span><Badge tone={tone(r.status)}>{familyLabel(kid.school_id, r.status)}</Badge></div>
                    {r.family_description && <p className="muted text-xs">{r.family_description}</p>}
                    {r.try_at_home && <p className="mt-0.5 text-xs"><span className="font-medium text-brand-dark">Try at home:</span> {r.try_at_home}</p>}
                  </li>
                ))}</ul>
              </div>
            ))}</div>
          </section>
        );
      })}

      {items.length === 0 ? <Empty>Teachers’ observations and photos will appear here.</Empty> : (
        <section>
          <h2 className="h2 mb-2">Observations & photos</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{items.map((a) => (
            <li key={a.key} className="card p-2">
              {a.photo && urls.get(a.photo) && <img src={urls.get(a.photo)} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" />}
              <div className="p-1">
                <div className="flex items-center justify-between text-xs text-muted"><span>{name.get(a.child_id)}</span><span>{formatDate(a.at.slice(0, 10)).replace(/^\w+, /, '')}</span></div>
                {a.kind === 'observation' && <div className="mt-1 flex flex-wrap gap-1">{(a.tags.length ? a.tags : ['observation']).map((t) => <Badge key={t} tone="brand"><Icon name="sprout" /> {t}</Badge>)}</div>}
                {a.note && <p className="mt-1 text-sm">{a.note}</p>}
              </div>
            </li>
          ))}</ul>
        </section>
      )}
    </div>
  );
}
