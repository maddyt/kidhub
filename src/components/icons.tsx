// Small outline icon set, hand-drawn (no icon-library dependency — the npm registry was
// unreachable from this environment when these were added; see docs/PACKET-GENERATOR.md for the
// same constraint elsewhere). Replaces emoji used as navigation/UI icons: Hallmark's static audit
// (.claude/skills/hallmark) flagged emoji-as-icon everywhere in the nav as a default a model falls
// into, not a deliberate choice — these are deliberate, consistent, and theme with currentColor.
import type { SVGProps } from 'react';

export type IconName =
  | 'home' | 'check' | 'notepad' | 'child' | 'document' | 'chat' | 'megaphone' | 'teacher'
  | 'card' | 'shield' | 'video' | 'sparkle' | 'scroll' | 'gear' | 'family' | 'lock' | 'sprout' | 'school'
  | 'sleep' | 'wake' | 'meal' | 'bottle' | 'diaper' | 'potty' | 'camera' | 'bandage' | 'pill' | 'warning' | 'compass'
  | 'grid' | 'eye' | 'book' | 'report' | 'plan' | 'calendar' | 'people' | 'journal'
  | 'form' | 'heart' | 'door' | 'inbox' | 'upload' | 'printer' | 'globe';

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
export function SleepIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M13.5 4a6 6 0 1 0 3 10.8A6 6 0 0 1 13.5 4z" /></Svg>;
}
export function WakeIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><circle cx="10" cy="11" r="3.2" /><path d="M10 4v2M4 11h2M16 11h2M5.8 6.8l1.4 1.4M14.2 6.8l-1.4 1.4" /></Svg>;
}
export function MealIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M10 7c-2.8 0-4.5 2.2-4.5 5s1.8 4.5 4.5 4.5 4.5-1.8 4.5-4.5S12.8 7 10 7z" /><path d="M10 7c0-1.5.8-2.5 2-3" /></Svg>;
}
export function BottleIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><rect x="7" y="8" width="6" height="9" rx="1.5" /><path d="M8 8V6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v2" /><path d="M8.5 11.5h3" /></Svg>;
}
export function DiaperIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M4.5 6h11l-1 5.5c-.7 3-3 4.5-4.5 4.5s-3.8-1.5-4.5-4.5L4.5 6z" /><path d="M4.5 6c1.5 1 3.5 1.5 5.5 1.5S13.5 7 15.5 6" /></Svg>;
}
export function PottyIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M5.5 8h9l-.8 7a2 2 0 0 1-2 1.8H8.3a2 2 0 0 1-2-1.8l-.8-7z" /><path d="M5 8a2.5 2 0 0 1 5-0c0-1.2 1.1-2 2.5-2s2.5.9 2.5 2" /></Svg>;
}
export function CameraIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M4 7.5a1 1 0 0 1 1-1h1.3l.8-1.5h5.8l.8 1.5H15a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-7z" /><circle cx="10" cy="11" r="2.5" /></Svg>;
}
export function BandageIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><rect x="3.5" y="7.5" width="13" height="5" rx="2.5" transform="rotate(-20 10 10)" /><path d="M9 9.5l1.6 2" /></Svg>;
}
export function PillIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><rect x="4" y="8.5" width="12" height="4.5" rx="2.25" transform="rotate(-30 10 10)" /><path d="M9.3 9.9l1.4 2.2" /></Svg>;
}
export function WarningIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M10 4 3 16h14L10 4z" /><path d="M10 9v3" /><path d="M10 14.2v.1" /></Svg>;
}

export function CompassIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><circle cx="10" cy="10" r="6.5" /><path d="m12.5 7.5-1.6 3.4-3.4 1.6 1.6-3.4z" /></Svg>;
}

export function GridIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><rect x="3" y="3" width="14" height="14" rx="2" /><path d="M3 8h14M3 12.5h14M8 3v14M12.5 3v14" /></Svg>;
}
export function EyeIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M2.5 10S5 5 10 5s7.5 5 7.5 5-2.5 5-7.5 5-7.5-5-7.5-5z" /><circle cx="10" cy="10" r="2.2" /></Svg>;
}
export function BookIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M10 5.5C8.5 4.3 6.3 4 3.5 4.2v10.5c2.8-.2 5 .1 6.5 1.3 1.5-1.2 3.7-1.5 6.5-1.3V4.2C13.7 4 11.5 4.3 10 5.5z" /><path d="M10 5.5V16" /></Svg>;
}

export function ReportIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M5 2.8h7l3 3v11.4H5z" /><path d="M12 2.8v3h3" /><path d="M7.5 9.5h5M7.5 12h5M7.5 14.5h3" /></Svg>;
}
export function PlanIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><rect x="3" y="4" width="14" height="13" rx="1.5" /><path d="M3 8h14M7 2.5v3M13 2.5v3" /><path d="M6.5 11.5l1.5 1.5 3-3" /></Svg>;
}
export function CalendarIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><rect x="3" y="4" width="14" height="13" rx="1.5" /><path d="M3 8h14M7 2.5v3M13 2.5v3" /><path d="M6.5 11h1M9.5 11h1M12.5 11h1M6.5 14h1M9.5 14h1" /></Svg>;
}
export function PeopleIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><circle cx="7" cy="7" r="2.5" /><circle cx="13.5" cy="7.5" r="2" /><path d="M2.5 16c.5-2.7 2.3-4.2 4.5-4.2s4 1.5 4.5 4.2" /><path d="M11.5 12.2c.6-.3 1.3-.4 2-.4 1.9 0 3.3 1.3 3.8 3.7" /></Svg>;
}
export function JournalIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M5 2.8h10v14.4H5z" /><path d="M7.5 2.8v14.4" /><path d="M10 6.5h3M10 9h3" /></Svg>;
}

export function FormIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><rect x="4" y="3" width="12" height="14" rx="1.5" /><path d="M7 7h6M7 10h6" /><path d="M7 14c1-1.2 1.8-1.2 2.5 0s1.5 1.2 2.5 0" /></Svg>;
}
export function HeartIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M10 16.5s-6-3.6-6-8A3.3 3.3 0 0 1 10 6.4a3.3 3.3 0 0 1 6 2.1c0 4.4-6 8-6 8z" /><path d="M7.5 10h1.5l1-1.5 1 3 1-1.5h1" /></Svg>;
}
export function DoorIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M5 17V3.5h10V17" /><path d="M3 17h14" /><circle cx="12.3" cy="10.5" r=".6" fill="currentColor" /></Svg>;
}
export function InboxIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M3 11.5 5 4.5h10l2 7V16H3z" /><path d="M3 11.5h4l1 2h4l1-2h4" /></Svg>;
}
export function UploadIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M10 13V3.5M6.5 7 10 3.5 13.5 7" /><path d="M4 12.5V16h12v-3.5" /></Svg>;
}
export function PrinterIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><path d="M6 7V3h8v4" /><rect x="3" y="7" width="14" height="7" rx="1.5" /><path d="M6 12h8v5H6z" /></Svg>;
}
export function GlobeIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><circle cx="10" cy="10" r="7" /><path d="M3 10h14M10 3c2 2.2 2.8 4.6 2.8 7s-.8 4.8-2.8 7c-2-2.2-2.8-4.6-2.8-7S8 5.2 10 3z" /></Svg>;
}

export const ICONS: Record<IconName, (props: SVGProps<SVGSVGElement>) => React.JSX.Element> = {
  home: HomeIcon, check: CheckIcon, notepad: NotepadIcon, child: ChildIcon, document: DocumentIcon,
  chat: ChatIcon, megaphone: MegaphoneIcon, teacher: TeacherIcon, card: CardIcon, shield: ShieldIcon,
  video: VideoIcon, sparkle: SparkleIcon, scroll: ScrollIcon, gear: GearIcon, family: FamilyIcon,
  lock: LockIcon, sprout: SproutIcon, school: SchoolIcon, sleep: SleepIcon, wake: WakeIcon,
  meal: MealIcon, bottle: BottleIcon, diaper: DiaperIcon, potty: PottyIcon, camera: CameraIcon,
  bandage: BandageIcon, pill: PillIcon, warning: WarningIcon, compass: CompassIcon,
  grid: GridIcon, eye: EyeIcon, book: BookIcon,
  report: ReportIcon, plan: PlanIcon, calendar: CalendarIcon, people: PeopleIcon, journal: JournalIcon,
  form: FormIcon, heart: HeartIcon, door: DoorIcon, inbox: InboxIcon, upload: UploadIcon, printer: PrinterIcon, globe: GlobeIcon,
};

export function Icon({ name, ...props }: { name: IconName } & SVGProps<SVGSVGElement>) {
  const Component = ICONS[name];
  return <Component {...props} />;
}
export { Icon as NavIcon };

/** The KidHub mark: a simple tree, standalone (logo) use only. */
export function LogoIcon(props: SVGProps<SVGSVGElement>) {
  return <Svg {...props}><circle cx="10" cy="8" r="5" /><path d="M10 13v4" /></Svg>;
}
