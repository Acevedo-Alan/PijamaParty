import { useMutation } from '@tanstack/react-query';
import { useId, useRef, useState, type SyntheticEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { es } from '../../i18n/es.ts';
import { SIGN_IN_PATH } from './AccountLink.tsx';
import { register, type RegisterAnswer } from './accountApi.ts';
import { AuthCard, AuthField, AuthSwitch, fieldErrorProps, PasswordInput, useMissingFields } from './AuthCard.tsx';
import { CheckYourEmail } from './CheckYourEmail.tsx';
import { SocialSignIn } from './SocialSignIn.tsx';

const messages = es.account.register;

interface RegisterForm {
  name: string;
  email: string;
  password: string;
}

/**
 * Kept with the page in the browser's history, so a reload still says where the email went (T-E7-111). Never the
 * password.
 */
interface RegisteredState {
  registeredEmail?: string;
}

const EMPTY_FORM: RegisterForm = { name: '', email: '', password: '' };

/** The fields of the form, in the order the focus visits them. */
const REGISTER_FIELDS = ['name', 'email', 'password'] as const;

function problemOf(answer: RegisterAnswer | undefined, failed: boolean): string | null {
  if (failed) {
    return messages.error;
  }
  switch (answer?.status) {
    case 'invalidEmail':
      return messages.invalidEmail;
    case 'invalidName':
      return messages.invalidName;
    case 'passwordTooShort':
      return messages.passwordTooShort;
    case 'passwordTooLong':
      return messages.passwordTooLong;
    case 'tooManyAttempts':
      return es.account.tooManyAttempts;
    default:
      return null;
  }
}

/**
 * UC-19 (T-E4-02): registration with name, email and password. The account is created unverified and the page tells
 * where the verification link went and offers to send it again (T-E7-111); it does not sign in.
 */
export function RegisterPage() {
  const navigate = useNavigate();
  const registeredEmail = (useLocation().state as RegisteredState | null)?.registeredEmail;
  const [form, setForm] = useState(EMPTY_FORM);
  // Only in memory, for one "Reenviar email"; not a variable of the request, which its cache would keep.
  const password = useRef('');
  const attempt = useMutation({
    mutationFn: ({ email, name }: Omit<RegisterForm, 'password'>) => register(email, password.current, name),
    onSuccess: (answer) => {
      if (answer.status === 'registered') {
        setForm(EMPTY_FORM);
        void navigate('.', { replace: true, state: { registeredEmail: form.email.trim() } satisfies RegisteredState });
      } else {
        password.current = '';
      }
    },
  });
  const id = useId();
  const fields = useMissingFields<keyof RegisterForm>(id);

  function send(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = { name: form.name.trim(), email: form.email.trim(), password: form.password };
    if (fields.check(REGISTER_FIELDS.filter((field) => values[field] === ''))) {
      password.current = form.password;
      attempt.mutate({ email: form.email, name: form.name });
    }
  }

  function change(field: keyof RegisterForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    fields.clear(field);
  }

  const nameId = `${id}-name`;
  const emailId = `${id}-email`;
  const passwordId = `${id}-password`;
  const hintId = `${id}-password-hint`;
  const nameError = fields.isMissing('name') ? es.account.missing.name : null;
  const emailError = fields.isMissing('email') ? es.account.missing.email : null;
  const passwordError = fields.isMissing('password') ? es.account.missing.password : null;
  const emailTaken = attempt.data?.status === 'emailTaken';
  const problem = problemOf(attempt.data, attempt.isError);
  const outcome = attempt.isPending
    ? 'waiting'
    : emailTaken || problem !== null
      ? 'error'
      : undefined;
  if (registeredEmail !== undefined) {
    return (
      <AuthCard title={messages.doneTitle} outcome="success" pose="register">
        <CheckYourEmail email={registeredEmail} passwordRef={password} resendable={attempt.data?.status === 'registered'} />
      </AuthCard>
    );
  }
  return (
    <AuthCard title={messages.title} intro={messages.intro} outcome={outcome} pose="register">
      <SocialSignIn />
      <form className="account-form" onSubmit={send} noValidate>
        <AuthField id={nameId} label={messages.name} error={nameError} icon="name">
          <input
            id={nameId}
            name="name"
            autoComplete="name"
            maxLength={100}
            required
            value={form.name}
            {...fieldErrorProps(nameId, nameError)}
            onChange={(event) => {
              change('name', event.target.value);
            }}
          />
        </AuthField>
        <AuthField id={emailId} label={es.account.email} error={emailError} icon="email">
          <input
            id={emailId}
            name="email"
            type="email"
            placeholder={es.account.emailExample}
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={254}
            required
            value={form.email}
            {...fieldErrorProps(emailId, emailError)}
            onChange={(event) => {
              change('email', event.target.value);
            }}
          />
        </AuthField>
        <AuthField id={passwordId} label={es.account.password} error={passwordError} icon="password">
          <PasswordInput
            id={passwordId}
            name="password"
            autoComplete="new-password"
            required
            value={form.password}
            {...fieldErrorProps(passwordId, passwordError, hintId)}
            onChange={(event) => {
              change('password', event.target.value);
            }}
          />
          <p id={hintId} className="account-hint">
            {messages.passwordHint}
          </p>
        </AuthField>
        <button
          type="submit"
          className="btn"
          data-pending={attempt.isPending ? '' : undefined}
          disabled={attempt.isPending}
        >
          {attempt.isPending ? messages.sending : messages.send}
        </button>
        <p className="account-error" role="alert">
          {emailTaken ? (
            <>
              {messages.emailTaken} <Link to={SIGN_IN_PATH}>{messages.emailTakenAction}</Link>
            </>
          ) : (
            problem
          )}
        </p>
      </form>
      <AuthSwitch question={messages.haveAccount} to={SIGN_IN_PATH}>
        {es.account.signIn.send}
      </AuthSwitch>
    </AuthCard>
  );
}
