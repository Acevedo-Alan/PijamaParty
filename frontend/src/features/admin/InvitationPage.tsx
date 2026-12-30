import { useMutation } from '@tanstack/react-query';
import { useEffect, useId, useState, type SubmitEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { AuthCard, AuthField, fieldErrorProps, PasswordInput } from '../account/AuthCard.tsx';
import { leaveAnalyticsBehind } from '../analytics/analytics.ts';
import { NoIndex } from '../seo/NoIndex.tsx';
import { acceptInvitation, type InvitationAnswer } from './administratorsApi.ts';
import { useSession, type SignInState } from './useSession.ts';
import './admin.css';

const messages = esAdmin.invitationPage;
const MIN_LENGTH = 12;
const MAX_BYTES = 72;

/** Why the password cannot be used; the server checks it again. */
function passwordProblem(password: string): string | null {
  if (password.length < MIN_LENGTH) {
    return esAdmin.securityPage.tooShort;
  }
  return new TextEncoder().encode(password).length > MAX_BYTES ? esAdmin.securityPage.tooLong : null;
}

function fieldProblemOf(answer: InvitationAnswer | undefined): string | null {
  switch (answer) {
    case 'tooShort':
      return esAdmin.securityPage.tooShort;
    case 'tooLong':
      return esAdmin.securityPage.tooLong;
    default:
      return null;
  }
}

/**
 * UC-51 at /admin/invitacion#token: the invited person chooses its password, then signs in and enrolls its app. The
 * token is read once and leaves the address bar and the history at once; it is sent in the body of a POST. The page
 * tells no other site where it comes from. An expired, used or invented link says the same.
 */
export function InvitationPage() {
  const { hash, pathname } = useLocation();
  const navigate = useNavigate();
  const [token] = useState(() => hash.replace(/^#/, ''));
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const passwordId = useId();
  // It leaves the CSRF cookie the POST needs.
  const session = useSession();
  const attempt = useMutation({
    mutationFn: () => acceptInvitation(token, password),
    onSuccess: (answer) => {
      if (answer === 'accepted') {
        const state: SignInState = { invited: true };
        void navigate('/admin/ingresar', { replace: true, state });
      } else {
        setProblem(fieldProblemOf(answer));
      }
    },
    onError: () => {
      void session.refetch();
    },
  });

  // As every back-office page: the analytics tools stay on the store.
  useEffect(() => {
    leaveAnalyticsBehind();
  }, []);

  useEffect(() => {
    if (hash !== '') {
      void navigate(pathname, { replace: true });
    }
  }, [hash, pathname, navigate]);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = passwordProblem(password);
    setProblem(found);
    if (found === null) {
      attempt.mutate();
    } else {
      document.getElementById(passwordId)?.focus();
    }
  }

  const invalid = token === '' || attempt.data === 'invalidLink';
  const hintId = `${passwordId}-hint`;
  let failure: string | null = null;
  if (attempt.isError) {
    failure = messages.error;
  } else if (attempt.data === 'tooManyAttempts') {
    failure = esAdmin.signIn.tooManyAttempts;
  }
  let outcome: 'waiting' | 'error' | undefined;
  if (attempt.isPending) {
    outcome = 'waiting';
  } else if (invalid || failure !== null || problem !== null) {
    outcome = 'error';
  }
  return (
    <AuthCard
      title={messages.title}
      tabTitle={`${messages.title} · ${esAdmin.title}`}
      intro={invalid ? undefined : messages.intro}
      outcome={outcome}
      pose="reset"
    >
      <NoIndex />
      <meta name="referrer" content="no-referrer" />
      {invalid ? (
        <p className="account-done" role="alert">
          {messages.invalidLink}
        </p>
      ) : (
        <form className="account-form" onSubmit={submit} noValidate>
          <AuthField id={passwordId} label={messages.password} error={problem} icon="password">
            <PasswordInput
              id={passwordId}
              name="password"
              autoComplete="new-password"
              required
              value={password}
              {...fieldErrorProps(passwordId, problem, hintId)}
              onChange={(event) => {
                setPassword(event.target.value);
                setProblem(null);
              }}
            />
            <p id={hintId} className="account-hint">
              {messages.hint}
            </p>
          </AuthField>
          <button
            type="submit"
            className="btn"
            data-pending={attempt.isPending ? '' : undefined}
            disabled={attempt.isPending}
          >
            {attempt.isPending ? esAdmin.saving : messages.submit}
          </button>
          {failure !== null && (
            <p className="account-error" role="alert">
              {failure}
            </p>
          )}
        </form>
      )}
    </AuthCard>
  );
}
