import Link from 'next/link';
import type { SupabaseClient } from '@supabase/supabase-js';
import { STATUS_LABEL, STATUS_TONE, type ReportStatus } from '@/lib/domain/reports.ts';
import { addDays, formatDate } from '@/lib/domain/time.ts';
import { Badge } from '@/components/ui.tsx';

/** A child's progress reports (all versions and states) and the portfolio export, for staff (PRD F6, F7). */
export async function ChildReports({ supabase, childId, today }: { supabase: SupabaseClient; childId: string; today: string }) {
  const { data, error } = await supabase.from('progress_reports').select('id, title, period_start, period_end, status, version')
    .eq('child_id', childId).order('period_end', { ascending: false }).order('version', { ascending: false });
  return (
    <section className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="h2">Reports & portfolio</h2>
        <Link href="/reports" className="btn-secondary btn-sm">Progress reports</Link>
      </div>
      {error ? <p className="muted text-sm">Reports need the 0006 database update.</p> : (data ?? []).length === 0 ? <p className="muted text-sm">No progress reports yet.</p> : (
        <ul className="divide-y divide-rule">{(data ?? []).map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <span><Link href={`/reports/${r.id}`} className="font-medium underline">{r.title}</Link>{r.version > 1 && <span className="muted"> · v{r.version}</span>}
              <span className="muted block text-xs">{formatDate(r.period_start)} – {formatDate(r.period_end)}</span></span>
            <Badge tone={STATUS_TONE[r.status as ReportStatus]}>{STATUS_LABEL[r.status as ReportStatus]}</Badge>
          </li>
        ))}</ul>
      )}
      <form action={`/api/portfolio/${childId}`} method="get" className="flex flex-wrap items-end gap-2">
        <label className="text-sm"><span className="label">From</span><input type="date" name="from" defaultValue={addDays(today, -365)} className="input py-1.5" /></label>
        <label className="text-sm"><span className="label">To</span><input type="date" name="to" defaultValue={today} className="input py-1.5" /></label>
        <button type="submit" className="btn-secondary btn-sm">Portfolio PDF</button>
      </form>
      <p className="muted text-xs">The portfolio contains only what the family can see: shared observations and photos, lesson progress and published reports.</p>
    </section>
  );
}
