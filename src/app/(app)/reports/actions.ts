'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireMontessori } from '@/lib/montessori/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import {
  REPORTS_NOTE, asReport, childSummaries, draftContent, loadTemplates, sectionsFor, sharedObservations,
} from '@/lib/montessori/reports.ts';
import { allowedMoves, parseSections, scanReport, slug, templateWarnings, type ReportStatus } from '@/lib/domain/reports.ts';
import { isProgramLevel } from '@/lib/domain/montessori.ts';
import { ageLabel } from '@/lib/domain/time.ts';
import { draftReport } from '@/lib/ai/reports.ts';
import { allow, LIMITS, TOO_MANY } from '@/lib/security/rate-limit.ts';
import type { ActionResult } from '@/components/ActionForm.tsx';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const fail = (e: { code?: string; message: string }): ActionResult => ({ error: isMissingSchema(e) ? REPORTS_NOTE : e.message });

function refresh(id?: string) {
  revalidatePath('/reports');
  if (id) revalidatePath(`/reports/${id}`);
  revalidatePath('/family/milestones');
  revalidatePath('/dashboard');
}

// ───────────────────────── Templates (F7.1) ─────────────────────────

/** Save a report template. Sections come as parallel form arrays; rating-scale wording is warned about. */
export async function saveTemplate(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireMontessori();
  if (!ctx.isAdmin) return { error: 'Only owners and directors can change report templates.' };
  const level = str(form, 'program_level');
  if (!isProgramLevel(level)) return { error: 'Choose a program level.' };
  const name = str(form, 'name').slice(0, 120);
  if (!name) return { error: 'Name the template.' };
  const titles = form.getAll('s_title').map(String), kinds = form.getAll('s_kind').map(String);
  const areas = form.getAll('s_area').map(String), prompts = form.getAll('s_prompt').map(String);
  const sections = parseSections(titles.map((t, i) => ({ title: t, kind: kinds[i], area: areas[i] || t, prompt: prompts[i], key: slug(t) })).filter((s) => s.title.trim()));
  if (!sections.length) return { error: 'Add at least one section.' };
  const row = { org_id: ctx.school.org_id, program_level: level, name, sections, family_note: form.get('family_note') === 'on' };
  const supabase = await supabaseServer();
  const id = str(form, 'id');
  const { error } = id ? await supabase.from('report_templates').update(row).eq('id', id) : await supabase.from('report_templates').insert(row);
  if (error) return error.code === '23505' ? { error: 'There is already a template with that name for this level.' } : fail(error);
  revalidatePath('/reports/templates');
  const warn = templateWarnings(sections);
  return warn.length ? { ok: true, message: `Saved. ${warn.join(' ')}` } : { ok: true, message: 'Saved.' };
}

export async function archiveTemplate(form: FormData) {
  const ctx = await requireMontessori();
  if (!ctx.isAdmin) return;
  const supabase = await supabaseServer();
  await supabase.from('report_templates').update({ archived: form.get('archived') !== 'true' }).eq('id', str(form, 'id'));
  revalidatePath('/reports/templates');
}

// ───────────────────────── Starting reports (F7.2) ─────────────────────────

async function newDraft(supabase: Awaited<ReturnType<typeof supabaseServer>>, ctx: Awaited<ReturnType<typeof requireMontessori>>,
  child: { id: string; classroom_id: string | null }, title: string, start: string, end: string, templateId: string | null) {
  const room = child.classroom_id ? (await supabase.from('classrooms').select('*').eq('id', child.classroom_id).maybeSingle()).data : null;
  const level = isProgramLevel(room?.program_level) ? room.program_level : 'primary';
  const { templates } = await loadTemplates(supabase, ctx.school.org_id, level);
  const template = templates.find((t) => t.id === templateId) ?? templates.find((t) => !t.archived);
  const sections = await sectionsFor(supabase, ctx.school.org_id, level, template);
  const content = draftContent(sections, await childSummaries(supabase, ctx.school.org_id, child.id, start, end));
  if (template && !template.family_note) delete content.family_note;
  return supabase.from('progress_reports').insert({
    school_id: ctx.school.id, child_id: child.id, template_id: template?.id ?? null, title, period_start: start, period_end: end,
    content, author_id: ctx.userId,
  }).select('id').single();
}

function period(form: FormData): { title: string; start: string; end: string } | { error: string } {
  const title = str(form, 'title').slice(0, 120), start = str(form, 'period_start'), end = str(form, 'period_end');
  if (!title) return { error: 'Give the report a title, e.g. “Spring 2027 progress report”.' };
  if (!isDay(start) || !isDay(end) || end < start) return { error: 'Choose a start and end date for the reporting period.' };
  return { title, start, end };
}

/** Start one child's report, with this period's lessons already summarized; opens the editor. */
export async function startReport(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireMontessori();
  const p = period(form);
  if ('error' in p) return p;
  const supabase = await supabaseServer();
  const { data: child } = await supabase.from('children').select('id, classroom_id').eq('id', str(form, 'child_id')).eq('school_id', ctx.school.id).maybeSingle();
  if (!child) return { error: 'Choose a child.' };
  const { data, error } = await newDraft(supabase, ctx, child, p.title, p.start, p.end, str(form, 'template_id') || null);
  if (error) return fail(error);
  refresh();
  redirect(`/reports/${data.id}`);
}

/** Start drafts for every child in a classroom who doesn't have this report yet. */
export async function startRoomReports(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireMontessori();
  const p = period(form);
  if ('error' in p) return p;
  const supabase = await supabaseServer();
  const { data: kids } = await supabase.from('children').select('id, classroom_id').eq('school_id', ctx.school.id)
    .eq('classroom_id', str(form, 'classroom_id')).eq('status', 'enrolled');
  if (!kids?.length) return { error: 'No children in this classroom.' };
  const { data: have, error: e1 } = await supabase.from('progress_reports').select('child_id').eq('school_id', ctx.school.id)
    .eq('title', p.title).in('child_id', kids.map((k) => k.id));
  if (e1) return fail(e1);
  const skip = new Set((have ?? []).map((r) => r.child_id));
  let made = 0;
  for (const k of kids.filter((k) => !skip.has(k.id))) {
    const { error } = await newDraft(supabase, ctx, k, p.title, p.start, p.end, str(form, 'template_id') || null);
    if (error) return fail(error);
    made++;
  }
  refresh();
  return { ok: true, message: made ? `Started ${made} report${made === 1 ? '' : 's'}.` : 'Every child already has this report.' };
}

// ───────────────────────── Editing ─────────────────────────

async function load(id: string) {
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from('progress_reports').select('*').eq('id', id).maybeSingle();
  return { supabase, report: data ? asReport(data) : null, error };
}

/** Save narratives, the family note and chosen photos. Editing a section clears its “AI draft” mark. */
export async function saveReport(_: ActionResult, form: FormData): Promise<ActionResult> {
  await requireMontessori();
  const { supabase, report, error } = await load(str(form, 'id'));
  if (!report) return error ? fail(error) : { error: 'Report not found.' };
  if (report.status === 'published') return { error: 'Published reports can’t be changed. Create a correction instead.' };
  const content = structuredClone(report.content);
  for (const s of content.sections) {
    if (!form.has(`n_${s.key}`)) continue;
    const text = String(form.get(`n_${s.key}`) ?? '').slice(0, 6000);
    if (text.trim() !== s.narrative.trim()) s.ai = false;
    s.narrative = text;
  }
  if (form.has('family_note')) {
    const note = String(form.get('family_note') ?? '').slice(0, 6000);
    if (note.trim() !== (content.family_note ?? '').trim()) content.family_note_ai = false;
    content.family_note = note;
  }
  if (form.has('photos_shown')) {
    const allowed = new Set(form.getAll('photo_option').map(String));
    content.photos = form.getAll('photos').map(String).filter((p) => allowed.has(p)).slice(0, 6);
  }
  const { error: e2 } = await supabase.from('progress_reports').update({ content }).eq('id', report.id);
  if (e2) return fail(e2);
  refresh(report.id);
  const flagged = scanReport(content);
  return flagged.length ? { ok: true, message: 'Saved. Some wording is highlighted below for a second look.' } : { ok: true, message: 'Saved.' };
}

/** Re-read lesson records into each area's summary (keeps the narratives). */
export async function refreshSummaries(form: FormData) {
  const ctx = await requireMontessori();
  const { supabase, report } = await load(str(form, 'id'));
  if (!report || report.status === 'published') return;
  const sums = await childSummaries(supabase, ctx.school.org_id, report.child_id, report.period_start, report.period_end);
  const { templates } = await loadTemplates(supabase, ctx.school.org_id);
  const t = templates.find((x) => x.id === report.template_id);
  const content = structuredClone(report.content);
  for (const s of content.sections) {
    if (s.kind !== 'area') continue;
    const area = t?.sections.find((x) => x.key === s.key)?.area ?? s.title;
    s.summary = sums.get(area) ?? { presented: [], practicing: [], mastered: [] };
  }
  await supabase.from('progress_reports').update({ content }).eq('id', report.id);
  refresh(report.id);
}

/**
 * AI draft (F7.3): narratives and the family note from this child's records only, for the guide to edit.
 * Fills empty sections unless “replace” is ticked. Rate-limited per person and per school.
 */
export async function aiDraftReport(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireMontessori();
  if (!(await allow(`report-draft:${ctx.userId}`, LIMITS.reportDraftUser)) || !(await allow(`report-draft-school:${ctx.school.id}`, LIMITS.reportDraftSchool))) {
    return { error: TOO_MANY };
  }
  const { supabase, report } = await load(str(form, 'id'));
  if (!report) return { error: 'Report not found.' };
  if (report.status === 'published') return { error: 'Published reports can’t be changed.' };
  const replace = form.get('replace') === 'on';
  const { data: child } = await supabase.from('children').select('first_name, birth_date, classroom_id').eq('id', report.child_id).single();
  const room = child?.classroom_id ? (await supabase.from('classrooms').select('*').eq('id', child.classroom_id).maybeSingle()).data : null;
  const level = isProgramLevel(room?.program_level) ? room.program_level : 'primary';
  const { templates } = await loadTemplates(supabase, ctx.school.org_id, level);
  const t = templates.find((x) => x.id === report.template_id);
  const targets = report.content.sections.filter((s) => replace || !s.narrative.trim());
  const wantNote = report.content.family_note !== undefined && (replace || !(report.content.family_note ?? '').trim());
  if (!targets.length && !wantNote) return { error: 'Every section already has text. Tick “replace existing text” to redraft.' };
  const obs = await sharedObservations(supabase, report.child_id, report.period_start, report.period_end);
  const summaries: Record<string, any> = {};
  for (const s of report.content.sections) if (s.summary) summaries[t?.sections.find((x) => x.key === s.key)?.area ?? s.title] = s.summary;
  const result = await draftReport({
    firstName: child?.first_name ?? 'The child', ageText: ageLabel(child?.birth_date ?? null, report.period_end) || 'age not recorded',
    periodTitle: report.title, staffTitle: ctx.m.staffTitle, familyNote: wantNote,
    sections: targets.map((s) => ({ key: s.key, title: s.title, kind: s.kind, area: t?.sections.find((x) => x.key === s.key)?.area ?? s.title, prompt: t?.sections.find((x) => x.key === s.key)?.prompt })),
    summaries, observations: obs.map((o) => ({ date: o.observed_at.slice(0, 10), text: o.body, tags: o.tags ?? [] })),
  });
  if (!result.ok) return { error: result.error };
  // Re-read so a save made while the draft was running isn't overwritten.
  const fresh = (await load(report.id)).report;
  if (!fresh || fresh.status === 'published') return { error: 'The report changed while drafting. Please try again.' };
  const content = structuredClone(fresh.content);
  for (const s of content.sections) {
    const text = result.sections[s.key];
    if (text && (replace || !s.narrative.trim())) { s.narrative = text; s.ai = true; }
  }
  if (wantNote && result.familyNote && (replace || !(content.family_note ?? '').trim())) { content.family_note = result.familyNote; content.family_note_ai = true; }
  const { error } = await supabase.from('progress_reports').update({ content }).eq('id', report.id);
  if (error) return fail(error);
  refresh(report.id);
  return { ok: true, message: result.concernsOmitted
    ? 'AI draft added. Some records may point to a concern; the draft leaves it out. Please talk it over with your head of school before sharing.'
    : 'AI draft added. Read and edit every section before marking it ready.' };
}

// ───────────────────────── Workflow (F7.4) ─────────────────────────

export async function moveReport(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireMontessori();
  const to = str(form, 'to') as ReportStatus;
  const { supabase, report } = await load(str(form, 'id'));
  if (!report) return { error: 'Report not found.' };
  if (!allowedMoves(report.status, ctx.isAdmin).includes(to)) return { error: 'That step isn’t available.' };
  if (to !== 'draft') {
    const empty = report.content.sections.filter((s) => !s.narrative.trim()).map((s) => s.title);
    if (empty.length) return { error: `Write something for: ${empty.join(', ')}.` };
    const flagged = scanReport(report.content);
    if (flagged.length && form.get('override') !== 'on') {
      return { error: `Please check the highlighted wording first (${flagged.map((f) => `${f.where}: “${f.hits.map((h) => h.match).join('”, “')}”`).join('; ')}). If it’s fine, tick “The wording is fine” and try again.` };
    }
  }
  const { error } = await supabase.from('progress_reports').update({ status: to }).eq('id', report.id);
  if (error) return fail(error);
  const note = str(form, 'comment');
  if (note) await supabase.from('report_comments').insert({ report_id: report.id, body: note.slice(0, 2000) });
  refresh(report.id);
  return { ok: true, message: to === 'published' ? 'Published. The family can read it now.' : to === 'ready' ? 'Sent to the head of school for review.' : to === 'approved' ? 'Approved.' : 'Moved back to draft.' };
}

export async function addComment(_: ActionResult, form: FormData): Promise<ActionResult> {
  await requireMontessori();
  const body = str(form, 'body').slice(0, 2000);
  if (!body) return { error: 'Write a comment.' };
  const supabase = await supabaseServer();
  const { error } = await supabase.from('report_comments').insert({ report_id: str(form, 'id'), body });
  if (error) return fail(error);
  refresh(str(form, 'id'));
  return { ok: true, message: 'Comment added.' };
}

/** Published reports never change (F7.5): a correction is a new draft that replaces it once published. */
export async function createCorrection(form: FormData) {
  const ctx = await requireMontessori();
  const { supabase, report } = await load(str(form, 'id'));
  if (!report || report.status !== 'published') return;
  const { data: newer } = await supabase.from('progress_reports').select('id').eq('previous_id', report.id).maybeSingle();
  if (newer) redirect(`/reports/${newer.id}`);
  const { data, error } = await supabase.from('progress_reports').insert({
    school_id: report.school_id, child_id: report.child_id, template_id: report.template_id, title: report.title,
    period_start: report.period_start, period_end: report.period_end, content: report.content,
    version: report.version + 1, previous_id: report.id, author_id: ctx.userId,
  }).select('id').single();
  if (error || !data) return;
  refresh();
  redirect(`/reports/${data.id}`);
}

export async function deleteDraft(form: FormData) {
  await requireMontessori();
  const supabase = await supabaseServer();
  await supabase.from('progress_reports').delete().eq('id', str(form, 'id')).neq('status', 'published');
  refresh();
  redirect('/reports');
}
