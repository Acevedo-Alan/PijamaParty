import { useEffect, useEffectEvent, useRef, useState, type MouseEvent } from 'react';

/** How long the typing rests before the list follows it. */
const REST_MS = 300;

/**
 * A search that filters while it is typed (T-E8-44): the field's own text, and `commit` with it trimmed once the typing
 * rests, if it is a valid search. When the search changes from outside ("Atrás", "Limpiar") the field follows.
 * T-E8-49: a row can be opened before the typing rests. Its link takes `next`, the search as typed, and `onOpen` stops
 * the wait, so the late search does not close what was opened.
 */
export function useTypedSearch(committed: string, commit: (search: string) => void, isValid: (typed: string) => boolean) {
  const [typed, setTyped] = useState(committed);
  const [seen, setSeen] = useState(committed);
  if (seen !== committed) {
    setSeen(committed);
    if (typed.trim() !== committed) {
      setTyped(committed);
    }
  }
  const valid = isValid(typed);
  const waiting = useRef<number | undefined>(undefined);
  const rest = useEffectEvent(() => {
    commit(typed.trim());
  });
  const pending = valid && typed.trim() !== committed;
  useEffect(() => {
    if (!pending) {
      return undefined;
    }
    waiting.current = window.setTimeout(rest, REST_MS);
    return () => {
      window.clearTimeout(waiting.current);
    };
  }, [pending, typed]);
  const onOpen = (event: MouseEvent) => {
    // In another tab, this one goes on searching.
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey) {
      window.clearTimeout(waiting.current);
    }
  };
  return { typed, setTyped, valid, next: valid ? typed.trim() : committed, onOpen };
}
