import type { SupabaseClient } from '@supabase/supabase-js';
import type { ProgramLevel } from '../domain/montessori.ts';
import { starterFor } from './starter.ts';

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
  }
  return { areas: newAreas.length, lessons: rows.length };
}
