'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Re-renders the page every `seconds` while it is visible (e.g. so kiosk arrivals appear on Attendance). */
export function AutoRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') router.refresh(); }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}
