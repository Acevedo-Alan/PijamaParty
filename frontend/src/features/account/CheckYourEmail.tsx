import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router';
import { es } from '../../i18n/es.ts';
import { ACCOUNT_PATH, SIGN_IN_PATH } from './AccountLink.tsx';
import { signIn, type SignInAnswer } from './accountApi.ts';
import { useCountdown, waitText } from './countdown.ts';
import { useSignedIn } from './useSignedIn.ts';

const messages = es.account.register;
/** T-E7-111: the wait on screen before the email can be sent again. The server keeps its own limit (RNF-22). */
export const RESEND_WAIT_SECONDS = 60;

interface CheckYourEmailProps {
  /** As the visitor typed it. */
  email: string;
  /**
   * The password just registered with, only in this page's memory; empty after a reload. Any answer uses it up except
   * "too many attempts", which never read it. Asking
   * again is signing in with it: an unverified account answers so and gets a new email (UC-19).
   */
  passwordRef: RefObject<string>;
  /** Whether there is a password to ask again with: only right after registering, not after a reload. */
  resendable: boolean;
}

function resendMessage(answer: SignInAnswer | undefined, failed: boolean, email: string): string {
  if (failed) {
    return messages.resendError;
  }
  switch (answer?.status) {
    case 'emailNotVerified':
      return messages.resent(email);
    case 'tooManyAttempts':
      return es.account.tooManyAttempts;
    case 'invalidCredentials':
    case 'locked':
      return messages.resendRefused;
    default:
      return '';
  }
}

/** UC-19 (T-E7-111): the account was created; where the verification link went and what can be done meanwhile. */
export function CheckYourEmail({ email, passwordRef, resendable }: CheckYourEmailProps) {
  const done = useRef<HTMLDivElement>(null);
  const signedIn = useSignedIn();
  const [used, setUsed] = useState(false);
  const [left, startWait] = useCountdown(RESEND_WAIT_SECONDS, RESEND_WAIT_SECONDS);
  const resend = useMutation({
    mutationFn: () => signIn(email, passwordRef.current),
    onSuccess: (answer) => {
      if (answer.status === 'tooManyAttempts') {
        startWait();
        return;
      }
      passwordRef.current = '';
      setUsed(true);
      if (answer.status === 'signedIn') {
        // Verified meanwhile, in another tab: the password opened its session.
        signedIn(answer.customer, ACCOUNT_PATH);
      }
    },
    onError: startWait,
  });

  useEffect(() => {
    done.current?.focus();
  }, []);

  return (
    <div className="auth-done">
      <div ref={done} tabIndex={-1} role="status">
        <p>{messages.done}</p>
        <p className="auth-done-email">{email}</p>
        <p className="account-hint">{messages.doneHint}</p>
      </div>
      <Link to="/" className="btn">
        {messages.backToStore}
      </Link>
      <div className="auth-resend">
        <p className="auth-resend-status" aria-live="polite">
          {resendMessage(resend.data, resend.isError, email)}
        </p>
        <p>
          {messages.notReceived}{' '}
          {resendable && !used ? (
            <button
              type="button"
              className="link-btn"
              disabled={left > 0 || resend.isPending}
              onClick={() => {
                resend.mutate();
              }}
            >
              {resend.isPending ? messages.resending : left > 0 ? messages.resendIn(waitText(left)) : messages.resend}
            </button>
          ) : (
            <Link to={SIGN_IN_PATH}>{messages.resendBySigningIn}</Link>
          )}
        </p>
      </div>
    </div>
  );
}
