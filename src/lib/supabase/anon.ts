import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { env } from '../env.ts';

/** A client with no user session, for public pages whose database functions check their own secret (kiosk, admissions). */
export function supabaseAnon() {
  return createClient(env.supabaseUrl(), env.supabaseAnonKey(), { auth: { persistSession: false, autoRefreshToken: false } });
}
