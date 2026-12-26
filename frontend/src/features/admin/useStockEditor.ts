import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useRef, useState } from 'react';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { newIdempotencyKey } from './adminSession.ts';
import { adjustStock, type AdjustAnswer, type StockRow } from './stockApi.ts';
import { isChanged, unitsOf, type StockDraft } from './stockView.ts';

const messages = esAdmin.stockOverview;

export const STOCK_KEY = ['admin', 'stock-overview'] as const;

/** One attempt of a size: its key goes again only with the same difference and note, after a lost connection. */
interface Attempt {
  key: string;
  quantity: number;
  note: string;
}

export interface StockSaved {
  saved: number;
  /** Sizes whose stock moved while they were being edited: they ended with other units than the typed ones. */
  moved: { row: StockRow; onHand: number }[];
  failed: number;
}

/** The answer of a refused adjustment, in the words of the variant's stock page (UC-07). */
function refusal(answer: Exclude<AdjustAnswer, { status: 'adjusted' }>): string {
  const stock = esAdmin.stock;
  switch (answer.status) {
    case 'outOfRange':
      return answer.problem === 'WOULD_GO_NEGATIVE'
        ? stock.wouldGoNegative(answer.onHand)
        : stock.wouldExceedMaximum(answer.onHand);
    case 'belowReserved':
      return stock.wouldGoBelowReserved(answer.reserved, answer.onHand);
    case 'invalid':
      return stock.problems[answer.problem];
    case 'unknownVariant':
      return stock.variantNotFound;
  }
}

/** Why a draft cannot be sent as it is, or null. */
function problemOf({ row, text }: StockDraft): string | null {
  const units = unitsOf(text);
  if (units === null) {
    return messages.unitsInvalid;
  }
  return units < row.reserved ? esAdmin.stock.wouldGoBelowReserved(row.reserved, row.onHand) : null;
}

/**
 * T-E8-41: the units typed on the Stock screen, which outlive its filters, pages and modes until they are saved or
 * discarded. A save sends the difference of each size as one adjustment (UC-07), one after the other: a refused one
 * keeps what was typed and says why, and does not stop the rest.
 */
export function useStockEditor() {
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<ReadonlyMap<string, StockDraft>>(() => new Map());
  const [errors, setErrors] = useState<ReadonlyMap<string, string>>(() => new Map());
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const attempts = useRef(new Map<string, Attempt>());
  const pending = useMemo(() => [...drafts.values()].filter(isChanged), [drafts]);

  const edit = useCallback((changes: readonly StockDraft[]) => {
    setDrafts((before) => {
      const next = new Map(before);
      for (const draft of changes) {
        // Typed back to what is saved: nothing pending. An empty field is still being typed.
        if (isChanged(draft)) {
          next.set(draft.row.variantId, draft);
        } else {
          next.delete(draft.row.variantId);
        }
      }
      return next;
    });
    setErrors((before) => {
      const next = new Map(before);
      for (const { row } of changes) {
        next.delete(row.variantId);
      }
      return next;
    });
  }, []);

  function discard() {
    setDrafts(new Map());
    setErrors(new Map());
  }

  async function send({ row, text }: StockDraft, note: string): Promise<AdjustAnswer> {
    const quantity = (unitsOf(text) ?? row.onHand) - row.onHand;
    const last = attempts.current.get(row.variantId);
    const attempt =
      last?.quantity === quantity && last.note === note ? last : { key: newIdempotencyKey(), quantity, note };
    attempts.current.set(row.variantId, attempt);
    const answer = await adjustStock(row.variantId, quantity, note, attempt.key);
    // Answered: the next one is another adjustment, with its own key.
    attempts.current.delete(row.variantId);
    return answer;
  }

  /** Null when something typed is not a number: nothing is sent, and each one says why. */
  async function save(note: string): Promise<StockSaved | null> {
    const invalid = new Map<string, string>();
    for (const draft of pending) {
      const problem = problemOf(draft);
      if (problem !== null) {
        invalid.set(draft.row.variantId, problem);
      }
    }
    setErrors(invalid);
    if (invalid.size > 0) {
      return null;
    }
    const failures = new Map<string, string>();
    const adjusted = new Map<string, number>();
    const moved: StockSaved['moved'] = [];
    setProgress({ done: 0, total: pending.length });
    for (const [index, draft] of pending.entries()) {
      const { row } = draft;
      try {
        const answer = await send(draft, note);
        if (answer.status === 'adjusted') {
          adjusted.set(row.variantId, answer.onHand);
          if (answer.onHand !== unitsOf(draft.text)) {
            moved.push({ row, onHand: answer.onHand });
          }
        } else {
          failures.set(row.variantId, refusal(answer));
        }
      } catch {
        failures.set(row.variantId, messages.connectionLost);
      }
      setProgress({ done: index + 1, total: pending.length });
    }
    queryClient.setQueriesData<StockRow[]>({ queryKey: STOCK_KEY }, (rows) =>
      rows?.map((row) => {
        const onHand = adjusted.get(row.variantId);
        return onHand === undefined ? row : { ...row, onHand, available: onHand - row.reserved };
      }),
    );
    setDrafts((before) => new Map([...before].filter(([id]) => !adjusted.has(id))));
    setErrors(failures);
    setProgress(null);
    void queryClient.invalidateQueries({ queryKey: ['admin', 'stock'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
    return { saved: adjusted.size, moved, failed: failures.size };
  }

  return { drafts, errors, pending, progress, edit, discard, save };
}

export type StockEditor = ReturnType<typeof useStockEditor>;
