'use client';
import { useActionState, useState } from 'react';
import { importStep, type ImportState } from './actions.ts';
import { COLUMNS, type ImportKind } from '@/lib/ops/importer.ts';

/** Upload → check columns and matches → import (PRD F15). */
export function ImportWizard() {
  const [state, action, pending] = useActionState<ImportState, FormData>(importStep, null);
  const [kind, setKind] = useState<ImportKind>('lessons');
  const plan = state?.plan;
  const k = state?.kind ?? kind;

  return (
    <form action={action} className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="block"><span className="label">What’s in the file?</span>
          <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as ImportKind)} className="input">
            <option value="lessons">Lesson history (child, lesson, status, date)</option>
            <option value="observations">Observations (child, date, text)</option>
          </select>
        </label>
        <label className="block"><span className="label">CSV file</span><input type="file" name="file" accept=".csv,.tsv,.txt,text/csv" className="input py-1.5" /></label>
        <button className="btn-secondary" disabled={pending}>{pending ? 'Reading…' : plan ? 'Read again' : 'Check file'}</button>
      </div>
      {plan && state?.kind !== kind && <input type="hidden" name="kind_changed" value="yes" />}
      {state?.csv && <><textarea name="csv" defaultValue={state.csv} hidden readOnly /><input type="hidden" name="file_name" value={state.fileName ?? ''} /></>}

      {plan && (
        <div className="space-y-4">
          <div>
            <h3 className="font-medium">Columns in {state?.fileName || 'your file'}</h3>
            <input type="hidden" name="mapped" value="yes" />
            <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{COLUMNS[k].map((c) => (
              <label key={c.key} className="block text-sm"><span className="label">{c.label}{c.required ? ' *' : ''}</span>
                <select name={`col_${c.key}`} defaultValue={plan.mapping[c.key] ?? ''} key={`${c.key}-${plan.mapping[c.key]}`} className="input">
                  <option value="">(none)</option>{plan.header.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                </select></label>
            ))}</div>
          </div>
          {plan.sample.length > 0 && (
            <div className="overflow-x-auto"><table className="text-xs"><thead><tr>{plan.header.map((h, i) => <th key={i} className="border-b border-rule px-2 py-1 text-left">{h}</th>)}</tr></thead>
              <tbody>{plan.sample.map((r, i) => <tr key={i}>{plan.header.map((_, j) => <td key={j} className="max-w-48 truncate px-2 py-1">{r[j]}</td>)}</tr>)}</tbody></table></div>
          )}
          {plan.problem ? <p className="text-danger" role="alert">{plan.problem}</p> : (
            <div className="space-y-2 rounded-lg bg-canvas p-3 text-sm">
              <div><b>{plan.ready}</b> of {plan.total} rows are ready to import.</div>
              {plan.badDates > 0 && <div className="text-warn">{plan.badDates} rows have a date we can’t read (use 2025-09-14 or 9/14/2025). They’ll be skipped.</div>}
              {plan.badStatus > 0 && <div className="text-warn">{plan.badStatus} rows have a status we don’t recognise (use Presented, Practicing or Mastered). They’ll be skipped.</div>}
              {plan.unmatchedChildren.length > 0 && <div className="text-warn">Children not found (add them first, or fix the spelling; these rows are skipped): {plan.unmatchedChildren.slice(0, 20).map((u) => `${u.name} (${u.rows})`).join(', ')}{plan.unmatchedChildren.length > 20 ? '…' : ''}</div>}
              {plan.unmatchedLessons.length > 0 && (
                <div>
                  <div className="text-warn">{plan.unmatchedLessons.length} lesson names don’t match your curriculum: {plan.unmatchedLessons.slice(0, 20).map((u) => `${u.name} (${u.rows})`).join(', ')}{plan.unmatchedLessons.length > 20 ? '…' : ''}</div>
                  <label className="mt-1 flex items-center gap-2"><input type="checkbox" name="create_missing" /> Add them to an “Imported” area of the curriculum (you can move or rename them later). Otherwise those rows are skipped.</label>
                </div>
              )}
              <button name="go" value="yes" className="btn-primary" disabled={pending}>{pending ? 'Importing…' : 'Import'}</button>
            </div>
          )}
        </div>
      )}
      {state?.error && !plan?.problem && <p className="text-sm text-danger" role="alert">{state.error}</p>}
      {state?.message && <p className="text-sm text-ok" role="status">{state.message}</p>}
    </form>
  );
}
