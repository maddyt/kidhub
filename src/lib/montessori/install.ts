import type { SupabaseClient } from '@supabase/supabase-js';
import type { ProgramLevel } from '../domain/montessori.ts';
import { starterFor, STARTER_DETAILS } from './starter.ts';

// Not server-only, so the demo seed can use it too.
/** Copy the starter curriculum for `level` into the organization (skips areas and lessons it already has). */
export async function installStarter(supabase: SupabaseClient, orgId: string, level: ProgramLevel): Promise<{ areas: number; lessons: number; error?: string }> {
  const starter = starterFor(level);
  if (!starter.length) return { areas: 0, lessons: 0, error: 'There is no starter curriculum for this level yet. Add your own areas and lessons.' };
  const { data: existing, error: e1 } = await supabase.from('curriculum_areas').select('id, name').eq('org_id', orgId).eq('program_level', level);
  if (e1) return { areas: 0, lessons: 0, error: e1.message };
  const byName = new Map((existing ?? []).map((a) => [a.name, a.id as string]));
  const newAreas = starter.map((a, i) => ({ org_id: orgId, program_level: level, name: a.name, sort: (i + 1) * 10 })).filter((a) => !byName.has(a.name));
  if (newAreas.length) {
    const { data, error } = await supabase.from('curriculum_areas').insert(newAreas).select('id, name');
    if (error) return { areas: 0, lessons: 0, error: error.message };
    for (const a of data ?? []) byName.set(a.name, a.id);
  }
  const areaIds = [...byName.values()];
  const { data: have } = await supabase.from('lessons').select('area_id, name').in('area_id', areaIds);
  const haveKey = new Set((have ?? []).map((l) => `${l.area_id}:${l.name}`));
  const rows = starter.flatMap((a) => a.lessons.map((l, i) => ({
    org_id: orgId, area_id: byName.get(a.name)!, subarea: l.subarea ?? null, name: l.name, sort: (i + 1) * 10, family_description: l.family,
  }))).filter((r) => !haveKey.has(`${r.area_id}:${r.name}`));
  if (rows.length) {
    const { error } = await supabase.from('lessons').insert(rows);
    if (error) return { areas: newAreas.length, lessons: 0, error: error.message };
    await applyStarterDetails(supabase, level, areaIds, new Set(rows.map((r) => `${r.area_id}:${r.name}`)));
  }
  return { areas: newAreas.length, lessons: rows.length };
}

/**
 * Typical ages, "try at home" ideas and prerequisites for just-installed starter lessons. Ages need
 * 0004; the other two need 0005_montessori_details.sql and are skipped quietly before it is run.
 */
async function applyStarterDetails(supabase: SupabaseClient, level: ProgramLevel, areaIds: string[], fresh: Set<string>) {
  const details = STARTER_DETAILS[level];
  if (!details) return;
  const { data } = await supabase.from('lessons').select('id, area_id, name').in('area_id', areaIds);
  const idByName = new Map((data ?? []).map((l) => [l.name, l.id as string]));
  let withDetails = true;
  for (const l of data ?? []) {
    const d = details[l.name];
    if (!d || !fresh.has(`${l.area_id}:${l.name}`)) continue;
    const base = d.ages ? { min_age_months: d.ages[0], max_age_months: d.ages[1] } : {};
    const extra = { try_at_home: d.home ?? null, prerequisites: (d.after ?? []).map((n) => idByName.get(n)).filter(Boolean) };
    if (withDetails) {
      const { error } = await supabase.from('lessons').update({ ...base, ...extra }).eq('id', l.id);
      if (!error) continue;
      withDetails = false; // columns from 0005 aren't there yet
    }
    if (d.ages) await supabase.from('lessons').update(base).eq('id', l.id);
  }
}
