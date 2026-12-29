'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/browser.ts';
import { VIDEO_MAX_BYTES, VIDEO_MAX_SECONDS } from '@/lib/domain/media-kind.ts';

const EXT: Record<string, string> = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/x-m4v': 'm4v' };

function duration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => { URL.revokeObjectURL(v.src); resolve(v.duration); };
    v.onerror = () => resolve(NaN);
    v.src = URL.createObjectURL(file);
  });
}

/**
 * Record or choose a short clip (≤60 s, ≤50 MB). It uploads straight from the browser to the school's storage
 * with the teacher's own session (the app's servers can't take files this large), then the form sends its path.
 */
export function VideoPicker({ schoolId, name = 'video_path' }: { schoolId: string; name?: string }) {
  const [path, setPath] = useState('');
  const [status, setStatus] = useState<{ busy?: boolean; error?: string; done?: string }>({});

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setPath(''); setStatus({});
    if (!file) return;
    const ext = EXT[file.type] ?? (file.name.split('.').pop() ?? '').toLowerCase();
    if (!['mp4', 'mov', 'webm', 'm4v'].includes(ext)) return setStatus({ error: 'Choose an MP4, MOV or WebM video.' });
    if (file.size > VIDEO_MAX_BYTES) return setStatus({ error: 'Videos must be under 50 MB. Trim it on your phone first.' });
    const secs = await duration(file);
    if (secs > VIDEO_MAX_SECONDS + 0.5) return setStatus({ error: `Keep clips to ${VIDEO_MAX_SECONDS} seconds (this one is ${Math.round(secs)}). Trim it on your phone first.` });
    setStatus({ busy: true });
    const p = `${schoolId}/obs/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabaseBrowser().storage.from('media').upload(p, file, { contentType: file.type || `video/${ext}` });
    if (error) return setStatus({ error: `Upload failed: ${error.message}` });
    setPath(p);
    setStatus({ done: `${file.name} uploaded${Number.isFinite(secs) ? ` (${Math.round(secs)} s)` : ''}.` });
  }

  return (
    <div>
      <input type="file" accept="video/mp4,video/quicktime,video/webm,video/x-m4v" capture="environment" onChange={pick} className="input py-1.5" aria-label="Video clip" />
      <input type="hidden" name={name} value={path} />
      {status.busy && <p className="mt-1 text-xs text-muted">Uploading… keep this page open.</p>}
      {status.error && <p className="mt-1 text-xs text-danger" role="alert">{status.error}</p>}
      {status.done && <p className="mt-1 text-xs text-ok">{status.done}</p>}
    </div>
  );
}
