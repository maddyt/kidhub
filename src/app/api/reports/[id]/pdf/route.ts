import { NextResponse } from 'next/server';
import { getContext } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { asReport, reportPdf } from '@/lib/montessori/reports.ts';
import { resolveSettings } from '@/lib/domain/montessori.ts';

/**
 * A progress report as a PDF. Row-level security decides who may read it: staff of the school, or a
 * full guardian of the child once it is published. Anyone else gets 404.
 */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getContext();
  if (!ctx) return new NextResponse('Sign in first', { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse('Not found', { status: 404 });
  const supabase = await supabaseServer();
  const { data } = await supabase.from('progress_reports').select('*').eq('id', id).maybeSingle();
  if (!data) return new NextResponse('Not found', { status: 404 });
  const report = asReport(data);
  const [{ data: child }, { data: school }] = await Promise.all([
    supabase.from('children').select('first_name, last_name, birth_date').eq('id', report.child_id).single(),
    supabase.from('schools').select('name, program_type, montessori').eq('id', report.school_id).single(),
  ]);
  if (!child || !school) return new NextResponse('Not found', { status: 404 });
  const labels = resolveSettings(school.program_type, school.montessori).labels;
  const bytes = await reportPdf(supabase, report, child, school, labels);
  const name = `${child.first_name}-${report.title}`.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'report';
  return new NextResponse(Buffer.from(bytes), {
    headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="${name}.pdf"`, 'cache-control': 'private, no-store' },
  });
}
