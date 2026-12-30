import { Field, FieldInput, FieldLabel } from '../../components/ui/Field.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { formatTime } from '../../i18n/formatDate.ts';
import type { Confirmation, TeamAnswer } from './administratorsApi.ts';

const messages = esAdmin.administratorsPage;

export type FieldErrors<Name extends string> = Partial<Record<Name, string>>;

/** What a refusal says: by its field, or on its own when it is about none. */
export interface Refusal {
  fields: FieldErrors<'name' | 'email' | keyof Confirmation>;
  notice: string | null;
}

export function refusalOf(answer: Exclude<TeamAnswer, { status: 'done' }>): Refusal {
  if (answer.status === 'locked') {
    return { fields: {}, notice: esAdmin.securityPage.locked(formatTime(answer.until)) };
  }
  if (answer.status === 'tooManyAttempts') {
    return { fields: {}, notice: esAdmin.securityPage.tooManyAttempts };
  }
  const text = messages.problems[answer.problem];
  switch (answer.problem) {
    case 'WRONG_PASSWORD':
      return { fields: { currentPassword: text }, notice: null };
    case 'INVALID_CODE':
      return { fields: { code: text }, notice: null };
    case 'INVALID_NAME':
      return { fields: { name: text }, notice: null };
    case 'INVALID_EMAIL':
    case 'EMAIL_OF_A_CUSTOMER':
    case 'EMAIL_OF_AN_ADMINISTRATOR':
      return { fields: { email: text }, notice: null };
    default:
      return { fields: {}, notice: text };
  }
}

/** The errors of what is empty. */
export function missingConfirmation({ currentPassword, code }: Confirmation): FieldErrors<keyof Confirmation> {
  return {
    ...(currentPassword === '' ? { currentPassword: esAdmin.securityPage.missing.current } : {}),
    ...(code.trim() === '' ? { code: esAdmin.securityPage.missing.code } : {}),
  };
}

/** Moves the focus to the first field of {@code form} with an error. */
export function focusFirst(form: HTMLFormElement | null, errors: FieldErrors<string>): void {
  const first = [...(form?.elements ?? [])].find(
    (element): element is HTMLInputElement => element instanceof HTMLInputElement && errors[element.name] !== undefined,
  );
  first?.focus();
}

interface ConfirmationFieldsProps {
  values: Confirmation;
  errors: FieldErrors<keyof Confirmation>;
  onChange: (name: keyof Confirmation, value: string) => void;
}

/** UC-51: who changes the administrators proves again who it is, with its password and a code of its app. */
export function ConfirmationFields({ values, errors, onChange }: ConfirmationFieldsProps) {
  return (
    <>
      <Field error={errors.currentPassword}>
        <FieldLabel>{messages.yourPassword}</FieldLabel>
        <FieldInput
          type="password"
          name="currentPassword"
          autoComplete="current-password"
          value={values.currentPassword}
          onChange={(event) => {
            onChange('currentPassword', event.target.value);
          }}
        />
      </Field>
      <Field hint={esAdmin.securityPage.hints.code} error={errors.code}>
        <FieldLabel>{messages.yourCode}</FieldLabel>
        {/* A text keyboard: a recovery code has letters. */}
        <FieldInput
          type="text"
          name="code"
          autoComplete="one-time-code"
          autoCapitalize="characters"
          spellCheck={false}
          value={values.code}
          onChange={(event) => {
            onChange('code', event.target.value);
          }}
        />
      </Field>
    </>
  );
}
