import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isProgramLevel, type ProgramLevel } from '../domain/montessori.ts';

export interface Room { id: string; name: string; program_level: ProgramLevel | null; age_range: string | null }
export interface Kid { id: string; first_name: string; last_name: string; classroom_id: string | null }

/**
 * Classrooms at a school, the one picked by `wanted` (else the first whose level has a curriculum, else the
 * first with a level), and its enrolled children. With no classrooms, every enrolled child at the school.
 */
export async function loadRoom(supabase: SupabaseClient, schoolId: string, orgId: string, wanted?: string) {
  const [rooms, kids, areas] = await Promise.all([
    supabase.from('classrooms').select('*').eq('school_id', schoolId).order('name'),
    supabase.from('children').select('id, first_name, last_name, classroom_id').eq('school_id', schoolId).eq('status', 'enrolled').order('first_name'),
    supabase.from('curriculum_areas').select('program_level').eq('org_id', orgId).eq('archived', false),
  ]);
  const withCurriculum = new Set((areas.data ?? []).map((a: any) => a.program_level as string));
  const all: Room[] = (rooms.data ?? []).map((r: any) => ({ id: r.id, name: r.name, program_level: isProgramLevel(r.program_level) ? r.program_level : null, age_range: r.age_range ?? null }));
  const room = all.find((r) => r.id === wanted) ?? all.find((r) => r.program_level && withCurriculum.has(r.program_level))
    ?? all.find((r) => r.program_level) ?? all[0] ?? null;
  const children = ((kids.data ?? []) as Kid[]).filter((k) => !room || k.classroom_id === room.id);
  return { rooms: all, room, children };
}

export const kidLabel = (k: { first_name: string; last_name: string }) => `${k.first_name} ${k.last_name.slice(0, 1)}.`;
