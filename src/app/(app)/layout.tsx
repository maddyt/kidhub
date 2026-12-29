import Link from 'next/link';
import { requireUser } from '@/lib/context.ts';
import { AppNav, type NavItem } from '@/components/AppNav.tsx';
import { signOut } from '../actions.ts';
import { SchoolSwitcher } from '@/components/SchoolSwitcher.tsx';
import { Avatar } from '@/components/ui.tsx';
import { LogoIcon } from '@/components/icons.tsx';
import { canViewProductDocs } from '@/lib/docs/access.ts';
import { resolveSettings } from '@/lib/domain/montessori.ts';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireUser();

  const montessori = !!ctx.school && resolveSettings(ctx.school.program_type, ctx.school.montessori).enabled;
  const staff: NavItem[] = !ctx.isStaff ? [] : [
    { href: '/dashboard', label: 'Today', icon: 'home' },
    { href: '/attendance', label: 'Attendance', icon: 'check' },
    ...(montessori ? [
      { href: '/lessons', label: 'Lessons', icon: 'grid' },
      { href: '/observations', label: 'Observations', icon: 'eye' },
      { href: '/plans', label: 'Weekly plans', icon: 'plan' },
      { href: '/reports', label: 'Progress reports', icon: 'report' },
      { href: '/curriculum', label: 'Curriculum', icon: 'book' },
    ] as NavItem[] : []),
    { href: '/log', label: 'Care log', icon: 'notepad' },
    { href: '/children', label: 'Children', icon: 'child' },
    { href: '/forms', label: 'Forms & health', icon: 'form' },
    { href: '/printables', label: 'Printables', icon: 'printer' },
    { href: '/packets', label: 'Packet Generator', icon: 'document' },
    { href: '/messages', label: 'Messages', icon: 'chat' },
    { href: '/announcements', label: 'Announcements', icon: 'megaphone' },
    { href: '/calendar', label: 'Calendar', icon: 'calendar' },
    { href: '/conferences', label: 'Conferences', icon: 'people' },
    { href: '/staff', label: 'Staff', icon: 'teacher' },
    ...(ctx.isAdmin ? [
      { href: '/admissions', label: 'Admissions', icon: 'inbox' },
      { href: '/billing', label: 'Billing', icon: 'card' },
      { href: '/approvals', label: 'Approvals', icon: 'shield' },
      { href: '/video', label: 'Cameras', icon: 'video' },
      { href: '/assistant', label: 'AI assistant', icon: 'sparkle' },
      { href: '/import', label: 'Import', icon: 'upload' },
      { href: '/audit', label: 'Audit log', icon: 'scroll' },
      { href: '/settings', label: 'Settings', icon: 'gear' },
    ] as NavItem[] : []),
    ...(canViewProductDocs(ctx) ? [{ href: '/product', label: 'Product & roadmap', icon: 'compass' }] as NavItem[] : []),
    ...(ctx.isFamily ? [{ href: '/family', label: 'My family', icon: 'family' }] as NavItem[] : []),
    { href: '/account', label: 'Account & security', icon: 'lock' },
  ];
  const fullFamily = ctx.guardianOf.some((g) => g.access === 'full');
  const family: NavItem[] = [
    { href: '/family', label: 'Home', icon: 'home' },
    ...(fullFamily ? [
      { href: '/family/messages', label: 'Messages', icon: 'chat' },
      { href: '/family/billing', label: 'Billing', icon: 'card' },
      { href: '/family/milestones', label: 'Portfolio & reports', icon: 'sprout' },
      { href: '/family/journal', label: 'Home journal', icon: 'journal' },
      { href: '/family/calendar', label: 'Calendar', icon: 'calendar' },
      { href: '/family/conferences', label: 'Conferences', icon: 'people' },
      { href: '/family/forms', label: 'Forms', icon: 'form' },
      { href: '/family/health', label: 'Health records', icon: 'heart' },
      { href: '/family/packets', label: 'Packet Generator', icon: 'document' },
    ] as NavItem[] : []),
    { href: '/family/video', label: 'Live video', icon: 'video' },
    ...(fullFamily ? [{ href: '/family/people', label: 'Pickups & family', icon: 'family' }] as NavItem[] : []),
    ...(ctx.isStaff ? [{ href: '/dashboard', label: 'Staff view', icon: 'school' }] as NavItem[] : []),
    { href: '/account', label: 'Account & security', icon: 'lock' },
  ];

  return (
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col md:flex-row">
      <aside className="no-print border-b border-rule bg-white p-3 md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:border-b-0 md:border-r">
        <div className="mb-3 flex items-center justify-between gap-2 md:block">
          <Link href={ctx.isStaff ? '/dashboard' : '/family'} className="flex items-center gap-2 text-lg font-semibold text-brand-dark">
            <LogoIcon aria-hidden /> KidHub
          </Link>
          {ctx.schools.length > 1 && ctx.school && (
            <SchoolSwitcher schools={ctx.schools.map((s) => ({ id: s.id, name: s.name }))} current={ctx.school.id} />
          )}
          {ctx.schools.length === 1 && ctx.school && <div className="muted md:mt-2">{ctx.school.name}</div>}
        </div>
        <AppNav staff={staff} family={family} />
        <div className="mt-3 hidden items-center gap-2 border-t border-rule pt-3 md:flex">
          <Avatar name={ctx.fullName} size={28} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{ctx.fullName}</div>
            <div className="truncate text-xs text-muted">{ctx.role ?? 'family'}</div>
          </div>
          <form action={signOut}><button className="text-xs text-muted hover:underline">Sign out</button></form>
        </div>
        <form action={signOut} className="mt-2 md:hidden"><button className="text-xs text-muted hover:underline">Sign out ({ctx.fullName})</button></form>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">{children}</main>
    </div>
  );
}
