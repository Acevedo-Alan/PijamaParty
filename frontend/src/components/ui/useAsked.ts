import { useCallback, useState } from 'react';

/** A question waiting for its answer (T-E8-53): `ask` opens it and resolves to whether it was accepted. */
export function useAsked<Q>() {
  const [asked, setAsked] = useState<{ question: Q; answer: (accepted: boolean) => void } | null>(null);
  const ask = useCallback(
    (question: Q) =>
      new Promise<boolean>((resolve) => {
        setAsked({
          question,
          answer: (accepted) => {
            setAsked(null);
            resolve(accepted);
          },
        });
      }),
    [],
  );
  return { asked, ask };
}
