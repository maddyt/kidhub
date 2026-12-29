import { isVideoPath } from '@/lib/domain/media-kind.ts';

/** A photo or a video clip from storage, by its signed URL. Clips load only when played. */
export function Media({ path, url, className = '' }: { path: string | null | undefined; url: string | undefined; className?: string }) {
  if (!path || !url) return null;
  return isVideoPath(path)
    ? <video src={url} controls playsInline preload="metadata" className={`${className} bg-ink`} />
    : <img src={url} alt="" className={className} />;
}
