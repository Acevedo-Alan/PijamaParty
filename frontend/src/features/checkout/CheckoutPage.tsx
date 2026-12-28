import { useQuery } from '@tanstack/react-query';
import { memo, useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { BlurredImage } from '../../components/BlurredImage.tsx';
import { AlertBox } from '../../components/AlertBox.tsx';
import { ButtonProgress, type ProgressState } from '../../components/ButtonProgress.tsx';
import { LazyChibi } from '../../components/chibi/LazyChibi.tsx';
import { ArrowIcon, PadlockIcon, WarningIcon } from '../../components/LineIcons.tsx';
import { FloralDivider } from '../../components/FloralDivider.tsx';
import { NightLoader } from '../../components/NightLoader.tsx';
import { OrnateCard } from '../../components/OrnateCard.tsx';
import { capitalizeWords } from '../../i18n/capitalizeWords.ts';
import { es } from '../../i18n/es.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { ADDRESSES_KEY, fetchAddresses, type SavedAddress } from '../account/addressBookApi.ts';
import { signInBackTo } from '../account/returnPath.ts';
import { useCustomer } from '../account/useCustomer.ts';
import { trackAddPaymentInfo, trackBeginCheckout, type CheckoutForAnalytics } from '../analytics/checkoutEvents.ts';
import { isCouponOutdone, type Cart, type CartItem } from '../cart/cartApi.ts';
import { useCartPanel } from '../cart/CartPanelContext.tsx';
import { useCart, useRemoveCoupon } from '../cart/useCart.ts';
import { displayColor } from '../catalog/displayText.ts';
import { sizeText } from '../catalog/sizeText.ts';
import { RETURNS_POLICY_PATH, TERMS_PATH } from '../help/FaqLink.tsx';
import type { TrackingState } from '../orders/OrderTrackingPage.tsx';
import { goToPayment } from '../orders/redirect.ts';
import type { PlaceOrderAnswer } from './checkoutApi.ts';
import {
  ADDRESS_FIELDS,
  EMPTY_FORM,
  invalidFields,
  isProvince,
  PROVINCES,
  toFormFields,
  toPlaceOrderRequest,
  withAddress,
  withContactOf,
  withoutAddress,
  type FormField,
  type PaymentProvider,
  type ShippingForm,
} from './checkoutForm.ts';
import { suggestEmail } from './emailSuggestion.ts';
import { useEmptiedCart, usePaymentProviders, usePlaceOrder, useShippingCost } from './useCheckout.ts';
import { keepCheckoutDraft, keptCheckoutDraft } from './checkoutDraftStore.ts';
import { useCheckoutSteps, type CheckoutSteps, type Step } from './useCheckoutSteps.ts';
import './checkout.css';

/** What the checkout events carry of the cart (RNF-25): its AVAILABLE items by SKU and the server's total. */
function forAnalytics(cart: Cart): CheckoutForAnalytics {
  return {
    items: cart.items.flatMap(({ status, product, unitPriceCents, quantity }) =>
      status === 'AVAILABLE' && product !== null
        ? [{ sku: product.sku, name: product.name, size: product.size, color: product.color, unitPriceCents, quantity }]
        : [],
    ),
    totalCents: cart.totalCents,
    couponCode: cart.appliedDiscount?.code ?? null,
  };
}

/** Whether every item can be bought as it is (UC-09): in stock and with no unacknowledged price change. */
function isReady(cart: Cart): boolean {
  return cart.items.every((item) => item.status === 'AVAILABLE' && item.previousUnitPriceCents === null);
}

/** Why the last confirmation did not place the order, when the page does not show it elsewhere. */
function refusalMessage(answer: PlaceOrderAnswer): string | null {
  switch (answer.status) {
    case 'emptyCart':
      return es.checkout.refused.emptyCart;
    case 'cartNotReady':
      return es.checkout.refused.cartNotReady;
    case 'couponNotApplicable':
      return es.checkout.refused.couponNotApplicable;
    case 'tooManyAttempts':
      return es.checkout.refused.tooManyAttempts;
    case 'paymentProviderNotEnabled':
      return es.checkout.refused.paymentProviderNotEnabled;
    case 'unknown':
      return es.checkout.refused.unknown;
    default:
      return null;
  }
}

/** Where the pay button's progress bar is: confirming, placed while the page leaves, or refused or failed (E7). */
function payButtonState(place: { isPending: boolean; isError: boolean; data: PlaceOrderAnswer | undefined }): ProgressState {
  if (place.isPending) {
    return 'loading';
  }
  if (place.data?.status === 'placed') {
    return 'done';
  }
  return place.isError || place.data !== undefined ? 'failed' : 'idle';
}

/** Fields that hold codes or addresses, not words: no red squiggles, no autocorrect. */
const NO_SPELLCHECK: readonly string[] = ['email', 'nationalId', 'postalCode'];

/** MercadoPago is always enabled: it is the only option while the providers are being read or could not be. */
const DEFAULT_PROVIDERS: readonly PaymentProvider[] = ['MERCADOPAGO'];

/** The most addresses a book holds (UC-20): a full one offers no "Guardar en mis direcciones". */
const MAX_ADDRESSES = 10;

/** The analytics name of a provider (RNF-25), as `payment_type`. */
const PAYMENT_TYPES: Record<PaymentProvider, string> = { MERCADOPAGO: 'MercadoPago', MODO: 'MODO' };

/**
 * The numbered steps (T-E7-38): the current one filled and bold, a completed one with a check (and "completado" for
 * screen readers), a later one outlined, so they are not told apart by color alone.
 */
function Steps({ step }: { step: Step }) {
  return (
    <ol className="checkout-steps" aria-label={es.checkout.steps}>
      {([1, 2, 3] as const).map((each) => (
        <li
          key={each}
          className={each === step ? 'active' : each < step ? 'done' : undefined}
          aria-current={each === step ? 'step' : undefined}
        >
          <span className="checkout-step-mark" aria-hidden="true">
            {each < step ? (
              <svg viewBox="0 0 24 24">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            ) : (
              each
            )}
          </span>
          {es.checkout.stepNames[each]}
          {each < step && <span className="visually-hidden">, {es.checkout.stepDone}</span>}
        </li>
      ))}
    </ol>
  );
}

/** UC-09: items that cannot be bought as they are block the checkout; the cart panel fixes them. */
function CartNotice() {
  const panel = useCartPanel();
  return (
    <div className="checkout-notice" role="alert">
      <p>{es.checkout.cartNotReady}</p>
      <button type="button" className="btn btn-secondary" onClick={panel.open}>
        {es.checkout.reviewCart}
      </button>
    </div>
  );
}

interface FieldProps {
  field: FormField;
  form: ShippingForm;
  invalid: readonly FormField[];
  onChange: (field: FormField, value: string) => void;
  idOf: (field: FormField) => string;
  autoComplete: string;
  maxLength: number;
  inputMode?: 'text' | 'email' | 'tel' | 'numeric';
  type?: 'text' | 'email' | 'tel';
  hint?: string;
  required?: boolean;
  onBlur?: () => void;
  /** The id of a note under the field that also describes it, when it shows one. */
  describedBy?: string;
  /** Shown under the field, after its error. */
  children?: ReactNode;
}

function Field({
  field,
  form,
  invalid,
  onChange,
  idOf,
  autoComplete,
  maxLength,
  inputMode = 'text',
  type = 'text',
  hint,
  required = true,
  onBlur,
  describedBy,
  children,
}: FieldProps) {
  const id = idOf(field);
  const isInvalid = invalid.includes(field);
  // WCAG 3.3.2: the hint is visible text tied to the field, not a placeholder that disappears while typing
  const descriptions = [
    hint === undefined ? null : `${id}-hint`,
    isInvalid ? `${id}-error` : null,
    describedBy ?? null,
  ].filter((each) => each !== null);
  return (
    <div className={isInvalid ? 'checkout-field error' : 'checkout-field'}>
      <label htmlFor={id}>
        {es.checkout.fields[field]}
        {!required && <span className="checkout-optional"> ({es.checkout.optional})</span>}
      </label>
      <div className="checkout-control">
        {field === 'email' && (
          <svg className="checkout-control-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 6.5h16v11H4zM4.5 7l7.5 6 7.5-6" />
          </svg>
        )}
        <input
          id={id}
          name={field}
          placeholder={es.checkout.examples[field]}
          type={type}
          inputMode={inputMode}
          value={form[field]}
          autoComplete={autoComplete}
          spellCheck={NO_SPELLCHECK.includes(field) ? false : undefined}
          // T-E7-134: the phone's text keyboard opens in capitals for a postal code such as "S3000ABC".
          autoCapitalize={field === 'email' ? 'off' : field === 'postalCode' ? 'characters' : undefined}
          maxLength={maxLength}
          required={required}
          aria-invalid={isInvalid}
          aria-describedby={descriptions.length > 0 ? descriptions.join(' ') : undefined}
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            onChange(field, event.target.value);
          }}
          onBlur={onBlur}
        />
      </div>
      {hint !== undefined && (
        <p id={`${id}-hint`} className="checkout-note">
          {hint}
        </p>
      )}
      {isInvalid && (
        <p id={`${id}-error`} className="checkout-field-error">
          <WarningIcon />
          {es.checkout.errors[field]}
        </p>
      )}
      {children}
    </div>
  );
}

function SummaryItem({ item }: { item: CartItem }) {
  const { product } = item;
  return (
    <li className="checkout-summary-item">
      {product?.image != null ? (
        <BlurredImage
          src={product.image.src}
          srcSet={product.image.srcSet}
          sizes="64px"
          alt={es.cart.photoAlt(product.name, displayColor(product.color))}
          {...(product.image.placeholder === undefined ? {} : { placeholder: product.image.placeholder })}
        />
      ) : (
        <div className="ph" aria-hidden="true" />
      )}
      <div>
        <p className="checkout-summary-name">{product?.name ?? es.cart.unknownProduct}</p>
        {product !== null && (
          <p className="checkout-summary-detail">{es.checkout.itemDetail(displayColor(product.color), sizeText(product.size))}</p>
        )}
        {/* T-E7-45: the line amount on the quantity's line, not floating beside the whole item. */}
        <div className="checkout-summary-line">
          <p className="checkout-summary-detail">{es.checkout.itemQuantity(item.quantity)}</p>
          <p className="checkout-summary-amount">{formatMoney(item.unitPriceCents * item.quantity)}</p>
        </div>
      </div>
    </li>
  );
}

/** Why the held coupon does not discount: it no longer applies, or an automatic coupon takes more (UC-23). */
function couponNote(cart: Cart): string | null {
  const { coupon } = cart;
  if (coupon === null) {
    return null;
  }
  if (coupon.status === 'APPLICABLE') {
    return isCouponOutdone(cart) ? es.cart.couponNotAdded(coupon.code) : null;
  }
  return coupon.status === 'BELOW_MINIMUM'
    ? es.cart.couponBelowMinimum(formatMoney(coupon.missingCents))
    : es.cart.couponRefused[coupon.status];
}

interface Amounts {
  subtotalCents: number;
  discountCents: number;
  shippingCents: number | null;
  totalCents: number;
}

/**
 * The second column (T-E7-132: folded over the form below 900 px): the items and the amounts as the server sent them;
 * nothing is added up here. "Volver al carrito" opens the cart panel over the checkout, so what was typed stays
 * (T-E7-38).
 */
function Summary({ cart, amounts, payOnStore }: { cart: Cart; amounts: Amounts; payOnStore: boolean }) {
  // T-E7-132: below 900 px it is folded over the form, under a button with the total.
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const remove = useRemoveCoupon();
  const panel = useCartPanel();
  const note = couponNote(cart);
  return (
    <aside className="checkout-summary" aria-label={es.checkout.summaryTitle}>
      <button
        type="button"
        className="checkout-summary-toggle"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <span>{open ? es.checkout.hideSummary : es.checkout.showSummary(formatMoney(amounts.totalCents))}</span>
        <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 9.5l6 6 6-6" />
        </svg>
      </button>
      <div id={panelId} className="checkout-summary-panel" data-open={open ? '' : undefined}>
        <OrnateCard>
          <div className="checkout-summary-head">
            <h2>{es.checkout.summaryTitle}</h2>
            <button type="button" className="link-btn" aria-haspopup="dialog" onClick={panel.open}>
              {es.checkout.backToCart}
            </button>
          </div>
          <FloralDivider />
          <ul className="checkout-summary-items">
            {cart.items
              .filter((item) => item.status === 'AVAILABLE')
              .map((item) => (
                <MemoSummaryItem key={item.id} item={item} />
              ))}
          </ul>
          {cart.coupon !== null && (
            <div className="checkout-coupon">
              <div className="checkout-coupon-applied">
                <p>{es.cart.coupon(cart.coupon.code)}</p>
                <button
                  type="button"
                  className="link-btn"
                  aria-label={es.cart.removeCouponLabel(cart.coupon.code)}
                  disabled={remove.isPending}
                  onClick={() => {
                    remove.mutate();
                  }}
                >
                  {es.cart.removeCoupon}
                </button>
              </div>
              {note !== null && <p className="checkout-coupon-note">{note}</p>}
              <AlertBox message={remove.isError ? es.cart.couponRemoveError : null} />
            </div>
          )}
          <dl className="checkout-amounts">
            <div>
              <dt>{es.checkout.subtotal}</dt>
              <dd>{formatMoney(amounts.subtotalCents)}</dd>
            </div>
            {amounts.discountCents > 0 && (
              <div>
                <dt>
                  {cart.appliedDiscount === null
                    ? es.checkout.discount
                    : es.checkout.discountWith(cart.appliedDiscount.code)}
                </dt>
                <dd>−{formatMoney(amounts.discountCents)}</dd>
              </div>
            )}
            <div>
              <dt>{es.checkout.shipping}</dt>
              <dd>
                {amounts.shippingCents === null
                  ? es.checkout.shippingPending
                  : amounts.shippingCents === 0
                    ? <span className="checkout-free">{es.checkout.free}</span>
                    : formatMoney(amounts.shippingCents)}
              </dd>
            </div>
            <div className="checkout-total">
              <dt>{es.checkout.total}</dt>
              <dd>{formatMoney(amounts.totalCents)}</dd>
            </div>
          </dl>
          {payOnStore && (
            <p className="checkout-trust">
              <PadlockIcon />
              {es.checkout.securePayment}
            </p>
          )}
        </OrnateCard>
      </div>
    </aside>
  );
}

function ReviewBlock({ title, onEdit, children }: { title: string; onEdit: () => void; children: ReactNode }) {
  return (
    <section className="checkout-review-block">
      <div className="checkout-review-head">
        <h3>{title}</h3>
        <button type="button" className="link-btn" aria-label={es.checkout.editLabel(title)} onClick={onEdit}>
          {es.checkout.edit}
        </button>
      </div>
      {children}
    </section>
  );
}

function addressLine(form: ShippingForm): string {
  const parts = [`${form.street.trim()} ${form.number.trim()}`];
  if (form.floor.trim() !== '') {
    parts.push(es.checkout.floorPart(form.floor.trim()));
  }
  if (form.apartment.trim() !== '') {
    parts.push(es.checkout.apartmentPart(form.apartment.trim()));
  }
  return parts.join(', ');
}

/** The idempotency key of the last attempt whose outcome is unknown, and the body it went with. */
interface Attempt {
  body: string;
  key: string;
}

/** What should take the focus once its step shows: a field of step 1 or the terms of step 3. */
type FocusTarget = { kind: 'field'; field: FormField } | { kind: 'terms' };

/** Why the last confirmation was refused, and the step that shows it. */
interface Refusal {
  step: Step;
  message: string | null;
}

/**
 * T-E8-23: typing in the form re-renders the wizard on every key; the steps, the summary and its items only depend on
 * the step, the cart and the amounts, so they are skipped while those stay the same.
 */
const MemoSteps = memo(Steps);
const MemoSummary = memo(Summary);
const MemoSummaryItem = memo(SummaryItem);

function CheckoutWizard({ cart, steps, onLeave }: { cart: Cart; steps: CheckoutSteps; onLeave: () => void }) {
  const navigate = useNavigate();
  const place = usePlaceOrder();
  const emptied = useEmptiedCart();
  const { step, advance, returnTo } = steps;
  // T-E3-38: what this tab kept of a checkout left halfway.
  const [draft] = useState(keptCheckoutDraft);
  const [form, setForm] = useState<ShippingForm>(draft?.form ?? EMPTY_FORM);
  const [invalid, setInvalid] = useState<readonly FormField[]>([]);
  const [chosenProvider, setChosenProvider] = useState<PaymentProvider>(draft?.provider ?? 'MERCADOPAGO');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsError, setTermsError] = useState(false);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const refusalShown = refusal?.step === step ? refusal.message : null;
  // The target waits in a ref until the render that shows it; the counter asks for that render.
  const focusTarget = useRef<FocusTarget | null>(null);
  const [focusRequests, setFocusRequests] = useState(0);
  const focusedStep = useRef(step);
  const attempt = useRef<Attempt | null>(null);
  const paymentInfoSent = useRef(false);
  // T-E3-24: the email suggested under the field, and the typed email whose suggestion already stopped going on.
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const suggestionStopped = useRef<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const prefix = useId();
  const idOf = (field: FormField) => `${prefix}-${field}`;
  const termsId = `${prefix}-terms`;
  const shipping = useShippingCost(form.province, cart);
  const providers = usePaymentProviders().data ?? DEFAULT_PROVIDERS;
  // A provider no longer offered falls back to MercadoPago.
  const provider = providers.includes(chosenProvider) ? chosenProvider : 'MERCADOPAGO';
  const ready = isReady(cart);
  // UC-21 (T-E4-06): a signed-in customer starts from its account and its address book.
  const customer = useCustomer();
  const signedIn = customer !== undefined && customer !== null;
  const book = useQuery({
    queryKey: ADDRESSES_KEY,
    queryFn: ({ signal }) => fetchAddresses(signal),
    enabled: signedIn,
  });
  const savedAddresses = signedIn ? (book.data ?? []) : [];
  // The saved address the order goes to; null while the address is typed in the fields.
  const [chosenAddress, setChosenAddress] = useState<string | null>(null);
  const [saveAddress, setSaveAddress] = useState(false);
  const [contactPrefilled, setContactPrefilled] = useState(false);
  const [addressPrefilled, setAddressPrefilled] = useState(false);
  const typingAddress = !savedAddresses.some((each) => each.id === chosenAddress);
  const canSaveAddress =
    signedIn && Array.isArray(book.data) && book.data.length < MAX_ADDRESSES && typingAddress;
  const saveAddressId = `${prefix}-save-address`;

  // Once each, as soon as they are known, and only into fields still empty: set while rendering, since they follow
  // the queries' data.
  if (signedIn && !contactPrefilled) {
    setContactPrefilled(true);
    setForm((current) => withContactOf(current, customer));
  }
  if (signedIn && Array.isArray(book.data) && !addressPrefilled) {
    setAddressPrefilled(true);
    const start = book.data.find((each) => each.id === draft?.addressId) ?? book.data.find((each) => each.primary);
    if (start !== undefined && ADDRESS_FIELDS.every((each) => form[each] === '')) {
      setChosenAddress(start.id);
      setForm((current) => withAddress(current, start));
    }
  }

  // T-E3-38: kept as it changes, except once the account it came from is left (UC-19).
  const wasSignedIn = useRef(false);
  useEffect(() => {
    if (signedIn) {
      wasSignedIn.current = true;
    } else if (customer === null && wasSignedIn.current) {
      return;
    }
    keepCheckoutDraft({
      form: typingAddress ? form : withoutAddress(form),
      // Until the address book answers, the kept choice stays.
      addressId: typingAddress ? (addressPrefilled ? null : (draft?.addressId ?? null)) : chosenAddress,
      provider: chosenProvider,
    });
  }, [form, typingAddress, addressPrefilled, chosenAddress, chosenProvider, draft, signedIn, customer]);

  // A step that shows takes the focus at its heading, or at what must be fixed in it; "back" and "forward" of the
  // browser change the step too.
  useEffect(() => {
    const changed = focusedStep.current !== step;
    focusedStep.current = step;
    const target = focusTarget.current;
    focusTarget.current = null;
    if (target === null) {
      if (changed) {
        heading.current?.focus();
      }
    } else {
      document.getElementById(target.kind === 'terms' ? `${prefix}-terms` : `${prefix}-${target.field}`)?.focus();
    }
  }, [focusRequests, step, prefix]);

  function setFocusTarget(target: FocusTarget) {
    // A field of a saved address to fix is shown again, with the address as it was.
    if (target.kind === 'field' && ADDRESS_FIELDS.includes(target.field)) {
      setChosenAddress(null);
    }
    focusTarget.current = target;
    setFocusRequests((count) => count + 1);
  }

  function chooseAddress(address: SavedAddress | null) {
    returnTo(1);
    setChosenAddress(address?.id ?? null);
    setForm((current) => (address === null ? withoutAddress(current) : withAddress(current, address)));
    setInvalid((current) => current.filter((each) => !ADDRESS_FIELDS.includes(each)));
  }

  function goOn(next: Step) {
    setRefusal(null);
    advance(next);
  }

  function goBack(previous: Step) {
    setRefusal(null);
    returnTo(previous);
  }

  // A change in step 1 is checked by "Continuar" before the later steps show again.
  function change(field: FormField, value: string) {
    returnTo(1);
    setForm((current) => ({ ...current, [field]: value }));
    setInvalid((current) => current.filter((each) => each !== field));
    if (field === 'email') {
      setSuggestion(null);
    }
  }

  function applySuggestion(email: string) {
    change('email', email);
    setFocusTarget({ kind: 'field', field: 'email' });
  }

  function changeProvince(event: ChangeEvent<HTMLSelectElement>) {
    const { value } = event.target;
    returnTo(1);
    setForm((current) => ({ ...current, province: isProvince(value) ? value : '' }));
    setInvalid((current) => current.filter((each) => each !== 'province'));
  }

  function toPayment() {
    const failing = invalidFields(form);
    if (failing.length > 0) {
      setInvalid(failing);
      const [first] = failing;
      if (first !== undefined) {
        setFocusTarget({ kind: 'field', field: first });
      }
      return;
    }
    // Once per typed email: a second press goes on with it as typed.
    const suggested = suggestEmail(form.email);
    if (suggested !== null && suggestionStopped.current !== form.email) {
      suggestionStopped.current = form.email;
      setSuggestion(suggested);
      setFocusTarget({ kind: 'field', field: 'email' });
      return;
    }
    if (shipping.data?.status === 'noShipping') {
      setFocusTarget({ kind: 'field', field: 'province' });
      return;
    }
    if (ready && shipping.data?.status === 'quoted') {
      goOn(2);
    } else if (ready) {
      // The quote is still coming or failed: the shipping note and its retry sit by the province, so the press answers.
      setFocusTarget({ kind: 'field', field: 'province' });
    }
  }

  function toReview() {
    // RNF-25: the first time in the visit only.
    if (!paymentInfoSent.current) {
      paymentInfoSent.current = true;
      trackAddPaymentInfo(forAnalytics(cart), PAYMENT_TYPES[provider]);
    }
    goOn(3);
  }

  function settle(answer: PlaceOrderAnswer) {
    // Only an attempt without an answer repeats its key; any answer ends the attempt.
    if (answer.status !== 'unknown') {
      attempt.current = null;
    }
    switch (answer.status) {
      case 'placed':
        onLeave();
        emptied();
        if (answer.order.paymentUrl !== null) {
          goToPayment(answer.order.paymentUrl);
        } else {
          // T-E3-29: MercadoPago is paid on the order's page, whose card form opens at once; without a way to pay,
          // the page offers "Pagar" again.
          const state: TrackingState = { payOnSite: answer.order.payOnSite };
          void navigate(`/pedido/${answer.order.trackingToken}`, { replace: true, state });
        }
        return;
      case 'invalidBuyerData': {
        const fields = toFormFields(answer.fields);
        setInvalid(fields);
        returnTo(1);
        const [first] = fields;
        if (first !== undefined) {
          setFocusTarget({ kind: 'field', field: first });
        }
        return;
      }
      case 'noShipping':
        returnTo(1);
        setFocusTarget({ kind: 'field', field: 'province' });
        return;
      case 'termsNotAccepted':
        setAcceptedTerms(false);
        setTermsError(true);
        setFocusTarget({ kind: 'terms' });
        return;
      case 'paymentProviderNotEnabled':
        setChosenProvider('MERCADOPAGO');
        returnTo(2);
        setRefusal({ step: 2, message: refusalMessage(answer) });
        return;
      default:
        setRefusal({ step: 3, message: refusalMessage(answer) });
    }
  }

  function confirm() {
    // Kept focusable while confirming (aria-disabled): a second press must not send another order.
    if (place.isPending) {
      return;
    }
    if (!acceptedTerms) {
      setTermsError(true);
      setFocusTarget({ kind: 'terms' });
      return;
    }
    if (!isProvince(form.province)) {
      goBack(1);
      return;
    }
    const body = toPlaceOrderRequest(form, form.province, provider, true, canSaveAddress && saveAddress);
    const json = JSON.stringify(body);
    const current = attempt.current?.body === json ? attempt.current : { body: json, key: crypto.randomUUID() };
    attempt.current = current;
    setRefusal(null);
    // An unexpected answer or a network failure throws: the buyer still gets a message (the attempt keeps its key).
    place.mutate({ key: current.key, body }, { onSuccess: settle, onError: () => {
      setRefusal({ step: 3, message: es.checkout.refused.unknown });
    } });
  }

  const quoted = shipping.data?.status === 'quoted' ? shipping.data.cost : null;
  const { subtotalCents, discountCents, totalCents } = cart;
  const amounts: Amounts = useMemo(
    () => quoted ?? { subtotalCents, discountCents, shippingCents: null, totalCents },
    [quoted, subtotalCents, discountCents, totalCents],
  );
  const fieldProps = { form, invalid, onChange: change, idOf };
  const provinceInvalid = invalid.includes('province');
  const noShipping = form.province !== '' && shipping.data?.status === 'noShipping';
  const provinceId = idOf('province');
  const suggestionId = `${idOf('email')}-suggestion`;
  // One live region that stays mounted, so the quote's progress and failure are announced when they appear.
  const shippingNotes = (
    <div aria-live="polite">
      {form.province !== '' && shipping.isFetching && <p className="checkout-note">{es.checkout.shippingLoading}</p>}
      <AlertBox
        message={shipping.isError ? es.checkout.shippingError : null}
        action={
          <button type="button" className="link-btn" onClick={() => void shipping.refetch()}>
            {es.checkout.retry}
          </button>
        }
      />
    </div>
  );

  return (
    <div className="checkout-layout">
      <div className="checkout-main">
        <MemoSteps step={step} />
        {!ready && <CartNotice />}

        <OrnateCard className="checkout-card">
          {step === 1 && (
            <section aria-labelledby={`${prefix}-heading`}>
              {/* Its place is kept until the session is known, so the form does not move for a guest. */}
              {!signedIn && (
                <p className="checkout-sign-in" data-waiting={customer === undefined ? '' : undefined}>
                  {customer === null && (
                    <>
                      <PadlockIcon />
                      <span>
                        {es.checkout.haveAccount} <Link to={signInBackTo('/checkout')}>{es.checkout.signIn}</Link>
                      </span>
                    </>
                  )}
                </p>
              )}
              <h2 id={`${prefix}-heading`} ref={heading} tabIndex={-1}>
                {es.checkout.shippingTitle}
              </h2>
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  toPayment();
                }}
              >
                <Field
                  field="email"
                  {...fieldProps}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  maxLength={254}
                  onBlur={() => {
                    setSuggestion(suggestEmail(form.email));
                  }}
                  {...(suggestion === null ? {} : { describedBy: suggestionId })}
                >
                  <p id={suggestionId} className="checkout-note" aria-live="polite">
                    {suggestion !== null && (
                      <>
                        {es.checkout.emailSuggestion}{' '}
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => {
                            applySuggestion(suggestion);
                          }}
                        >
                          {suggestion}
                        </button>
                        ?
                      </>
                    )}
                  </p>
                </Field>
                <div className="checkout-row">
                  <Field field="firstName" {...fieldProps} autoComplete="given-name" maxLength={50} />
                  <Field field="lastName" {...fieldProps} autoComplete="family-name" maxLength={50} />
                </div>
                <div className="checkout-row">
                  <Field field="nationalId" {...fieldProps} inputMode="numeric" autoComplete="off" maxLength={12} />
                  <Field
                    field="phone"
                    {...fieldProps}
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    maxLength={25}
                    hint={es.checkout.phoneHint}
                  />
                </div>
                {savedAddresses.length > 0 && (
                  <fieldset className="checkout-addresses">
                    <legend>{es.checkout.savedAddresses}</legend>
                    {savedAddresses.map((address) => (
                      <label
                        key={address.id}
                        className={address.id === chosenAddress ? 'checkout-pay-option active' : 'checkout-pay-option'}
                      >
                        <input
                          type="radio"
                          name="savedAddress"
                          value={address.id}
                          checked={address.id === chosenAddress}
                          onChange={() => {
                            chooseAddress(address);
                          }}
                        />
                        <span>
                          <span className="checkout-pay-name">{addressLine(withAddress(EMPTY_FORM, address))}</span>
                          <span className="checkout-pay-hint">
                            {es.checkout.place(address.city, es.provinces[address.province], address.postalCode)}
                          </span>
                        </span>
                      </label>
                    ))}
                    <label className={typingAddress ? 'checkout-pay-option active' : 'checkout-pay-option'}>
                      <input
                        type="radio"
                        name="savedAddress"
                        value=""
                        checked={typingAddress}
                        onChange={() => {
                          chooseAddress(null);
                        }}
                      />
                      <span className="checkout-pay-name">{es.checkout.otherAddress}</span>
                    </label>
                  </fieldset>
                )}
                {!typingAddress && (
                  <>
                    {noShipping && (
                      <p className="checkout-field-error">
                        <WarningIcon />
                        {es.checkout.noShipping}
                      </p>
                    )}
                    {shippingNotes}
                  </>
                )}
                {typingAddress && (
                  <>
                    <Field field="street" {...fieldProps} autoComplete="address-line1" maxLength={100} />
                    <div className="checkout-row checkout-row-three">
                      <Field field="number" {...fieldProps} autoComplete="off" maxLength={10} />
                      <Field field="floor" {...fieldProps} autoComplete="off" maxLength={10} required={false} />
                      <Field field="apartment" {...fieldProps} autoComplete="off" maxLength={10} required={false} />
                    </div>
                    <div className="checkout-row">
                      <Field field="city" {...fieldProps} autoComplete="address-level2" maxLength={80} />
                      <div className={provinceInvalid || noShipping ? 'checkout-field error' : 'checkout-field'}>
                      <label htmlFor={provinceId}>{es.checkout.fields.province}</label>
                      <select
                        id={provinceId}
                        name="province"
                        value={form.province}
                        autoComplete="address-level1"
                        required
                        aria-invalid={provinceInvalid || noShipping}
                        aria-describedby={`${provinceId}-status`}
                        onChange={changeProvince}
                      >
                        <option value="">{es.checkout.chooseProvince}</option>
                        {PROVINCES.map((province) => (
                          <option key={province} value={province}>
                            {es.provinces[province]}
                          </option>
                        ))}
                      </select>
                      <p id={`${provinceId}-status`} className="checkout-field-error" aria-live="polite">
                        {(provinceInvalid || noShipping) && <WarningIcon />}
                        {provinceInvalid ? es.checkout.errors.province : noShipping ? es.checkout.noShipping : null}
                      </p>
                      {shippingNotes}
                      </div>
                    </div>
                    <div className="checkout-row">
                      <Field field="postalCode" {...fieldProps} autoComplete="postal-code" maxLength={8} />
                    </div>
                  </>
                )}
                {canSaveAddress && (
                  <div className="checkout-save">
                    <input
                      id={saveAddressId}
                      type="checkbox"
                      checked={saveAddress}
                      onChange={(event) => {
                        setSaveAddress(event.target.checked);
                      }}
                    />
                    <label htmlFor={saveAddressId}>{es.checkout.saveAddress}</label>
                  </div>
                )}
                <div className="checkout-bar">
                  <p className="checkout-bar-total">{es.checkout.barTotal(formatMoney(amounts.totalCents))}</p>
                  <button type="submit" className="btn checkout-next" disabled={!ready}>
                    {es.checkout.toPayment}
                    <ArrowIcon />
                  </button>
                </div>
              </form>
            </section>
          )}

          {step === 2 && (
            <section aria-labelledby={`${prefix}-heading`}>
              <h2 id={`${prefix}-heading`} ref={heading} tabIndex={-1}>
                {es.checkout.paymentTitle}
              </h2>
              <fieldset className="checkout-payment">
                <legend className="visually-hidden">{es.checkout.paymentTitle}</legend>
                {providers.map((each) => (
                  <label key={each} className={each === provider ? 'checkout-pay-option active' : 'checkout-pay-option'}>
                    <input
                      type="radio"
                      name="paymentProvider"
                      value={each}
                      checked={each === provider}
                      onChange={() => {
                        setChosenProvider(each);
                        setRefusal(null);
                      }}
                    />
                    <span>
                      <span className={each === 'MODO' ? 'checkout-pay-name checkout-pay-modo' : 'checkout-pay-name'}>
                        {es.checkout.providers[each].name}
                      </span>
                      <span className="checkout-pay-hint">{es.checkout.providers[each].hint}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
              <AlertBox message={refusalShown} />
              <div className="checkout-bar">
                <p className="checkout-bar-total">{es.checkout.barTotal(formatMoney(amounts.totalCents))}</p>
                <button
                  type="button"
                  className="btn checkout-next"
                  disabled={!ready}
                  onClick={toReview}
                >
                  {es.checkout.toReview}
                  <ArrowIcon />
                </button>
              </div>
              <div className="checkout-actions">
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    goBack(1);
                  }}
                >
                  {es.checkout.back}
                </button>
              </div>
            </section>
          )}

          {step === 3 && (
            <section aria-labelledby={`${prefix}-heading`}>
              <h2 id={`${prefix}-heading`} ref={heading} tabIndex={-1}>
                {es.checkout.reviewTitle}
              </h2>
              <ReviewBlock
                title={es.checkout.contactAndShipping}
                onEdit={() => {
                  goBack(1);
                }}
              >
                {/* T-E7-45: who buys, then where and how it goes, under faint subtitles. */}
                <div className="checkout-review-group">
                  <h4>{es.checkout.contactGroup}</h4>
                  <p>{capitalizeWords(`${form.firstName.trim()} ${form.lastName.trim()}`)}</p>
                  <p>{form.email.trim()}</p>
                  <p>{form.phone.trim()}</p>
                  <p>{es.checkout.nationalIdLine(form.nationalId.trim())}</p>
                </div>
                <div className="checkout-review-group">
                  <h4>{es.checkout.deliveryGroup}</h4>
                  <p>{addressLine(form)}</p>
                  {isProvince(form.province) && (
                    <p>{es.checkout.place(capitalizeWords(form.city.trim()), es.provinces[form.province], form.postalCode.trim().toUpperCase())}</p>
                  )}
                  {amounts.shippingCents !== null && (
                    <p>
                      {es.checkout.deliveryMethod(
                        amounts.shippingCents === 0 ? es.checkout.free : formatMoney(amounts.shippingCents),
                      )}
                    </p>
                  )}
                </div>
              </ReviewBlock>
              <ReviewBlock
                title={es.checkout.paymentMethod}
                onEdit={() => {
                  goBack(2);
                }}
              >
                <p>{es.checkout.providers[provider].name}</p>
                <p className="checkout-review-hint">{es.checkout.providers[provider].hint}</p>
              </ReviewBlock>
              <div className={termsError ? 'checkout-terms error' : 'checkout-terms'}>
                <input
                  id={termsId}
                  type="checkbox"
                  checked={acceptedTerms}
                  aria-invalid={termsError}
                  aria-describedby={termsError ? `${termsId}-error` : undefined}
                  onChange={(event) => {
                    setAcceptedTerms(event.target.checked);
                    setTermsError(false);
                  }}
                />
                <label htmlFor={termsId}>
                  {es.checkout.termsBefore}
                  <Link to={TERMS_PATH} target="_blank" rel="noopener">
                    {es.checkout.terms}
                    <span className="visually-hidden">{es.checkout.opensInNewTab}</span>
                  </Link>
                  {es.checkout.termsBetween}
                  <Link to={RETURNS_POLICY_PATH} target="_blank" rel="noopener">
                    {es.checkout.returns}
                    <span className="visually-hidden">{es.checkout.opensInNewTab}</span>
                  </Link>
                </label>
                {termsError && (
                  <p id={`${termsId}-error`} className="checkout-field-error">
                    <WarningIcon />
                    {es.checkout.termsRequired}
                  </p>
                )}
              </div>
              <AlertBox message={refusalShown} />
              {/* T-E7-38: the final action as wide as the form, with the total, and where the payment happens. */}
              <div className="checkout-bar checkout-bar-pay">
                <button
                  type="button"
                  className="btn checkout-next checkout-pay btn-progress"
                  data-state={payButtonState(place)}
                  aria-disabled={place.isPending ? true : undefined}
                  disabled={!ready}
                  onClick={confirm}
                >
                  <ButtonProgress />
                  {place.isPending
                    ? es.checkout.confirming
                    : es.checkout.confirmWithTotal(formatMoney(amounts.totalCents))}
                </button>
              </div>
              <div className="checkout-final">
                {/* Always mounted, so the progress is announced when its text appears. */}
                <p className="visually-hidden" role="status">
                  {place.isPending ? es.checkout.confirming : ''}
                </p>
                <p className="checkout-pay-at">{es.checkout.providers[provider].payAt}</p>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    goBack(2);
                  }}
                >
                  {es.checkout.back}
                </button>
              </div>
            </section>
          )}
        </OrnateCard>
      </div>
      <MemoSummary cart={cart} amounts={amounts} payOnStore={provider === 'MERCADOPAGO'} />
    </div>
  );
}

/** UC-13 (T-E3-11): the checkout at /checkout, in three steps, over the visitor's cart as the server prices it. */
export function CheckoutPage() {
  const cart = useCart();
  const steps = useCheckoutSteps();
  const { returnTo } = steps;
  const [leaving, setLeaving] = useState(false);
  const checkoutBegun = useRef(false);

  // RNF-25: once per visit, as soon as the cart has something to buy.
  useEffect(() => {
    if (checkoutBegun.current || cart.data === undefined) {
      return;
    }
    const checkout = forAnalytics(cart.data);
    if (checkout.items.length > 0) {
      checkoutBegun.current = true;
      trackBeginCheckout(checkout);
    }
  }, [cart.data]);

  // An emptied cart ends the purchase in course: with items again, it starts at step 1.
  const emptied = !leaving && cart.data?.items.length === 0;
  useEffect(() => {
    if (emptied) {
      returnTo(1);
    }
  }, [emptied, returnTo]);

  // Back from the provider with the page restored as it was left (back-forward cache): it shows the cart again.
  useEffect(() => {
    function restored(event: PageTransitionEvent) {
      if (event.persisted) {
        setLeaving(false);
      }
    }
    window.addEventListener('pageshow', restored);
    return () => {
      window.removeEventListener('pageshow', restored);
    };
  }, []);

  if (leaving) {
    return (
      <main className="wrap checkout">
        <p className="checkout-note" role="status">
          {es.checkout.openingPayment}
        </p>
      </main>
    );
  }

  return (
    <main className="wrap checkout">
      <title>{`${es.checkout.title} | ${es.store.name}`}</title>
      <Link to="/" className="checkout-escape">
        {es.checkout.backToStore}
      </Link>
      <h1>{es.checkout.title}</h1>
      {cart.isPending && (
        <NightLoader className="checkout-note">{es.checkout.loading}</NightLoader>
      )}
      {cart.isError && (
        <div className="empty-state" role="alert">
          <p>{es.checkout.loadError}</p>
          <button type="button" className="btn" onClick={() => void cart.refetch()}>
            {es.checkout.retry}
          </button>
        </div>
      )}
      {cart.data !== undefined && cart.data.items.length === 0 && (
        <OrnateCard className="checkout-empty-card">
          <div className="checkout-empty">
            {/* T-E7-88: the empty cart's sleeping chibi, as in the cart panel; decorative, the text says it. */}
            <LazyChibi mood="asleep" pose="cart" className="checkout-empty-chibi" />
            <p className="checkout-empty-title">{es.checkout.empty}</p>
            <p>{es.checkout.emptyHint}</p>
            <Link to="/" className="btn">
              {es.checkout.goShopping}
            </Link>
          </div>
        </OrnateCard>
      )}
      {cart.data !== undefined && cart.data.items.length > 0 && (
        <CheckoutWizard
          cart={cart.data}
          steps={steps}
          onLeave={() => {
            setLeaving(true);
          }}
        />
      )}
    </main>
  );
}
