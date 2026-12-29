import type { SupabaseClient } from '@supabase/supabase-js';
import type { Ctx } from '@/lib/context.ts';
import { loadFamilyChildren } from '@/lib/data/family.ts';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { resetPin } from '@/app/(app)/attendance/front-door/actions.ts';

/** "My check-in PIN" for the front-door kiosk: one per school, for full-access guardians (PRD F12.1). */
export async function FamilyPin({ supabase, ctx }: { supabase: SupabaseClient; ctx: Ctx }) {
  const kids = (await loadFamilyChildren(supabase, ctx)).filter((k) => k.access === 'full');
  const probe = await supabase.from('family_pins').select('school_id').eq('profile_id', ctx.userId);
  if (probe.error || !kids.length) return null;
  const schools = [...new Map(kids.map((k) => [k.school_id, k.school_name])).entries()];
  const has = new Set((probe.data ?? []).map((p) => p.school_id));
  return (
    <section className="card space-y-3">
      <h2 className="h2">Front-door check-in PIN</h2>
      <p className="muted text-sm">If your school has a check-in tablet, enter this PIN there to check your children in and out. It’s yours alone: don’t share it. You can also scan the QR code by the door with your phone.</p>
      {schools.map(([id, name]) => (
        <ActionForm key={id} action={resetPin} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="school_id" value={id} />
          {schools.length > 1 && <span className="font-medium">{name}</span>}
          <span className="text-sm text-muted">{has.has(id) ? 'You have a PIN.' : 'No PIN yet.'}</span>
          <SubmitButton className="btn-secondary btn-sm" pendingText="…">{has.has(id) ? 'Get a new PIN' : 'Get my PIN'}</SubmitButton>
        </ActionForm>
      ))}
    </section>
  );
}
