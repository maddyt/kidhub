import { notFound } from 'next/navigation';
import { PRINTABLES, isPrintKind, Sheet, MatrixSheet, ObservationSheet, CareSheet, ConferenceSheet } from '@/components/print/Sheets.tsx';

const BLANK_AREAS = ['Practical Life', 'Sensorial', 'Language', 'Mathematics', 'Cultural'].map((name) => ({ name, lessons: [] }));

export default async function BlankTemplate({ params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!isPrintKind(kind)) notFound();
  const t = PRINTABLES[kind];
  return (
    <Sheet title={t.title} sub={kind === 'care' ? 'Date: ____________   Room: ____________' : 'Classroom: ____________'} back="/templates" landscape={kind === 'matrix' || kind === 'care'}>
      {kind === 'matrix' && <MatrixSheet kids={[]} areas={BLANK_AREAS} />}
      {kind === 'observations' && <ObservationSheet />}
      {kind === 'care' && <CareSheet kids={[]} />}
      {kind === 'conference' && <ConferenceSheet />}
    </Sheet>
  );
}
