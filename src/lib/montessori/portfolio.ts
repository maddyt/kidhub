import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { LessonStatus } from '../domain/montessori.ts';
import { assembleSummary, latestVersions, type LessonSummary } from '../domain/reports.ts';
import { FlowDoc } from '../pdf/flow.ts';
import { formatDate, ageLabel } from '../domain/time.ts';

/**
 * A child's portfolio for a date range (PRD F6): work by area, shared observations with photos, and
 * published reports. Built from what the reader may see: families get the family view of lessons and
 * only shared observations (row-level security), staff get the same family-facing content so an
 * exported portfolio can be handed to a family as is.
 */
export interface Portfolio {
  work: Map<string, LessonSummary>;
  tryAtHome: { lesson: string; text: string }[];
  observations: { id: string; at: string; body: string; tags: string[]; photo: string | null }[];
  reports: { id: string; title: string; period_end: string; version: number }[];
}

export async function loadPortfolio(supabase: SupabaseClient, child: { id: string }, opts: { staff: boolean; orgId?: string; start: string; end: string }): Promise<Portfolio> {
  const { start, end } = opts;
  let work = new Map<string, LessonSummary>();
  const tryAtHome: Portfolio['tryAtHome'] = [];
  if (opts.staff && opts.orgId) {
    const [recs, lessons] = await Promise.all([
      supabase.from('lesson_records').select('lesson_id, status, recorded_on, created_at').eq('child_id', child.id).gte('recorded_on', start).lte('recorded_on', end),
      supabase.from('lessons').select('*, area:curriculum_areas(name)').eq('org_id', opts.orgId),
    ]);
    const one = (x: any) => (Array.isArray(x) ? x[0] : x);
    work = assembleSummary((recs.data ?? []) as any, new Map((lessons.data ?? []).map((l: any) => [l.id, { name: l.name, area: one(l.area)?.name }])), start, end);
  } else {
    const { data } = await supabase.rpc('family_child_progress', { p_child: child.id });
    const rows = (data ?? []) as { area: string; lesson: string; try_at_home?: string | null; status: LessonStatus; recorded_on: string }[];
    for (const r of rows) {
      if (r.recorded_on < start || r.recorded_on > end) continue;
      const s = work.get(r.area) ?? { presented: [], practicing: [], mastered: [] };
      (r.status === 'mastered' ? s.mastered : r.status === 'practicing' ? s.practicing : s.presented).push(r.lesson);
      work.set(r.area, s);
      if (r.try_at_home && r.status !== 'mastered') tryAtHome.push({ lesson: r.lesson, text: r.try_at_home });
    }
  }

  const { data: links } = await supabase.from('observation_children').select('observation_id').eq('child_id', child.id);
  const ids = (links ?? []).map((l) => l.observation_id);
  let observations: Portfolio['observations'] = [];
  if (ids.length) {
    const { data } = await supabase.from('observations').select('id, observed_at, body, tags, media_path, shared_with_family, approved')
      .in('id', ids).gte('observed_at', `${start}T00:00:00Z`).lte('observed_at', `${end}T23:59:59Z`).order('observed_at', { ascending: false });
    observations = (data ?? []).filter((o: any) => o.shared_with_family && o.approved !== false)
      .map((o: any) => ({ id: o.id, at: o.observed_at, body: o.body, tags: o.tags ?? [], photo: o.media_path }));
  }
  const { data: reps } = await supabase.from('progress_reports').select('id, title, period_end, version, previous_id, status')
    .eq('child_id', child.id).eq('status', 'published').order('period_end', { ascending: false });
  const reports = latestVersions((reps ?? []) as any[]).filter((r) => r.period_end >= start && r.period_end <= end)
    .map((r) => ({ id: r.id, title: r.title, period_end: r.period_end, version: r.version }));
  return { work, tryAtHome, observations, reports };
}

export async function portfolioPdf(supabase: SupabaseClient, p: Portfolio, child: { first_name: string; last_name: string; birth_date: string | null },
  school: { name: string }, start: string, end: string, labels: { presented: string; practicing: string; mastered: string }, areaOrder: string[]): Promise<Uint8Array> {
  const doc = new FlowDoc(`${school.name} - ${child.first_name} ${child.last_name} - portfolio`);
  const age = ageLabel(child.birth_date, end);
  doc.title(`${child.first_name}'s portfolio`, `${formatDate(start)} to ${formatDate(end)}${age ? ` - ${age}` : ''} - ${school.name}`);
  doc.small('Every child moves through the materials at their own pace. This portfolio describes ' + child.first_name + "'s own work; it never compares children.");

  const areas = [...p.work.keys()].sort((a, b) => (areaOrder.indexOf(a) + 1 || 99) - (areaOrder.indexOf(b) + 1 || 99));
  if (areas.length) {
    doc.heading('Work in the classroom');
    for (const a of areas) {
      const s = p.work.get(a)!;
      doc.subheading(a);
      if (s.mastered.length) doc.small(`${labels.mastered}: ${s.mastered.join(', ')}`);
      if (s.practicing.length) doc.small(`${labels.practicing}: ${s.practicing.join(', ')}`);
      if (s.presented.length) doc.small(`${labels.presented}: ${s.presented.join(', ')}`);
    }
  }
  if (p.tryAtHome.length) {
    doc.heading('Ideas to try at home');
    for (const t of p.tryAtHome.slice(0, 8)) doc.bullet(`${t.lesson}: ${t.text}`);
  }
  if (p.observations.length) {
    doc.heading('Moments observed by the teachers');
    for (const o of p.observations.slice(0, 40)) {
      doc.subheading(formatDate(o.at.slice(0, 10)) + (o.tags.length ? ` - ${o.tags.join(', ')}` : ''));
      doc.paragraph(o.body);
      if (o.photo) {
        const { data } = await supabase.storage.from('media').download(o.photo);
        if (data) doc.photos([new Uint8Array(await data.arrayBuffer())]);
      }
    }
  }
  if (p.reports.length) {
    doc.heading('Progress reports in this period');
    for (const r of p.reports) doc.bullet(`${r.title}${r.version > 1 ? ` (version ${r.version})` : ''} - download it separately from the app`);
  }
  if (!areas.length && !p.observations.length && !p.reports.length) doc.paragraph('Nothing has been shared for these dates yet.');
  return doc.save();
}
