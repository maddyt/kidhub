import Link from 'next/link';
import type { SupabaseClient } from '@supabase/supabase-js';
import { loadCurriculum, schoolLevels, type RecordRow } from '@/lib/montessori/data.ts';
import { currentStatuses, statusKey, STATUS_TONE, isProgramLevel, readyForNext, type MontessoriSettings } from '@/lib/domain/montessori.ts';
import { signPhotos } from '@/lib/data/media.ts';
import { formatDate, dayIn } from '@/lib/domain/time.ts';
import { Badge, Empty } from '@/components/ui.tsx';
import { Media } from '@/components/Media.tsx';
import { isVideoPath } from '@/lib/domain/media-kind.ts';

/** A child's lessons by area (current status, newest first) and recent observations, for staff. */
export async function ChildProgress({ supabase, child, orgId, m, tz }: {
  supabase: SupabaseClient; tz: string; child: { id: string; school_id: string; classroom_id: string | null; first_name: string }; orgId: string; m: MontessoriSettings;
}) {
  const room = child.classroom_id ? (await supabase.from('classrooms').select('*').eq('id', child.classroom_id).maybeSingle()).data : null;
  const level = isProgramLevel(room?.program_level) ? room.program_level : (await schoolLevels(supabase, child.school_id))[0];
  const [cur, recs, links] = await Promise.all([
    loadCurriculum(supabase, orgId, level, true),
    supabase.from('lesson_records').select('id, child_id, lesson_id, status, recorded_on, created_at, note, batch_id, guide_id').eq('child_id', child.id),
    supabase.from('observation_children').select('observation_id').eq('child_id', child.id),
  ]);
  if (cur.missing) return null;
  const records = (recs.data ?? []) as RecordRow[];
  const current = currentStatuses(records);
  const obsIds = (links.data ?? []).map((l) => l.observation_id);
  const { data: obs } = obsIds.length
    ? await supabase.from('observations').select('id, observed_at, body, shared_with_family, media_path, approved').in('id', obsIds).order('observed_at', { ascending: false }).limit(8)
    : { data: [] as any[] };
  const urls = await signPhotos(supabase, (obs ?? []).map((o: any) => o.media_path));
  const lessonById = new Map(cur.lessons.map((l) => [l.id, l]));
  const history = [...records].sort((a, b) => b.recorded_on.localeCompare(a.recorded_on) || b.created_at.localeCompare(a.created_at)).slice(0, 15);
  const hiddenAreas = new Set(cur.areas.filter((x) => x.archived).map((x) => x.id));
  const ready = readyForNext(cur.lessons.filter((l) => !hiddenAreas.has(l.area_id)), (id) => current.get(statusKey(child.id, id))?.status).map((id) => lessonById.get(id)!).slice(0, 6);

  return (
    <section className="card" id="lessons">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="h2">Lessons</h2>
        <div className="flex gap-2">
          <Link href={`/lessons${child.classroom_id ? `?classroom=${child.classroom_id}` : ''}`} className="btn-secondary btn-sm">Record a lesson</Link>
          <Link href={`/observations?${child.classroom_id ? `classroom=${child.classroom_id}&` : ''}child=${child.id}`} className="btn-secondary btn-sm">Observations</Link>
        </div>
      </div>
      {current.size === 0 ? <Empty>No lessons recorded for {child.first_name} yet.</Empty> : (
        <div className="grid gap-4 md:grid-cols-2">{cur.areas.map((a) => {
          const rows = cur.lessons.filter((l) => l.area_id === a.id).map((l) => ({ l, r: current.get(statusKey(child.id, l.id)) })).filter((x) => x.r)
            .sort((x, y) => (y.r!.recorded_on.localeCompare(x.r!.recorded_on)));
          if (!rows.length) return null;
          return (
            <div key={a.id}>
              <div className="label">{a.name}</div>
              <ul className="space-y-1 text-sm">{rows.map(({ l, r }) => (
                <li key={l.id} className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1">{l.name}</span>
                  <Badge tone={STATUS_TONE[r!.status]}>{m.labels[r!.status]}</Badge>
                  <span className="muted w-24 text-right text-xs">{formatDate(r!.recorded_on).replace(/^\w+, /, '')}</span>
                </li>
              ))}</ul>
            </div>
          );
        })}</div>
      )}
      {ready.length > 0 && (
        <div className="mt-4">
          <div className="label">Ready for next (prerequisites mastered)</div>
          <div className="flex flex-wrap gap-1">{ready.map((l) => (
            <Link key={l.id} href={`/lessons?${child.classroom_id ? `classroom=${child.classroom_id}&` : ''}child=${child.id}&lesson=${l.id}#record`} className="chip bg-brand-light text-brand-dark hover:underline">{l.name}</Link>
          ))}</div>
          <p className="muted mt-1 text-xs">Suggestions only: you know the child.</p>
        </div>
      )}
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {history.length > 0 && (
          <div>
            <div className="label">Timeline</div>
            <ol className="space-y-1 text-sm">{history.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2">
                <span className="muted w-14 text-xs">{formatDate(r.recorded_on).replace(/^\w+, /, '').replace(/, \d{4}$/, '')}</span>
                <span className="min-w-0 flex-1">{lessonById.get(r.lesson_id)?.name ?? 'Lesson'}{r.note && <span className="muted text-xs"> · {r.note}</span>}</span>
                <Badge tone={STATUS_TONE[r.status]}>{m.labels[r.status]}</Badge>
              </li>
            ))}</ol>
          </div>
        )}
        {(obs ?? []).length > 0 && (
          <div>
            <div className="label">Recent observations</div>
            <ul className="space-y-2 text-sm">{(obs ?? []).map((o: any) => (
              <li key={o.id} className="flex gap-2">
                <Media path={o.media_path} url={urls.get(o.media_path)} className={isVideoPath(o.media_path) ? 'w-32 shrink-0 rounded' : 'h-12 w-12 shrink-0 rounded object-cover'} />
                <div><span className="muted text-xs">{formatDate(dayIn(tz, new Date(o.observed_at))).replace(/^\w+, /, '')} · {o.shared_with_family ? (o.approved ? 'shared' : 'shared once photo is approved') : 'private'}</span> {o.body}</div>
              </li>
            ))}</ul>
          </div>
        )}
      </div>
    </section>
  );
}
