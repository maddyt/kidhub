import { requireFamily } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { loadFamilyChildren } from '@/lib/data/family.ts';
import { signPhotos } from '@/lib/data/media.ts';
import { formatDateTime } from '@/lib/domain/time.ts';
import { PageHeader, Empty, Field, Notice } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { addHomeNote, deleteHomeNote } from './actions.ts';

export const metadata = { title: 'Home journal' };

/** Families share moments from home (PRD F9): a new word, a first bike ride, a question for the teacher. */
export default async function JournalPage() {
  const ctx = await requireFamily();
  const supabase = await supabaseServer();
  const kids = (await loadFamilyChildren(supabase, ctx)).filter((k) => k.access === 'full');
  const { data, error } = await supabase.from('home_notes').select('id, child_id, author_id, body, media_path, created_at')
    .in('child_id', kids.length ? kids.map((k) => k.id) : ['00000000-0000-0000-0000-000000000000']).order('created_at', { ascending: false }).limit(60);
  const urls = await signPhotos(supabase, (data ?? []).map((n) => n.media_path));
  const name = new Map(kids.map((k) => [k.id, k.first_name]));
  const tz = kids[0]?.timezone ?? 'UTC';

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title="Home journal" subtitle="Share what your child is doing at home. Their teachers read every entry." />
      {error ? <Notice tone="amber">The home journal isn’t switched on at your school yet.</Notice> : kids.length === 0 ? <Empty>No children linked to your account.</Empty> : (
        <section className="card">
          <ActionForm action={addHomeNote} resetOnSuccess className="grid gap-3">
            {kids.length > 1 ? (
              <Field label="Child"><select name="child_id" className="input">{kids.map((k) => <option key={k.id} value={k.id}>{k.first_name}</option>)}</select></Field>
            ) : <input type="hidden" name="child_id" value={kids[0].id} />}
            <Field label="What happened?"><textarea name="body" required rows={3} maxLength={2000} className="input" placeholder={`${kids[0].first_name} poured their own water at dinner…`} /></Field>
            <Field label="Photo (optional)"><input name="photo" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/gif" className="input py-1.5" /></Field>
            <SubmitButton pendingText="Sharing…">Share with the teachers</SubmitButton>
          </ActionForm>
        </section>
      )}
      {(data ?? []).length > 0 && (
        <ul className="space-y-3">{(data ?? []).map((n) => (
          <li key={n.id} className="card space-y-2">
            <div className="flex items-center justify-between text-xs text-muted"><span>{name.get(n.child_id)}</span><span>{formatDateTime(n.created_at, tz)}</span></div>
            {n.media_path && urls.get(n.media_path) && <img src={urls.get(n.media_path)} alt="" className="max-h-80 rounded-lg object-cover" />}
            <p className="whitespace-pre-line">{n.body}</p>
            {n.author_id === ctx.userId && (
              <form action={deleteHomeNote}><input type="hidden" name="id" value={n.id} /><button className="text-xs text-muted underline">Delete</button></form>
            )}
          </li>
        ))}</ul>
      )}
    </div>
  );
}
