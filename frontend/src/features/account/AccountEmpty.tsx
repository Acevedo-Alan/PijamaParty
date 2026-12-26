import type { ReactNode } from 'react';
import { Chibi } from '../../components/chibi/Chibi.tsx';
import type { ChibiPose } from '../../components/chibi/Chibi.tsx';

/**
 * T-E7-127: every empty place of the account (no orders, no addresses) says it the same way: the store's chibi, a warm
 * sentence and one button. The chibi is decorative.
 */
export function AccountEmpty({ pose, text, children }: { pose: ChibiPose; text: string; children: ReactNode }) {
  return (
    <div className="account-empty">
      <Chibi mood="idle" pose={pose} className="account-empty-chibi" />
      <p>{text}</p>
      {children}
    </div>
  );
}
