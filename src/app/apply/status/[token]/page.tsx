import { headers } from 'next/headers';
import { supabaseAnon } from '@/lib/supabase/anon.ts';
import { formatDateTime } from '@/lib/domain/time.ts';
import { Notice } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { bookTour, cancelTour } from '../../actions.ts';

export const metadata = { title: 'Your inquiry', robots: { index: false }, referrer: 'no-referrer' as const };
export const dynamic = 'force-dynamic';

const STAGE_TEXT: Record<string, string> = {
  inquiry: 'We have your inquiry and will be in touch soon.',
  tour: 'Your tour is booked.',
  application: 'We’re reviewing your application.',
  offer: 'We’ve offered your child a place. Please check your email.',
  waitlist: 'Your child is on our waiting list. We’ll contact you when a place opens.',
  enrolled: 'Welcome! Your child is enrolled.',
  declined: 'This inquiry is closed.',
};

/** The family's private page for their inquiry: its status, and booking a tour (PRD F18.2). Bookmark-able. */
export default async function InquiryStatusPage({ params }: { params: Promise<{ token: string }> }) {
  await headers();
  const { token } = await params;
  const anon = supabaseAnon();
  const ok = /^[0-9a-f]{64}$/.test(token);
  const [{ data }, { data: slots }] = ok ? await Promise.all([anon.rpc('applicant_status', { p_token: token }), anon.rpc('open_tours', { p_token: token })]) : [{ data: null }, { data: null }];
  const a = (data ?? [])[0] as { school_name: string; child_first: string; stage: string; tour_at: string | null; tour_minutes: number | null; address: string | null; timezone: string } | undefined;
  if (!a) return <main className="mx-auto max-w-lg p-6"><div className="card"><h1 className="h1">Link not found</h1><p className="muted mt-2">Check the link, or contact the school.</p></div></main>;
  const open = (slots ?? []) as { slot_id: string; starts_at: string; minutes: number; seats_left: number }[];
  const canBook = !['enrolled', 'declined'].includes(a.stage);

  return (
    <main className="mx-auto max-w-lg space-y-4 p-4 sm:p-6">
      <h1 className="h1">{a.school_name}</h1>
      <Notice tone="brand">Thank you! {STAGE_TEXT[a.stage] ?? ''} <b>Bookmark this page</b> to come back to it.</Notice>
      <section className="card space-y-3">
        <h2 className="h2">Visit us with {a.child_first}</h2>
        {a.tour_at ? (
          <>
            <p>Your tour: <b>{formatDateTime(a.tour_at, a.timezone)}</b> ({a.tour_minutes} minutes){a.address ? ` at ${a.address}` : ''}.</p>
            {canBook && <form action={cancelTour}><input type="hidden" name="token" value={token} /><button className="text-sm text-muted underline">Cancel or change this tour</button></form>}
          </>
        ) : !canBook ? null : open.length === 0 ? <p className="muted">No tour times are open right now. The school will contact you.</p> : (
          <ActionForm action={bookTour} className="space-y-2">
            <input type="hidden" name="token" value={token} />
            {open.map((s) => (
              <label key={s.slot_id} className="flex items-center gap-2 rounded-lg border border-rule p-2 text-sm">
                <input type="radio" name="slot_id" value={s.slot_id} required /> {formatDateTime(s.starts_at, a.timezone)} · {s.minutes} min
                <span className="ml-auto text-xs text-muted">{s.seats_left} {s.seats_left === 1 ? 'place' : 'places'} left</span>
              </label>
            ))}
            <SubmitButton pendingText="Booking…">Book this tour</SubmitButton>
          </ActionForm>
        )}
      </section>
    </main>
  );
}
