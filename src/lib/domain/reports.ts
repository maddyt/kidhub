// Montessori progress reports (PRD F7): templates, the auto-assembled lesson summary, wording checks, workflow.
// Pure functions only, so they are unit-tested without a database.
import type { LessonStatus } from './montessori.ts';

export const REPORT_STATUSES = ['draft', 'ready', 'approved', 'published'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];
export const STATUS_LABEL: Record<ReportStatus, string> = { draft: 'Draft', ready: 'Ready for review', approved: 'Approved', published: 'Published' };
export const STATUS_TONE: Record<ReportStatus, 'gray' | 'amber' | 'brand' | 'green'> = { draft: 'gray', ready: 'amber', approved: 'brand', published: 'green' };

/** A template section: one Montessori area (narrative + lesson summary) or free text (e.g. social-emotional). */
export interface TemplateSection { key: string; title: string; kind: 'area' | 'text'; area?: string; prompt?: string }
export interface LessonSummary { presented: string[]; practicing: string[]; mastered: string[] }
export interface ReportSection { key: string; title: string; kind: 'area' | 'text'; narrative: string; ai?: boolean; summary?: LessonSummary }
export interface ReportContent { sections: ReportSection[]; family_note?: string; family_note_ai?: boolean; photos?: string[] }

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'section';

/** A sensible default template: one section per area, plus Grace and Courtesy / social-emotional growth. */
export function defaultSections(areaNames: string[]): TemplateSection[] {
  const sections: TemplateSection[] = areaNames.map((a) => ({ key: slug(a), title: a, kind: 'area', area: a }));
  if (!areaNames.some((a) => /grace|courtesy|social/i.test(a))) {
    sections.push({ key: 'social-emotional', title: 'Social and emotional growth', kind: 'text', prompt: 'Friendships, independence, concentration, care for others and the environment.' });
  }
  return sections;
}

/** Parse a template's sections from the database, dropping anything malformed. */
export function parseSections(raw: unknown): TemplateSection[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw.flatMap((s: any) => {
    if (!s || typeof s.title !== 'string' || !s.title.trim()) return [];
    const kind = s.kind === 'area' ? 'area' : 'text';
    let key = typeof s.key === 'string' && s.key ? s.key : slug(s.title);
    while (seen.has(key)) key += '-2';
    seen.add(key);
    return [{ key, title: s.title.trim().slice(0, 80), kind, ...(kind === 'area' ? { area: String(s.area ?? s.title) } : {}),
      ...(typeof s.prompt === 'string' && s.prompt.trim() ? { prompt: s.prompt.trim().slice(0, 300) } : {}) } as TemplateSection];
  });
}

/**
 * Lessons per area for a reporting period: each lesson's latest status recorded within the period.
 * "Needs re-presentation" counts as presented (families never see that label); "planned" is left out.
 */
export function assembleSummary(
  records: { lesson_id: string; status: LessonStatus; recorded_on: string; created_at?: string }[],
  lessons: Map<string, { name: string; area: string }>, start: string, end: string,
): Map<string, LessonSummary> {
  const latest = new Map<string, { status: LessonStatus; on: string; at: string }>();
  for (const r of records) {
    if (r.recorded_on < start || r.recorded_on > end || r.status === 'planned') continue;
    const cur = latest.get(r.lesson_id);
    const at = r.created_at ?? '';
    if (!cur || r.recorded_on > cur.on || (r.recorded_on === cur.on && at > cur.at)) latest.set(r.lesson_id, { status: r.status, on: r.recorded_on, at });
  }
  const out = new Map<string, LessonSummary>();
  for (const [id, v] of latest) {
    const l = lessons.get(id);
    if (!l) continue;
    const s = out.get(l.area) ?? { presented: [], practicing: [], mastered: [] };
    (v.status === 'mastered' ? s.mastered : v.status === 'practicing' ? s.practicing : s.presented).push(l.name);
    out.set(l.area, s);
  }
  for (const s of out.values()) { s.presented.sort(); s.practicing.sort(); s.mastered.sort(); }
  return out;
}

/**
 * Wording a Montessori report never uses (PRD F7.6, §8): grades, scores, rankings, comparisons with other
 * children, and diagnostic-sounding language. Matches are shown to the guide; they never block saving.
 */
const REPORT_DENY: [RegExp, string][] = [
  [/\b(grade[sd]?|graded|grading)\b/i, 'grades'],
  [/\bscor(e|es|ed|ing)\b/i, 'scores'],
  [/\b(percentile|ranked|ranking|rank)\b/i, 'ranking'],
  [/\b(above|below)[- ]average\b|\baverage for (his|her|their|an?) age\b/i, 'comparison with an average'],
  [/\b(ahead of|behind|compared (to|with)|better than|worse than|smarter than)\b[^.]{0,30}\b(peers|classmates|other children|others|age group|friends)\b/i, 'comparison with other children'],
  [/\b(behind|ahead) (for|of) (his|her|their) age\b/i, 'comparison with an age norm'],
  [/\b(gifted|advanced learner|slow learner|struggling student|underachiev\w*|overachiev\w*)\b/i, 'labels'],
  [/\b(needs improvement|meets expectations|exceeds expectations|unsatisfactory|satisfactory|proficient|below standard)\b/i, 'rating-scale words'],
  [/\b\d+\s*(\/|out of)\s*\d+\b|\b[A-F][+-]?\s*(grade|level)\b|\blevel \d\b/i, 'ratings'],
  [/\b(delay(ed)?|disorder|adhd|autis\w*|dyslex\w*|diagnos\w*|syndrome|disabilit\w*|deficit|therapy|therapist|evaluation for)\b/i, 'diagnostic language'],
];

export interface WordingHit { label: string; match: string }
export function scanReportText(text: string): WordingHit[] {
  const hits: WordingHit[] = [];
  for (const [re, label] of REPORT_DENY) { const m = text.match(re); if (m) hits.push({ label, match: m[0] }); }
  return hits;
}

/** Every flagged phrase in a report's sections and family note, with where it was found. */
export function scanReport(content: ReportContent): { where: string; hits: WordingHit[] }[] {
  const out: { where: string; hits: WordingHit[] }[] = [];
  for (const s of content.sections ?? []) { const h = scanReportText(s.narrative ?? ''); if (h.length) out.push({ where: s.title, hits: h }); }
  const f = scanReportText(content.family_note ?? '');
  if (f.length) out.push({ where: 'Family note', hits: f });
  return out;
}

/** Template validation (F7.6): rating scales don't belong in a Montessori report template. */
export function templateWarnings(sections: TemplateSection[]): string[] {
  const re = /\b(rating|rate|scale|score|grade|level|1\s*-\s*[3-5]|meets|exceeds|proficien\w*|mastery level)\b/i;
  return sections.filter((s) => re.test(`${s.title} ${s.prompt ?? ''}`))
    .map((s) => `“${s.title}” looks like a rating scale. Montessori reports describe the child’s work in words, without grades or levels.`);
}

/** Which moves each person can make. The database enforces the same rules. */
export function allowedMoves(status: ReportStatus, isAdmin: boolean): ReportStatus[] {
  switch (status) {
    case 'draft': return isAdmin ? ['ready', 'approved'] : ['ready'];
    case 'ready': return isAdmin ? ['draft', 'approved'] : ['draft'];
    case 'approved': return isAdmin ? ['draft', 'published'] : [];
    default: return [];
  }
}

/** Reporting periods offered by default: fall (Aug–Dec) and spring (Jan–Jun) of the school year containing `day`. */
export function defaultTerms(day: string): { title: string; start: string; end: string }[] {
  const y = Number(day.slice(0, 4)), m = Number(day.slice(5, 7));
  const fallYear = m >= 7 ? y : y - 1;
  return [
    { title: `Fall ${fallYear} progress report`, start: `${fallYear}-08-01`, end: `${fallYear}-12-31` },
    { title: `Spring ${fallYear + 1} progress report`, start: `${fallYear + 1}-01-01`, end: `${fallYear + 1}-06-30` },
  ];
}

/** Of several published versions of a report, families see only the newest (corrections replace, never edit). */
export function latestVersions<T extends { id: string; previous_id: string | null }>(reports: T[]): T[] {
  const replaced = new Set(reports.map((r) => r.previous_id).filter(Boolean));
  return reports.filter((r) => !replaced.has(r.id));
}
