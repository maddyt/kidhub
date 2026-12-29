'use client';
import { useState, useTransition } from 'react';
import { translateItem, type TranslateKind } from '@/app/(app)/translate/actions.ts';
import { LANGUAGES } from '@/lib/i18n/languages.ts';

/** "Translate" under a message, announcement or observation, for readers who chose a language (PRD F19). */
export function Translate({ kind, id, lang }: { kind: TranslateKind; id: string; lang: string | null | undefined }) {
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const [pending, start] = useTransition();
  if (!lang || !LANGUAGES[lang]) return null;
  const label = LANGUAGES[lang];
  const go = () => {
    if (text) return setShown((s) => !s);
    start(async () => {
      const r = await translateItem(kind, id);
      if (r.text) { setText(r.text); setShown(true); setError(null); } else setError(r.error ?? 'Not available.');
    });
  };
  return (
    <div className="mt-1 text-xs">
      {shown && text && <p className="mb-1 whitespace-pre-wrap rounded-md bg-canvas p-2 text-sm text-ink" lang={lang} dir={['ar', 'ur'].includes(lang) ? 'rtl' : undefined}>{text}</p>}
      <button type="button" onClick={go} disabled={pending} className="text-brand underline">
        {pending ? '…' : shown ? 'Show original only' : `${label.show} (${label.native})`}
      </button>
      {shown && <span className="ml-2 text-muted">Machine translated</span>}
      {error && <span className="ml-2 text-danger">{error}</span>}
    </div>
  );
}
