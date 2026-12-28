import { useEffect, useEffectEvent, useState } from 'react';

/** How long the typing rests before the list follows it. */
const REST_MS = 300;

/**
 * A search that filters while it is typed (T-E8-44): the field's own text, and `commit` with it trimmed once the typing
 * rests, if it is a valid search. When the search changes from outside ("Atrás", "Limpiar") the field follows.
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
  const rest = useEffectEvent(() => {
    commit(typed.trim());
  });
  const pending = valid && typed.trim() !== committed;
  useEffect(() => {
    if (!pending) {
      return undefined;
    }
    const timer = window.setTimeout(rest, REST_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [pending, typed]);
  return { typed, setTyped, valid };
}
