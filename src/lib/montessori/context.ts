import 'server-only';
import { redirect } from 'next/navigation';
import { requireStaff } from '../context.ts';
import { resolveSettings } from '../domain/montessori.ts';

/** Staff at a school with Montessori mode on; everyone else is sent somewhere sensible. */
export async function requireMontessori() {
  const ctx = await requireStaff();
  const settings = resolveSettings(ctx.school.program_type, ctx.school.montessori);
  if (!settings.enabled) redirect(ctx.isAdmin ? '/settings#montessori' : '/dashboard');
  return { ...ctx, m: settings };
}
