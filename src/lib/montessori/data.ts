import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isProgramLevel, type LessonStatus, type ProgramLevel } from '../domain/montessori.ts';

export interface Area { id: string; name: string; sort: number; program_level: ProgramLevel; archived: boolean }
export interface Lesson {
  id: string; area_id: string; subarea: string | null; name: string; sort: number; archived: boolean;
  family_description: string | null; staff_notes: string | null;
  min_age_months: number | null; max_age_months: number | null;
  /** From 0005_montessori_details.sql; empty / null before it is run. */
  prerequisites: string[]; try_at_home: string | null;
}
export interface RecordRow {
  id: string; child_id: string; lesson_id: string; status: LessonStatus; recorded_on: string; created_at: string;
  note: string | null; batch_id: string | null; guide_id: string | null;
}

/** True when a query failed because 0004_montessori.sql hasn't been run on this database yet. */
export function isMissingSchema(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === '42P01' || error.code === '42703' || error.code === 'PGRST205' || error.code === 'PGRST204' || error.code === 'PGRST200'
    || /does not exist|could not find the (table|.*column)|could not find a relationship/i.test(error.message ?? '');
}

export const MIGRATION_NOTE = 'Montessori features need the database updates in supabase/migrations/: 0004_montessori.sql, then 0005_montessori_details.sql. Run each in the Supabase SQL editor, then reload this page.';

/** True when the columns added by 0005_montessori_details.sql exist. */
export async function hasDetails(supabase: SupabaseClient): Promise<boolean> {
  const { error } = await supabase.from('lessons').select('try_at_home').limit(1);
  return !error;
}

/** Which level a page shows first when none is chosen: the classic lesson-record levels before infants. */
const LEVEL_PREFERENCE: ProgramLevel[] = ['primary', 'lower_elementary', 'upper_elementary', 'toddler', 'nido'];

/** Program levels in use at a school's classrooms, most likely to use lesson records first (falls back to Primary). */
export async function schoolLevels(supabase: SupabaseClient, schoolId: string): Promise<ProgramLevel[]> {
  const { data } = await supabase.from('classrooms').select('program_level').eq('school_id', schoolId);
  const levels = [...new Set((data ?? []).map((c: any) => c.program_level).filter(isProgramLevel))];
  return levels.length ? levels.sort((a, b) => LEVEL_PREFERENCE.indexOf(a) - LEVEL_PREFERENCE.indexOf(b)) : ['primary'];
}

/** The organization's curriculum for one program level, in order. */
export async function loadCurriculum(supabase: SupabaseClient, orgId: string, level: ProgramLevel, includeArchived = false) {
  let areasQ = supabase.from('curriculum_areas').select('id, name, sort, program_level, archived').eq('org_id', orgId).eq('program_level', level).order('sort').order('name');
  if (!includeArchived) areasQ = areasQ.eq('archived', false);
  const areas = await areasQ;
  if (areas.error) return { missing: isMissingSchema(areas.error), error: areas.error.message, areas: [] as Area[], lessons: [] as Lesson[] };
  const ids = (areas.data ?? []).map((a) => a.id);
  // '*' so the page works before and after 0005_montessori_details.sql adds columns.
  let lessonsQ = supabase.from('lessons').select('*')
    .in('area_id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']).order('sort').order('name');
  if (!includeArchived) lessonsQ = lessonsQ.eq('archived', false);
  const lessons = await lessonsQ;
  const rows = (lessons.data ?? []).map((l: any): Lesson => ({ ...l, prerequisites: l.prerequisites ?? [], try_at_home: l.try_at_home ?? null }));
  return { missing: false, error: lessons.error?.message ?? null, areas: (areas.data ?? []) as Area[], lessons: rows };
}

export { installStarter } from './install.ts';
