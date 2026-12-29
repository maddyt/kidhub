import { requireFamily } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { loadFamilyChildren } from '@/lib/data/family.ts';
import { OPS_FAMILY_NOTE } from '@/lib/ops/common.ts';
import { dayIn } from '@/lib/domain/time.ts';
import { PageHeader, Empty, Notice } from '@/components/ui.tsx';
import { ChildRecords, HealthRecordForm } from '@/components/ops/ChildRecords.tsx';

export const metadata = { title: 'Health & forms' };

/** A family's view of each child's forms and health records, and where they add immunization records etc. (PRD F11.4). */
export default async function FamilyHealthPage() {
  const ctx = await requireFamily();
  const supabase = await supabaseServer();
  const kids = (await loadFamilyChildren(supabase, ctx)).filter((k) => k.access === 'full');
  const probe = await supabase.from('health_records').select('id').limit(1);
  const tz = kids[0]?.timezone ?? 'UTC';
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title="Health & forms" subtitle="Immunization records, physicals and allergy plans the school keeps on file, and the forms you’ve signed." />
      {probe.error ? <Notice tone="amber">{OPS_FAMILY_NOTE}</Notice> : kids.length === 0 ? <Empty>No children linked to your account.</Empty> : (
        <>
          <section className="card">
            <h2 className="h2 mb-2">Add a record</h2>
            <p className="muted mb-3 text-sm">Upload a PDF or a photo of the paper record. Only your child’s school and your family can see it.</p>
            <HealthRecordForm kids={kids.map((k) => ({ id: k.id, first_name: k.first_name }))} />
          </section>
          {kids.map((k) => (
            <div key={k.id} className="space-y-2">
              <h2 className="h2">{k.first_name}</h2>
              <ChildRecords supabase={supabase} childId={k.id} today={dayIn(tz)} tz={tz} viewerId={ctx.userId} canAdd={false} family />
            </div>
          ))}
        </>
      )}
    </div>
  );
}
