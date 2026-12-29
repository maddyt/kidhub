// Forms and health records (PRD F11). Pure functions, shared by pages, PDFs and tests.
import { addDays } from './time.ts';

export const FORM_KINDS = ['general', 'enrollment', 'permission', 'medication', 'photo_consent'] as const;
export type FormKind = (typeof FORM_KINDS)[number];
export const FORM_KIND_LABEL: Record<FormKind, string> = {
  general: 'General', enrollment: 'Enrollment', permission: 'Permission', medication: 'Medication', photo_consent: 'Photo consent',
};
export const isFormKind = (v: unknown): v is FormKind => FORM_KINDS.includes(v as FormKind);

export const FIELD_TYPES = ['text', 'long', 'choice', 'date', 'yes_no', 'checkbox'] as const;
export type FieldType = (typeof FIELD_TYPES)[number];
export const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  text: 'Short answer', long: 'Paragraph', choice: 'Choose one', date: 'Date', yes_no: 'Yes / No', checkbox: 'Tick to agree',
};

export interface FormField { key: string; label: string; type: FieldType; options?: string[]; required: boolean }

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'q';

/**
 * Fields from the form editor's parallel inputs (label, type, options, required per row). Blank rows are dropped,
 * keys are unique, choice questions need two options, and at most 40 questions.
 */
export function buildFields(rows: { label: string; type: string; options: string; required: boolean; key?: string }[]): { fields: FormField[]; error?: string } {
  const fields: FormField[] = [];
  const used = new Set<string>();
  for (const r of rows) {
    const label = r.label.trim().slice(0, 300);
    if (!label) continue;
    const type = (FIELD_TYPES as readonly string[]).includes(r.type) ? (r.type as FieldType) : 'text';
    let key = r.key && /^[a-z0-9_]{1,40}$/.test(r.key) ? r.key : slug(label);
    for (let i = 2; used.has(key); i++) key = `${key.slice(0, 36)}_${i}`;
    used.add(key);
    const f: FormField = { key, label, type, required: r.required };
    if (type === 'choice') {
      const options = [...new Set(r.options.split(',').map((o) => o.trim()).filter(Boolean))].slice(0, 20);
      if (options.length < 2) return { fields, error: `“${label}” needs at least two choices, separated by commas.` };
      f.options = options;
    }
    fields.push(f);
  }
  if (!fields.length) return { fields, error: 'Add at least one question.' };
  if (fields.length > 40) return { fields, error: 'A form can have at most 40 questions.' };
  return { fields };
}

export function parseFields(raw: unknown): FormField[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((f) => f && typeof f.key === 'string' && typeof f.label === 'string').map((f) => ({
    key: f.key, label: f.label, type: (FIELD_TYPES as readonly string[]).includes(f.type) ? f.type : 'text',
    options: Array.isArray(f.options) ? f.options.map(String) : undefined, required: !!f.required,
  }));
}

/** Answers from a submitted form, checked like the database does (plus types). Returns the first problem. */
export function collectAnswers(fields: FormField[], get: (key: string) => string | null): { answers: Record<string, string>; error?: string } {
  const answers: Record<string, string> = {};
  for (const f of fields) {
    let v = (get(f.key) ?? '').trim();
    if (f.type === 'checkbox') v = v ? 'yes' : '';
    if (f.type === 'yes_no' && v && v !== 'yes' && v !== 'no') v = '';
    if (f.type === 'choice' && v && !(f.options ?? []).includes(v)) v = '';
    if (f.type === 'date' && v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return { answers, error: `Check the date for: ${f.label}` };
    if (v.length > 4000) return { answers, error: `The answer is too long for: ${f.label}` };
    if (f.required && !v) return { answers, error: `Please answer: ${f.label}` };
    if (v) answers[f.key] = v;
  }
  return { answers };
}

export function answerText(f: FormField, v: string | undefined): string {
  if (!v) return '—';
  if (f.type === 'yes_no') return v === 'yes' ? 'Yes' : 'No';
  if (f.type === 'checkbox') return v === 'yes' ? 'Agreed' : '—';
  return v;
}

export type RequestState = 'signed' | 'overdue' | 'due' | 'open';
export function requestState(r: { due_on: string | null; signed_at?: string | null }, today: string): RequestState {
  if (r.signed_at) return 'signed';
  if (r.due_on && r.due_on < today) return 'overdue';
  if (r.due_on && r.due_on <= addDays(today, 7)) return 'due';
  return 'open';
}
export const REQUEST_LABEL: Record<RequestState, string> = { signed: 'Signed', overdue: 'Overdue', due: 'Due soon', open: 'Not signed yet' };
export const REQUEST_TONE: Record<RequestState, 'green' | 'red' | 'amber' | 'gray'> = { signed: 'green', overdue: 'red', due: 'amber', open: 'gray' };

/** Ready-made forms a school can add and edit (written for KidHub; not legal advice). */
export const STARTER_FORMS: { kind: FormKind; title: string; intro: string; requires_signature: boolean; fields: FormField[] }[] = [
  {
    kind: 'enrollment', title: 'Enrollment information', requires_signature: true,
    intro: 'Please check and complete your child’s details for this school year.',
    fields: [
      { key: 'preferred_name', label: 'Name your child likes to be called', type: 'text', required: false },
      { key: 'home_language', label: 'Languages spoken at home', type: 'text', required: false },
      { key: 'doctor', label: 'Doctor’s name and phone', type: 'text', required: true },
      { key: 'allergies', label: 'Allergies or dietary needs (write “none” if none)', type: 'long', required: true },
      { key: 'emergency_treatment', label: 'In an emergency, I authorize the school to seek medical treatment for my child if I cannot be reached', type: 'checkbox', required: true },
      { key: 'policies', label: 'I have read the family handbook and school policies', type: 'checkbox', required: true },
    ],
  },
  {
    kind: 'permission', title: 'Field trip permission', requires_signature: true,
    intro: 'Our class will take a walking trip in the neighborhood with teachers. Please tell us if your child may come.',
    fields: [
      { key: 'may_attend', label: 'My child may go on this trip', type: 'yes_no', required: true },
      { key: 'notes', label: 'Anything the teachers should know?', type: 'long', required: false },
    ],
  },
  {
    kind: 'medication', title: 'Medication authorization', requires_signature: true,
    intro: 'Staff can only give medication with this form completed and the medication in its original container.',
    fields: [
      { key: 'medication', label: 'Medication name', type: 'text', required: true },
      { key: 'dose', label: 'Dose and how it is given', type: 'text', required: true },
      { key: 'times', label: 'Times to give it', type: 'text', required: true },
      { key: 'start', label: 'First day', type: 'date', required: true },
      { key: 'end', label: 'Last day', type: 'date', required: true },
      { key: 'reason', label: 'Reason', type: 'text', required: false },
    ],
  },
  {
    kind: 'photo_consent', title: 'Photo consent', requires_signature: true,
    intro: 'Teachers share photos of your child’s day with you in KidHub. Some photos show several children.',
    fields: [
      { key: 'consent', label: 'Teachers may take photos of my child and share them with families in KidHub', type: 'yes_no', required: true },
    ],
  },
];

// ───────────────────────── Health records (F11.4) ─────────────────────────
export const HEALTH_KINDS = ['immunization', 'physical', 'allergy_plan', 'medication', 'other'] as const;
export type HealthKind = (typeof HEALTH_KINDS)[number];
export const HEALTH_LABEL: Record<HealthKind, string> = {
  immunization: 'Immunization record', physical: 'Physical exam', allergy_plan: 'Allergy action plan', medication: 'Medication plan', other: 'Other',
};
export const isHealthKind = (v: unknown): v is HealthKind => HEALTH_KINDS.includes(v as HealthKind);
export const HEALTH_WARNING_DAYS = 30;

export type HealthState = 'ok' | 'expiring' | 'expired' | 'missing';
export const HEALTH_STATE_LABEL: Record<HealthState, string> = { ok: 'On file', expiring: 'Expires soon', expired: 'Expired', missing: 'Missing' };
export const HEALTH_STATE_TONE: Record<HealthState, 'green' | 'amber' | 'red' | 'gray'> = { ok: 'green', expiring: 'amber', expired: 'red', missing: 'red' };

/** The state of one kind of record for a child: the best (latest-expiring) record of that kind counts. */
export function healthState(records: { kind: string; expires_on: string | null }[], kind: string, today: string): { state: HealthState; expires_on: string | null } {
  const mine = records.filter((r) => r.kind === kind);
  if (!mine.length) return { state: 'missing', expires_on: null };
  if (mine.some((r) => !r.expires_on)) return { state: 'ok', expires_on: null };
  const latest = mine.map((r) => r.expires_on!).sort().at(-1)!;
  if (latest < today) return { state: 'expired', expires_on: latest };
  if (latest <= addDays(today, HEALTH_WARNING_DAYS)) return { state: 'expiring', expires_on: latest };
  return { state: 'ok', expires_on: latest };
}

/** Per school: how many enrolled children are missing, have expired or soon-expiring records, for each required kind. */
export function healthSummary(
  children: { id: string; school_id: string }[],
  records: { child_id: string; kind: string; expires_on: string | null }[],
  required: Map<string, string[]>, today: string,
) {
  const byChild = new Map<string, { kind: string; expires_on: string | null }[]>();
  for (const r of records) byChild.set(r.child_id, [...(byChild.get(r.child_id) ?? []), r]);
  const out: { school_id: string; kind: string; missing: number; expired: number; expiring: number }[] = [];
  for (const [school, kinds] of required) {
    const kids = children.filter((c) => c.school_id === school);
    for (const kind of kinds) {
      const row = { school_id: school, kind, missing: 0, expired: 0, expiring: 0 };
      for (const k of kids) {
        const st = healthState(byChild.get(k.id) ?? [], kind, today).state;
        if (st !== 'ok') row[st]++;
      }
      if (row.missing || row.expired || row.expiring) out.push(row);
    }
  }
  return out;
}

/** The SHA-256 of a signed form's content, printed on its PDF so a copy can be checked against the record. */
export async function formFingerprint(r: { id: string; form_title: string; fields: unknown; answers: unknown; signature_name: string | null; signed_at: string }) {
  const text = JSON.stringify([r.id, r.form_title, r.fields, r.answers, r.signature_name, r.signed_at]);
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
