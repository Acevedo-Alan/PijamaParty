import { Link } from 'react-router';
import { es } from '../../i18n/es.ts';
import { accountIcons } from './accountIcons.tsx';
import { Group } from './Group.tsx';
import { OPEN_FORM } from './openForm.ts';
import { ADDRESSES_PATH, DATA_PATH } from './paths.ts';
import type { ProfileProgress, ProfileStep } from './profileSteps.ts';

const messages = es.account.summary.profile;

/** Where each missing thing is added, with its form already open. The email is never missing. */
const FORM_PATHS: Partial<Record<ProfileStep, string>> = { phone: DATA_PATH, address: ADDRESSES_PATH };

/** T-E7-127: how much of the profile is there and a button for what is not; a warm line once it is whole. */
export function ProfileProgressCard({ progress }: { progress: ProfileProgress }) {
  const { steps, done, total } = progress;
  if (done === total) {
    return (
      <p className="profile-complete">
        <span className="group-icon">{accountIcons.check}</span>
        {messages.complete}
      </p>
    );
  }
  return (
    <Group.Section title={messages.title}>
      <Group.Card>
        <div className="group-row profile-progress">
          <p id="profile-progress">{messages.count(done, total)}</p>
          <div
            className="profile-bar"
            role="progressbar"
            aria-labelledby="profile-progress"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
            aria-valuetext={messages.count(done, total)}
          >
            <span style={{ transform: `scaleX(${String(done / total)})` }} />
          </div>
        </div>
        <ul className="profile-steps">
          {steps.map(({ step, done: ready }) => {
            const path = FORM_PATHS[step];
            return (
              <li key={step} className="group-row" data-done={ready ? '' : undefined}>
                <span className="profile-mark" aria-hidden="true">
                  {ready && accountIcons.check}
                </span>
                <span className="profile-step-name">
                  {messages.steps[step]}
                  <span className="visually-hidden">: {ready ? messages.done : messages.missing}</span>
                </span>
                {!ready && path !== undefined && (
                  <Link className="btn btn-secondary profile-add" to={path} state={OPEN_FORM} aria-label={messages.add[step]}>
                    {messages.addShort}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </Group.Card>
    </Group.Section>
  );
}
