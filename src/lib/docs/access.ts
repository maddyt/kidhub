// Product strategy documents are internal: never shown to other schools using KidHub.
import { isDemoAccount } from '../security/mfa.ts';

/**
 * Who may read /product: the demo owner account (so the school owner can browse it from the demo),
 * plus anyone whose email is listed in PRODUCT_DOCS_VIEWERS (comma-separated, set in Vercel).
 */
export function canViewProductDocs(user: { email: string; role: string | null }): boolean {
  const email = user.email.toLowerCase();
  const listed = (process.env.PRODUCT_DOCS_VIEWERS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (listed.includes(email)) return true;
  return user.role === 'owner' && isDemoAccount(email);
}
