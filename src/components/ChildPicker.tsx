'use client';
import { useRef } from 'react';

/** Checkboxes for choosing several children at once, with "All" and "None" shortcuts. */
export function ChildPicker({ kids, name = 'child_id', preselect = [] }: {
  kids: { id: string; label: string }[]; name?: string; preselect?: string[];
}) {
  const box = useRef<HTMLFieldSetElement>(null);
  const setAll = (on: boolean) => box.current?.querySelectorAll<HTMLInputElement>('input[type=checkbox]').forEach((c) => { c.checked = on; });
  return (
    <fieldset ref={box}>
      <legend className="label flex w-full items-center gap-3">
        Children
        <button type="button" className="text-xs normal-case text-brand-dark hover:underline" onClick={() => setAll(true)}>All</button>
        <button type="button" className="text-xs normal-case text-brand-dark hover:underline" onClick={() => setAll(false)}>None</button>
      </legend>
      {kids.length === 0 ? <p className="muted text-sm">No children in this classroom.</p> : (
        <div className="flex flex-wrap gap-1.5">{kids.map((k) => (
          <label key={k.id} className="cursor-pointer rounded-full border border-rule px-2.5 py-1 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-light">
            <input type="checkbox" name={name} value={k.id} defaultChecked={preselect.includes(k.id)} className="mr-1" />{k.label}
          </label>
        ))}</div>
      )}
    </fieldset>
  );
}
