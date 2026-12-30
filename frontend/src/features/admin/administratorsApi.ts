import { api } from '../../api/client.ts';
import type { components } from '../../api/schema.d.ts';
import { ensureSignedIn, problemProperty } from './adminSession.ts';

type Row = components['schemas']['ListedAdministratorResponse'];

export type AdministratorState = NonNullable<Row['state']>;

/** Who can enter the back office, or could (UC-51). */
export interface TeamMember {
  id: string;
  name: string;
  email: string;
  state: AdministratorState;
  /** The one that is signed in, who cannot disable itself. */
  you: boolean;
}

export interface Team {
  members: TeamMember[];
  /** How many places there are; an invited and an active one take one each. */
  limit: number;
}

/** The password and the code every change asks for. */
export interface Confirmation {
  currentPassword: string;
  code: string;
}

/** What can be done to somebody of the list. */
export type TeamAction = 'resend' | 'cancel' | 'disable' | 'inviteAgain';

/** Why a change was refused: the problem codes of UC-51. */
export type TeamProblem =
  | 'WRONG_PASSWORD'
  | 'INVALID_CODE'
  | 'INVALID_NAME'
  | 'INVALID_EMAIL'
  | 'EMAIL_OF_A_CUSTOMER'
  | 'EMAIL_OF_AN_ADMINISTRATOR'
  | 'LIMIT_REACHED'
  /** The list changed meanwhile: it is not in the state the page shows. */
  | 'CHANGED';

export type TeamAnswer =
  | { status: 'done' }
  | { status: 'refused'; problem: TeamProblem }
  | { status: 'locked'; until: Date }
  | { status: 'tooManyAttempts' };

const PROBLEMS: Readonly<Partial<Record<string, TeamProblem>>> = {
  WRONG_PASSWORD: 'WRONG_PASSWORD',
  INVALID_CODE: 'INVALID_CODE',
  INVALID_NAME: 'INVALID_NAME',
  INVALID_EMAIL: 'INVALID_EMAIL',
  EMAIL_OF_A_CUSTOMER: 'EMAIL_OF_A_CUSTOMER',
  EMAIL_OF_AN_ADMINISTRATOR: 'EMAIL_OF_AN_ADMINISTRATOR',
  LIMIT_REACHED: 'LIMIT_REACHED',
  ALREADY_ACTIVE: 'CHANGED',
  NOT_INVITED: 'CHANGED',
  NOT_ACTIVE: 'CHANGED',
};

function toMember({ id, name, email, state, you }: Row): TeamMember {
  if (id === undefined || state === undefined) {
    throw new Error('Incomplete administrator');
  }
  return { id, name: name ?? '', email: email ?? '', state, you: you === true };
}

function toAnswer(response: Response, error: unknown): TeamAnswer {
  ensureSignedIn(response);
  if (response.ok) {
    return { status: 'done' };
  }
  if (response.status === 404) {
    return { status: 'refused', problem: 'CHANGED' };
  }
  if (response.status === 429) {
    return { status: 'tooManyAttempts' };
  }
  const until = problemProperty(error, 'lockedUntil');
  if (response.status === 423 && typeof until === 'string') {
    return { status: 'locked', until: new Date(until) };
  }
  const problem = PROBLEMS[String(problemProperty(error, 'problem'))];
  if (problem === undefined) {
    throw new Error(`Administrators change failed with status ${String(response.status)}`);
  }
  return { status: 'refused', problem };
}

/** GET /api/admin/administrators: the oldest first. */
export async function fetchTeam(signal?: AbortSignal): Promise<Team> {
  const { data, response } = await api.GET('/api/admin/administrators', { signal: signal ?? null });
  ensureSignedIn(response);
  if (data?.limit === undefined) {
    throw new Error(`Administrators list failed with status ${String(response.status)}`);
  }
  return { members: (data.administrators ?? []).map(toMember), limit: data.limit };
}

/** POST /api/admin/administrators: creates the account as invited and sends the link by email. */
export async function invite(name: string, email: string, confirmation: Confirmation): Promise<TeamAnswer> {
  const { error, response } = await api.POST('/api/admin/administrators', { body: { name, email, ...confirmation } });
  return toAnswer(response, error);
}

const ROUTES = {
  resend: '/api/admin/administrators/{id}/invitation',
  inviteAgain: '/api/admin/administrators/{id}/invitation',
  cancel: '/api/admin/administrators/{id}/invitation/cancellation',
  disable: '/api/admin/administrators/{id}/deactivation',
} as const;

export async function changeMember(action: TeamAction, id: string, confirmation: Confirmation): Promise<TeamAnswer> {
  const { error, response } = await api.POST(ROUTES[action], { params: { path: { id } }, body: confirmation });
  return toAnswer(response, error);
}

export type InvitationAnswer = 'accepted' | 'invalidLink' | 'tooShort' | 'tooLong' | 'tooManyAttempts';

/** POST /api/admin/auth/invitation (public): the token goes in the body, never in an address. */
export async function acceptInvitation(token: string, password: string): Promise<InvitationAnswer> {
  const { error, response } = await api.POST('/api/admin/auth/invitation', { body: { token, password } });
  switch (response.status) {
    case 204:
      return 'accepted';
    case 410:
      return 'invalidLink';
    case 429:
      return 'tooManyAttempts';
    case 422:
      return problemProperty(error, 'problem') === 'PASSWORD_TOO_LONG' ? 'tooLong' : 'tooShort';
    default:
      throw new Error(`Invitation failed with status ${String(response.status)}`);
  }
}
