import { Fragment } from 'react';
import Link from 'next/link';
import { PrintButton } from './PrintButton.tsx';

// Printable sheets (PRD F16). Each works blank (for paper, also public at /templates) or filled from KidHub data.
// Plain HTML with print CSS: the browser prints or saves it as a PDF.

export const PRINTABLES = {
  matrix: { title: 'Lesson progress matrix', blurb: 'Every lesson down the side, every child across the top, with P, Pr or M in each square.' },
  observations: { title: 'Observation log', blurb: 'A sheet to jot observations during the work cycle, or the last two weeks’ observations.' },
  care: { title: 'Daily care sheet', blurb: 'Bottles, meals, diapers and sleep for an infant or toddler room, blank or filled with today.' },
  conference: { title: 'Conference template', blurb: 'Talking points for a family conference: strengths, progress by area, next steps.' },
} as const;
export type PrintKind = keyof typeof PRINTABLES;
export const isPrintKind = (k: string): k is PrintKind => k in PRINTABLES;

export function Sheet({ title, sub, back, children, landscape = false }: { title: string; sub?: string; back?: string; children: React.ReactNode; landscape?: boolean }) {
  return (
    <main className="mx-auto max-w-[1100px] bg-white p-6 text-ink print:max-w-none print:p-0">
      <style>{`@page { size: ${landscape ? 'letter landscape' : 'letter'}; margin: 12mm; } @media print { .no-print { display: none !important; } body { background: white; } }
        .sheet table { border-collapse: collapse; width: 100%; } .sheet th, .sheet td { border: 1px solid #c9d3cd; padding: 4px 6px; vertical-align: top; }
        .sheet th { background: #f3f6f4; font-weight: 600; text-align: left; } .sheet tr { break-inside: avoid; }`}</style>
      <div className="no-print mb-4 flex items-center justify-between gap-2">
        {back ? <Link href={back} className="text-sm text-brand underline">← Back</Link> : <span />}
        <PrintButton />
      </div>
      <header className="mb-3 border-b-2 border-brand pb-2">
        <h1 className="text-xl font-semibold text-brand-dark">{title}</h1>
        {sub && <p className="text-sm text-muted">{sub}</p>}
      </header>
      <div className="sheet text-[11px] leading-snug">{children}</div>
      <footer className="mt-4 text-[9px] text-muted">Made with KidHub</footer>
    </main>
  );
}

const MARK: Record<string, string> = { planned: '·', presented: 'P', practicing: 'Pr', mastered: 'M', represent: 'R' };

export function MatrixSheet({ kids, areas, status }: {
  kids: { id: string; name: string }[]; areas: { name: string; lessons: { id: string; name: string }[] }[]; status?: Map<string, string>;
}) {
  const cols = kids.length ? kids : Array.from({ length: 16 }, (_, i) => ({ id: `b${i}`, name: '' }));
  return (
    <>
      <p className="mb-2 text-muted">Key: P presented · Pr practicing · M mastered · R present again</p>
      <table>
        <thead><tr><th style={{ width: '28%' }}>Lesson</th>{cols.map((k) => <th key={k.id} className="h-24 text-center align-bottom"><span className="inline-block whitespace-nowrap [writing-mode:vertical-rl] rotate-180">{k.name}</span></th>)}</tr></thead>
        <tbody>{areas.map((a) => (
          <Fragment key={a.name}>
            <tr><th colSpan={cols.length + 1} className="bg-[#e6efe9]">{a.name}</th></tr>
            {(a.lessons.length ? a.lessons : Array.from({ length: 6 }, (_, i) => ({ id: `${a.name}${i}`, name: '' }))).map((l) => (
              <tr key={l.id}><td>{l.name || '\u00a0'}</td>{cols.map((k) => <td key={k.id} className="text-center font-semibold">{MARK[status?.get(`${k.id}:${l.id}`) ?? ''] ?? ''}</td>)}</tr>
            ))}
          </Fragment>
        ))}</tbody>
      </table>
    </>
  );
}

export function ObservationSheet({ rows }: { rows?: { date: string; child: string; text: string; tags: string }[] }) {
  const list = rows ?? Array.from({ length: 14 }, () => ({ date: '', child: '', text: '', tags: '' }));
  return (
    <table>
      <thead><tr><th style={{ width: '12%' }}>Date / time</th><th style={{ width: '16%' }}>Child</th><th>What I saw and heard</th><th style={{ width: '16%' }}>Area / tags</th></tr></thead>
      <tbody>{list.map((r, i) => <tr key={i} style={{ height: rows ? undefined : 52 }}><td>{r.date}</td><td>{r.child}</td><td className="whitespace-pre-line">{r.text}</td><td>{r.tags}</td></tr>)}</tbody>
    </table>
  );
}

export function CareSheet({ kids }: { kids: { name: string; allergies?: string | null; bottles: string; meals: string; diapers: string; sleep: string; notes: string }[] }) {
  const list = kids.length ? kids : Array.from({ length: 10 }, () => ({ name: '', allergies: null, bottles: '', meals: '', diapers: '', sleep: '', notes: '' }));
  return (
    <table>
      <thead><tr><th style={{ width: '14%' }}>Child</th><th>Bottles (time, oz)</th><th>Meals &amp; snacks</th><th>Diapers / potty (time, kind)</th><th>Sleep (from–to)</th><th style={{ width: '16%' }}>Notes</th></tr></thead>
      <tbody>{list.map((k, i) => (
        <tr key={i} style={{ height: 64 }}><td><b>{k.name}</b>{k.allergies && <div className="text-danger">Allergies: {k.allergies}</div>}</td>
          <td className="whitespace-pre-line">{k.bottles}</td><td className="whitespace-pre-line">{k.meals}</td><td className="whitespace-pre-line">{k.diapers}</td><td className="whitespace-pre-line">{k.sleep}</td><td className="whitespace-pre-line">{k.notes}</td></tr>
      ))}</tbody>
    </table>
  );
}

export function ConferenceSheet({ data }: { data?: { child: string; age: string; mastered: { area: string; lessons: string[] }[]; working: string[]; observations: string[] } }) {
  const lines = (n: number) => Array.from({ length: n }, (_, i) => <div key={i} className="h-6 border-b border-rule" />);
  const section = (title: string, body: React.ReactNode, n = 4) => (
    <section className="mb-3 break-inside-avoid"><h2 className="mb-1 text-sm font-semibold text-brand-dark">{title}</h2>{body ?? lines(n)}</section>
  );
  return (
    <div>
      <table className="mb-3"><tbody>
        <tr><th style={{ width: '18%' }}>Child</th><td>{data?.child ?? ''}</td><th style={{ width: '12%' }}>Age</th><td>{data?.age ?? ''}</td></tr>
        <tr><th>Date</th><td /><th>Attending</th><td /></tr>
      </tbody></table>
      {section('Recent progress', data?.mastered.length ? <ul className="list-disc pl-4">{data.mastered.map((m) => <li key={m.area}><b>{m.area}:</b> {m.lessons.join(', ')}</li>)}</ul> : null)}
      {section('Working on now', data?.working.length ? <p>{data.working.join(', ')}</p> : null, 3)}
      {section('What we’ve noticed', data?.observations.length ? <ul className="list-disc pl-4">{data.observations.map((o, i) => <li key={i}>{o}</li>)}</ul> : null)}
      {section('Social and emotional growth', null, 3)}
      {section('Questions and observations from home', null, 4)}
      {section('Goals and next steps (school and home)', null, 4)}
      <div className="mt-6 grid grid-cols-2 gap-8"><div className="border-t border-ink pt-1">Guide</div><div className="border-t border-ink pt-1">Family</div></div>
    </div>
  );
}
