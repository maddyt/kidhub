'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { kioskLookup, kioskAct, type KioskChild } from './actions.ts';
import { STATE_LABEL } from '@/lib/ops/kiosk.ts';

const RESET_AFTER_MS = 45_000;

/** The front-door tablet: PIN pad, then the family's children with one big button each. Resets itself when idle. */
export function KioskScreen({ token, questions }: { token: string; questions: string[] }) {
  const router = useRouter();
  const [pin, setPin] = useState('');
  const [kids, setKids] = useState<KioskChild[] | null>(null);
  const [answers, setAnswers] = useState<Record<string, (string | null)[]>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined);

  const reset = () => { setPin(''); setKids(null); setAnswers({}); setMsg(null); };
  const touch = () => { clearTimeout(idle.current); idle.current = setTimeout(() => { reset(); router.refresh(); }, RESET_AFTER_MS); };
  useEffect(() => { touch(); const t = setInterval(() => router.refresh(), 10 * 60_000); return () => { clearInterval(t); clearTimeout(idle.current); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const press = (d: string) => { touch(); setMsg(null); setPin((p) => (p.length < 6 ? p + d : p)); };
  const submit = () => start(async () => {
    touch();
    const r = await kioskLookup(token, pin);
    if (r.ok) { setKids(r.children); setMsg(null); } else { setMsg({ ok: false, text: r.error }); setPin(''); }
  });
  const act = (k: KioskChild, action: 'in' | 'out') => start(async () => {
    touch();
    const r = await kioskAct(token, pin, k.child_id, action, questions, answers[k.child_id] ?? []);
    setMsg({ ok: r.ok, text: r.ok ? `${k.first_name}: ${r.message.toLowerCase()}. Have a lovely day!` : `${k.first_name}: ${r.message}` });
    if (r.ok) {
      const again = await kioskLookup(token, pin);
      if (again.ok) setKids(again.children);
    }
  });

  if (!kids) return (
    <div className="mx-auto w-full max-w-sm space-y-4 text-center">
      <div className="text-lg font-medium">Enter your family PIN</div>
      <div className="flex justify-center gap-2" aria-live="polite">
        {Array.from({ length: 6 }, (_, i) => <span key={i} className={`h-4 w-4 rounded-full border-2 border-brand ${i < pin.length ? 'bg-brand' : ''}`} />)}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <button key={d} type="button" onClick={() => press(d)} className="rounded-xl border border-rule bg-white py-5 text-2xl font-semibold shadow-sm active:bg-canvas">{d}</button>)}
        <button type="button" onClick={() => { touch(); setPin((p) => p.slice(0, -1)); }} className="rounded-xl border border-rule bg-white py-5 text-base text-muted" aria-label="Delete">⌫</button>
        <button type="button" onClick={() => press('0')} className="rounded-xl border border-rule bg-white py-5 text-2xl font-semibold shadow-sm active:bg-canvas">0</button>
        <button type="button" disabled={pin.length !== 6 || pending} onClick={submit} className="btn-primary rounded-xl py-5 text-lg disabled:opacity-40">{pending ? '…' : 'Go'}</button>
      </div>
      {msg && <p role="alert" className="text-danger">{msg.text}</p>}
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-xl space-y-4">
      <div className="text-center text-lg font-medium">Hi, {kids[0]?.guardian_name.split(' ')[0]}</div>
      {kids.map((k) => (
        <div key={k.child_id} className="card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div><div className="text-xl font-semibold">{k.first_name} {k.last_name}</div><div className="text-sm text-muted">{k.classroom ?? ''} · {STATE_LABEL[k.state]}</div></div>
            {k.state === 'in' && <button type="button" disabled={pending} onClick={() => act(k, 'out')} className="btn-primary px-6 py-4 text-lg">Check out</button>}
          </div>
          {k.state === 'out' && (
            <div className="space-y-3">
              {questions.map((q, i) => (
                <fieldset key={i} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-canvas p-2">
                  <legend className="sr-only">{q}</legend>
                  <span className="text-sm">{q}</span>
                  <span className="flex gap-2">
                    {(['no', 'yes'] as const).map((v) => (
                      <button key={v} type="button" onClick={() => { touch(); setAnswers((a) => { const cur = [...(a[k.child_id] ?? [])]; cur[i] = v; return { ...a, [k.child_id]: cur }; }); }}
                        className={`rounded-lg border px-4 py-2 text-sm ${answers[k.child_id]?.[i] === v ? 'border-brand bg-brand text-white' : 'border-rule bg-white'}`}>{v === 'no' ? 'No' : 'Yes'}</button>
                    ))}
                  </span>
                </fieldset>
              ))}
              <button type="button" disabled={pending} onClick={() => act(k, 'in')} className="btn-primary w-full py-4 text-lg">Check in {k.first_name}</button>
            </div>
          )}
          {k.state === 'done' && <p className="text-sm text-muted">Already picked up today.</p>}
        </div>
      ))}
      {msg && <p role="status" className={`text-center text-lg ${msg.ok ? 'text-ok' : 'text-danger'}`}>{msg.text}</p>}
      <button type="button" onClick={reset} className="btn-secondary w-full py-3">Done</button>
    </div>
  );
}
