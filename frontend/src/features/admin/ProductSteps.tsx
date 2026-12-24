import { esAdmin } from '../../i18n/esAdmin.ts';
import {
  goToStep,
  PRODUCT_STEPS,
  sectionId,
  STEP_OF_GAP,
  type ProductGap,
  type ProductStep,
} from './productReadiness.ts';

const messages = esAdmin.productSteps;

/** A link to the section where a gap is filled. */
export function GapLink({ gap, className, children }: { gap: ProductGap; className?: string; children: string }) {
  return (
    <a
      href={`#${sectionId(STEP_OF_GAP[gap])}`}
      className={className}
      onClick={(event) => {
        event.preventDefault();
        goToStep(STEP_OF_GAP[gap], gap);
      }}
    >
      {children}
    </a>
  );
}

/**
 * UC-06 (T-E1-30): the steps of a product, always on screen, each with whether it is complete, and what is missing
 * first. Each one leads to its section.
 */
export function ProductSteps({ gaps, published }: { gaps: ProductGap[]; published: boolean }) {
  const [first, ...rest] = gaps;

  function gapOf(step: ProductStep): ProductGap | undefined {
    return gaps.find((gap) => STEP_OF_GAP[gap] === step);
  }

  return (
    <nav className="product-steps" aria-label={messages.label}>
      <ol>
        {PRODUCT_STEPS.map((step, index) => {
          const gap = gapOf(step);
          const complete = step === 'publish' ? published : gap === undefined;
          return (
            <li key={step}>
              <a
                href={`#${sectionId(step)}`}
                className="product-step"
                data-complete={complete || undefined}
                onClick={(event) => {
                  event.preventDefault();
                  goToStep(step, gap);
                }}
              >
                <span className="product-step-mark" aria-hidden="true">
                  {complete ? '✓' : index + 1}
                </span>
                <span>{messages.names[step]}</span>
                <span className="visually-hidden">{complete ? messages.complete : messages.missing}</span>
              </a>
            </li>
          );
        })}
      </ol>
      {first !== undefined && (
        <GapLink gap={first} className="product-gap">
          {messages.gapLink(first, rest.length)}
        </GapLink>
      )}
    </nav>
  );
}
