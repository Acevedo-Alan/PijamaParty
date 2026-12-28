import { CalendarDays } from 'lucide-react';
import { useId, useState } from 'react';
import { cn } from '../../components/ui/cn.ts';
import { Field, FieldInput, FieldLabel } from '../../components/ui/Field.tsx';
import { FilterChip } from '../../components/ui/FilterChip.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { DATE_SHORTCUTS, shortcutStart } from './storeDates.ts';

interface DateFilterProps {
  /** What the dates are of, for screen readers, e.g. "Fecha de registro". */
  label: string;
  fromLabel: string;
  toLabel: string;
  from: string | null;
  to: string | null;
  /** What is wrong with the period, under "Desde". */
  problem: string | undefined;
  onChange: (from: string | null, to: string | null) => void;
  className?: string;
}

/** When something happened (T-E8-44): three shortcuts, and "Fechas" for any other period. */
export function DateFilter({ label, fromLabel, toLabel, from, to, problem, onChange, className }: DateFilterProps) {
  const id = useId();
  const shortcut = to === null ? (DATE_SHORTCUTS.find((candidate) => shortcutStart(candidate) === from) ?? null) : null;
  const custom = shortcut === null && (from !== null || to !== null);
  const [opened, setOpened] = useState(custom);
  return (
    <div role="group" aria-label={label} className={cn('flex flex-col gap-2', className)}>
      <div className="flex flex-wrap items-center gap-2">
        {DATE_SHORTCUTS.map((candidate) => (
          <FilterChip
            key={candidate}
            pressed={shortcut === candidate}
            onClick={() => {
              onChange(shortcut === candidate ? null : shortcutStart(candidate), null);
            }}
          >
            {esAdmin.dateShortcuts[candidate]}
          </FilterChip>
        ))}
        <FilterChip
          pressed={custom}
          aria-expanded={opened}
          aria-controls={id}
          onClick={() => {
            setOpened(!opened);
          }}
        >
          <CalendarDays aria-hidden="true" className="size-4" />
          {esAdmin.dateShortcuts.CUSTOM}
        </FilterChip>
      </div>
      <div id={id} hidden={!opened} className={opened ? 'grid grid-cols-2 gap-2' : undefined}>
        <Field error={problem}>
          <FieldLabel>{fromLabel}</FieldLabel>
          <FieldInput
            name="desde"
            type="date"
            autoComplete="off"
            value={from ?? ''}
            onChange={(event) => {
              onChange(event.target.value, to);
            }}
          />
        </Field>
        <Field>
          <FieldLabel>{toLabel}</FieldLabel>
          <FieldInput
            name="hasta"
            type="date"
            autoComplete="off"
            value={to ?? ''}
            onChange={(event) => {
              onChange(from, event.target.value);
            }}
          />
        </Field>
      </div>
    </div>
  );
}
