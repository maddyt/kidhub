// Observation media can be a photo or a short video clip (PRD F13), told apart by the stored file's extension.
export const VIDEO_EXTS = ['mp4', 'mov', 'webm', 'm4v'] as const;
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const VIDEO_MAX_SECONDS = 60;
export const isVideoPath = (path: string | null | undefined) => !!path && /\.(mp4|mov|webm|m4v)$/i.test(path);
/** A clip the browser uploaded for this school: `${school}/obs/<uuid>.<video ext>`, nothing else. */
export function isOwnVideoPath(path: string, schoolId: string): boolean {
  return new RegExp(`^${schoolId}/obs/[0-9a-f-]{36}\\.(mp4|mov|webm|m4v)$`, 'i').test(path);
}
