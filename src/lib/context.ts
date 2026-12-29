import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { supabaseServer } from './supabase/server.ts';
import { aalOf, adminMfaRequired, isDemoAccount } from './security/mfa.ts';

export type Role = 'owner' | 'director' | 'teacher';

export interface School {
  id: string; org_id: string; name: string; timezone: string; address: string | null;
  opens_at: string; closes_at: string; require_photo_approval: boolean;
  /** 'montessori' turns on lessons, curriculum and Montessori terms (0004_montessori.sql). */
  program_type: string;
  /** Per-school Montessori settings (jsonb); read through resolveSettings(). */
  montessori: Record<string, unknown>;
}
export interface StaffSchool extends School { role: Role }

export interface Ctx {
  userId: string;
  email: string;
  fullName: string;
  /** Schools where the user is owner, director or teacher. */
  schools: StaffSchool[];
  /** The school the staff UI is currently showing. */
  school: StaffSchool | null;
  role: Role | null;
  isAdmin: boolean;
  isStaff: boolean;
  ownedOrgIds: string[];
  /** Children this user is a guardian of (any access level). */
  guardianOf: { child_id: string; access: 'full' | 'video_only' }[];
  isFamily: boolean;
  mfa: {
    /** The user has a verified authenticator app. */
    enabled: boolean;
    /** Signed in with password only, but has an authenticator: must enter a code before anything else. */
    needsChallenge: boolean;
    /** Owner/director without an authenticator: must set one up (policy, see security/mfa.ts). */
    needsSetup: boolean;
  };
}

export const SCHOOL_COOKIE = 'kh_school';

export const getContext = cache(async (): Promise<Ctx | null> => {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  // getUser() above verified the user with Supabase; the session token is only read for its assurance level.
  const { data: { session } } = await supabase.auth.getSession();
  const mfaEnabled = (user.factors ?? []).some((f) => f.status === 'verified');
  const needsChallenge = mfaEnabled && aalOf(session?.access_token) !== 'aal2';

  const [profile, owners, staff, schools, guardians] = await Promise.all([
    supabase.from('profiles').select('full_name, email').eq('id', user.id).maybeSingle(),
    supabase.from('org_owners').select('org_id').eq('profile_id', user.id),
    supabase.from('school_staff').select('school_id, role').eq('profile_id', user.id),
    // '*' rather than a column list, so the app keeps working before 0004_montessori.sql adds its columns.
    supabase.from('schools').select('*').order('name'),
    supabase.from('guardians').select('child_id, access').eq('profile_id', user.id),
  ]);

  const ownedOrgIds = (owners.data ?? []).map((o) => o.org_id as string);
  const staffRole = new Map((staff.data ?? []).map((s) => [s.school_id as string, s.role as Role]));
  const staffSchools: StaffSchool[] = [];
  for (const r of (schools.data ?? []) as Record<string, any>[]) {
    const s: School = {
      id: r.id, org_id: r.org_id, name: r.name, timezone: r.timezone, address: r.address ?? null,
      opens_at: r.opens_at, closes_at: r.closes_at, require_photo_approval: !!r.require_photo_approval,
      program_type: r.program_type ?? 'general', montessori: r.montessori ?? {},
    };
    const role: Role | undefined = ownedOrgIds.includes(s.org_id) ? 'owner' : staffRole.get(s.id);
    if (role) staffSchools.push({ ...s, role });
  }

  const wanted = (await cookies()).get(SCHOOL_COOKIE)?.value;
  const school = staffSchools.find((s) => s.id === wanted) ?? staffSchools[0] ?? null;
  const role = school?.role ?? null;
  const guardianOf = (guardians.data ?? []) as Ctx['guardianOf'];

  return {
    userId: user.id,
    email: user.email ?? '',
    fullName: (profile.data?.full_name as string) || user.email || 'You',
    schools: staffSchools,
    school,
    role,
    isAdmin: role === 'owner' || role === 'director',
    isStaff: role !== null,
    ownedOrgIds,
    guardianOf,
    isFamily: guardianOf.length > 0,
    mfa: {
      enabled: mfaEnabled,
      needsChallenge,
      needsSetup: !mfaEnabled && adminMfaRequired() && !isDemoAccount(user.email)
        && staffSchools.some((s) => s.role === 'owner' || s.role === 'director'),
    },
  };
});

export async function requireUser(): Promise<Ctx> {
  const ctx = await getContext();
  if (!ctx) redirect('/login');
  // Until the second step is done, the database hides staff data anyway (mfa_ok() in 0002_security.sql).
  if (ctx.mfa.needsChallenge) redirect('/mfa');
  if (ctx.mfa.needsSetup) redirect('/mfa/setup');
  return ctx;
}

export async function requireStaff(): Promise<Ctx & { school: StaffSchool; role: Role }> {
  const ctx = await requireUser();
  if (!ctx.school || !ctx.role) redirect(ctx.isFamily ? '/family' : '/welcome');
  return ctx as Ctx & { school: StaffSchool; role: Role };
}

export async function requireAdmin() {
  const ctx = await requireStaff();
  if (!ctx.isAdmin) redirect('/dashboard');
  return ctx;
}

export async function requireFamily(): Promise<Ctx> {
  const ctx = await requireUser();
  if (!ctx.isFamily) redirect(ctx.isStaff ? '/dashboard' : '/welcome');
  return ctx;
}

/** Schools whose alerts this user should see: every school they administer, else just the current one. */
export function alertScope(ctx: Ctx): StaffSchool[] {
  const admin = ctx.schools.filter((s) => s.role !== 'teacher');
  return admin.length ? admin : ctx.school ? [ctx.school] : [];
}
