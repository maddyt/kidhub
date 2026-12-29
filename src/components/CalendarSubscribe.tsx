import type { SupabaseClient } from '@supabase/supabase-js';
import { appOrigin } from '@/lib/origin.ts';
import { CopyField } from '@/components/CopyField.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { resetFeedLink } from '@/app/(app)/calendar/actions.ts';

/** The person's private feed link for Google, Apple or Outlook calendars (PRD F10.3). */
export async function CalendarSubscribe({ supabase, userId, back }: { supabase: SupabaseClient; userId: string; back: string }) {
  const { data } = await supabase.from('calendar_tokens').select('token').eq('profile_id', userId).maybeSingle();
  const origin = await appOrigin();
  return (
    <section className="card space-y-2">
      <h2 className="h2">Add to your phone’s calendar</h2>
      {data ? (
        <>
          <p className="muted text-sm">Copy this private link and add it as a calendar subscription (Google Calendar: “Other calendars → From URL”; iPhone: Settings → Calendar → Accounts → Add Subscribed Calendar). It updates on its own.</p>
          <CopyField value={`${origin}/api/calendar-feed/${data.token}.ics`} />
          <form action={resetFeedLink}><input type="hidden" name="back" value={back} />
            <SubmitButton className="btn-secondary btn-sm" pendingText="…">Make a new link (stops the old one)</SubmitButton></form>
        </>
      ) : (
        <form action={resetFeedLink}><input type="hidden" name="back" value={back} />
          <SubmitButton className="btn-secondary" pendingText="…">Create my calendar link</SubmitButton></form>
      )}
      <p className="muted text-xs">Anyone with the link can see the school’s events, so keep it to yourself.</p>
    </section>
  );
}
