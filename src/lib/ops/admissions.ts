// Admissions pipeline (PRD F18): stages and waitlist ordering, shared by pages and tests.
export const STAGES = ['inquiry', 'tour', 'application', 'offer', 'waitlist', 'enrolled', 'declined'] as const;
export type Stage = (typeof STAGES)[number];
export const isStage = (s: string): s is Stage => (STAGES as readonly string[]).includes(s);
export const STAGE_LABEL: Record<Stage, string> = {
  inquiry: 'Inquiry', tour: 'Tour', application: 'Application', offer: 'Offer', waitlist: 'Waitlist', enrolled: 'Enrolled', declined: 'Declined',
};
export const STAGE_TONE: Record<Stage, 'green' | 'amber' | 'red' | 'gray' | 'brand'> = {
  inquiry: 'brand', tour: 'brand', application: 'amber', offer: 'amber', waitlist: 'gray', enrolled: 'green', declined: 'gray',
};
/** Stages still being worked on. */
export const OPEN_STAGES: Stage[] = ['inquiry', 'tour', 'application', 'offer', 'waitlist'];

/**
 * The rank that puts an applicant between two neighbours on the waitlist (fractional ranks, so moving one never
 * renumbers the rest). `before`/`after` are the neighbours' ranks; null at either end.
 */
export function rankBetween(before: number | null, after: number | null): number {
  if (before === null && after === null) return 1000;
  if (before === null) return after! - 1000;
  if (after === null) return before + 1000;
  return (before + after) / 2;
}

/** Waitlist order: ranked first by rank, then unranked by inquiry date. */
export function waitlistOrder<T extends { waitlist_rank: number | null; created_at: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => (a.waitlist_rank ?? Infinity) - (b.waitlist_rank ?? Infinity) || a.created_at.localeCompare(b.created_at));
}
