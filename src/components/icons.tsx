// Small outline icon set, hand-drawn (no icon-library dependency — the npm registry was
// unreachable from this environment when these were added; see docs/PACKET-GENERATOR.md for the
// same constraint elsewhere). Replaces emoji used as navigation/UI icons: Hallmark's static audit
// (.claude/skills/hallmark) flagged emoji-as-icon everywhere in the nav as a default a model falls
// into, not a deliberate choice — these are deliberate, consistent, and theme with currentColor.
import type { SVGProps } from 'react';

export type IconName =
  | 'home' | 'check' | 'notepad' | 'child' | 'document' | 'chat' | 'megaphone' | 'teacher'
  | 'card' | 'shield' | 'video' | 'sparkle' | 'scroll' | 'gear' | 'family' | 'lock' | 'sprout' | 'school';

function Svg({ children, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" width="1em" height="1em" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {children}
    </svg>
  );
}

export function HomeIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M3.5 9.5 10 3.5l6.5 6M5 8.25V16h10V8.25" /></Svg>;
}
export function CheckIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M4 10.5 8 14.5 16 6" /></Svg>;
}
export function NotepadIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><rect x="4" y="3" width="12" height="14" rx="1.5" /><path d="M7 7.5h6M7 10.5h6M7 13.5h3.5" /></Svg>;
}
export function ChildIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><circle cx="10" cy="6.5" r="2.5" /><path d="M5.5 16.5c0-3 2-4.5 4.5-4.5s4.5 1.5 4.5 4.5" /></Svg>;
}
export function DocumentIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M6 3h5.5L15 6.5V17H6z" /><path d="M11.5 3v3.5H15" /><path d="M8 10.5h4M8 13h4" /></Svg>;
}
export function ChatIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M4 4.5h12v9H9l-3 3v-3H4z" /></Svg>;
}
export function MegaphoneIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M4 8v4h2l8 3.5v-11L6 8z" /><path d="M9 15v2.5" /></Svg>;
}
export function TeacherIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M10 4 3 7l7 3 7-3-7-3z" /><path d="M6 8.8v3.2c0 1.1 1.8 2 4 2s4-.9 4-2V8.8" /></Svg>;
}
export function CardIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><rect x="3" y="5" width="14" height="10" rx="1.5" /><path d="M3 8.5h14" /><path d="M6 12h3" /></Svg>;
}
export function ShieldIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M10 3 4.5 5v4.5c0 4 2.5 6.3 5.5 7.5 3-1.2 5.5-3.5 5.5-7.5V5L10 3z" /></Svg>;
}
export function VideoIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><rect x="3" y="6" width="9" height="8" rx="1.5" /><path d="M12 9.2 17 6.5v7l-5-2.7" /></Svg>;
}
export function SparkleIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M10 3.5c.4 2.6 1.4 3.6 4 4-2.6.4-3.6 1.4-4 4-.4-2.6-1.4-3.6-4-4 2.6-.4 3.6-1.4 4-4z" /></Svg>;
}
export function ScrollIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M5 4h8a2 2 0 0 1 2 2v9a1.5 1.5 0 0 1-3 0V5a1 1 0 0 0-1-1H5a1.5 1.5 0 0 0 0 3h8" /></Svg>;
}
export function GearIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><circle cx="10" cy="10" r="2.6" /><path d="M10 3.5v2M10 14.5v2M16.5 10h-2M5.5 10h-2M14.6 5.4l-1.4 1.4M6.8 13.2l-1.4 1.4M14.6 14.6l-1.4-1.4M6.8 6.8 5.4 5.4" /></Svg>;
}
export function FamilyIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><circle cx="7" cy="6.5" r="2" /><circle cx="13.5" cy="6.5" r="2" /><path d="M3.5 16c0-2.5 1.6-4 3.5-4s3.5 1.5 3.5 4M10 16c0-2.5 1.6-4 3.5-4s3.5 1.5 3.5 4" /></Svg>;
}
export function LockIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><rect x="4.5" y="9" width="11" height="8" rx="1.5" /><path d="M6.5 9V6.5a3.5 3.5 0 0 1 7 0V9" /></Svg>;
}
export function SproutIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M10 17V10" /><path d="M10 10C10 6.5 7 5 4 5c0 3.3 2.7 5 6 5zM10 10c0-3 2.5-4.5 6-4.5-.3 3-3 4.5-6 4.5z" /></Svg>;
}
export function SchoolIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M10 3 3 6.5 10 10l7-3.5L10 3z" /><path d="M5.5 8v5c0 1 2 2 4.5 2s4.5-1 4.5-2V8" /></Svg>;
}

export const ICONS: Record<IconName, (props: SVGProps<SVGSVGElement>) => React.JSX.Element> = {
  home: HomeIcon, check: CheckIcon, notepad: NotepadIcon, child: ChildIcon, document: DocumentIcon,
  chat: ChatIcon, megaphone: MegaphoneIcon, teacher: TeacherIcon, card: CardIcon, shield: ShieldIcon,
  video: VideoIcon, sparkle: SparkleIcon, scroll: ScrollIcon, gear: GearIcon, family: FamilyIcon,
  lock: LockIcon, sprout: SproutIcon, school: SchoolIcon,
};

export function NavIcon({ name, ...props }: { name: IconName } & SVGProps<SVGSVGElement>) {
  const Icon = ICONS[name];
  return <Icon {...props} />;
}

/** The KidHub mark: a simple tree, standalone (logo) use only. */
export function LogoIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><circle cx="10" cy="8" r="5" /><path d="M10 13v4" /></Svg>;
}
