import { useRef, useState, type SubmitEvent } from 'react';
import { Button } from '../../components/ui/Button.tsx';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card.tsx';
import { Field, FieldInput, FieldLabel } from '../../components/ui/Field.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { formatTime } from '../../i18n/formatDate.ts';
import { changePassword, type PasswordChangeAnswer } from './authApi.ts';
import { Feedback, type Notice } from './Feedback.tsx';
import { ScreenTitle } from './ScreenTitle.tsx';

const messages = esAdmin.securityPage;

/** The fields of the form, in the order the focus visits them. */
const FIELDS = ['current', 'replacement', 'repeated', 'code'] as const;
type FieldName = (typeof FIELDS)[number];

type Values = Record<FieldName, string>;
type Errors = Partial<Values>;

const EMPTY: Values = { current: '', replacement: '', repeated: '', code: '' };

/** The administrator's rules of UC-04; the server checks them again. */
const MIN_LENGTH = 12;
const MAX_BYTES = 72;

const INPUT: Record<FieldName, { type: string; autoComplete: string; autoCapitalize?: string }> = {
  current: { type: 'password', autoComplete: 'current-password' },
  replacement: { type: 'password', autoComplete: 'new-password' },
  repeated: { type: 'password', autoComplete: 'new-password' },
  // A text keyboard: a recovery code has letters.
  code: { type: 'text', autoComplete: 'one-time-code', autoCapitalize: 'characters' },
};

function check(values: Values): Errors {
  const errors: Errors = {};
  for (const name of FIELDS) {
    if (values[name].trim() === '') {
      errors[name] = messages.missing[name];
    }
  }
  if (errors.replacement === undefined) {
    if (values.replacement.length < MIN_LENGTH) {
      errors.replacement = messages.tooShort;
    } else if (new TextEncoder().encode(values.replacement).length > MAX_BYTES) {
      errors.replacement = messages.tooLong;
    } else if (errors.repeated === undefined && values.repeated !== values.replacement) {
      errors.repeated = messages.different;
    }
  }
  return errors;
}

/** The field a refusal is about, or the notice when it is about none. */
function refusalOf(answer: Exclude<PasswordChangeAnswer, { status: 'changed' }>): Errors | Notice {
  switch (answer.status) {
    case 'wrongPassword':
      return { current: messages.wrongPassword };
    case 'invalidCode':
      return { code: messages.invalidCode };
    case 'tooShort':
      return { replacement: messages.tooShort };
    case 'tooLong':
      return { replacement: messages.tooLong };
    case 'locked':
      return { kind: 'error', text: messages.locked(formatTime(answer.until)) };
    case 'tooManyAttempts':
      return { kind: 'error', text: messages.tooManyAttempts };
  }
}

/** UC-04 (T-E1-25): the current password, the new one twice and a second-factor code. */
function PasswordForm() {
  const form = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);

  /** Shows the errors by their fields and moves the focus to the first one. */
  function refuse(found: Errors) {
    setErrors(found);
    const first = FIELDS.find((name) => found[name] !== undefined);
    const input = first === undefined ? null : form.current?.elements.namedItem(first);
    if (input instanceof HTMLInputElement) {
      input.focus();
    }
  }

  async function send() {
    const answer = await changePassword(values.current, values.replacement, values.code.trim());
    if (answer.status === 'changed') {
      setValues(EMPTY);
      setNotice({ kind: 'ok', text: messages.changed });
      return;
    }
    const refusal = refusalOf(answer);
    if ('kind' in refusal) {
      setNotice(refusal);
    } else {
      refuse(refusal);
    }
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    setNotice(null);
    const found = check(values);
    refuse(found);
    if (Object.keys(found).length > 0) {
      return;
    }
    setBusy(true);
    send()
      .catch(() => {
        setNotice({ kind: 'error', text: messages.error });
      })
      .finally(() => {
        setBusy(false);
      });
  }

  return (
    <form ref={form} className="flex max-w-xl flex-col gap-4" noValidate onSubmit={submit}>
      <Card aria-labelledby="security-password">
        <CardHeader>
          <CardTitle id="security-password">{messages.passwordTitle}</CardTitle>
        </CardHeader>
        <CardContent>
          {FIELDS.map((name) => (
            <Field key={name} hint={messages.hints[name]} error={errors[name]}>
              <FieldLabel>{messages.labels[name]}</FieldLabel>
              <FieldInput
                {...INPUT[name]}
                name={name}
                value={values[name]}
                spellCheck={false}
                onChange={(event) => {
                  setValues({ ...values, [name]: event.target.value });
                  setErrors({ ...errors, [name]: undefined });
                }}
              />
            </Field>
          ))}
        </CardContent>
      </Card>
      <Feedback notice={notice} />
      <div>
        {/* Focusable while it saves (aria-disabled), so a keyboard does not lose its place. */}
        <Button type="submit" variant="primary" aria-disabled={busy}>
          {busy ? esAdmin.saving : messages.submit}
        </Button>
      </div>
    </form>
  );
}

/** UC-04 at /admin/seguridad: the administrator changes its password. */
export function SecurityPage() {
  return (
    <>
      <title>{`${esAdmin.security} | ${esAdmin.title}`}</title>
      <div className="flex flex-col gap-1">
        <ScreenTitle screen="security">{esAdmin.security}</ScreenTitle>
        <p className="m-0 text-sm text-muted-foreground">{messages.intro}</p>
      </div>
      <PasswordForm />
    </>
  );
}
