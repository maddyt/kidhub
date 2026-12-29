import { headers } from 'next/headers';
import { supabaseAnon } from '@/lib/supabase/anon.ts';
import { isKioskToken } from '@/lib/ops/kiosk.ts';
import { qrDataUrl } from '@/lib/ops/qr.ts';
import { appOrigin } from '@/lib/origin.ts';
import { KioskScreen } from './KioskScreen.tsx';

export const metadata = { title: 'Check-in', robots: { index: false } };
export const dynamic = 'force-dynamic';

/**
 * The front-door check-in screen (PRD F12.1), opened on a school tablet from its kiosk link. No one signs in:
 * the link's secret identifies the school, and each family uses their own PIN. Families can instead scan
 * today's QR code with their phone.
 */
export default async function KioskPage({ params }: { params: Promise<{ token: string }> }) {
  await headers();
  const { token } = await params;
  const { data, error } = isKioskToken(token) ? await supabaseAnon().rpc('kiosk_info', { p_token: token }) : { data: null, error: null };
  const info = (data ?? [])[0] as { school_id: string; school_name: string; questions: string[]; device_name: string; checkin_code: string } | undefined;
  if (error || !info) return (
    <main className="flex min-h-screen items-center justify-center p-6 text-center">
      <div className="card max-w-md"><h1 className="h1">Check-in isn’t available</h1><p className="muted mt-2">This kiosk link isn’t active. A director can create a new one under Attendance → Front-door check-in.</p></div>
    </main>
  );
  const origin = await appOrigin();
  const qr = await qrDataUrl(`${origin}/checkin?s=${info.school_id}&c=${info.checkin_code}`);
  return (
    <main className="flex min-h-screen flex-col gap-6 bg-canvas p-6 lg:flex-row lg:items-center lg:justify-center lg:gap-16">
      <div className="flex-1 space-y-6 lg:max-w-xl">
        <header className="text-center"><h1 className="text-3xl font-semibold text-brand-dark">{info.school_name}</h1><p className="muted">Good to see you! Check in or out below.</p></header>
        <KioskScreen token={token} questions={info.questions ?? []} />
      </div>
      <aside className="card mx-auto w-full max-w-xs space-y-2 text-center">
        <img src={qr} alt="QR code to check in with your phone" className="mx-auto w-56" />
        <div className="font-medium">Or use your phone</div>
        <p className="muted text-sm">Scan with your phone’s camera and sign in to KidHub. The code changes every day.</p>
      </aside>
    </main>
  );
}
