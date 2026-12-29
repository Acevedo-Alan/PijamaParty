import { useCallback, useState, type ReactNode } from 'react';
import { ConfirmDialog } from './ConfirmDialog.tsx';

export interface Question {
  title: string;
  text?: ReactNode;
  confirm: string;
  cancel: string;
  danger?: boolean;
}

/**
 * T-E8-53: asks before an action with the panel's own dialog, in place of the browser's `confirm`, which offers to
 * stop asking and from then on answers "no" by itself. `ask` resolves to whether it was accepted; render `dialog`.
 */
export function useConfirm() {
  const [asked, setAsked] = useState<{ question: Question; answer: (accepted: boolean) => void } | null>(null);
  const ask = useCallback(
    (question: Question) =>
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
  const dialog = asked !== null && (
    <ConfirmDialog
      title={asked.question.title}
      confirm={asked.question.confirm}
      cancel={asked.question.cancel}
      danger={asked.question.danger ?? false}
      onConfirm={() => {
        asked.answer(true);
      }}
      onCancel={() => {
        asked.answer(false);
      }}
    >
      {asked.question.text}
    </ConfirmDialog>
  );
  return { ask, dialog };
}
