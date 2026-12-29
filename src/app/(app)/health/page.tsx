import Link from 'next/link';
import { requireStaff } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import { OPS_NOTE } from '@/lib/ops/common.ts';
import { HEALTH_LABEL, HEALTH_STATE_LABEL, HEALTH_STATE_TONE, healthState, type HealthKind } from '@/lib/domain/forms.ts';
import { dayIn, formatDate } from '@/lib/domain/time.ts';
import { PageHeader, Notice, Badge, Empty } from '@/components/ui.tsx';
import { setRequiredHealth } from '../forms/actions.ts';

export const metadata = { title: 'Health records' };
const REQUIRABLE: HealthKind[] = ['immunization', 'physical', 'allergy_plan', 'medication'];

/** Every enrolled child's required health records at a glance (PRD F11.4). Records are added on each child's page. */
export default async function HealthPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requireStaff();
  const sp = await searchParams;
  const supabase = await supabaseServer();
  const today = dayIn(ctx.school.timezone);
  const [{ data: school, error }, { data: kids }, { data: recs }] = await Promise.all([
    supabase.from('schools').select('required_health').eq('id', ctx.school.id).single(),
    supabase.from('children').select('id, first_name, last_name, classroom:classrooms(name)').eq('school_id', ctx.school.id).eq('status', 'enrolled').order('first_name'),
    supabase.from('health_records').select('child_id, kind, expires_on').eq('school_id', ctx.school.id),
  ]);
  if (error) return (<div><PageHeader title="Health records" /><Notice tone="amber">{isMissingSchema(error) ? OPS_NOTE : error.message}</Notice></div>);
  const required = (school?.required_health ?? []) as HealthKind[];
  const byChild = new Map<string, { kind: string; expires_on: string | null }[]>();
  for (const r of recs ?? []) byChild.set(r.child_id, [...(byChild.get(r.child_id) ?? []), r]);
  const rows = (kids ?? []).map((k: any) => ({ ...k, states: required.map((kind) => healthState(byChild.get(k.id) ?? [], kind, today)) })) as { id: string; first_name: string; last_name: string; classroom: any; states: ReturnType<typeof healthState>[] }[];
  const attention = rows.filter((r) => r.states.some((s) => s.state !== 'ok'));
  const shown = sp.all ? rows : attention;

  return (
    <div className="space-y-5">
      <PageHeader title="Health records" subtitle="Immunizations, physicals and allergy plans for enrolled children. Families can add their own from their phone."
        actions={<Link href="/forms" className="btn-secondary btn-sm">Forms</Link>} />
      {ctx.isAdmin && (
        <form action={setRequiredHealth} className="card flex flex-wrap items-center gap-4">
          <span className="font-medium">Every child needs:</span>
          {REQUIRABLE.map((k) => (
            <label key={k} className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="required" value={k} defaultChecked={required.includes(k)} /> {HEALTH_LABEL[k]}</label>
          ))}
          <button className="btn-secondary btn-sm">Save</button>
        </form>
      )}
      {required.length === 0 ? <Empty>No records are required. {ctx.isAdmin ? 'Tick the ones every child needs.' : ''}</Empty> : (
        <section className="card overflow-x-auto">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="h2">{sp.all ? 'All children' : `${attention.length} of ${rows.length} children need something`}</h2>
            <Link href={sp.all ? '/health' : '/health?all=1'} className="text-sm text-brand underline">{sp.all ? 'Only those needing attention' : 'Show everyone'}</Link>
          </div>
          {shown.length === 0 ? <Empty>Everyone’s records are current.</Empty> : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-muted"><th className="py-1 pr-3">Child</th>{required.map((k) => <th key={k} className="py-1 pr-3">{HEALTH_LABEL[k]}</th>)}</tr></thead>
              <tbody className="divide-y divide-rule">
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-3"><Link href={`/children/${r.id}#health`} className="font-medium hover:underline">{r.first_name} {r.last_name}</Link>
                      <div className="text-xs text-muted">{(Array.isArray(r.classroom) ? r.classroom[0] : r.classroom)?.name}</div></td>
                    {r.states.map((s: ReturnType<typeof healthState>, i: number) => (
                      <td key={i} className="py-2 pr-3">
                        <Badge tone={HEALTH_STATE_TONE[s.state]}>{HEALTH_STATE_LABEL[s.state]}</Badge>
                        {s.expires_on && <div className="text-xs text-muted">{s.state === 'expired' ? 'expired' : 'until'} {formatDate(s.expires_on)}</div>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
}
