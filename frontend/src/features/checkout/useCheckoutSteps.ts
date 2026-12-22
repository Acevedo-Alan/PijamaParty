import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

export type Step = 1 | 2 | 3;

/** The router state of a step's history entry; the URL is always /checkout. */
interface StepState {
  checkoutStep: Step;
}

function stepOf(state: unknown): Step {
  const step = (state as Partial<StepState> | null)?.checkoutStep;
  return step === 2 || step === 3 ? step : 1;
}

export interface CheckoutSteps {
  step: Step;
  /** Goes on to the next step, which gets its own history entry. */
  advance: (next: Step) => void;
  /** Goes back to a step, or to stay on it: the later ones must be reached again. */
  returnTo: (previous: Step) => void;
}

/**
 * T-E3-38: each step is a history entry, so the browser's "back" goes to the previous step instead of leaving the
 * checkout. An entry only shows its step if this visit reached it: after a reload, or once step 1 changes, the page
 * shows the last step reached and the history goes back to that step's entry. Entries of one purchase are contiguous,
 * so the distance between two steps is the distance between their entries.
 */
export function useCheckoutSteps(): CheckoutSteps {
  const navigate = useNavigate();
  const location = useLocation();
  const { key } = location;
  const asked = stepOf(location.state);
  const [reached, setReached] = useState<Step>(1);
  const alignedFrom = useRef<string | null>(null);

  useEffect(() => {
    if (asked <= reached) {
      alignedFrom.current = null;
      return;
    }
    // Once per arrival: the way back is not immediate, and the effect may run again before it ends.
    if (alignedFrom.current !== key) {
      alignedFrom.current = key;
      void navigate(reached - asked);
    }
  }, [asked, reached, key, navigate]);

  const advance = useCallback(
    (next: Step) => {
      setReached(next);
      const nextState: StepState = { checkoutStep: next };
      void navigate('/checkout', { state: nextState });
    },
    [navigate],
  );

  return { step: asked < reached ? asked : reached, advance, returnTo: setReached };
}
