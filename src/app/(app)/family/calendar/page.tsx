import { requireFamily } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { loadFamilyChildren } from '@/lib/data/family.ts';
import { dayIn } from '@/lib/domain/time.ts';
import { PageHeader, Notice } from '@/components/ui.tsx';
import { CalendarList, type CalEvent } from '@/components/CalendarList.tsx';
import { CalendarSubscribe } from '@/components/CalendarSubscribe.tsx';

export const metadata = { title: 'Calendar' };

/** What's coming up at school (PRD F10.2): row-level security limits it to school-wide and their own classroom’s events. */
export default async function FamilyCalendar() {
  const ctx = await requireFamily();
  const supabase = await supabaseServer();
  const kids = await loadFamilyChildren(supabase, ctx);
  const today = dayIn(kids[0]?.timezone ?? 'UTC');
  const { data, error } = await supabase.from('calendar_events').select('id, kind, title, starts_on, ends_on, start_time, end_time, notes, classroom_id')
    .gte('ends_on', today).order('starts_on').order('start_time', { nullsFirst: true }).limit(200);
  const rooms = new Map(kids.map((k) => [k.classroom ?? '', k.classroom]));
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="Calendar" subtitle="Events, closures and important dates" />
      {error ? <Notice tone="amber">The school calendar isn’t switched on yet.</Notice> : (
        <>
          <CalendarList events={(data ?? []) as CalEvent[]} roomName={() => (rooms.size === 1 ? [...rooms.values()][0] ?? undefined : 'Your child’s classroom')} />
          <CalendarSubscribe supabase={supabase} userId={ctx.userId} back="/family/calendar" />
        </>
      )}
    </div>
  );
}
