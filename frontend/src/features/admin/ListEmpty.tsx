import { LazyChibi } from '../../components/chibi/LazyChibi.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';

/** A list of the back office without anything to show (T-E7-158): the store's chibi and a word, and with filters on, what to try. */
export function ListEmpty({ children, filtered = false }: { children: string; filtered?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-lg border border-dashed border-border px-6 py-8 text-center">
      <LazyChibi mood={filtered ? 'puzzled' : 'asleep'} pose={filtered ? 'search' : 'cart'} className="block size-24" />
      <p className="m-0 text-[15px] font-bold text-foreground">{children}</p>
      {filtered && <p className="m-0 text-[13px] text-muted-foreground">{esAdmin.listEmpty.filteredHint}</p>}
    </div>
  );
}
