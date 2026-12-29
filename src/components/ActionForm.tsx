'use client';
import { useActionState, useEffect, useRef } from 'react';
import { CopyField } from './CopyField.tsx';

/** `secret` is a value shown once with a copy button (a new kiosk link, a PIN). */
export type ActionResult = { ok?: boolean; error?: string; message?: string; secret?: string } | null;

/** A form bound to a server action that returns { error } or { message }, shown inline. */
export function ActionForm({ action, children, className = '', resetOnSuccess = false }: {
  action: (prev: ActionResult, data: FormData) => Promise<ActionResult>;
  children: React.ReactNode; className?: string; resetOnSuccess?: boolean;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (resetOnSuccess && state?.ok) ref.current?.reset(); }, [state, resetOnSuccess]);
  return (
    <form ref={ref} action={formAction} className={className}>
      {children}
      {state?.error && <p className="mt-2 text-sm text-danger" role="alert">{state.error}</p>}
      {state?.message && <p className="mt-2 text-sm text-ok" role="status">{state.message}</p>}
      {state?.secret && <div className="mt-2 w-full"><CopyField value={state.secret} /></div>}
    </form>
  );
}
