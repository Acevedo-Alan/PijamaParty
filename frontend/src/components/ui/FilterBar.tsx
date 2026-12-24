import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { Button } from './Button.tsx';
import { cn } from './cn.ts';

/**
 * The filters above a back-office list (D-E8-12, T-E8-18): a search landmark whose fields wrap in a row, one per line at
 * 360 px. Compose it with Field parts and a Button; FilterBarActions keeps the buttons on the fields' baseline.
 *
 * <FilterBar aria-label="Buscar pedidos" onSubmit={...}>
 *   <Field><FieldLabel>Buscar</FieldLabel><FieldInput type="search" /></Field>
 *   <FilterBarActions><Button type="submit">Buscar</Button></FilterBarActions>
 * </FilterBar>
 *
 * The filters besides the search go inside FilterBarMore, which folds them on a phone (T-E8-35).
 */
export function FilterBar({ className, ...props }: ComponentProps<'form'>) {
  return (
    <form
      role="search"
      noValidate
      className={cn(
        'flex flex-row flex-wrap gap-3 rounded-xl max-[639px]:[&>*]:basis-full border border-border bg-card p-4 shadow-card',
        'min-[640px]:items-start',
        className,
      )}
      {...props}
    />
  );
}

/** The buttons of a filter bar, below a label's height so they line up with the controls. */
export function FilterBarActions({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex gap-2 max-[639px]:basis-auto! min-[640px]:pt-[26px]', className)} {...props} />;
}

interface FilterBarMoreProps {
  /** The button's text, with how many of these filters are on ("Filtros (2)"). */
  label: string;
  children: ReactNode;
}

/**
 * The filters besides the search (T-E8-35): below 640 px a button opens and closes them, so the list starts on the first
 * screen; from 640 px they are always in the row and there is no button.
 */
export function FilterBarMore({ label, children }: FilterBarMoreProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        className="max-[639px]:basis-0! max-[639px]:grow min-[640px]:hidden"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {label}
      </Button>
      <div id={id} className={cn('min-[640px]:contents', open ? 'flex flex-col gap-3' : 'max-[639px]:hidden')}>
        {children}
      </div>
    </>
  );
}
