import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { env } from '@/lib/env.ts';
import { buildIcs, type FeedEvent } from '@/lib/domain/calendar.ts';
import { allow, clientIp } from '@/lib/security/rate-limit.ts';

/**
 * Private calendar feed (PRD F10.3) for Google, Apple and Outlook calendars. The long random token in
 * the URL is the only credential: calendar apps can't sign in. The database function returns only the
 * events its owner could see in the app; an unknown token gets an empty calendar.
 */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.ics$/i, '');
  if (!/^[0-9a-f]{32,128}$/i.test(token)) return new NextResponse('Not found', { status: 404 });
  if (!(await allow(`ics:${await clientIp()}`, [120, 60 * 60]))) return new NextResponse('Too many requests', { status: 429 });
  const anon = createClient(env.supabaseUrl(), env.supabaseAnonKey(), { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await anon.rpc('calendar_feed', { p_token: token });
  if (error) return new NextResponse('Calendar unavailable', { status: 503 });
  const events = (data ?? []) as FeedEvent[];
  const name = events[0]?.school ? `${events[0].school} calendar` : 'School calendar';
  return new NextResponse(buildIcs(events, name), {
    headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'private, max-age=900', 'content-disposition': 'inline; filename="school.ics"' },
  });
}
