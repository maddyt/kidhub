import Link from 'next/link';
import { requireAdmin } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { signPhotos } from '@/lib/data/media.ts';
import { formatTime } from '@/lib/domain/time.ts';
import { PageHeader, Empty, Badge } from '@/components/ui.tsx';
import { reviewPhoto } from './actions.ts';
import { setVideoApproval } from '../children/actions.ts';
import { Media } from '@/components/Media.tsx';

export const metadata = { title: 'Approvals' };

export default async function ApprovalsPage() {
  const ctx = await requireAdmin();
  const supabase = await supabaseServer();
  const [{ data: photos }, { data: pending }] = await Promise.all([
    supabase.from('activities').select('id, child_id, note, photo_path, occurred_at, child:children(first_name, last_name)')
      .eq('school_id', ctx.school.id).eq('approved', false).order('occurred_at', { ascending: false }),
    supabase.from('guardians').select('child_id, profile_id, relationship, access, profile:profiles(full_name, email), child:children!inner(first_name, last_name, school_id)')
      .eq('child.school_id', ctx.school.id).eq('video_approved', false),
  ]);
  // Observation photos waiting for approval (0004_montessori.sql; none before it is run).
  const obs = await supabase.from('observations').select('id, body, media_path, observed_at, kids:observation_children(child:children(first_name, last_name))')
    .eq('school_id', ctx.school.id).eq('approved', false).not('media_path', 'is', null).order('observed_at', { ascending: false });
  const one0 = (x: any) => (Array.isArray(x) ? x[0] : x);
  const items = [
    ...(photos ?? []).map((p: any) => ({ id: p.id, kind: 'activity', path: p.photo_path, at: p.occurred_at, note: p.note,
      who: `${one0(p.child)?.first_name ?? ''} ${one0(p.child)?.last_name ?? ''}`.trim() })),
    ...(obs.error ? [] : obs.data ?? []).map((o: any) => ({ id: o.id, kind: 'observation', path: o.media_path, at: o.observed_at, note: o.body,
      who: (o.kids ?? []).map((k: any) => one0(k.child)?.first_name).filter(Boolean).join(', ') })),
  ];
  const urls = await signPhotos(supabase, items.map((p) => p.path));
  const one = (x: any) => (Array.isArray(x) ? x[0] : x);

  return (
    <div className="space-y-6">
      <PageHeader title="Approvals" subtitle="Nothing reaches families until a director says so" />
      <section className="card">
        <h2 className="h2 mb-1">Photos awaiting approval</h2>
        <p className="muted mb-3">Turn approval on or off in <Link href="/settings" className="underline">Settings</Link> (currently {ctx.school.require_photo_approval ? 'on' : 'off'}).</p>
        {items.length === 0 ? <Empty>No photos waiting.</Empty> : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{items.map((p) => (
            <li key={p.id} className="rounded-lg border border-rule p-2">
              <Media path={p.path} url={urls.get(p.path)} className="aspect-video w-full rounded object-cover" />
              <div className="mt-1 text-sm font-medium">{p.who} · {formatTime(p.at, ctx.school.timezone)}{p.kind === 'observation' && <span className="muted font-normal"> · observation</span>}</div>
              {p.note && <div className="muted line-clamp-3 text-xs">{p.note}</div>}
              <div className="mt-2 flex gap-2">
                <form action={reviewPhoto}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="kind" value={p.kind} /><input type="hidden" name="decision" value="approve" /><button className="btn-primary btn-sm">Approve</button></form>
                <form action={reviewPhoto}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="kind" value={p.kind} /><input type="hidden" name="decision" value="reject" />
                  <button className="btn-danger btn-sm">{p.kind === 'observation' ? 'Remove photo' : 'Delete'}</button></form>
              </div>
            </li>
          ))}</ul>
        )}
      </section>
      <section className="card">
        <h2 className="h2 mb-1">Family video access</h2>
        <p className="muted mb-3">Every family member must be approved before they can watch live video.</p>
        {(pending ?? []).length === 0 ? <Empty>No one waiting.</Empty> : (
          <ul className="divide-y divide-rule">{(pending ?? []).map((g: any) => (
            <li key={`${g.child_id}:${g.profile_id}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span><span className="font-medium">{one(g.profile)?.full_name || one(g.profile)?.email}</span> <span className="muted">· {g.relationship} of {one(g.child)?.first_name} {one(g.child)?.last_name}</span> {g.access === 'video_only' && <Badge>video only</Badge>}</span>
              <form action={setVideoApproval}>
                <input type="hidden" name="child_id" value={g.child_id} /><input type="hidden" name="profile_id" value={g.profile_id} /><input type="hidden" name="approved" value="true" />
                <button className="btn-primary btn-sm">Approve video</button>
              </form>
            </li>
          ))}</ul>
        )}
      </section>
    </div>
  );
}
