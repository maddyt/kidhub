import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireMontessori } from '@/lib/montessori/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import { REPORTS_NOTE, asReport, sharedObservations } from '@/lib/montessori/reports.ts';
import { allowedMoves, scanReport, scanReportText, STATUS_LABEL, STATUS_TONE } from '@/lib/domain/reports.ts';
import { formatDate, formatDateTime } from '@/lib/domain/time.ts';
import { signPhotos } from '@/lib/data/media.ts';
import { env } from '@/lib/env.ts';
import { PageHeader, Notice, Badge } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { saveReport, aiDraftReport, moveReport, addComment, createCorrection, deleteDraft, refreshSummaries } from '../actions.ts';

export const metadata = { title: 'Progress report' };

const MOVE_LABEL = { draft: 'Back to draft', ready: 'Mark ready for review', approved: 'Approve', published: 'Publish to family' } as const;

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireMontessori();
  const { id } = await params;
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from('progress_reports').select('*').eq('id', id).eq('school_id', ctx.school.id).maybeSingle();
  if (error) return (<div><PageHeader title="Progress report" /><Notice tone="amber">{isMissingSchema(error) ? REPORTS_NOTE : error.message}</Notice></div>);
  if (!data) notFound();
  const report = asReport(data);
  const [{ data: child }, { data: comments }, { data: staff }, { data: newer }, obs] = await Promise.all([
    supabase.from('children').select('first_name, last_name').eq('id', report.child_id).single(),
    supabase.from('report_comments').select('id, body, author_id, created_at').eq('report_id', report.id).order('created_at'),
    supabase.from('school_staff').select('profile_id, profile:profiles(full_name)').eq('school_id', ctx.school.id),
    supabase.from('progress_reports').select('id, status').eq('previous_id', report.id).maybeSingle(),
    sharedObservations(supabase, report.child_id, report.period_start, report.period_end),
  ]);
  const one = (x: any) => (Array.isArray(x) ? x[0] : x);
  const names = new Map((staff ?? []).map((s: any) => [s.profile_id as string, one(s.profile)?.full_name as string]));
  const editable = report.status !== 'published';
  const flagged = scanReport(report.content);
  const moves = allowedMoves(report.status, ctx.isAdmin);
  const photoOptions = [...new Set([...(report.content.photos ?? []), ...obs.map((o) => o.media_path).filter((p): p is string => !!p)])];
  const urls = await signPhotos(supabase, photoOptions);
  const aiOn = !!env.anthropicKey();
  const L = ctx.m.labels;
  const childName = child ? `${child.first_name} ${child.last_name}` : 'Child';

  return (
    <div className="space-y-5">
      <PageHeader title={`${childName} — ${report.title}`}
        subtitle={<span className="flex flex-wrap items-center gap-2">
          <Badge tone={STATUS_TONE[report.status]}>{STATUS_LABEL[report.status]}</Badge>
          <span>{formatDate(report.period_start)} – {formatDate(report.period_end)}</span>
          {report.version > 1 && <span>· version {report.version} (correction)</span>}
          {report.published_at && <span>· published {formatDateTime(report.published_at, ctx.school.timezone)}</span>}
        </span>}
        actions={<span className="flex gap-2">
          <Link href={`/api/reports/${report.id}/pdf`} className="btn-secondary btn-sm" prefetch={false}>PDF</Link>
          <Link href="/reports" className="btn-secondary btn-sm">All reports</Link>
        </span>} />

      {!editable && (
        <Notice>Published reports never change. {newer
          ? <>A correction exists: <Link href={`/reports/${newer.id}`} className="underline">open version {report.version + 1}</Link>.</>
          : <>To fix something, create a correction; the family sees the new version once it is published.</>}</Notice>
      )}
      {!editable && !newer && (
        <form action={createCorrection}><input type="hidden" name="id" value={report.id} /><SubmitButton className="btn-secondary btn-sm" pendingText="Creating…">Create a correction</SubmitButton></form>
      )}

      {editable && (
        <section className="card space-y-3">
          <h2 className="h2">Draft with AI</h2>
          <p className="muted text-sm">
            Writes a first draft of each empty section{report.content.family_note !== undefined ? ' and the family note' : ''} from {child?.first_name ?? 'this child'}’s own lessons and shared observations in this period. Nothing else is sent: no other children, no private notes. The draft never grades or compares, and you edit and approve every word before anyone sees it.
          </p>
          {aiOn ? (
            <ActionForm action={aiDraftReport} className="flex flex-wrap items-center gap-3">
              <input type="hidden" name="id" value={report.id} />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="replace" /> Replace existing text</label>
              <SubmitButton className="btn-secondary" pendingText="Drafting… (about 30 seconds)">Draft with AI</SubmitButton>
            </ActionForm>
          ) : <p className="text-sm text-warn">AI drafting is off because no Anthropic API key is set. You can write the report yourself.</p>}
        </section>
      )}

      {flagged.length > 0 && (
        <Notice tone="amber">
          <strong>Please check this wording.</strong> Montessori reports describe the child’s own work, without grades, comparisons or diagnoses:
          <ul className="mt-1 list-disc pl-5">{flagged.map((f) => <li key={f.where}>{f.where}: {f.hits.map((h) => `“${h.match}” (${h.label})`).join(', ')}</li>)}</ul>
        </Notice>
      )}

      <ActionForm action={saveReport} className="space-y-4">
        <input type="hidden" name="id" value={report.id} />
        {report.content.sections.map((s) => {
          const hits = scanReportText(s.narrative);
          return (
            <section key={s.key} className="card space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="h2">{s.title}</h2>
                {s.ai && <Badge tone="amber">AI draft — not yet edited</Badge>}
              </div>
              {s.summary && (
                <dl className="grid gap-2 text-sm sm:grid-cols-3">
                  {([['mastered', L.mastered], ['practicing', L.practicing], ['presented', L.presented]] as const).map(([k, label]) => (
                    <div key={k}><dt className="label mb-0.5">{label}</dt><dd className="muted">{s.summary![k].length ? s.summary![k].join(', ') : '—'}</dd></div>
                  ))}
                </dl>
              )}
              {editable
                ? <textarea name={`n_${s.key}`} defaultValue={s.narrative} rows={5} maxLength={6000} className={`input ${hits.length ? 'border-warn' : ''}`} aria-label={`${s.title} narrative`} />
                : <p className="whitespace-pre-line">{s.narrative}</p>}
              {hits.length > 0 && <p className="text-xs text-warn">Check: {hits.map((h) => `“${h.match}”`).join(', ')}</p>}
            </section>
          );
        })}
        {report.content.family_note !== undefined && (
          <section className="card space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="h2">A note for the family</h2>
              {report.content.family_note_ai && <Badge tone="amber">AI draft — not yet edited</Badge>}
            </div>
            {editable ? <textarea name="family_note" defaultValue={report.content.family_note} rows={5} maxLength={6000} className="input" aria-label="Family note" />
              : <p className="whitespace-pre-line">{report.content.family_note}</p>}
          </section>
        )}
        {photoOptions.length > 0 && (
          <section className="card space-y-2">
            <h2 className="h2">Photos</h2>
            <p className="muted text-sm">From observations shared with the family in this period. Choose up to six for the report.</p>
            <input type="hidden" name="photos_shown" value="1" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {photoOptions.map((p) => (
                <label key={p} className="block cursor-pointer">
                  <input type="hidden" name="photo_option" value={p} />
                  {urls.get(p) ? <img src={urls.get(p)} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" /> : <div className="aspect-[4/3] rounded-lg bg-rule" />}
                  <span className="mt-1 flex items-center gap-1 text-sm"><input type="checkbox" name="photos" value={p} defaultChecked={(report.content.photos ?? []).includes(p)} disabled={!editable} /> Include</span>
                </label>
              ))}
            </div>
          </section>
        )}
        {editable && <div className="flex flex-wrap gap-2"><SubmitButton>Save report</SubmitButton></div>}
      </ActionForm>

      {editable && (
        <div className="flex flex-wrap gap-2">
          <form action={refreshSummaries}><input type="hidden" name="id" value={report.id} /><SubmitButton className="btn-secondary btn-sm" pendingText="Updating…">Update lesson lists</SubmitButton></form>
        </div>
      )}

      {moves.length > 0 && (
        <section className="card space-y-3">
          <h2 className="h2">Next step</h2>
          <p className="muted text-sm">Save your edits first. {ctx.isAdmin ? 'As head of school you approve and publish; the family sees the report only once it is published.' : 'When it’s ready, send it to your head of school, who approves and publishes it.'}</p>
          <div className="flex flex-wrap gap-3">
            {moves.map((to) => (
              <ActionForm key={to} action={moveReport} className="flex flex-col gap-2 rounded-lg border border-rule p-3">
                <input type="hidden" name="id" value={report.id} /><input type="hidden" name="to" value={to} />
                <input name="comment" placeholder="Note (optional)" maxLength={2000} className="input py-1.5 text-sm" />
                {to !== 'draft' && flagged.length > 0 && <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="override" /> The wording is fine</label>}
                <SubmitButton className={to === 'published' || to === 'approved' ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'} pendingText="…">{MOVE_LABEL[to]}</SubmitButton>
              </ActionForm>
            ))}
          </div>
        </section>
      )}

      <section className="card space-y-3">
        <h2 className="h2">Comments</h2>
        <p className="muted text-sm">For staff only; families never see these.</p>
        {(comments ?? []).length === 0 ? <p className="muted text-sm">No comments yet.</p> : (
          <ul className="space-y-2">{(comments ?? []).map((c) => (
            <li key={c.id} className="rounded-lg bg-rule/40 p-2 text-sm">
              <span className="font-medium">{names.get(c.author_id) ?? 'Staff'}</span> <span className="muted text-xs">{formatDateTime(c.created_at, ctx.school.timezone)}</span>
              <p className="whitespace-pre-line">{c.body}</p>
            </li>
          ))}</ul>
        )}
        <ActionForm action={addComment} className="flex gap-2" resetOnSuccess>
          <input type="hidden" name="id" value={report.id} />
          <input name="body" required maxLength={2000} placeholder="Add a comment for the team" className="input" />
          <SubmitButton className="btn-secondary" pendingText="…">Add</SubmitButton>
        </ActionForm>
      </section>

      {editable && report.status === 'draft' && (
        <form action={deleteDraft}><input type="hidden" name="id" value={report.id} /><SubmitButton className="btn-secondary btn-sm text-danger" pendingText="Deleting…">Delete this draft</SubmitButton></form>
      )}
    </div>
  );
}
