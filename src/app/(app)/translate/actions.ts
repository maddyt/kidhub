'use server';
import { createHash } from 'node:crypto';
import { requireUser } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { translateText } from '@/lib/ai/translate.ts';
import { isLanguage } from '@/lib/i18n/languages.ts';
import { allow } from '@/lib/security/rate-limit.ts';

export type TranslateKind = 'announcement' | 'message' | 'observation';

/**
 * Translate something the viewer can already read into their language (PRD F19). The text is loaded here under
 * their own access, never taken from the browser, and each translation is kept for them so it's made once.
 */
export async function translateItem(kind: TranslateKind, id: string): Promise<{ text?: string; error?: string }> {
  const ctx = await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: 'Not found.' };
  const supabase = await supabaseServer();
  const { data: me } = await supabase.from('profiles').select('language').eq('id', ctx.userId).single();
  const lang = me?.language;
  if (!isLanguage(lang)) return { error: 'Choose your language in Account first.' };

  let source = '';
  if (kind === 'announcement') {
    const { data } = await supabase.from('announcements').select('title, body').eq('id', id).maybeSingle();
    if (data) source = `${data.title}\n\n${data.body}`;
  } else if (kind === 'message') {
    const { data } = await supabase.from('messages').select('body').eq('id', id).maybeSingle();
    source = data?.body ?? '';
  } else {
    const { data } = await supabase.from('observations').select('body').eq('id', id).maybeSingle();
    source = data?.body ?? '';
  }
  if (!source.trim()) return { error: 'Not found.' };

  const hash = createHash('sha256').update(source).digest('hex');
  const { data: cached } = await supabase.from('translations').select('body').eq('profile_id', ctx.userId).eq('source_hash', hash).eq('lang', lang).maybeSingle();
  if (cached) return { text: cached.body };
  if (!(await allow(`translate:${ctx.userId}`, [60, 60 * 60]))) return { error: 'You’ve translated a lot in the last hour. Please try again later.' };
  const r = await translateText(source.slice(0, 8000), lang);
  if (!r.ok) return { error: r.error };
  await supabase.from('translations').upsert({ profile_id: ctx.userId, source_hash: hash, lang, body: r.text }, { onConflict: 'profile_id,source_hash,lang' });
  return { text: r.text };
}
