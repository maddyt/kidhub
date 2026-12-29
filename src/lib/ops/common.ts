import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

/** Shown on M3 pages until 0007_operations.sql is run. */
export const OPS_NOTE = 'This needs the database update supabase/migrations/0007_operations.sql. Run it in the Supabase SQL editor, then reload this page.';
/** The family-facing version. */
export const OPS_FAMILY_NOTE = 'This isn’t switched on at your school yet.';


/**
 * Children (by first name) whose family declined photo consent (0007_operations.sql). Empty before 0007 is run
 * or when everyone consented or hasn't answered yet.
 */
export async function noPhotoChildren(supabase: SupabaseClient, childIds: string[]): Promise<string[]> {
  if (!childIds.length) return [];
  const { data, error } = await supabase.from('children').select('first_name, photo_consent').in('id', childIds);
  if (error) return [];
  return (data ?? []).filter((c) => c.photo_consent === false).map((c) => c.first_name);
}

export function noPhotoMessage(names: string[]): string {
  return `${names.join(' and ')}’s family hasn’t given photo consent, so photos that include ${names.length > 1 ? 'them' : names[0]} can’t be shared. Save it without the photo, or leave ${names.length > 1 ? 'them' : names[0]} out.`;
}

/** The language a person reads in (PRD F19), or null when not set or before 0007 is run. */
export async function userLanguage(supabase: SupabaseClient, userId: string): Promise<string | null> {
  const { data, error } = await supabase.from('profiles').select('language').eq('id', userId).maybeSingle();
  return error ? null : (data?.language ?? null);
}
