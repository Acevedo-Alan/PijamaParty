import { Link } from 'react-router';
import { es } from '../../i18n/es.ts';
import { accountIcons } from './accountIcons.tsx';
import { Group } from './Group.tsx';
import { openForm, type ProfileForm } from './openForm.ts';
import { PROFILE_BLOCKS, profilePath } from './paths.ts';
import type { ProfileProgress, ProfileStep } from './profileSteps.ts';

const messages = es.account.summary.profile;

/** Where each missing thing is added, with its panel already open. The email is never missing. */
const FORMS: Partial<Record<ProfileStep, { path: string; form: ProfileForm }>> = {
  phone: { path: profilePath(PROFILE_BLOCKS.data), form: 'phone' },
  address: { path: profilePath(PROFILE_BLOCKS.addresses), form: 'address' },
};

/** T-E7-127: how much of the profile is there and a button for what is not. */
export function ProfileProgressCard({ progress }: { progress: ProfileProgress }) {
  const { steps, done, total } = progress;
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
            const add = FORMS[step];
            return (
              <li key={step} className="group-row" data-done={ready ? '' : undefined}>
                <span className="profile-mark" aria-hidden="true">
                  {ready && accountIcons.check}
                </span>
                <span className="profile-step-name">
                  {messages.steps[step]}
                  <span className="visually-hidden">: {ready ? messages.done : messages.missing}</span>
                </span>
                {!ready && add !== undefined && (
                  <Link
                    className="btn btn-secondary profile-add"
                    to={add.path}
                    state={openForm(add.form)}
                    aria-label={messages.add[step]}
                  >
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
