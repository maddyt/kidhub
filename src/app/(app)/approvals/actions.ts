'use server';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';

export async function reviewPhoto(form: FormData) {
  await requireAdmin();
  const supabase = await supabaseServer();
  const id = String(form.get('id'));
  if (form.get('kind') === 'observation') {
    // Rejecting keeps the guide's written observation and removes only the photo.
    if (form.get('decision') === 'approve') await supabase.from('observations').update({ approved: true }).eq('id', id);
    else {
      const { data } = await supabase.from('observations').select('media_path').eq('id', id).single();
      await supabase.from('observations').update({ approved: true, media_path: null }).eq('id', id);
      if (data?.media_path) await supabase.storage.from('media').remove([data.media_path]);
    }
    revalidatePath('/approvals'); revalidatePath('/dashboard'); revalidatePath('/observations');
    return;
  }
  if (form.get('decision') === 'approve') {
    await supabase.from('activities').update({ approved: true }).eq('id', id);
  } else {
    const { data } = await supabase.from('activities').delete().eq('id', id).select('photo_path');
    if (data?.[0]?.photo_path) await supabase.storage.from('media').remove([data[0].photo_path]);
  }
  revalidatePath('/approvals'); revalidatePath('/dashboard');
}
