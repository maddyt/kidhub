import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isProgramLevel, type ProgramLevel } from '../domain/montessori.ts';
import {
  assembleSummary, defaultSections, parseSections, STATUS_LABEL,
  type ReportContent, type ReportSection, type ReportStatus, type TemplateSection,
} from '../domain/reports.ts';
import { FlowDoc } from '../pdf/flow.ts';
import { formatDate, ageLabel } from '../domain/time.ts';

export const REPORTS_NOTE = 'Progress reports, plans, the family journal, the calendar and conferences need the database update in supabase/migrations/0006_montessori_reports.sql. Run it in the Supabase SQL editor (after 0004 and 0005), then reload this page.';

export interface Template { id: string; org_id: string; program_level: ProgramLevel; name: string; sections: TemplateSection[]; family_note: boolean; archived: boolean }
export interface Report {
  id: string; school_id: string; child_id: string; template_id: string | null; title: string; period_start: string; period_end: string;
  status: ReportStatus; content: ReportContent; version: number; previous_id: string | null; author_id: string | null;
  approved_by: string | null; published_at: string | null; created_at: string; updated_at: string;
}

export const asReport = (r: any): Report => ({ ...r, content: normalizeContent(r.content) });

export function normalizeContent(raw: any): ReportContent {
  const sections: ReportSection[] = Array.isArray(raw?.sections) ? raw.sections.map((s: any) => ({
    key: String(s.key ?? ''), title: String(s.title ?? ''), kind: s.kind === 'area' ? 'area' : 'text', narrative: String(s.narrative ?? ''),
    ai: s.ai === true, ...(s.summary ? { summary: { presented: s.summary.presented ?? [], practicing: s.summary.practicing ?? [], mastered: s.summary.mastered ?? [] } } : {}),
  })) : [];
  return { sections, family_note: typeof raw?.family_note === 'string' ? raw.family_note : '', family_note_ai: raw?.family_note_ai === true,
    photos: Array.isArray(raw?.photos) ? raw.photos.filter((p: unknown) => typeof p === 'string').slice(0, 6) : [] };
}

export async function loadTemplates(supabase: SupabaseClient, orgId: string, level?: ProgramLevel) {
  let q = supabase.from('report_templates').select('*').eq('org_id', orgId).order('program_level').order('name');
  if (level) q = q.eq('program_level', level);
  const { data, error } = await q;
  return { error, templates: (data ?? []).map((t: any): Template => ({ ...t, program_level: isProgramLevel(t.program_level) ? t.program_level : 'primary', sections: parseSections(t.sections) })) };
}

/** Area names of a level's curriculum, in order (for default templates and summaries). */
export async function areaNames(supabase: SupabaseClient, orgId: string, level: ProgramLevel): Promise<string[]> {
  const { data } = await supabase.from('curriculum_areas').select('name').eq('org_id', orgId).eq('program_level', level).eq('archived', false).order('sort');
  return (data ?? []).map((a) => a.name as string);
}

export async function sectionsFor(supabase: SupabaseClient, orgId: string, level: ProgramLevel, template: Template | undefined): Promise<TemplateSection[]> {
  return template?.sections.length ? template.sections : defaultSections(await areaNames(supabase, orgId, level));
}

/** Lesson summaries per area for one child and period, from lesson records (F7.2). */
export async function childSummaries(supabase: SupabaseClient, orgId: string, childId: string, start: string, end: string) {
  const [recs, lessons] = await Promise.all([
    supabase.from('lesson_records').select('lesson_id, status, recorded_on, created_at').eq('child_id', childId).gte('recorded_on', start).lte('recorded_on', end),
    supabase.from('lessons').select('id, name, area:curriculum_areas(name)').eq('org_id', orgId),
  ]);
  const one = (x: any) => (Array.isArray(x) ? x[0] : x);
  const map = new Map((lessons.data ?? []).map((l: any) => [l.id as string, { name: l.name as string, area: one(l.area)?.name as string }]));
  return assembleSummary((recs.data ?? []) as any, map, start, end);
}

/** Shared, approved observations for one child in a period (what a family-facing report may draw on). */
export async function sharedObservations(supabase: SupabaseClient, childId: string, start: string, end: string) {
  const { data: links } = await supabase.from('observation_children').select('observation_id').eq('child_id', childId);
  const ids = (links ?? []).map((l) => l.observation_id);
  if (!ids.length) return [];
  const { data } = await supabase.from('observations').select('id, observed_at, body, tags, media_path')
    .in('id', ids).eq('shared_with_family', true).eq('approved', true)
    .gte('observed_at', `${start}T00:00:00Z`).lte('observed_at', `${end}T23:59:59Z`).order('observed_at', { ascending: false });
  return (data ?? []) as { id: string; observed_at: string; body: string; tags: string[] | null; media_path: string | null }[];
}

/** A new draft's content: the template's sections with lesson summaries filled in and empty narratives. */
export function draftContent(sections: TemplateSection[], summaries: Map<string, { presented: string[]; practicing: string[]; mastered: string[] }>): ReportContent {
  return {
    sections: sections.map((s) => ({ key: s.key, title: s.title, kind: s.kind, narrative: '',
      ...(s.kind === 'area' ? { summary: summaries.get(s.area ?? s.title) ?? { presented: [], practicing: [], mastered: [] } } : {}) })),
    family_note: '', photos: [],
  };
}

/** The report as a PDF for families (F7.5). Plain language; no AI markers, no staff comments. */
export async function reportPdf(supabase: SupabaseClient, report: Report, child: { first_name: string; last_name: string; birth_date: string | null },
  school: { name: string }, labels: { presented: string; practicing: string; mastered: string }): Promise<Uint8Array> {
  const doc = new FlowDoc(`${school.name} - ${child.first_name} ${child.last_name} - ${report.title}`);
  const age = ageLabel(child.birth_date, report.period_end);
  doc.title(`${child.first_name} ${child.last_name}`, `${report.title} - ${formatDate(report.period_start)} to ${formatDate(report.period_end)}${age ? ` - ${age}` : ''} - ${school.name}`);
  if (report.status !== 'published') doc.small(`${STATUS_LABEL[report.status]} - not yet shared with the family`);
  if (report.version > 1) doc.small(`Version ${report.version} (corrected)`);
  for (const s of report.content.sections) {
    doc.heading(s.title);
    doc.paragraph(s.narrative);
    if (s.summary) {
      const rows: [string, string[]][] = [[labels.mastered, s.summary.mastered], [labels.practicing, s.summary.practicing], [labels.presented, s.summary.presented]];
      for (const [label, names] of rows) if (names.length) { doc.subheading(label); doc.small(names.join(', '), 0); }
    }
  }
  if (report.content.family_note?.trim()) { doc.heading('A note for the family'); doc.paragraph(report.content.family_note); }
  const photos = report.content.photos ?? [];
  if (photos.length) {
    const imgs: Uint8Array[] = [];
    for (const p of photos) {
      const { data } = await supabase.storage.from('media').download(p);
      if (data) imgs.push(new Uint8Array(await data.arrayBuffer()));
    }
    doc.heading('Moments from this period');
    for (let i = 0; i < imgs.length; i += 3) doc.photos(imgs.slice(i, i + 3));
  }
  return doc.save();
}
