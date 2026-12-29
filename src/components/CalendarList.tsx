import { KIND_LABEL, KIND_TONE, eventWhen, type EventKind } from '@/lib/domain/calendar.ts';
import { formatDate } from '@/lib/domain/time.ts';
import { Badge, Empty } from '@/components/ui.tsx';

export interface CalEvent { id: string; kind: EventKind; title: string; starts_on: string; ends_on: string; start_time: string | null; end_time: string | null; notes: string | null; classroom_id: string | null }

/** Upcoming events grouped by month. `extra` renders per-event controls (e.g. delete for admins). */
export function CalendarList({ events, roomName, extra }: { events: CalEvent[]; roomName: (id: string) => string | undefined; extra?: (e: CalEvent) => React.ReactNode }) {
  if (!events.length) return <Empty>Nothing on the calendar yet.</Empty>;
  const months = new Map<string, CalEvent[]>();
  for (const e of events) { const k = e.starts_on.slice(0, 7); months.set(k, [...(months.get(k) ?? []), e]); }
  const short = (d: string) => formatDate(d).replace(/, \d{4}$/, '');
  return (
    <div className="space-y-4">{[...months].map(([m, list]) => (
      <section key={m} className="card">
        <h2 className="h2 mb-2">{new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`))}</h2>
        <ul className="divide-y divide-rule">{list.map((e) => (
          <li key={e.id} className="flex flex-wrap items-start justify-between gap-2 py-2">
            <div>
              <div className="flex flex-wrap items-center gap-2"><span className="font-medium">{e.title}</span><Badge tone={KIND_TONE[e.kind]}>{KIND_LABEL[e.kind]}</Badge>
                {e.classroom_id && <span className="muted text-xs">{roomName(e.classroom_id) ?? 'One classroom'}</span>}</div>
              <div className="muted text-sm">{eventWhen(e, short)}</div>
              {e.notes && <p className="mt-1 whitespace-pre-line text-sm">{e.notes}</p>}
            </div>
            {extra?.(e)}
          </li>
        ))}</ul>
      </section>
    ))}</div>
  );
}
