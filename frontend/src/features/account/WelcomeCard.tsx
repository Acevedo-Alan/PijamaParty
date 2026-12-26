import type { ReactNode } from 'react';
import { Chibi } from '../../components/chibi/Chibi.tsx';
import { FloralDivider } from '../../components/FloralDivider.tsx';
import { OrnateCard } from '../../components/OrnateCard.tsx';

/** T-E7-127: the summary's welcome, the chibi under a moon and a few stars drawn in CSS; all of it decorative. */
export function WelcomeCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <OrnateCard className="account-welcome">
      <span className="account-welcome-sky" aria-hidden="true">
        <span className="account-welcome-moon" />
        <span className="account-welcome-star" />
        <span className="account-welcome-star" />
        <span className="account-welcome-star" />
      </span>
      <Chibi mood="idle" pose="register" className="account-welcome-chibi" />
      <div className="account-welcome-text">
        <h1>{title}</h1>
        <FloralDivider across />
        <p className="account-intro">{children}</p>
      </div>
    </OrnateCard>
  );
}
