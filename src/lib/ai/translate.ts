import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { env } from '../env.ts';
import { LANGUAGES } from '../i18n/languages.ts';

const SYSTEM = `You translate messages from a childcare school to a child's family.
Translate the user's text into the requested language. Keep the meaning, tone, names, dates, times and amounts exactly.
Do not add, remove, explain or summarize anything. Keep line breaks. If part is already in the target language, keep it.
Reply with the translation only.`;

export type TranslateResult = { ok: true; text: string } | { ok: false; error: string };

/** Machine translation of one short text (an announcement, a message, an observation). */
export async function translateText(text: string, lang: string): Promise<TranslateResult> {
  const target = LANGUAGES[lang];
  if (!target) return { ok: false, error: 'Choose a language in Account first.' };
  if (!env.anthropicKey()) return { ok: false, error: 'Translation isn’t set up at this school yet.' };
  const client = new Anthropic({ apiKey: env.anthropicKey() });
  try {
    const r = await client.beta.messages.create({
      model: env.anthropicModel(),
      max_tokens: 4000,
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SYSTEM,
      messages: [{ role: 'user', content: `Target language: ${target.english}\n\n<text>\n${text}\n</text>` }],
    });
    if ((r.stop_reason as string) === 'refusal') return { ok: false, error: 'This couldn’t be translated.' };
    const out = r.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('').trim().replace(/^<text>\s*|\s*<\/text>$/g, '');
    return out ? { ok: true, text: out.slice(0, 20000) } : { ok: false, error: 'This couldn’t be translated.' };
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return { ok: false, error: 'Translation is busy. Please try again in a minute.' };
    return { ok: false, error: 'Translation isn’t available right now.' };
  }
}
