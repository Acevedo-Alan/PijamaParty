import { AnimatePresence, m } from 'motion/react';
import { useEffect, useState } from 'react';
import { LazyChibi } from '../../components/chibi/LazyChibi.tsx';
import { useActionMotion } from '../../components/motion/useActionMotion.ts';
import { OrnateCard } from '../../components/OrnateCard.tsx';
import { es } from '../../i18n/es.ts';
import { duration, ease } from '../../styles/motion.ts';
import { useSignOutFlow, type SignOutStep } from './signOutFlow.tsx';
import { useWelcome } from './welcome.tsx';
import './sessionCard.css';

type Face = 'welcome' | 'leaving' | 'goodbye' | 'failed';

const CHIBI = {
  welcome: { mood: 'success', pose: 'welcome' },
  leaving: { mood: 'asleep', pose: 'goodbye' },
  goodbye: { mood: 'success', pose: 'goodbye' },
  failed: { mood: 'error', pose: 'goodbye' },
} as const;

/** What the card shows at each step of "Salir"; the steps between only wait for the shortest time on screen. */
const FACE_BY_STEP: Record<SignOutStep, Face | null> = {
  idle: null,
  pending: 'leaving',
  ended: 'leaving',
  refused: 'leaving',
  goodbye: 'goodbye',
  failed: 'failed',
};

function Close({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" className="session-card-close" aria-label={es.account.closeNotice} onClick={onClose}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  );
}

/** The night of "Salir": a crescent moon beside the chibi. */
function Moon() {
  return (
    <svg className="session-card-moon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4 7 7 0 0 0 20 14.5z" />
    </svg>
  );
}

/**
 * T-E7-152: the store's one card about the session, in two variants. "in": the welcome, at the top under the header,
 * which goes by itself or by its "×". "out": "Salir", in the middle over a soft veil, from "Saliendo…" to "¡Hasta
 * pronto!", or to what went wrong, with a way to try again. It is fixed, so nothing of the page moves; it neither
 * takes the focus nor stops the page.
 */
export function SessionCard() {
  const { step, retry, dismiss } = useSignOutFlow();
  const welcome = useWelcome();
  const leaving = FACE_BY_STEP[step];
  const face = leaving ?? (welcome.name === null ? null : 'welcome');
  const variant = leaving === null ? 'in' : 'out';

  // The status region joins the page one step before the text, so screen readers announce what then enters it; until
  // it is first needed the page keeps a single status region of its own.
  const [region, setRegion] = useState(false);
  const needed = face !== null;
  useEffect(() => {
    if (!needed) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setRegion(true);
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [needed]);

  const card = useActionMotion({
    hidden: { y: -12, scale: 0.96, opacity: 0 },
    shown: { y: 0, scale: 1, opacity: 1 },
    transition: { duration: duration.base, ease: ease.out },
  });
  const veil = useActionMotion({
    hidden: { opacity: 0 },
    shown: { opacity: 1 },
    transition: { duration: duration.base, ease: ease.standard },
  });

  if (!needed && !region) {
    return null;
  }
  const text = {
    welcome: es.account.welcomeNotice(welcome.name ?? ''),
    leaving: es.account.signingOut,
    goodbye: es.account.goodbye,
    failed: es.account.signOutFailed,
  };
  return (
    <>
      <AnimatePresence>
        {(face === 'leaving' || face === 'goodbye') && <m.div key="veil" className="session-veil" {...veil} />}
      </AnimatePresence>
      <div role="status" aria-live="polite">
        <AnimatePresence>
          {region && face !== null && (
            <div key={variant} className="session-card-place" data-variant={variant}>
              <m.div className="session-card-box" {...card}>
                <OrnateCard className="session-card">
                  <div className="session-card-scene" aria-hidden="true">
                    {variant === 'out' && <Moon />}
                    <LazyChibi {...CHIBI[face]} className="session-card-chibi" />
                  </div>
                  <p>{text[face]}</p>
                  {face === 'failed' && (
                    <button type="button" className="btn session-card-retry" onClick={retry}>
                      {es.account.signOutRetry}
                    </button>
                  )}
                  {face === 'welcome' && <Close onClose={welcome.hide} />}
                  {face === 'failed' && <Close onClose={dismiss} />}
                </OrnateCard>
              </m.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
