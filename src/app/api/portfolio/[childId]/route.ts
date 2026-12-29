import { NextResponse, type NextRequest } from 'next/server';
import { getContext } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { loadPortfolio, portfolioPdf } from '@/lib/montessori/portfolio.ts';
import { resolveSettings } from '@/lib/domain/montessori.ts';
import { addDays, dayIn } from '@/lib/domain/time.ts';

const isDay = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** A child's portfolio as a PDF for ?from=&to= (default: the last year). Staff of the school or a full guardian. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ childId: string }> }) {
  const ctx = await getContext();
  if (!ctx) return new NextResponse('Sign in first', { status: 401 });
  const { childId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(childId)) return new NextResponse('Not found', { status: 404 });
  const supabase = await supabaseServer();
  const { data: child } = await supabase.from('children').select('id, school_id, first_name, last_name, birth_date').eq('id', childId).maybeSingle();
  if (!child) return new NextResponse('Not found', { status: 404 });
  const { data: school } = await supabase.from('schools').select('id, org_id, name, timezone, program_type, montessori').eq('id', child.school_id).single();
  if (!school) return new NextResponse('Not found', { status: 404 });
  const staff = ctx.schools.some((s) => s.id === school.id);
  if (!staff && !ctx.guardianOf.some((g) => g.child_id === child.id && g.access === 'full')) return new NextResponse('Not found', { status: 404 });
  const today = dayIn(school.timezone ?? 'UTC');
  const sp = req.nextUrl.searchParams;
  const end = isDay(sp.get('to')) ? sp.get('to')! : today;
  const start = isDay(sp.get('from')) ? sp.get('from')! : addDays(end, -365);
  if (start > end) return new NextResponse('The start date is after the end date.', { status: 400 });
  const p = await loadPortfolio(supabase, child, { staff, orgId: school.org_id, start, end });
  const { data: areas } = await supabase.from('curriculum_areas').select('name, sort').eq('org_id', school.org_id).order('sort');
  const bytes = await portfolioPdf(supabase, p, child, school, start, end, resolveSettings(school.program_type, school.montessori).labels, (areas ?? []).map((a) => a.name));
  return new NextResponse(Buffer.from(bytes), {
    headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="${child.first_name}-portfolio-${start}-to-${end}.pdf"`, 'cache-control': 'private, no-store' },
  });
}
