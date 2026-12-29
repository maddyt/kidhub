// Montessori record keeping: progress statuses, per-school terminology, current status per lesson,
// and lesson coverage. Pure functions (no I/O), shared by server pages and tests.
// Product rules (PRD-MONTESSORI §3): progress is per child and per lesson; nothing here produces
// scores, rankings or comparisons between children.

export const STATUSES = ['planned', 'presented', 'practicing', 'mastered', 'represent'] as const;
export type LessonStatus = (typeof STATUSES)[number];

export const DEFAULT_LABELS: Record<LessonStatus, string> = {
  planned: 'Planned', presented: 'Presented', practicing: 'Practicing', mastered: 'Mastered', represent: 'Needs re-presentation',
};

export const PROGRAM_LEVELS = [
  { key: 'nido', label: 'Nido (infants)' },
  { key: 'toddler', label: 'Young Children’s Community (toddlers)' },
  { key: 'primary', label: 'Primary / Children’s House (about 3–6)' },
  { key: 'lower_elementary', label: 'Lower Elementary (about 6–9)' },
  { key: 'upper_elementary', label: 'Upper Elementary (about 9–12)' },
] as const;
export type ProgramLevel = (typeof PROGRAM_LEVELS)[number]['key'];
export const isProgramLevel = (v: unknown): v is ProgramLevel => PROGRAM_LEVELS.some((l) => l.key === v);

export interface MontessoriSettings {
  enabled: boolean;
  /** What the school calls its teachers, e.g. "Guide". */
  staffTitle: string;
  labels: Record<LessonStatus, string>;
  usePlanned: boolean;
  useRepresent: boolean;
  /** School days without a new presentation before the coverage insight appears. */
  coverageDays: number;
  /** What the school calls a classroom, e.g. "Community" or "Environment". */
  roomTerm: string;
}

/** Settings from a school row (`program_type`, `montessori` jsonb), with safe defaults for anything missing. */
export function resolveSettings(programType: string | null | undefined, raw: unknown): MontessoriSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawLabels = (r.labels && typeof r.labels === 'object' ? r.labels : {}) as Record<string, unknown>;
  const labels = { ...DEFAULT_LABELS };
  for (const s of STATUSES) {
    const v = rawLabels[s];
    if (typeof v === 'string' && v.trim()) labels[s] = v.trim().slice(0, 40);
  }
  const days = Number(r.coverage_days);
  return {
    enabled: programType === 'montessori',
    staffTitle: typeof r.staff_title === 'string' && r.staff_title.trim() ? r.staff_title.trim().slice(0, 30) : 'Guide',
    labels,
    usePlanned: r.use_planned === true,
    useRepresent: r.use_represent !== false,
    coverageDays: Number.isInteger(days) && days >= 3 && days <= 60 ? days : 10,
    roomTerm: typeof r.room_term === 'string' && r.room_term.trim() ? r.room_term.trim().slice(0, 30) : 'Classroom',
  };
}

/** Statuses a guide can choose, in sequence order. */
export function activeStatuses(s: MontessoriSettings): LessonStatus[] {
  return STATUSES.filter((st) => (st !== 'planned' || s.usePlanned) && (st !== 'represent' || s.useRepresent));
}

export const isLessonStatus = (v: unknown): v is LessonStatus => STATUSES.includes(v as LessonStatus);

export interface LessonRecordLite {
  id?: string; child_id: string; lesson_id: string; status: LessonStatus; recorded_on: string; created_at: string;
}

const key = (child: string, lesson: string) => `${child}:${lesson}`;

/** Latest record per child and lesson (by date recorded, then by when it was entered). */
export function currentStatuses<T extends LessonRecordLite>(records: T[]): Map<string, T> {
  const out = new Map<string, T>();
  for (const r of records) {
    const k = key(r.child_id, r.lesson_id);
    const cur = out.get(k);
    if (!cur || r.recorded_on > cur.recorded_on || (r.recorded_on === cur.recorded_on && r.created_at > cur.created_at)) out.set(k, r);
  }
  return out;
}
export const statusKey = key;

/** Weekdays strictly after `from` up to and including `to` (YYYY-MM-DD). 0 if `to` is not after `from`. */
export function schoolDaysBetween(from: string, to: string): number {
  const d0 = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const d1 = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  let n = 0;
  for (let t = d0 + 864e5; t <= d1; t += 864e5) {
    const dow = new Date(t).getUTCDay();
    if (dow !== 0 && dow !== 6) n++;
  }
  return n;
}

export interface CoverageInput {
  /** Enrolled children in Montessori schools. */
  children: { id: string; school_id: string }[];
  /** Most recent date each child was presented a lesson (status presented or represent), if any. */
  lastPresented: Map<string, string>;
  /** Per Montessori school: its local "today", threshold, and whether it has recorded any lesson recently (in use). */
  schools: Map<string, { today: string; coverageDays: number; inUse: boolean }>;
}

export interface CoverageGap { child_id: string; school_id: string; lastPresentedOn: string | null; schoolDays: number | null }

/**
 * Children who haven't been presented a new lesson for `coverageDays` school days, in schools that are
 * actually using lesson records (so a school that hasn't started doesn't light up with alerts).
 * This is a prompt for the adults to check in, never a judgement about the child.
 */
export function coverageGaps({ children, lastPresented, schools }: CoverageInput): CoverageGap[] {
  const gaps: CoverageGap[] = [];
  for (const c of children) {
    const s = schools.get(c.school_id);
    if (!s || !s.inUse) continue;
    const last = lastPresented.get(c.id) ?? null;
    if (!last) { gaps.push({ child_id: c.id, school_id: c.school_id, lastPresentedOn: null, schoolDays: null }); continue; }
    const days = schoolDaysBetween(last, s.today);
    if (days >= s.coverageDays) gaps.push({ child_id: c.id, school_id: c.school_id, lastPresentedOn: last, schoolDays: days });
  }
  return gaps;
}

/** Badge tone for a status. Colors are always paired with the label text (never color alone). */
export const STATUS_TONE: Record<LessonStatus, 'gray' | 'brand' | 'amber' | 'green' | 'red'> = {
  planned: 'gray', presented: 'brand', practicing: 'amber', mastered: 'green', represent: 'red',
};

/**
 * Short, unique cell marks for the matrix, from the school's own labels: the first letter, or more letters
 * when two labels start alike (Presented → P, Practicing → Pr). Always shown with the full label as a tooltip.
 */
export function statusMarks(s: MontessoriSettings): Record<LessonStatus, string> {
  const marks = {} as Record<LessonStatus, string>;
  const used = new Set<string>();
  for (const st of STATUSES) {
    if (st === 'planned') { marks[st] = '·'; continue; }
    const word = s.labels[st].replace(/[^\p{L}\p{N}]/gu, '') || st;
    let n = 1, mark = word.slice(0, 1).toUpperCase();
    while (used.has(mark) && n < word.length) { n++; mark = word[0].toUpperCase() + word.slice(1, n).toLowerCase(); }
    used.add(mark);
    marks[st] = mark;
  }
  return marks;
}

/** Observation tags from a comma-separated field: trimmed, lower-case, unique, at most 10. */
export function parseTags(raw: string): string[] {
  return [...new Set(raw.split(',').map((t) => t.trim().toLowerCase().slice(0, 40)).filter(Boolean))].slice(0, 10);
}

/** Suggested observation tags: developmental domains plus Montessori-specific ones. */
export const SUGGESTED_TAGS = ['concentration', 'independence', 'social', 'language', 'fine motor', 'gross motor', 'emotional', 'grace and courtesy', 'repetition', 'choice of work'];
/** Extra tags for infant and toddler rooms (PRD F14.2). */
export const INFANT_TAGS = ['movement', 'language', 'care of self', 'toileting learning', 'eating', 'sleep', 'separation'];
export const isInfantRoom = (ageGroup: string | null | undefined) => ageGroup === 'infant' || ageGroup === 'toddler';

/** "2½–4 yrs" style label for a lesson's typical age range in months, or null. */
export function ageRangeLabel(min: number | null | undefined, max: number | null | undefined): string | null {
  const y = (m: number) => { const whole = Math.floor(m / 12), half = m % 12 >= 6; return whole === 0 && half ? '½' : `${whole}${half ? '½' : ''}`; };
  if (min == null && max == null) return null;
  if (min != null && max != null) return `${y(min)}–${y(max)} yrs`;
  return min != null ? `${y(min)}+ yrs` : `up to ${y(max!)} yrs`;
}

/** Months from a "years" form value (e.g. "2.5"), or null when blank or out of range. */
export function yearsToMonths(v: string): number | null {
  const n = Number(v.trim());
  if (!v.trim() || !Number.isFinite(n) || n < 0 || n > 18) return null;
  return Math.round(n * 12);
}

export interface AreaActivity { area_id: string; presentations: number; children: number }

/**
 * Presentations (presented or re-presented) per area since `since`, for a classroom's planning view.
 * Staff-only counts (PRD F3.9); "few" is decided by the caller.
 */
export function areaActivity(
  records: { child_id: string; lesson_id: string; status: LessonStatus; recorded_on: string }[],
  lessonArea: Map<string, string>, areaIds: string[], since: string,
): AreaActivity[] {
  const by = new Map(areaIds.map((id) => [id, { area_id: id, presentations: 0, kids: new Set<string>() }]));
  for (const r of records) {
    if (r.recorded_on < since || (r.status !== 'presented' && r.status !== 'represent')) continue;
    const a = by.get(lessonArea.get(r.lesson_id) ?? '');
    if (a) { a.presentations++; a.kids.add(r.child_id); }
  }
  return [...by.values()].map((a) => ({ area_id: a.area_id, presentations: a.presentations, children: a.kids.size }));
}

/** Lessons whose prerequisites the child has mastered (or that have none) and that the child hasn't started. */
export function readyForNext(
  lessons: { id: string; prerequisites: string[]; archived?: boolean }[], statusOf: (lessonId: string) => LessonStatus | undefined,
): string[] {
  return lessons.filter((l) => !l.archived && l.prerequisites.length > 0 && !statusOf(l.id)
    && l.prerequisites.every((p) => statusOf(p) === 'mastered')).map((l) => l.id);
}
