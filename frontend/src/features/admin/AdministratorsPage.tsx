import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type SubmitEvent } from 'react';
import { Badge } from '../../components/ui/Badge.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card.tsx';
import { Field, FieldInput, FieldLabel } from '../../components/ui/Field.tsx';
import { ListSkeleton } from '../../components/ui/Skeleton.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import {
  fetchTeam,
  invite,
  type AdministratorState,
  type Confirmation,
  type TeamAction,
  type TeamMember,
} from './administratorsApi.ts';
import {
  ConfirmationFields,
  focusFirst,
  missingConfirmation,
  refusalOf,
  type FieldErrors,
} from './ConfirmationFields.tsx';
import { Feedback, type Notice } from './Feedback.tsx';
import { ScreenTitle } from './ScreenTitle.tsx';
import { TeamActionDialog } from './TeamActionDialog.tsx';

const messages = esAdmin.administratorsPage;
const TEAM_KEY = ['admin', 'administrators'] as const;

const TONE = { ACTIVE: 'success', INVITED: 'warning', DISABLED: 'off' } as const satisfies Record<AdministratorState, string>;

const ACTIONS: Record<AdministratorState, readonly TeamAction[]> = {
  ACTIVE: ['disable'],
  INVITED: ['resend', 'cancel'],
  DISABLED: ['inviteAgain'],
};

type Values = Confirmation & { name: string; email: string };
const EMPTY: Values = { name: '', email: '', currentPassword: '', code: '' };

/** UC-51: the name and the email of the new person, and the password and a code of who invites. */
function InviteForm({ onInvited }: { onInvited: (email: string) => void }) {
  const form = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors<keyof Values>>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);

  function change(name: keyof Values, value: string) {
    setValues({ ...values, [name]: value });
    setErrors({ ...errors, [name]: undefined });
  }

  async function send() {
    const email = values.email.trim();
    const answer = await invite(values.name.trim(), email, {
      currentPassword: values.currentPassword,
      code: values.code.trim(),
    });
    if (answer.status === 'done') {
      setValues(EMPTY);
      onInvited(email);
      return;
    }
    const refusal = refusalOf(answer);
    setErrors(refusal.fields);
    setNotice(refusal.notice === null ? null : { kind: 'error', text: refusal.notice });
    focusFirst(form.current, refusal.fields);
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const missing = {
      ...(values.name.trim() === '' ? { name: messages.missingName } : {}),
      ...(values.email.trim() === '' ? { email: messages.missingEmail } : {}),
      ...missingConfirmation(values),
    };
    setErrors(missing);
    setNotice(null);
    if (Object.keys(missing).length > 0) {
      focusFirst(form.current, missing);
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
      <Card aria-labelledby="administrators-invite">
        <CardHeader>
          <CardTitle id="administrators-invite">{messages.inviteTitle}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="m-0 text-sm text-muted-foreground">{messages.inviteIntro}</p>
          <Field error={errors.name}>
            <FieldLabel>{messages.name}</FieldLabel>
            <FieldInput
              name="name"
              autoComplete="off"
              maxLength={100}
              value={values.name}
              onChange={(event) => {
                change('name', event.target.value);
              }}
            />
          </Field>
          <Field error={errors.email}>
            <FieldLabel>{messages.email}</FieldLabel>
            <FieldInput
              type="email"
              name="email"
              inputMode="email"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={values.email}
              onChange={(event) => {
                change('email', event.target.value);
              }}
            />
          </Field>
          <ConfirmationFields values={values} errors={errors} onChange={change} />
        </CardContent>
      </Card>
      <Feedback notice={notice} />
      <div>
        {/* Focusable while it saves (aria-disabled), so a keyboard does not lose its place. */}
        <Button type="submit" variant="primary" aria-disabled={busy}>
          {busy ? messages.inviting : messages.invite}
        </Button>
      </div>
    </form>
  );
}

function MemberCard({ member, onAct }: { member: TeamMember; onAct: (action: TeamAction) => void }) {
  return (
    <li className="admin-card">
      <div className="admin-card-head">
        <span className="admin-card-title">
          {member.name}
          {member.you && <span className="font-normal text-muted-foreground"> {messages.you}</span>}
        </span>
        <Badge tone={TONE[member.state]}>{messages.states[member.state]}</Badge>
      </div>
      <p className="admin-card-meta break-all">{member.email}</p>
      {!member.you && (
        <div className="flex flex-wrap gap-2">
          {ACTIONS[member.state].map((action) => (
            <Button
              key={action}
              size="sm"
              aria-label={messages.actions[action].label(member.name)}
              onClick={() => {
                onAct(action);
              }}
            >
              {messages.actions[action].button}
            </Button>
          ))}
        </div>
      )}
    </li>
  );
}

/** UC-51 at /admin/administradores: who can enter the back office, and inviting, resending, cancelling and disabling. */
export function AdministratorsPage() {
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [acting, setActing] = useState<{ action: TeamAction; member: TeamMember } | null>(null);
  const team = useQuery({ queryKey: TEAM_KEY, queryFn: ({ signal }) => fetchTeam(signal) });

  function done(text: string) {
    setActing(null);
    setNotice({ kind: 'ok', text });
    void queryClient.invalidateQueries({ queryKey: TEAM_KEY });
  }

  const taken = team.data?.members.filter((member) => member.state !== 'DISABLED').length ?? 0;
  return (
    <>
      <title>{`${esAdmin.administrators} · ${esAdmin.title}`}</title>
      <div className="flex flex-col gap-1">
        <ScreenTitle screen="administrators">{esAdmin.administrators}</ScreenTitle>
        <p className="m-0 text-sm text-muted-foreground">{messages.intro}</p>
      </div>
      <Feedback notice={notice} />
      {team.isPending && <ListSkeleton />}
      {team.isError && team.data === undefined && (
        <div role="alert">
          <p>{esAdmin.loadError}</p>
          <button type="button" className="btn" onClick={() => void team.refetch()}>
            {esAdmin.retry}
          </button>
        </div>
      )}
      {team.data !== undefined && (
        <>
          <p className="m-0 text-sm font-semibold">{messages.places(taken, team.data.limit)}</p>
          <ul className="admin-list max-w-xl">
            {team.data.members.map((member) => (
              <MemberCard
                key={member.id}
                member={member}
                onAct={(action) => {
                  setNotice(null);
                  setActing({ action, member });
                }}
              />
            ))}
          </ul>
          {taken >= team.data.limit ? (
            <p className="m-0 max-w-xl text-sm text-muted-foreground">{messages.full(team.data.limit)}</p>
          ) : (
            <InviteForm
              onInvited={(email) => {
                done(messages.invited(email));
              }}
            />
          )}
        </>
      )}
      {acting !== null && (
        <TeamActionDialog
          action={acting.action}
          member={acting.member}
          onDone={() => {
            done(messages.actions[acting.action].done(acting.member));
          }}
          onClose={() => {
            setActing(null);
            // A refusal may be because the list changed meanwhile.
            void queryClient.invalidateQueries({ queryKey: TEAM_KEY });
          }}
        />
      )}
    </>
  );
}
