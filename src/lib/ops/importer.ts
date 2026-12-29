// CSV import of lesson history and observations from other systems (PRD F15). Pure functions: parsing, column
// guessing, matching names to KidHub's children and lessons. Server actions do the writing.

/** RFC 4180 CSV (quoted fields, doubled quotes, CRLF), or tab-separated if the first line has tabs and no commas. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const first = src.split(/\r?\n/, 1)[0] ?? '';
  const sep = first.includes('\t') && !first.includes(',') ? '\t' : first.split(';').length > first.split(',').length ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [], field = '', quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === sep) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((f) => f.trim())) rows.push(row.map((f) => f.trim()));
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim())) rows.push(row.map((f) => f.trim()));
  return rows;
}

export type ImportKind = 'lessons' | 'observations';
export const COLUMNS: Record<ImportKind, { key: string; label: string; required: boolean; guesses: RegExp }[]> = {
  lessons: [
    { key: 'child', label: 'Child (full name)', required: false, guesses: /^(child|student|name|child name|student name|full name)$/i },
    { key: 'first', label: 'Child first name', required: false, guesses: /first/i },
    { key: 'last', label: 'Child last name', required: false, guesses: /last|surname|family name/i },
    { key: 'lesson', label: 'Lesson', required: true, guesses: /lesson|material|activity|work|presentation/i },
    { key: 'area', label: 'Area (optional)', required: false, guesses: /area|subject|category/i },
    { key: 'status', label: 'Status', required: true, guesses: /status|level|stage|progress/i },
    { key: 'date', label: 'Date', required: true, guesses: /date|when|day|recorded/i },
    { key: 'note', label: 'Note (optional)', required: false, guesses: /note|comment/i },
  ],
  observations: [
    { key: 'child', label: 'Child (full name)', required: false, guesses: /^(child|student|name|child name|student name|full name|children|students)$/i },
    { key: 'first', label: 'Child first name', required: false, guesses: /first/i },
    { key: 'last', label: 'Child last name', required: false, guesses: /last|surname|family name/i },
    { key: 'date', label: 'Date', required: true, guesses: /date|when|day|observed/i },
    { key: 'body', label: 'Observation text', required: true, guesses: /observation|note|text|body|comment|description/i },
    { key: 'tags', label: 'Tags (optional)', required: false, guesses: /tag|domain|category/i },
  ],
};
export type Mapping = Record<string, number | null>;

/** Best guess of which column holds what, from the header row. Each column is used at most once. */
export function guessMapping(kind: ImportKind, header: string[]): Mapping {
  const used = new Set<number>(), m: Mapping = {};
  for (const c of COLUMNS[kind]) {
    const i = header.findIndex((h, idx) => !used.has(idx) && c.guesses.test(h.trim()));
    m[c.key] = i >= 0 ? i : null;
    if (i >= 0) used.add(i);
  }
  // A "Name" column next to first/last columns is not the full name.
  if (m.first !== null && m.last !== null) m.child = null;
  return m;
}

export function mappingProblem(kind: ImportKind, m: Mapping): string | null {
  for (const c of COLUMNS[kind]) if (c.required && m[c.key] == null) return `Choose the column for “${c.label}”.`;
  if (m.child == null && (m.first == null || m.last == null)) return 'Choose the child’s full-name column, or both first- and last-name columns.';
  return null;
}

export const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Dates as 2025-09-14, 9/14/2025, 14.09.2025 or 2025/09/14. Day-first only with dots. */
export function parseDate(s: string): string | null {
  const t = s.trim().slice(0, 10).replace(/\//g, '-');
  let y: number, mo: number, d: number, m;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t))) [y, mo, d] = [+m[1], +m[2], +m[3]];
  else if ((m = /^(\d{1,2})-(\d{1,2})-(\d{2,4})$/.exec(t))) [mo, d, y] = [+m[1], +m[2], +m[3] < 100 ? 2000 + +m[3] : +m[3]];
  else if ((m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s.trim()))) [d, mo, y] = [+m[1], +m[2], +m[3]];
  else return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1 || y < 2000 || y > 2100) return null;
  return dt.toISOString().slice(0, 10);
}

/** Status words other systems use, mapped to KidHub's. */
export function parseStatus(s: string): 'planned' | 'presented' | 'practicing' | 'mastered' | 'represent' | null {
  const t = norm(s);
  if (!t) return null;
  if (/^(p|presented|introduced|intro|given|i|lesson given|first presentation)$/.test(t)) return 'presented';
  if (/^(pr|practicing|practising|practice|working|developing|in progress|w|d)$/.test(t)) return 'practicing';
  if (/^(m|mastered|mastery|complete|completed|done|acquired|a|proficient)$/.test(t)) return 'mastered';
  if (/^(planned|plan|next|to present|ready)$/.test(t)) return 'planned';
  if (/^(re present|represent|re presented|needs review|review|r)$/.test(t)) return 'represent';
  return null;
}

export interface Kid { id: string; first_name: string; last_name: string }
/** A child by full name ("Ava Smith", "Smith, Ava") or first + last. Unique first names match on their own. */
export function matchChild(kids: Kid[], full: string | null, first: string | null, last: string | null): Kid | null {
  let f = first ?? '', l = last ?? '';
  if (full) {
    const c = full.includes(',') ? full.split(',').map((x) => x.trim()).reverse().join(' ') : full;
    const parts = norm(c).split(' ');
    f = parts[0] ?? ''; l = parts.slice(1).join(' ');
  }
  const nf = norm(f), nl = norm(l);
  const exact = kids.filter((k) => norm(k.first_name) === nf && norm(k.last_name) === nl);
  if (exact.length === 1) return exact[0];
  const byFirst = kids.filter((k) => norm(k.first_name) === nf && (!nl || norm(k.last_name).startsWith(nl.charAt(0))));
  return byFirst.length === 1 ? byFirst[0] : null;
}

export interface Lesson { id: string; name: string; area: string }
/** A lesson by name (ignoring case, accents and punctuation), using the area to break ties. */
export function matchLesson(lessons: Lesson[], name: string, area: string | null): Lesson | null {
  const n = norm(name), a = area ? norm(area) : '';
  const hits = lessons.filter((l) => norm(l.name) === n);
  if (hits.length === 1) return hits[0];
  if (hits.length > 1 && a) return hits.find((l) => norm(l.area) === a) ?? null;
  return null;
}

export const MAX_IMPORT_ROWS = 5000;
