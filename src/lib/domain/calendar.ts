// School calendar (PRD F10): event kinds and the iCalendar (.ics) feed families subscribe to.
import { addDays, localToUtc } from './time.ts';

export const EVENT_KINDS = ['event', 'closure', 'conference', 'deadline'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];
export const KIND_LABEL: Record<EventKind, string> = { event: 'Event', closure: 'School closed', conference: 'Conferences', deadline: 'Deadline' };
export const KIND_TONE: Record<EventKind, 'brand' | 'red' | 'amber' | 'gray'> = { event: 'brand', closure: 'red', conference: 'amber', deadline: 'gray' };
export const isEventKind = (v: unknown): v is EventKind => EVENT_KINDS.includes(v as EventKind);

export interface FeedEvent {
  id: string; school: string; kind: EventKind; title: string; starts_on: string; ends_on: string;
  start_time: string | null; end_time: string | null; notes: string | null; timezone: string;
}

/** RFC 5545 text escaping. */
export const icsEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Fold lines longer than 75 octets (continuation lines start with a space). */
export function icsFold(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out: string[] = [];
  let cur = '', len = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (len + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; len = 0; }
    cur += ch; len += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const dateOnly = (day: string) => day.replace(/-/g, '');

/**
 * An iCalendar document. All-day events use DATE values (end exclusive); timed events are converted
 * to UTC from the school's time zone, so every calendar app shows the right local time.
 */
export function buildIcs(events: FeedEvent[], calName: string, now: Date = new Date()): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//KidHub//School calendar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsEscape(calName)}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H'];
  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:${e.id}@kidhub`, `DTSTAMP:${stamp(now)}`);
    if (e.start_time) {
      const start = localToUtc(e.starts_on, e.start_time.slice(0, 5), e.timezone);
      const end = e.end_time ? localToUtc(e.ends_on, e.end_time.slice(0, 5), e.timezone) : new Date(start.getTime() + 60 * 60000);
      lines.push(`DTSTART:${stamp(start)}`, `DTEND:${stamp(end > start ? end : new Date(start.getTime() + 60 * 60000))}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${dateOnly(e.starts_on)}`, `DTEND;VALUE=DATE:${dateOnly(addDays(e.ends_on, 1))}`);
    }
    const prefix = e.kind === 'closure' ? 'Closed: ' : '';
    lines.push(`SUMMARY:${icsEscape(prefix + e.title)}`);
    const desc = [e.notes, e.school].filter(Boolean).join('\n\n');
    if (desc) lines.push(`DESCRIPTION:${icsEscape(desc)}`);
    lines.push(`CATEGORIES:${icsEscape(KIND_LABEL[e.kind] ?? 'Event')}`, 'TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(icsFold).join('\r\n') + '\r\n';
}

/** "Mon, Dec 20 – Fri, Dec 31" / "Mon, Jun 1 · 9:00–11:00" style label. */
export function eventWhen(e: { starts_on: string; ends_on: string; start_time: string | null; end_time: string | null }, fmt: (day: string) => string): string {
  const t = (x: string) => { const [h, m] = x.split(':').map(Number); const ap = h >= 12 ? 'pm' : 'am'; return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, '0')}` : ''}${ap}`; };
  const days = e.ends_on !== e.starts_on ? `${fmt(e.starts_on)} – ${fmt(e.ends_on)}` : fmt(e.starts_on);
  return e.start_time ? `${days} · ${t(e.start_time)}${e.end_time ? `–${t(e.end_time)}` : ''}` : days;
}
