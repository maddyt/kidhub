import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

/** Health documents families or staff attach: PDFs and photos of paper records (no SVG or HTML). */
export const HEALTH_DOC_TYPES: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/heic': 'heic', 'image/webp': 'webp' };
export const HEALTH_DOC_MAX = 7 * 1024 * 1024;

/** Upload to `${school}/health/${child}/…`, the folder storage rules allow for this child's records. */
export async function uploadHealthDoc(supabase: SupabaseClient, schoolId: string, childId: string, file: File): Promise<string> {
  const ext = HEALTH_DOC_TYPES[file.type];
  if (!ext) throw new Error('Choose a PDF or a photo (JPEG, PNG, HEIC or WebP).');
  if (file.size > HEALTH_DOC_MAX) throw new Error('Documents must be under 7 MB.');
  const path = `${schoolId}/health/${childId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from('media').upload(path, file, { contentType: file.type });
  if (error) throw new Error(`Upload failed: ${error.message}`);
  return path;
}
