import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { env } from '../env.ts';
import { scanReportText, type LessonSummary, type TemplateSection } from '../domain/reports.ts';

/** What the drafter is given: this one child's records for the period, nothing else (PRD §8). */
export interface DraftInput {
  firstName: string;
  ageText: string;                      // e.g. "4 years 2 months"
  periodTitle: string;
  sections: TemplateSection[];
  summaries: Record<string, LessonSummary>;   // by area name
  // Shared observations only: a report is for the family, so private notes are never used.
  observations: { date: string; text: string; tags: string[] }[];
  staffTitle: string;                   // what the school calls its guides
  familyNote: boolean;
}

export type DraftResult =
  | { ok: true; sections: Record<string, string>; familyNote: string; concernsOmitted: boolean }
  | { ok: false; error: string };

const SYSTEM = `You draft Montessori progress reports for a guide to review, edit and approve. The guide and the head of school decide what the family reads; your text is only a starting point.

Rules, all mandatory:
- Use ONLY the records provided for this one child. Never invent work, events, quotes or feelings that the records don't show. If a section has little to go on, write one or two short, honest sentences saying what the child has been exploring; never pad.
- Describe the child's work and growth in Montessori terms (presented, practicing, mastered; concentration, independence, order, coordination, care of self and environment). Mention specific materials and lessons by name.
- Never grade, score, rate, rank or compare the child with other children, age norms or averages. No "above/below average", "ahead of/behind peers", "advanced", "gifted", levels, percentages or rating-scale phrases such as "meets expectations".
- Never suggest or name a developmental delay, disorder, diagnosis or medical condition. If the records hint at a concern, leave it out of the text entirely and set concerns_omitted to true so the guide is reminded to talk with the head of school.
- Warm, plain, specific language a parent understands. Address the family about their child in the third person, using only the child's first name. No headings, lists or markdown inside the text.
- Each section narrative: 2 to 5 sentences. Family note: 3 to 5 sentences, warm, ending with one simple idea the family could try at home that connects to the child's current work.`;

function schemaFor(keys: string[], familyNote: boolean) {
  const props: Record<string, unknown> = {
    sections: {
      type: 'object',
      properties: Object.fromEntries(keys.map((k) => [k, { type: 'string' }])),
      required: keys,
      additionalProperties: false,
    },
    concerns_omitted: { type: 'boolean' },
  };
  if (familyNote) props.family_note = { type: 'string' };
  return { type: 'object', properties: props, required: Object.keys(props), additionalProperties: false };
}

function userTurn(i: DraftInput): string {
  const lines: string[] = [
    `Child: ${i.firstName}, ${i.ageText}. Report: ${i.periodTitle}. The school calls its teachers "${i.staffTitle}s".`,
    '', 'Sections to write (key: title — guidance):',
  ];
  for (const s of i.sections) {
    lines.push(`- ${s.key}: ${s.title}${s.prompt ? ` — ${s.prompt}` : ''}`);
    if (s.kind === 'area') {
      const sum = i.summaries[s.area ?? s.title];
      if (!sum || (!sum.presented.length && !sum.practicing.length && !sum.mastered.length)) lines.push('    Lessons this period: none recorded.');
      else {
        if (sum.mastered.length) lines.push(`    Mastered: ${sum.mastered.join('; ')}`);
        if (sum.practicing.length) lines.push(`    Practicing: ${sum.practicing.join('; ')}`);
        if (sum.presented.length) lines.push(`    Presented (new): ${sum.presented.join('; ')}`);
      }
    }
  }
  lines.push('', 'Observations shared with the family this period (newest first):');
  if (!i.observations.length) lines.push('- none');
  for (const o of i.observations.slice(0, 40)) lines.push(`- ${o.date}${o.tags.length ? ` [${o.tags.join(', ')}]` : ''}: ${o.text.slice(0, 600)}`);
  lines.push('', i.familyNote ? 'Write every section and the family note.' : 'Write every section. No family note.');
  return lines.join('\n');
}

/** Draft narratives and the family note for one child. Generated only when a guide asks, one child at a time. */
export async function draftReport(input: DraftInput): Promise<DraftResult> {
  if (!env.anthropicKey()) return { ok: false, error: 'AI drafting is not set up: add ANTHROPIC_API_KEY to the app’s environment. You can still write the report yourself.' };
  const keys = input.sections.map((s) => s.key);
  const client = new Anthropic({ apiKey: env.anthropicKey() });
  let repair = '';
  for (let attempt = 1; attempt <= 2; attempt++) {
    let response: Awaited<ReturnType<typeof client.beta.messages.create>>;
    try {
      response = await client.beta.messages.create({
        model: env.anthropicModel(),
        max_tokens: 8000,
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: schemaFor(keys, input.familyNote) } },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: SYSTEM,
        messages: [{ role: 'user', content: userTurn(input) + repair }],
      });
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) return { ok: false, error: 'The AI service is busy. Please try again in a minute.' };
      if (e instanceof Anthropic.APIError) return { ok: false, error: `The AI service returned an error (${e.status ?? 'network'}).` };
      return { ok: false, error: 'The AI service could not be reached.' };
    }
    const stop = response.stop_reason as string;
    if (stop === 'refusal') return { ok: false, error: 'The assistant declined to draft this report. Please write it yourself.' };
    if (stop === 'max_tokens' || stop === 'schema_enforcement_failed') { repair = ''; continue; }
    const text = response.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('').trim();
    let parsed: any;
    try { parsed = JSON.parse(text); } catch { continue; }
    const sections: Record<string, string> = {};
    for (const k of keys) sections[k] = typeof parsed?.sections?.[k] === 'string' ? parsed.sections[k].trim().slice(0, 4000) : '';
    const familyNote = input.familyNote && typeof parsed?.family_note === 'string' ? parsed.family_note.trim().slice(0, 4000) : '';
    const flagged = [...Object.entries(sections), ['family_note', familyNote] as [string, string]]
      .flatMap(([k, t]) => scanReportText(t).map((h) => `${k}: "${h.match}" (${h.label})`));
    if (flagged.length && attempt === 1) {
      repair = `\n\nA previous draft used wording that is not allowed in a Montessori report. Rewrite without any of it:\n${flagged.map((f) => `- ${f}`).join('\n')}`;
      continue;
    }
    // Still flagged after one retry: return it anyway; the guide sees the highlighted words before anything is shared.
    return { ok: true, sections, familyNote, concernsOmitted: parsed?.concerns_omitted === true };
  }
  return { ok: false, error: 'The AI draft could not be completed. Please try again, or write the report yourself.' };
}
