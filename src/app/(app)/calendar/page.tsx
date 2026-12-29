import { requireStaff } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import { REPORTS_NOTE } from '@/lib/montessori/reports.ts';
import { EVENT_KINDS, KIND_LABEL } from '@/lib/domain/calendar.ts';
import { addDays, dayIn } from '@/lib/domain/time.ts';
import { PageHeader, Notice, Field } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { CalendarList, type CalEvent } from '@/components/CalendarList.tsx';
import { CalendarSubscribe } from '@/components/CalendarSubscribe.tsx';
import { addEvent, deleteEvent } from './actions.ts';

export const metadata = { title: 'Calendar' };

/** The school calendar (PRD F10): events, closures, conference periods and deadlines. */
export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requireStaff();
  const sp = await searchParams;
  const supabase = await supabaseServer();
  const today = dayIn(ctx.school.timezone);
  const from = sp.past ? addDays(today, -365) : today;
  const [{ data, error }, { data: rooms }] = await Promise.all([
    supabase.from('calendar_events').select('id, kind, title, starts_on, ends_on, start_time, end_time, notes, classroom_id')
      .eq('school_id', ctx.school.id).gte('ends_on', from).order('starts_on').order('start_time', { nullsFirst: true }).limit(300),
    supabase.from('classrooms').select('id, name').eq('school_id', ctx.school.id).order('name'),
  ]);
  if (error) return (<div><PageHeader title="Calendar" /><Notice tone="amber">{isMissingSchema(error) ? REPORTS_NOTE : error.message}</Notice></div>);
  const roomName = (id: string) => (rooms ?? []).find((r) => r.id === id)?.name;

  return (
    <div className="space-y-5">
      <PageHeader title="Calendar" subtitle={`${ctx.school.name} · families see school-wide events and their own classroom’s`}
        actions={<a href={sp.past ? '/calendar' : '/calendar?past=1'} className="btn-secondary btn-sm">{sp.past ? 'Upcoming only' : 'Include past year'}</a>} />
      {ctx.isAdmin && (
        <details className="card" open={!(data ?? []).length}>
          <summary className="cursor-pointer font-medium">Add to the calendar</summary>
          <ActionForm action={addEvent} resetOnSuccess className="mt-3 grid gap-3 sm:grid-cols-4">
            <Field label="Title" className="sm:col-span-2"><input name="title" required maxLength={120} className="input" placeholder="Spring picnic" /></Field>
            <Field label="Kind"><select name="kind" className="input">{EVENT_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></Field>
            <Field label="Who sees it"><select name="classroom_id" className="input"><option value="">Whole school</option>{(rooms ?? []).map((r) => <option key={r.id} value={r.id}>{r.name} only</option>)}</select></Field>
            <Field label="From"><input name="starts_on" type="date" required defaultValue={today} className="input" /></Field>
            <Field label="To (optional)"><input name="ends_on" type="date" className="input" /></Field>
            <Field label="Start time (optional)"><input name="start_time" type="time" className="input" /></Field>
            <Field label="End time (optional)"><input name="end_time" type="time" className="input" /></Field>
            <Field label="Details (optional)" className="sm:col-span-4"><textarea name="notes" rows={2} maxLength={2000} className="input" /></Field>
            <div className="sm:col-span-4"><SubmitButton>Add</SubmitButton></div>
          </ActionForm>
        </details>
      )}
      <CalendarList events={(data ?? []) as CalEvent[]} roomName={roomName}
        extra={ctx.isAdmin ? (e) => (<form action={deleteEvent}><input type="hidden" name="id" value={e.id} /><button className="text-xs text-muted underline" aria-label={`Delete ${e.title}`}>Delete</button></form>) : undefined} />
      <CalendarSubscribe supabase={supabase} userId={ctx.userId} back="/calendar" />
    </div>
  );
}
