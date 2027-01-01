import { CardPayment, initMercadoPago } from '@mercadopago/sdk-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type CardDetails, cardTypeOf } from './cardPaymentApi.ts';
import { cspNonce } from './cspNonce.ts';

/** The key MercadoPago's SDK was started with; it is started once per key, never on each render. */
let startedWith: string | null = null;

function start(publicKey: string) {
  if (startedWith !== publicKey) {
    // T-E3-43: with the page's nonce, the script MercadoPago's security review looks at the device with may run. The option
    // is the SDK's (deviceProfileCspNonce); the React package hands it over but does not declare it.
    const nonce = cspNonce();
    const options = { locale: 'es-AR' as const, ...(nonce === undefined ? {} : { deviceProfileCspNonce: nonce }) };
    initMercadoPago(publicKey, options);
    startedWith = publicKey;
  }
}

interface CardPaymentFormProps {
  publicKey: string;
  /** The order total, the server's: the form shows it and offers the installments for it. */
  amountCents: number;
  /** Sends the card to the store; the form waits on it, so it shows its own progress meanwhile. */
  onSubmit: (card: CardDetails) => Promise<void>;
  onReady: () => void;
  /** The form could not start or broke; its passing errors (a mistyped field) it shows itself. */
  onFailure: () => void;
}

/**
 * UC-14 (T-E3-29): MercadoPago's card form (Card Payment Brick) inside the store's page. The card number, expiry and
 * security code are typed in MercadoPago's own secure fields (its iframes), which turn them into a single-use token:
 * the store's page and server never see the card. Loaded only when the buyer is about to pay, in its own chunk.
 */
export default function CardPaymentForm({ publicKey, amountCents, onSubmit, onReady, onFailure }: CardPaymentFormProps) {
  useState(() => {
    start(publicKey);
  });
  // The form is rebuilt whenever its settings or callbacks change identity, which would wipe what the buyer typed:
  // the callbacks are stable and read the page's latest ones, and the amount only rebuilds it when it changes. The
  // installments offered are those MercadoPago and the bank allow for it, any interest paid by the buyer (UC-14).
  const latest = useRef({ onSubmit, onReady, onFailure });
  useEffect(() => {
    latest.current = { onSubmit, onReady, onFailure };
  });
  const initialization = useMemo(() => ({ amount: amountCents / 100 }), [amountCents]);
  const ready = useCallback(() => {
    latest.current.onReady();
  }, []);
  const failed = useCallback((error: { type: 'non_critical' | 'critical' }) => {
    if (error.type === 'critical') {
      latest.current.onFailure();
    }
  }, []);
  const submit = useCallback(
    async (
      form: {
        token: string;
        payment_method_id: string;
        issuer_id: string;
        installments: number;
        payer: { identification?: { type: string; number: string } };
      },
      additionalData?: { paymentTypeId?: string },
    ) => {
      await latest.current.onSubmit({
        cardToken: form.token,
        paymentMethodId: form.payment_method_id,
        paymentType: cardTypeOf(additionalData?.paymentTypeId, form.payment_method_id),
        issuerId: form.issuer_id === '' ? null : form.issuer_id,
        installments: form.installments,
        identificationType: form.payer.identification?.type ?? '',
        identificationNumber: form.payer.identification?.number ?? '',
      });
    },
    [],
  );
  return (
    <CardPayment
      locale="es-AR"
      initialization={initialization}
      customization={CUSTOMIZATION}
      onReady={ready}
      onError={failed}
      onSubmit={submit}
    />
  );
}

/**
 * UC-14: credit and debit cards only, so the form never takes a prepaid one the store would refuse. T-E7-149: the
 * store's colors and sizes, through the form's own style options; it takes values, not the page's CSS variables
 * (tokens.css: --ink, --ink-soft, --surface, --accent, --accent-hover, --danger, --line-strong).
 */
const CUSTOMIZATION = {
  visual: {
    style: {
      customVariables: {
        textPrimaryColor: '#4a3a3a',
        textSecondaryColor: '#7a6a66',
        inputBackgroundColor: '#ffffff',
        formBackgroundColor: '#ffffff',
        baseColor: '#c2506a',
        baseColorFirstVariant: '#a83f57',
        baseColorSecondVariant: '#a83f57',
        errorColor: '#b84332',
        outlinePrimaryColor: '#c2506a',
        outlineSecondaryColor: '#958178',
        buttonTextColor: '#ffffff',
        fontSizeSmall: '14px',
        fontSizeMedium: '16px',
        borderRadiusSmall: '12px',
        borderRadiusMedium: '12px',
        borderRadiusLarge: '16px',
        formPadding: '0px',
      },
    },
  },
  paymentMethods: { types: { included: ['credit_card', 'debit_card'] as ('credit_card' | 'debit_card')[] } },
};
