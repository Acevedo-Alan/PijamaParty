import type { ReactNode } from 'react';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { useAsked } from './useAsked.ts';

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
  const { asked, ask } = useAsked<Question>();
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
