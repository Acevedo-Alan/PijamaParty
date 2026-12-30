import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react';
import { Button } from '../../components/ui/Button.tsx';
import { useReturnFocus } from '../../components/ui/useReturnFocus.ts';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { changeMember, type Confirmation, type TeamAction, type TeamMember } from './administratorsApi.ts';
import {
  ConfirmationFields,
  focusFirst,
  missingConfirmation,
  refusalOf,
  type FieldErrors,
} from './ConfirmationFields.tsx';

const messages = esAdmin.administratorsPage;

interface TeamActionDialogProps {
  action: TeamAction;
  member: TeamMember;
  onDone: () => void;
  /** Escape or "Volver"; not a press outside, which would lose what was typed. */
  onClose: () => void;
}

/**
 * UC-51: what the change does, and the password and the code it asks for. A native modal dialog, which keeps the focus
 * inside and gives it back when it closes; a refusal stays in it, by its field.
 */
export function TeamActionDialog({ action, member, onDone, onClose }: TeamActionDialogProps) {
  const text = messages.actions[action];
  const titleId = useId();
  const textId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<Confirmation>({ currentPassword: '', code: '' });
  const [errors, setErrors] = useState<FieldErrors<keyof Confirmation>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useReturnFocus();

  useEffect(() => {
    if (dialog.current?.open === false) {
      dialog.current.showModal();
      form.current?.querySelector('input')?.focus();
    }
  }, []);

  async function send() {
    const answer = await changeMember(action, member.id, { ...values, code: values.code.trim() });
    if (answer.status === 'done') {
      onDone();
      return;
    }
    const refusal = refusalOf(answer);
    setErrors(refusal.fields);
    setNotice(refusal.notice);
    focusFirst(form.current, refusal.fields);
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const missing = missingConfirmation(values);
    setErrors(missing);
    setNotice(null);
    if (Object.keys(missing).length > 0) {
      focusFirst(form.current, missing);
      return;
    }
    setBusy(true);
    send()
      .catch(() => {
        setNotice(messages.error);
      })
      .finally(() => {
        setBusy(false);
      });
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={textId}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl border border-border bg-card p-0 text-foreground shadow-overlay backdrop:bg-[rgb(74_58_58/0.4)]"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <form ref={form} className="flex flex-col gap-4 p-5" noValidate onSubmit={submit}>
        <h2 id={titleId} className="m-0 text-lg leading-snug font-bold">
          {text.title(member.name)}
        </h2>
        <p id={textId} className="m-0 text-sm text-muted-foreground">
          {text.explains}
        </p>
        <ConfirmationFields
          values={values}
          errors={errors}
          onChange={(name, value) => {
            setValues({ ...values, [name]: value });
            setErrors({ ...errors, [name]: undefined });
          }}
        />
        {notice !== null && (
          <p className="form-error m-0" role="alert">
            {notice}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={onClose}>{messages.back}</Button>
          <Button type="submit" variant="primary" aria-disabled={busy}>
            {busy ? esAdmin.saving : text.button}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
