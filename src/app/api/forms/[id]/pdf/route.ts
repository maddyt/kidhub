import { NextResponse } from 'next/server';
import { getContext } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { FlowDoc } from '@/lib/pdf/flow.ts';
import { answerText, formFingerprint, parseFields, FORM_KIND_LABEL, type FormKind } from '@/lib/domain/forms.ts';
import { formatDateTime } from '@/lib/domain/time.ts';

/**
 * A signed form as a PDF, made from the stored record (which can never change), with a fingerprint of its
 * content. Row-level security decides who may read it: the school's staff or the child's full guardians.
 */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getContext();
  if (!ctx) return new NextResponse('Sign in first', { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse('Not found', { status: 404 });
  const supabase = await supabaseServer();
  const { data: r } = await supabase.from('form_responses').select('*').eq('id', id).maybeSingle();
  if (!r) return new NextResponse('Not found', { status: 404 });
  const [{ data: child }, { data: school }] = await Promise.all([
    supabase.from('children').select('first_name, last_name').eq('id', r.child_id).single(),
    supabase.from('schools').select('name, timezone').eq('id', r.school_id).single(),
  ]);
  if (!child || !school) return new NextResponse('Not found', { status: 404 });

  const doc = new FlowDoc(`${school.name} - ${r.form_title} - ${child.first_name} ${child.last_name}`);
  doc.title(r.form_title, `${child.first_name} ${child.last_name} - ${school.name} - ${FORM_KIND_LABEL[r.kind as FormKind] ?? ''} form`);
  for (const f of parseFields(r.fields)) {
    doc.subheading(f.label);
    doc.paragraph(answerText(f, r.answers?.[f.key]));
  }
  doc.heading(r.signature_name ? 'Signature' : 'Submitted');
  if (r.signature_image) {
    const b64 = String(r.signature_image).split(',')[1] ?? '';
    doc.image(new Uint8Array(Buffer.from(b64, 'base64')), 220, 70);
  }
  if (r.signature_name) doc.paragraph(`Signed by ${r.signature_name}`);
  doc.small(`Submitted in KidHub by ${r.signer_name} on ${formatDateTime(r.signed_at, school.timezone)}.`);
  doc.space(8);
  doc.small(`Record ${r.id}. Signed forms cannot be changed. Content fingerprint (SHA-256): ${await formFingerprint(r)}`);

  const name = `${child.first_name}-${r.form_title}`.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'form';
  return new NextResponse(Buffer.from(doc.save()), {
    headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="${name}.pdf"`, 'cache-control': 'private, no-store' },
  });
}
