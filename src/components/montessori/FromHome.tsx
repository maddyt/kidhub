import Link from 'next/link';
import type { SupabaseClient } from '@supabase/supabase-js';
import { signPhotos } from '@/lib/data/media.ts';
import { formatDateTime } from '@/lib/domain/time.ts';

/** The last week of home journal entries (PRD F9), for guides. Renders nothing before 0006 or when there are none. */
export async function FromHome({ supabase, schoolId, tz, childId }: { supabase: SupabaseClient; schoolId: string; tz: string; childId?: string }) {
  let q = supabase.from('home_notes').select('id, child_id, body, media_path, created_at, child:children(first_name, last_name)')
    .eq('school_id', schoolId).gte('created_at', new Date(Date.now() - 7 * 864e5).toISOString()).order('created_at', { ascending: false }).limit(childId ? 20 : 8);
  if (childId) q = q.eq('child_id', childId);
  const { data, error } = await q;
  if (error || !data?.length) return null;
  const urls = await signPhotos(supabase, data.map((n) => n.media_path));
  const one = (x: any) => (Array.isArray(x) ? x[0] : x);
  return (
    <section className="card">
      <h2 className="h2 mb-2">From home <span className="muted text-sm font-normal">· last 7 days</span></h2>
      <ul className="space-y-3">{data.map((n) => {
        const c = one(n.child);
        return (
          <li key={n.id} className="flex gap-3 text-sm">
            {n.media_path && urls.get(n.media_path) && <img src={urls.get(n.media_path)} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" />}
            <div>
              <div className="text-xs text-muted">{!childId && c && <Link href={`/children/${n.child_id}`} className="font-medium text-ink underline">{c.first_name} {c.last_name.slice(0, 1)}.</Link>} {formatDateTime(n.created_at, tz)}</div>
              <p className="whitespace-pre-line">{n.body}</p>
            </div>
          </li>
        );
      })}</ul>
    </section>
  );
}
