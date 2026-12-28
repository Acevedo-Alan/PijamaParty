import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import { useLocation } from 'react-router';
import { es } from '../../i18n/es.ts';
import { changePhone, type Customer } from './accountApi.ts';
import { AccountSheet } from './AccountSheet.tsx';
import { Group } from './Group.tsx';
import { asksToOpenForm } from './openForm.ts';
import { PROFILE_BLOCKS } from './paths.ts';
import { CUSTOMER_KEY } from './useCustomer.ts';

const messages = es.account.myAccount;

const SAVE_PHONE = ['account', 'phone'] as const;

interface PersonalDataCardProps {
  customer: Customer;
  /** The session is gone: the page sends the visitor to sign in. */
  onSignedOut: () => void;
}

/** Where the focus goes when the phone's panel closes: the status after a save, the row's button otherwise. */
type Closed = 'saved' | 'cancelled' | null;

/**
 * "Datos personales" of "Perfil" (T-E7-62, T-E7-63): the name and the email read only; "Agregar teléfono" or
 * "Editar teléfono" is an action row (UC-40, T-E4-18) that opens the phone's field in a panel (T-E7-142). Saving updates the signed-in customer, so the summary and the checkout show the new phone at once.
 */
export function PersonalDataCard({ customer, onSignedOut }: PersonalDataCardProps) {
  const titleId = useId();
  // T-E7-127: "Agregar" of the summary's "Completá tu perfil" comes with the panel open.
  const location = useLocation();
  const [editing, setEditing] = useState(() => asksToOpenForm(location.state, 'phone'));
  const [closed, setClosed] = useState<Closed>(null);
  const savedRef = useRef<HTMLParagraphElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);

  // While it saves, the panel stays: the answer is told in it.
  const saving = useIsMutating({ mutationKey: SAVE_PHONE }) > 0;

  function close(how: Exclude<Closed, null>) {
    setEditing(false);
    setClosed(how);
  }

  return (
      <Group.Section title={messages.personalTitle} id={PROFILE_BLOCKS.data}>
        <Group.Card>
          <Group.Field label={es.account.summary.name}>{customer.name}</Group.Field>
          <Group.Field label={es.account.email}>{customer.email}</Group.Field>
          <Group.Field label={es.account.summary.phone}>
            {customer.phone ?? <Group.Missing>{es.account.summary.noPhone}</Group.Missing>}
          </Group.Field>
          <Group.ActionButton
            ref={editRef}
            icon="phone"
            aria-haspopup="dialog"
            onClick={() => {
              setClosed(null);
              setEditing(true);
            }}
          >
            {customer.phone === null ? messages.addPhoneLabel : messages.editPhoneLabel}
          </Group.ActionButton>
        </Group.Card>
        <AccountSheet
          open={editing}
          labelledBy={titleId}
          onDismiss={() => {
            if (!saving) {
              close('cancelled');
            }
          }}
          // The focus lands where the customer can go on: never on <body> (WCAG 2.4.3).
          onClosed={() => {
            (closed === 'saved' ? savedRef : editRef).current?.focus();
          }}
        >
          <h2 id={titleId}>{customer.phone === null ? messages.addPhoneLabel : messages.editPhoneLabel}</h2>
          <PhoneForm
            current={customer.phone}
            onCancel={() => {
              close('cancelled');
            }}
            onSaved={() => {
              close('saved');
            }}
            onSignedOut={onSignedOut}
          />
        </AccountSheet>
        <p className="account-data-saved" ref={savedRef} tabIndex={-1} role="status">
          {closed === 'saved' ? messages.phoneSaved : ''}
        </p>
      </Group.Section>
  );
}

interface PhoneFormProps {
  current: string | null;
  onCancel: () => void;
  onSaved: () => void;
  onSignedOut: () => void;
}

/**
 * The phone's field, as the checkout's ("Con código de área"); the server normalizes and checks it (UC-13).
 * While saving it cannot be cancelled, so the answer never takes the focus from elsewhere.
 */
function PhoneForm({ current, onCancel, onSaved, onSignedOut }: PhoneFormProps) {
  const queryClient = useQueryClient();
  const fieldId = useId();
  const [phone, setPhone] = useState(current ?? '');
  const field = useRef<HTMLInputElement>(null);
  const save = useMutation({
    mutationKey: SAVE_PHONE,
    mutationFn: changePhone,
    onSuccess: (answer) => {
      switch (answer.status) {
        case 'changed':
          queryClient.setQueryData<Customer | null>(CUSTOMER_KEY, (customer) =>
            customer == null ? customer : { ...customer, phone: answer.phone },
          );
          onSaved();
          break;
        case 'signedOut':
          onSignedOut();
          break;
        case 'invalidPhone':
          field.current?.focus();
          break;
      }
    },
    // A failed request leaves the customer on the field, with the message beside it.
    onError: () => {
      field.current?.focus();
    },
  });

  useEffect(() => {
    field.current?.focus();
  }, []);

  function send(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    save.mutate(phone);
  }

  const problem =
    save.data?.status === 'invalidPhone' ? messages.invalidPhone : save.isError ? messages.phoneError : null;

  return (
    <form className="account-form account-phone-form" onSubmit={send} noValidate>
      <label htmlFor={fieldId}>{messages.phoneField}</label>
      <input
        ref={field}
        id={fieldId}
        name="phone"
        type="tel"
        autoComplete="tel"
        aria-describedby={`${fieldId}-hint ${fieldId}-problem`}
        aria-invalid={save.data?.status === 'invalidPhone' ? true : undefined}
        value={phone}
        onChange={(event) => {
          setPhone(event.target.value);
        }}
      />
      <p id={`${fieldId}-hint`} className="account-hint">
        {messages.phoneHint}
      </p>
      {/* Always there, so the alert is announced when its text arrives. */}
      <p id={`${fieldId}-problem`} className="account-error" role="alert">
        {problem}
      </p>
      <div className="address-actions">
        <button type="submit" className="btn" disabled={save.isPending}>
          {save.isPending ? messages.savingPhone : messages.savePhone}
        </button>
        <button type="button" className="btn btn-secondary" disabled={save.isPending} onClick={onCancel}>
          {messages.cancel}
        </button>
      </div>
    </form>
  );
}
