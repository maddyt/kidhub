import { requireFamily } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { loadFamilyChildren } from '@/lib/data/family.ts';
import { signPhotos } from '@/lib/data/media.ts';
import { Translate } from '@/components/Translate.tsx';
import { userLanguage } from '@/lib/ops/common.ts';
import { resolveSettings, type LessonStatus } from '@/lib/domain/montessori.ts';
import { formatDate, dayIn, addDays } from '@/lib/domain/time.ts';
import { latestVersions } from '@/lib/domain/reports.ts';
import { PageHeader, Badge, Empty } from '@/components/ui.tsx';
import { Icon } from '@/components/icons.tsx';
import { Media } from '@/components/Media.tsx';

export const metadata = { title: 'Portfolio & reports' };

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

  const [acts, links, schools, reps] = await Promise.all([
    // 'observation' entries only exist here until 0004_montessori.sql moves them into observations.
    supabase.from('activities').select('id, child_id, type, occurred_at, note, details, photo_path')
      .in('child_id', ids).in('type', ['observation', 'photo']).order('occurred_at', { ascending: false }).limit(120),
    supabase.from('observation_children').select('observation_id, child_id').in('child_id', ids),
    supabase.from('schools').select('*').in('id', [...new Set(kids.map((k) => k.school_id))]),
    // Published progress reports (0006). Before that update the table doesn't exist; the error is ignored.
    supabase.from('progress_reports').select('id, child_id, title, period_start, period_end, version, previous_id, published_at')
      .in('child_id', ids).eq('status', 'published').order('period_end', { ascending: false }),
  ]);
  const reports = reps.error ? [] : latestVersions((reps.data ?? []) as { id: string; child_id: string; title: string; period_start: string; period_end: string; version: number; previous_id: string | null }[]);
  const today = dayIn((schools.data ?? [])[0]?.timezone ?? 'UTC');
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
  const lang = await userLanguage(supabase, ctx.userId);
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
      <PageHeader title="Portfolio & reports" subtitle="What your child is exploring, shared by their teachers" />

      {kids.map((kid) => {
        const mine = reports.filter((r) => r.child_id === kid.id);
        return (
          <section key={`r-${kid.id}`} className="card space-y-3">
            <h2 className="h2">{kid.first_name}’s reports and portfolio</h2>
            {mine.length > 0 ? (
              <ul className="divide-y divide-rule">{mine.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span><span className="font-medium">{r.title}</span>{r.version > 1 && <span className="muted text-xs"> · updated version</span>}
                    <span className="muted block text-xs">{formatDate(r.period_start)} – {formatDate(r.period_end)}</span></span>
                  <a href={`/api/reports/${r.id}/pdf`} className="btn-secondary btn-sm">Read report (PDF)</a>
                </li>
              ))}</ul>
            ) : <p className="muted text-sm">Progress reports appear here once the school shares them.</p>}
            <form action={`/api/portfolio/${kid.id}`} method="get" className="flex flex-wrap items-end gap-2">
              <label className="text-sm"><span className="label">From</span><input type="date" name="from" defaultValue={addDays(today, -365)} className="input py-1.5" /></label>
              <label className="text-sm"><span className="label">To</span><input type="date" name="to" defaultValue={today} className="input py-1.5" /></label>
              <button type="submit" className="btn-secondary btn-sm">Download portfolio (PDF)</button>
            </form>
          </section>
        );
      })}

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
              <Media path={a.photo} url={a.photo ? urls.get(a.photo) : undefined} className="aspect-[4/3] w-full rounded-lg object-cover" />
              <div className="p-1">
                <div className="flex items-center justify-between text-xs text-muted"><span>{name.get(a.child_id)}</span><span>{formatDate(a.at.slice(0, 10)).replace(/^\w+, /, '')}</span></div>
                {a.kind === 'observation' && <div className="mt-1 flex flex-wrap gap-1">{(a.tags.length ? a.tags : ['observation']).map((t) => <Badge key={t} tone="brand"><Icon name="sprout" /> {t}</Badge>)}</div>}
                {a.note && <p className="mt-1 text-sm">{a.note}</p>}
                {a.note && a.kind === 'observation' && <Translate kind="observation" id={a.key.split(':')[0]} lang={lang} />}
              </div>
            </li>
          ))}</ul>
        </section>
      )}
    </div>
  );
}
