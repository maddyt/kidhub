'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * Draw a signature with a finger, stylus or mouse. The drawing is kept in a hidden input (`name`) as a small
 * JPEG data URL on a white background, which the signed-form PDF embeds as it is.
 */
export function SignaturePad({ name = 'signature_image' }: { name?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [value, setValue] = useState('');

  const clear = () => {
    const c = canvas.current; if (!c) return;
    const g = c.getContext('2d')!;
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = '#e5e7eb'; g.lineWidth = 1; g.beginPath(); g.moveTo(16, c.height - 28); g.lineTo(c.width - 16, c.height - 28); g.stroke();
    setValue('');
  };
  useEffect(clear, []);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvas.current!, r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
  };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    canvas.current!.setPointerCapture(e.pointerId);
    drawing.current = true;
    const g = canvas.current!.getContext('2d')!, p = point(e);
    g.strokeStyle = '#111827'; g.lineWidth = 2.4; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(p.x, p.y);
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const g = canvas.current!.getContext('2d')!, p = point(e);
    g.lineTo(p.x, p.y); g.stroke();
  };
  const up = () => {
    if (!drawing.current) return;
    drawing.current = false;
    setValue(canvas.current!.toDataURL('image/jpeg', 0.85));
  };

  return (
    <div>
      <canvas ref={canvas} width={480} height={140} aria-label="Signature: draw with your finger or mouse"
        className="w-full max-w-md touch-none rounded-lg border border-rule bg-white"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} />
      <input type="hidden" name={name} value={value} />
      <div className="mt-1 flex items-center gap-3 text-xs text-muted">
        <span>{value ? 'Signed.' : 'Sign above.'}</span>
        <button type="button" onClick={clear} className="underline">Clear</button>
      </div>
    </div>
  );
}
