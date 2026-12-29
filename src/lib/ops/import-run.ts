import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { COLUMNS, MAX_IMPORT_ROWS, guessMapping, mappingProblem, matchChild, matchLesson, parseCsv, parseDate, parseStatus, type ImportKind, type Kid, type Lesson, type Mapping } from './importer.ts';

export interface ImportPlan {
  header: string[];
  mapping: Mapping;
  problem: string | null;
  total: number;
  ready: number;
  sample: string[][];
  unmatchedChildren: { name: string; rows: number }[];
  unmatchedLessons: { name: string; area: string | null; rows: number }[];
  badDates: number;
  badStatus: number;
  rows: ({ child_ids: string[]; date: string; lesson_id?: string; lesson_name?: string; area?: string | null; status?: string; note?: string | null; body?: string; tags?: string[] })[];
}

const bump = <T extends { rows: number }>(list: T[], key: (t: T) => boolean, make: () => T) => {
  const hit = list.find(key);
  if (hit) hit.rows++; else list.push(make());
};

/** Read a CSV and work out what would be imported, without writing anything. */
export async function planImport(supabase: SupabaseClient, school: { id: string; org_id: string }, kind: ImportKind, csv: string, given?: Mapping): Promise<ImportPlan> {
  const all = parseCsv(csv);
  const header = all[0] ?? [];
  const data = all.slice(1, MAX_IMPORT_ROWS + 1);
  const mapping = given ?? guessMapping(kind, header);
  const plan: ImportPlan = { header, mapping, problem: mappingProblem(kind, mapping), total: data.length, ready: 0, sample: data.slice(0, 5), unmatchedChildren: [], unmatchedLessons: [], badDates: 0, badStatus: 0, rows: [] };
  if (all.length - 1 > MAX_IMPORT_ROWS) plan.problem = `Import at most ${MAX_IMPORT_ROWS} rows at a time. Split the file.`;
  if (plan.problem) return plan;

  const [{ data: kids }, { data: lessons }] = await Promise.all([
    supabase.from('children').select('id, first_name, last_name').eq('school_id', school.id),
    kind === 'lessons' ? supabase.from('lessons').select('id, name, area:curriculum_areas(name)').eq('org_id', school.org_id) : Promise.resolve({ data: [] as any[] }),
  ]);
  const kidList = (kids ?? []) as Kid[];
  const lessonList: Lesson[] = (lessons ?? []).map((l: any) => ({ id: l.id, name: l.name, area: (Array.isArray(l.area) ? l.area[0] : l.area)?.name ?? '' }));
  const cell = (r: string[], k: string) => (mapping[k] != null ? (r[mapping[k]!] ?? '').trim() : '') || null;

  for (const r of data) {
    const date = parseDate(cell(r, 'date') ?? '');
    if (!date) { plan.badDates++; continue; }
    const names = (cell(r, 'child') ?? '').split(';').map((s) => s.trim()).filter(Boolean);
    const found = names.length ? names.map((n) => ({ n, k: matchChild(kidList, n, null, null) })) : [{ n: `${cell(r, 'first') ?? ''} ${cell(r, 'last') ?? ''}`.trim(), k: matchChild(kidList, null, cell(r, 'first'), cell(r, 'last')) }];
    const missing = found.filter((f) => !f.k);
    if (missing.length) { for (const f of missing) bump(plan.unmatchedChildren, (u) => u.name === f.n, () => ({ name: f.n || '(blank)', rows: 1 })); continue; }
    const child_ids = found.map((f) => f.k!.id);
    if (kind === 'lessons') {
      const status = parseStatus(cell(r, 'status') ?? '');
      if (!status) { plan.badStatus++; continue; }
      const name = (cell(r, 'lesson') ?? '').slice(0, 120), area = cell(r, 'area');
      if (!name) continue;
      const l = matchLesson(lessonList, name, area);
      if (!l) bump(plan.unmatchedLessons, (u) => u.name.toLowerCase() === name.toLowerCase(), () => ({ name, area, rows: 1 }));
      plan.rows.push({ child_ids, date, lesson_id: l?.id, lesson_name: name, area, status, note: cell(r, 'note')?.slice(0, 2000) ?? null });
    } else {
      const body = cell(r, 'body')?.slice(0, 5000);
      if (!body) continue;
      plan.rows.push({ child_ids, date, body, tags: (cell(r, 'tags') ?? '').split(/[,;]/).map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 10) });
    }
  }
  plan.ready = plan.rows.filter((r) => kind !== 'lessons' || r.lesson_id).length;
  return plan;
}

export const columnsFor = (kind: ImportKind) => COLUMNS[kind];
