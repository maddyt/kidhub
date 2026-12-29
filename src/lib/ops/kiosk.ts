// Front-door check-in (PRD F12): pure helpers shared by the kiosk, the phone page and tests.

/** Kiosk link tokens: 64 hex characters (256 bits). */
export const isKioskToken = (t: string) => /^[0-9a-f]{64}$/.test(t);
export const isPin = (p: string) => /^[0-9]{6}$/.test(p);
export const isCheckinCode = (c: string) => /^[0-9a-f]{24}$/.test(c);

/** Health questions from the settings box: one per line, trimmed, at most 6 of up to 200 characters. */
export function parseQuestions(text: string): string[] {
  return text.split('\n').map((q) => q.trim().replace(/\s+/g, ' ').slice(0, 200)).filter(Boolean).slice(0, 6);
}

/** Health answers are all "no" (the child may come in). Each question must be answered. */
export function healthOk(questions: string[], answers: (string | null)[]): boolean | null {
  if (!questions.length) return true;
  if (answers.length < questions.length || answers.some((a) => a !== 'yes' && a !== 'no')) return null;
  return answers.every((a) => a === 'no');
}

export const STATE_LABEL: Record<string, string> = { out: 'Not here yet', in: 'Checked in', done: 'Picked up' };
