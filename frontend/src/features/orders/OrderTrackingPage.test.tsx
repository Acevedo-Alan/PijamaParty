import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../../api/client.ts";
import type { components } from "../../api/schema.d.ts";
import { es } from "../../i18n/es.ts";
import { answer, headerRead, withHeader } from "../../test/catalogApi.ts";
import { forgetMotionPreference, preferReducedMotion } from "../../test/reducedMotion.ts";
import { renderRoute } from "../../test/renderRoute.tsx";
import { clearStoreContact, setStoreContact } from "../../test/storeContact.ts";
import ordersCss from "./orders.css?raw";
import { FORM_LIMIT_MS } from "./CardPanel.tsx";
import { goToPayment, reloadPage } from "./redirect.ts";

vi.mock("./redirect.ts", () => ({ goToPayment: vi.fn(), reloadPage: vi.fn() }));

/** How MercadoPago's stand-in behaves: ready at once, never ready, or broken (T-E7-149). */
const sdk = vi.hoisted(() => ({ form: "ready" }));

/**
 * MercadoPago's card form (T-E3-29) needs its SDK from the internet; here a stand-in that is ready at once and whose
 * button submits what the real form gives for a test card. Like the real one, it is finished once its submit resolves:
 * only a new form takes another card.
 */
vi.mock("@mercadopago/sdk-react", async () => {
  const { useEffect, useState } = await import("react");
  return {
    initMercadoPago: vi.fn(),
    CardPayment: ({
      onSubmit,
      onReady,
      onError,
    }: {
      onSubmit: (form: unknown, additionalData?: unknown) => Promise<void>;
      onReady?: () => void;
      onError?: (error: { type: string }) => void;
    }) => {
      const [finished, setFinished] = useState(false);
      useEffect(() => {
        if (sdk.form === "ready") {
          onReady?.();
        } else if (sdk.form === "broken") {
          onError?.({ type: "critical" });
        }
      }, [onReady, onError]);
      if (finished) {
        return <p>Formulario de tarjeta enviado</p>;
      }
      return (
        <button
          type="button"
          onClick={() =>
            void onSubmit(
              {
                token: "card-token-1",
                issuer_id: "310",
                payment_method_id: "visa",
                transaction_amount: 40500,
                installments: 3,
                payer: {
                  email: "otra@example.com",
                  identification: { type: "DNI", number: "12345678" },
                },
              },
              {
                bin: "45099535",
                lastFourDigits: "3704",
                paymentTypeId: "credit_card",
              },
            ).then(() => {
              setFinished(true);
            })
          }
        >
          Pagar con la tarjeta de prueba
        </button>
      );
    },
  };
});

type TrackedOrderResponse = components["schemas"]["TrackedOrderResponse"];

const TOKEN = "a".repeat(43);
const PAYMENT_URL =
  "https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=1";

function trackedOrder(
  overrides: Partial<TrackedOrderResponse> = {},
): TrackedOrderResponse {
  return {
    number: 1001,
    status: "AWAITING_PAYMENT",
    createdAt: "2026-10-13T17:00:00Z",
    buyerFirstName: "Ana",
    items: [
      {
        sku: "PP-MROSA",
        productName: "Pijama Luna",
        size: "M",
        color: "Rosa",
        quantity: 2,
        unitPriceCents: 2_000_000,
        lineTotalCents: 4_000_000,
      },
    ],
    subtotalCents: 4_000_000,
    discountCents: 400_000,
    couponCode: "PIJAMA10",
    shippingCents: 450_000,
    totalCents: 4_050_000,
    city: "Rosario",
    province: "SANTA_FE",
    reservationExpiresAt: "2026-10-13T17:30:00Z",
    shipmentTrackingNumber: null,
    canRetryPayment: true,
    ...overrides,
  };
}

/** Answers the tracked order calls in order (the last one repeats); the header's cart is empty. */
function stubOrder(...answers: unknown[]) {
  const queue = [...answers];
  return vi
    .spyOn(api, "GET")
    .mockImplementation(
      withHeader((path: string) =>
        Promise.resolve(
          headerRead(path) ?? (queue.length > 1 ? queue.shift() : queue[0]),
        ),
      ),
    );
}

const pay = () => screen.getByRole("button", { name: es.tracking.pay });

const PROVIDERS = "/api/checkout/payment-providers";

/** The order's reads in order (the last one repeats), and the card form's public key. */
function stubOrderAndKey(key: string | null, ...answers: unknown[]) {
  return stubOrderAndCardForm({ key, accountEnabled: false }, ...answers);
}

function stubOrderAndCardForm(settings: { key: string | null; accountEnabled: boolean }, ...answers: unknown[]) {
  const { key, accountEnabled } = settings;
  const queue = [...answers];
  return vi
    .spyOn(api, "GET")
    .mockImplementation(
      withHeader((path: string) =>
        Promise.resolve(
          path === PROVIDERS
            ? answer(200, {
                providers: ["MERCADOPAGO"],
                mercadoPagoPublicKey: key,
                mercadoPagoAccountEnabled: accountEnabled,
              })
            : (headerRead(path) ??
                (queue.length > 1 ? queue.shift() : queue[0])),
        ),
      ),
    );
}

/** "Pagar" on a MercadoPago order opens the card form on the page; then the given card answer. */
function stubPayOnSite(cardAnswer: unknown) {
  return vi
    .spyOn(api, "POST")
    .mockImplementation(((path: string) =>
      Promise.resolve(
        path === "/api/orders/{token}/retry-payment"
          ? answer(200, { paymentUrl: null, payOnSite: true })
          : cardAnswer,
      )) as never);
}

/** T-E7-50: the chibi beside the payment's message, if any. */
const payChibi = () =>
  document.querySelector(".tracking-pay-feedback svg.chibi");

const sendCard = async () => {
  await userEvent.click(
    await screen.findByRole("button", {
      name: "Pagar con la tarjeta de prueba",
    }),
  );
};

describe("tracking link (UC-14, T-E3-08)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(goToPayment).mockClear();
  });

  it("given a buyer back without paying, when it opens its tracking link, then the order shows pending with the option to retry", async () => {
    const get = stubOrder(answer(200, trackedOrder()));

    renderRoute(`/pedido/${TOKEN}`);

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: es.tracking.title(1001),
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(es.tracking.greeting("Ana"))).toBeInTheDocument();
    expect(
      screen.getByText(es.tracking.statuses.AWAITING_PAYMENT),
    ).toBeInTheDocument();
    expect(
      screen.getByText(es.tracking.reservedUntil("14:30")),
    ).toBeInTheDocument();
    expect(pay()).toBeEnabled();
    expect(get).toHaveBeenCalledWith(
      "/api/orders/{token}",
      expect.objectContaining({
        params: { path: { token: TOKEN } },
      }),
    );
  });

  it("given an order, when its tracking link opens, then its items, amounts and destination are shown", async () => {
    stubOrder(answer(200, trackedOrder()));

    renderRoute(`/pedido/${TOKEN}`);

    expect(await screen.findByText("Pijama Luna")).toBeInTheDocument();
    expect(
      screen.getByText(es.checkout.itemDetail("Rosa", "Talle M")),
    ).toBeInTheDocument();
    expect(screen.getByText(es.checkout.itemQuantity(2))).toBeInTheDocument();
    expect(
      screen.getByText(es.tracking.discountWith("PIJAMA10")),
    ).toBeInTheDocument();
    expect(
      within(
        screen.getByRole("complementary", { name: es.checkout.summaryTitle }),
      ).getByText(/^\$\s40\.500$/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(es.tracking.shipTo("Rosario", "Santa Fe")),
    ).toBeInTheDocument();
  });

  it("given a pending order, when the page opens, then there is no chibi: only a paid order celebrates (T-E7-48)", async () => {
    stubOrder(answer(200, trackedOrder()));
    renderRoute(`/pedido/${TOKEN}`);

    await screen.findByRole("button", { name: es.tracking.pay });
    expect(document.querySelector("svg.chibi")).toBeNull();
  });

  it("given a pending order, when the buyer taps pay, then it is sent to the payment provider", async () => {
    stubOrder(answer(200, trackedOrder()));
    const post = vi
      .spyOn(api, "POST")
      .mockResolvedValue(answer(200, { paymentUrl: PAYMENT_URL }));
    renderRoute(`/pedido/${TOKEN}`);

    await userEvent.click(
      await screen.findByRole("button", { name: es.tracking.pay }),
    );

    expect(post).toHaveBeenCalledWith("/api/orders/{token}/retry-payment", {
      params: { path: { token: TOKEN } },
      fetch: expect.any(Function) as unknown,
    });
    expect(goToPayment).toHaveBeenCalledWith(PAYMENT_URL);
  });

  it("given a MercadoPago order, when the buyer taps pay, then the card form opens on the page without leaving the store", async () => {
    stubOrderAndKey("TEST-key", answer(200, trackedOrder()));
    stubPayOnSite(answer(200, { status: "APPROVED", rejection: null }));
    renderRoute(`/pedido/${TOKEN}`);

    await userEvent.click(
      await screen.findByRole("button", { name: es.tracking.pay }),
    );

    expect(
      await screen.findByRole("heading", { name: es.tracking.card.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(es.tracking.card.safety)).toBeInTheDocument();
    expect(goToPayment).not.toHaveBeenCalled();
  });

  it("given a MercadoPago order just placed, when its page opens, then the card form is open at once", async () => {
    stubOrderAndKey("TEST-key", answer(200, trackedOrder()));
    renderRoute(`/pedido/${TOKEN}`, { state: { payOnSite: true } });

    expect(
      await screen.findByRole("heading", { name: es.tracking.card.title }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: es.tracking.pay }),
    ).not.toBeInTheDocument();
  });

  it("given an approved card, when it is sent, then it is charged with a key per submit, never an amount, and the paid order shows", async () => {
    stubOrderAndKey(
      "TEST-key",
      answer(200, trackedOrder()),
      answer(200, trackedOrder({ status: "PAID", canRetryPayment: false })),
    );
    const post = stubPayOnSite(
      answer(200, { status: "APPROVED", rejection: null }),
    );
    renderRoute(`/pedido/${TOKEN}`, { state: { payOnSite: true } });

    await sendCard();

    expect(
      await screen.findByText(es.tracking.statuses.PAID),
    ).toBeInTheDocument();
    const [path, options] = post.mock.calls[0] as unknown as [
      string,
      { params: { header: Record<string, string> }; body: unknown },
    ];
    expect(path).toBe("/api/orders/{token}/card-payment");
    expect(options.params.header["Idempotency-Key"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(options.body).toEqual({
      cardToken: "card-token-1",
      paymentMethodId: "visa",
      paymentType: "credit_card",
      issuerId: "310",
      installments: 3,
      identificationType: "DNI",
      identificationNumber: "12345678",
    });
  });

  it.each(Object.keys(es.tracking.card.rejections) as (keyof typeof es.tracking.card.rejections)[])(
    "given a card rejected for %s, when it is sent, then the page says what to do without codes (T-E3-40)",
    async (rejection) => {
      stubOrderAndKey("TEST-key", answer(200, trackedOrder()));
      stubPayOnSite(answer(200, { status: "REJECTED", rejection }));
      renderRoute(`/pedido/${TOKEN}`, { state: { payOnSite: true } });

      await sendCard();

      const text = es.tracking.card.rejections[rejection];
      expect(await screen.findByText(text)).toBeInTheDocument();
      expect(text).not.toMatch(/fraude|_|riesgo/i);
    },
  );

  it.each([
    [false, es.tracking.card.rejections.HIGH_RISK, /Escribinos por WhatsApp y lo resolvemos/],
    [true, es.tracking.card.highRiskWithAccount, /probá con tu cuenta de Mercado Pago o escribinos/],
  ])(
    "given a card stopped for security and the MercadoPago account button switched on: %s, when it is told, then it offers only what the store has (T-E3-44)",
    async (accountEnabled, text, way) => {
      setStoreContact({ whatsAppNumber: "5493424000000" });
      stubOrderAndCardForm({ key: "TEST-key", accountEnabled }, answer(200, trackedOrder()));
      stubPayOnSite(answer(200, { status: "REJECTED", rejection: "HIGH_RISK" }));
      renderRoute(`/pedido/${TOKEN}`, { state: { payOnSite: true } });

      await sendCard();

      expect(await screen.findByText(text)).toBeInTheDocument();
      expect(text).toMatch(/No insistas con otra tarjeta/);
      expect(text).toMatch(way);
      expect(/cuenta de Mercado Pago/.test(text)).toBe(accountEnabled);
      const feedback = screen.getByText(text).closest(".tracking-pay-message");
      expect(feedback?.querySelector("a")).toHaveAttribute("href", expect.stringContaining("wa.me/5493424000000"));
    },
  );

  it("given a card without funds, when it is sent, then the page says so and the form stays for another card", async () => {
    stubOrderAndKey("TEST-key", answer(200, trackedOrder()));
    stubPayOnSite(
      answer(200, { status: "REJECTED", rejection: "INSUFFICIENT_FUNDS" }),
    );
    renderRoute(`/pedido/${TOKEN}`, { state: { payOnSite: true } });

    await sendCard();

    expect(
      await screen.findByText(es.tracking.card.rejections.INSUFFICIENT_FUNDS),
    ).toBeInTheDocument();
    expect(
      screen
        .getByText(es.tracking.card.rejections.INSUFFICIENT_FUNDS)
        .closest(".alert-box"),
    ).not.toBeNull();
    expect(
      screen.getByRole("button", { name: "Pagar con la tarjeta de prueba" }),
    ).toBeInTheDocument();
  });

  it("given a card left in review, when it is sent, then the page says the payment is in review", async () => {
    stubOrderAndKey("TEST-key", answer(200, trackedOrder()));
    stubPayOnSite(answer(200, { status: "IN_PROCESS", rejection: null }));
    renderRoute(`/pedido/${TOKEN}`, { state: { payOnSite: true } });

    await sendCard();

    expect(
      await screen.findByText(es.tracking.card.inProcess),
    ).toBeInTheDocument();
  });

  it("given the card form open, when nothing is under way, then there is no chibi beside it (T-E7-50)", async () => {
    stubOrderAndKey("TEST-key", answer(200, trackedOrder()));
    renderRoute(`/pedido/${TOKEN}`, { state: { payOnSite: true } });

    await screen.findByRole("button", {
      name: "Pagar con la tarjeta de prueba",
    });
    expect(payChibi()).toBeNull();
  });

  it('given a card sent, when the API has not answered yet, then the chibi waits with its stars beside "Procesando tu pago…" (T-E7-50)', async () => {
    stubOrderAndKey("TEST-key", answer(200, trackedOrder()));
    vi.spyOn(api, "POST").mockImplementation(
      (() => new Promise(() => undefined)) as never,
    );
    renderRoute(`/pedido/${TOKEN}`, { state: { payOnSite: true } });

    await sendCard();

    const charging = await screen.findByText(es.tracking.card.charging);
    expect(charging).toHaveAttribute("role", "status");
    expect(payChibi()).toHaveAttribute("data-mood", "waiting");
    expect(payChibi()).toHaveAttribute("data-pose", "paying");
    expect(payChibi()).toHaveAttribute("aria-hidden", "true");
    expect(payChibi()?.querySelectorAll(".chibi-orbit path")).toHaveLength(3);
  });

  it("given a card left in review, when the API answers, then the chibi keeps waiting beside the message (T-E7-50)", async () => {
    stubOrderAndKey("TEST-key", answer(200, trackedOrder()));
    stubPayOnSite(answer(200, { status: "IN_PROCESS", rejection: null }));
    renderRoute(`/pedido/${TOKEN}`, { state: { payOnSite: true } });

    await sendCard();

    await screen.findByText(es.tracking.card.inProcess);
    expect(payChibi()).toHaveAttribute("data-mood", "waiting");
  });

  it("given a rejected card, when the API answers, then the chibi is sad beside the reason and the form stays (T-E7-50)", async () => {
    stubOrderAndKey("TEST-key", answer(200, trackedOrder()));
    stubPayOnSite(
      answer(200, { status: "REJECTED", rejection: "INSUFFICIENT_FUNDS" }),
    );
    renderRoute(`/pedido/${TOKEN}`, { state: { payOnSite: true } });

    await sendCard();

    await screen.findByText(es.tracking.card.rejections.INSUFFICIENT_FUNDS);
    expect(payChibi()).toHaveAttribute("data-mood", "error");
    expect(payChibi()?.querySelector(".chibi-orbit")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Pagar con la tarjeta de prueba" }),
    ).toBeInTheDocument();
  });

  it('given an approved return, when the pending order opens, then the chibi waits beside "Estamos confirmando tu pago" (T-E7-50)', async () => {
    stubOrder(answer(200, trackedOrder()));
    renderRoute(`/pedido/${TOKEN}`, { state: { paymentApproved: true } });

    await screen.findByText(es.tracking.confirmingPayment);
    expect(payChibi()).toHaveAttribute("data-mood", "waiting");
    expect(payChibi()).toHaveAttribute("data-pose", "paying");
  });

  it("given a store without the card form configured, when it should open, then the page says card payment is unavailable", async () => {
    stubOrderAndKey(null, answer(200, trackedOrder()));
    renderRoute(`/pedido/${TOKEN}`, { state: { payOnSite: true } });

    expect(
      await screen.findByText(es.tracking.card.unavailable),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Pagar con la tarjeta de prueba" }),
    ).not.toBeInTheDocument();
  });

  it("given the payment provider down, when the buyer taps pay, then it is asked to try again in a moment and stays", async () => {
    stubOrder(answer(200, trackedOrder()));
    vi.spyOn(api, "POST").mockResolvedValue(answer(503));
    renderRoute(`/pedido/${TOKEN}`);

    await userEvent.click(
      await screen.findByRole("button", { name: es.tracking.pay }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      es.tracking.providerUnavailable,
    );
    expect(goToPayment).not.toHaveBeenCalled();
    expect(pay()).toBeEnabled();
  });

  it("given a payment retry the provider does not answer, when the error shows, then it is an alert box with a warning icon", async () => {
    stubOrder(answer(200, trackedOrder()));
    vi.spyOn(api, "POST").mockResolvedValue(answer(503));
    renderRoute(`/pedido/${TOKEN}`);

    await userEvent.click(
      await screen.findByRole("button", { name: es.tracking.pay }),
    );

    const box = (
      await screen.findByText(es.tracking.providerUnavailable)
    ).closest(".alert-box");
    expect(box).not.toBeNull();
    expect(box?.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  });

  it("given an item whose product has a photo, when the tracking link opens, then the item shows its thumbnail", async () => {
    const photo = {
      placeholder: "data:image/webp;base64,UklGRg==",
      files: [{ width: 400, url: "/uploads/luna-rosa-400.webp" }],
    };
    const [item] = trackedOrder().items ?? [];
    stubOrder(
      answer(200, trackedOrder({ items: [{ ...item, image: photo }] })),
    );

    renderRoute(`/pedido/${TOKEN}`);

    expect(
      await screen.findByRole("img", {
        name: es.cart.photoAlt("Pijama Luna", "Rosa"),
      }),
    ).toHaveAttribute("src", "/uploads/luna-rosa-400.webp");
  });

  it("given an item whose product has no photo, when the tracking link opens, then the item shows the placeholder", async () => {
    stubOrder(answer(200, trackedOrder()));

    renderRoute(`/pedido/${TOKEN}`);

    const name = await screen.findByText("Pijama Luna");
    expect(
      name.closest("li")?.querySelector(".ph"),
    ).not.toBeNull();
    expect(
      screen.queryByRole("img", {
        name: es.cart.photoAlt("Pijama Luna", "Rosa"),
      }),
    ).not.toBeInTheDocument();
  });

  it('given an order of "alan" in "santa fe", when the tracking link opens, then it greets "Alan" and ships to "Santa Fe"', async () => {
    stubOrder(
      answer(200, trackedOrder({ buyerFirstName: "alan", city: "santa fe" })),
    );

    renderRoute(`/pedido/${TOKEN}`);

    expect(
      await screen.findByText(es.tracking.greeting("Alan")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(es.tracking.shipTo("Santa Fe", "Santa Fe")),
    ).toBeInTheDocument();
  });

  it("given an order whose reservation ended meanwhile, when the buyer taps pay, then the order is read again and says so", async () => {
    stubOrder(
      answer(200, trackedOrder()),
      answer(200, trackedOrder({ status: "EXPIRED", canRetryPayment: false })),
    );
    vi.spyOn(api, "POST").mockResolvedValue(answer(409));
    renderRoute(`/pedido/${TOKEN}`);

    await userEvent.click(
      await screen.findByRole("button", { name: es.tracking.pay }),
    );

    expect(
      await screen.findByText(es.tracking.statuses.EXPIRED),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: es.tracking.pay }),
    ).not.toBeInTheDocument();
    expect(goToPayment).not.toHaveBeenCalled();
  });

  it("given an order awaiting payment whose reservation is over, when its link opens, then it says so without paying", async () => {
    stubOrder(answer(200, trackedOrder({ canRetryPayment: false })));

    renderRoute(`/pedido/${TOKEN}`);

    expect(
      await screen.findByText(es.tracking.reservationOver),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: es.tracking.pay }),
    ).not.toBeInTheDocument();
  });

  it("given a shipped order, when its link opens, then it shows the shipment tracking number and no payment", async () => {
    stubOrder(
      answer(
        200,
        trackedOrder({
          status: "SHIPPED",
          canRetryPayment: false,
          shipmentTrackingNumber: "CA123456789AR",
        }),
      ),
    );

    renderRoute(`/pedido/${TOKEN}`);

    expect(await screen.findByText("CA123456789AR")).toBeInTheDocument();
    expect(screen.getByText(es.tracking.shipment)).toBeInTheDocument();
    expect(screen.getByText(es.tracking.statuses.SHIPPED)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: es.tracking.pay }),
    ).not.toBeInTheDocument();
  });

  it("given a token of no order, when its link opens, then the order is not found with a way back to the store", async () => {
    stubOrder(answer(404));

    renderRoute(`/pedido/${TOKEN}`);

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: es.tracking.notFoundTitle,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: es.tracking.backToStore }),
    ).toHaveAttribute("href", "/");
  });
});

describe("the purchase confirmation (T-E7-44)", () => {
  const paidOrder = (overrides: Partial<TrackedOrderResponse> = {}) =>
    trackedOrder({
      status: "PAID",
      canRetryPayment: false,
      buyerFirstName: "alan",
      city: "santa fe",
      ...overrides,
    });

  afterEach(() => {
    vi.restoreAllMocks();
    clearStoreContact();
    Reflect.deleteProperty(navigator, "clipboard");
  });

  const step = (name: string) => screen.getByText(name).closest("li");
  /** T-E7-73: a line of "Entrega", read whole, as its bold parts split it. */
  const deliveryLine = (text: string) =>
    screen.queryByText(
      (_, element) => element?.tagName === "LI" && element.textContent === text,
    );
  const SANTA_FE_DAYS =
    "Llega en 1 a 3 días hábiles desde que se acreditó el pago.";
  const ELSEWHERE_DAYS =
    "Llega en 3 a 7 días hábiles desde que se acreditó el pago.";

  it("given a paid order, when the page opens, then the chibi celebrates with the check as a seal, both hidden from screen readers (T-E7-48)", async () => {
    stubOrder(answer(200, paidOrder()));

    renderRoute(`/pedido/${TOKEN}`);

    const heading = await screen.findByRole("heading", {
      level: 1,
      name: es.tracking.paid.thanks("Alan"),
    });
    const stage = heading.parentElement?.querySelector(".tracking-paid-chibi");
    const chibi = stage?.querySelector("svg.chibi");
    expect(chibi).toHaveAttribute("data-mood", "success");
    expect(chibi).toHaveAttribute("data-pose", "paid");
    expect(chibi).toHaveAttribute("aria-hidden", "true");
    expect(chibi?.querySelectorAll(".chibi-confetti path")).toHaveLength(6);
    expect(stage?.querySelector(".tracking-paid-check")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });

  describe("the purchase celebration (T-E7-78)", () => {
    afterEach(() => {
      forgetMotionPreference();
    });

    /** The burst behind the chibi of the paid header, once the page shows the order. */
    async function burst() {
      const heading = await screen.findByRole("heading", {
        level: 1,
        name: es.tracking.paid.thanks("Alan"),
      });
      return heading.parentElement?.querySelector(
        ".tracking-paid-chibi .paid-celebration",
      );
    }

    it("given an order in PAID never shown in this browser, when the page opens, then stars and moons burst from behind the chibi, hidden from screen readers", async () => {
      stubOrder(answer(200, paidOrder()));

      renderRoute(`/pedido/${TOKEN}`);

      const celebration = await burst();
      expect(celebration).toHaveAttribute("aria-hidden", "true");
      expect(celebration?.querySelectorAll("svg")).toHaveLength(14);
      // Behind the chibi: it comes first, so the drawing paints over it.
      expect(celebration?.nextElementSibling).toHaveClass("chibi");
    });

    it("given the same order opened again in this browser, when the page opens, then there is no burst", async () => {
      stubOrder(answer(200, paidOrder()), answer(200, paidOrder()));
      const first = renderRoute(`/pedido/${TOKEN}`);
      expect(await burst()).not.toBeNull();
      first.unmount();

      renderRoute(`/pedido/${TOKEN}`);

      expect(await burst()).toBeNull();
    });

    it("given an order already in PREPARING, when the page opens, then there is no burst", async () => {
      stubOrder(answer(200, paidOrder({ status: "PREPARING" })));

      renderRoute(`/pedido/${TOKEN}`);

      expect(await burst()).toBeNull();
    });

    it("given reduced motion, when a paid order opens, then there is no burst and the chibi still celebrates", async () => {
      preferReducedMotion(true);
      stubOrder(answer(200, paidOrder()));

      renderRoute(`/pedido/${TOKEN}`);

      expect(await burst()).toBeNull();
      expect(document.querySelector(".tracking-paid-chibi svg.chibi")).toHaveAttribute(
        "data-mood",
        "success",
      );
    });

    it("given the burst, when its styles are read, then it starts at the chibi's middle and never takes a click", () => {
      expect(ordersCss).toMatch(/\.paid-celebration \{[^}]*pointer-events: none;/);
      expect(ordersCss).toMatch(/\.paid-celebration-piece \{[^}]*position: absolute;/);
    });
  });

  it('given a paid order of "alan", when the page opens, then it thanks the buyer with the order number and "Pagado" as the current step', async () => {
    stubOrder(answer(200, paidOrder()));

    renderRoute(`/pedido/${TOKEN}`);

    const heading = await screen.findByRole("heading", {
      level: 1,
      name: es.tracking.paid.thanks("Alan"),
    });
    // T-E7-52: the celebrating kaomoji is drawn after the heading, outside its name.
    expect(heading).toHaveAttribute("data-kaomoji", es.kaomoji.paid);
    expect(screen.getByText(es.tracking.paid.lines.PAID)).toBeInTheDocument();
    expect(screen.getByText(es.tracking.title(1001))).toBeInTheDocument();
    expect(
      screen.queryByText(es.tracking.greeting("Alan")),
    ).not.toBeInTheDocument();
    expect(step(es.tracking.statuses.PAID)).toHaveAttribute(
      "aria-current",
      "step",
    );
    expect(step(es.tracking.statuses.PREPARING)).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("given a pending, cancelled or expired order, when the page opens, then it does not thank the buyer", async () => {
    stubOrder(
      answer(200, trackedOrder({ status: "EXPIRED", canRetryPayment: false })),
    );

    renderRoute(`/pedido/${TOKEN}`);

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: es.tracking.title(1001),
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Gracias por tu compra/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("list", { name: es.tracking.paid.progress }),
    ).not.toBeInTheDocument();
  });

  it("given a shipped order, when the progress is read, then paid and preparing are completed and shipped is current", async () => {
    stubOrder(
      answer(
        200,
        paidOrder({
          status: "SHIPPED",
          shipmentTrackingNumber: "CA123456789AR",
        }),
      ),
    );

    renderRoute(`/pedido/${TOKEN}`);

    await screen.findByRole("list", { name: es.tracking.paid.progress });
    expect(step(es.tracking.statuses.PAID)).toHaveTextContent(
      es.tracking.paid.completed,
    );
    expect(step(es.tracking.statuses.PREPARING)).toHaveTextContent(
      es.tracking.paid.completed,
    );
    expect(step(es.tracking.statuses.SHIPPED)).toHaveAttribute(
      "aria-current",
      "step",
    );
    expect(step(es.tracking.statuses.DELIVERED)).not.toHaveAttribute(
      "aria-current",
    );
    expect(step(es.tracking.statuses.DELIVERED)).not.toHaveTextContent(
      es.tracking.paid.completed,
    );
    expect(
      screen.getByText(es.tracking.paid.lines.SHIPPED),
    ).toBeInTheDocument();
    expect(deliveryLine(SANTA_FE_DAYS)).not.toBeInTheDocument();
  });

  it("given a paid order to Santa Fe, when the page opens, then delivery is by Correo Argentino in 1 to 3 working days", async () => {
    stubOrder(answer(200, paidOrder()));

    renderRoute(`/pedido/${TOKEN}`);

    await screen.findByRole("region", { name: es.tracking.paid.delivery });
    expect(
      deliveryLine("Correo Argentino a domicilio en Santa Fe, Santa Fe"),
    ).toBeInTheDocument();
    expect(deliveryLine(SANTA_FE_DAYS)).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(es.tracking.emailCorrection.sent)),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(es.tracking.shipTo("Santa Fe", "Santa Fe")),
    ).not.toBeInTheDocument();
  });

  it("given a paid order to Córdoba, when the page opens, then delivery takes 3 to 7 working days", async () => {
    stubOrder(answer(200, paidOrder({ city: "córdoba", province: "CORDOBA" })));

    renderRoute(`/pedido/${TOKEN}`);

    await screen.findByRole("region", { name: es.tracking.paid.delivery });
    expect(deliveryLine(ELSEWHERE_DAYS)).toBeInTheDocument();
    expect(deliveryLine(SANTA_FE_DAYS)).not.toBeInTheDocument();
  });

  it('given the clipboard, when "Copiar" is pressed, then the order number is copied and the button says so', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    stubOrder(answer(200, paidOrder()));

    renderRoute(`/pedido/${TOKEN}`);
    await userEvent.click(
      await screen.findByRole("button", {
        name: es.tracking.paid.copyLabel(1001),
      }),
    );

    expect(writeText).toHaveBeenCalledWith("#1001");
    expect(
      await screen.findByRole("button", { name: es.tracking.paid.copied }),
    ).toBeInTheDocument();
  });

  it('given a browser without the clipboard, when the page opens, then there is no "Copiar"', async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: undefined,
      configurable: true,
    });
    stubOrder(answer(200, paidOrder()));

    renderRoute(`/pedido/${TOKEN}`);

    await screen.findByText(es.tracking.title(1001));
    expect(
      screen.queryByRole("button", { name: es.tracking.paid.copyLabel(1001) }),
    ).not.toBeInTheDocument();
  });

  it("given the store WhatsApp and Instagram, when the page opens, then WhatsApp carries the order number and the closing links the store and Instagram", async () => {
    setStoreContact({
      whatsAppNumber: "5493425304507",
      instagramUrl: "https://www.instagram.com/pijamaparty.zzz/",
    });
    stubOrder(answer(200, paidOrder()));

    renderRoute(`/pedido/${TOKEN}`);

    const whatsApp = await screen.findByRole("link", {
      name: es.tracking.whatsApp,
    });
    expect(whatsApp).toHaveAttribute(
      "href",
      `https://wa.me/5493425304507?text=${encodeURIComponent(es.tracking.whatsAppMessage(1001))}`,
    );
    expect(whatsApp).toHaveAttribute("target", "_blank");
    // T-E7-73: offered after what was bought
    expect(
      screen.getByRole("complementary", { name: es.checkout.summaryTitle })
        .nextElementSibling,
    ).toBe(whatsApp);
    expect(
      screen.getByRole("link", { name: es.tracking.instagram }),
    ).toHaveAttribute("href", "https://www.instagram.com/pijamaparty.zzz/");
    expect(
      screen.getByRole("link", { name: es.tracking.keepLooking }),
    ).toHaveAttribute("href", "/");
  });

  it("given a store without WhatsApp or Instagram, when the page opens, then neither link shows", async () => {
    stubOrder(answer(200, paidOrder()));

    renderRoute(`/pedido/${TOKEN}`);

    await screen.findByText(es.tracking.title(1001));
    expect(
      screen.queryByRole("link", { name: es.tracking.whatsApp }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: es.tracking.instagram }),
    ).not.toBeInTheDocument();
  });
});

describe("the payment, in the store's look (T-E7-149)", () => {
  const callsTo = (get: { mock: { calls: unknown[][] } }, path: string) => get.mock.calls.filter((call) => call[0] === path);
  const soon = (ms: number) => new Date(Date.now() + ms).toISOString();
  const steps = () => screen.queryByRole("list", { name: es.checkout.steps });
  const visible = (text: string) => screen.queryByText((_, element) => element?.tagName === "P" && element.textContent === text);

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.mocked(reloadPage).mockClear();
    clearStoreContact();
    sdk.form = "ready";
    Reflect.deleteProperty(window, "MercadoPago");
  });

  /** The page with only its timers under control, once the order shows. */
  async function open(state?: unknown) {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderRoute(`/pedido/${TOKEN}`, state === undefined ? undefined : { state });
    await screen.findByRole("heading", { level: 1 });
  }
  const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

  it("given an order awaiting payment, when it shows, then Pago is the current step; once paid the steps are gone", async () => {
    stubOrder(answer(200, trackedOrder()));
    const { unmount } = renderRoute(`/pedido/${TOKEN}`);
    await screen.findByRole("heading", { level: 1 });

    const current = within(screen.getByRole("list", { name: es.checkout.steps })).getAllByRole("listitem").filter((step) => step.getAttribute("aria-current") === "step");
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent(es.tracking.steps.payment);
    unmount();

    stubOrder(answer(200, trackedOrder({ status: "PAID", canRetryPayment: false })));
    renderRoute(`/pedido/${TOKEN}`);
    await screen.findByRole("list", { name: es.tracking.paid.progress });
    expect(steps()).not.toBeInTheDocument();
  });

  it("given the reservation's end, when time passes, then the seconds count down in sight and only the minutes are announced", async () => {
    stubOrder(answer(200, trackedOrder({ reservationExpiresAt: soon(125_500) })));
    await open();

    const minutes = screen.getByText(es.tracking.reservedForMinutes(3));
    expect(minutes).toHaveAttribute("aria-live", "polite");
    const countdown = screen.getByText(/^\d\d:\d\d$/);
    expect(countdown.closest("[aria-hidden]")).not.toBeNull();
    const before = countdown.textContent;
    await pass(10_000);
    expect(countdown.textContent).not.toBe(before);
    expect(countdown.textContent).toMatch(/^01:5\d$/);
    expect(minutes).toHaveTextContent(es.tracking.reservedForMinutes(2));
  });

  it("given the time is up, when the server says the order can no longer be paid, then the reservation is over and leads to the cart", async () => {
    stubOrder(
      answer(200, trackedOrder({ reservationExpiresAt: soon(3_000) })),
      answer(200, trackedOrder({ canRetryPayment: false })),
    );
    await open();
    await pass(5_000);

    expect(await screen.findByRole("heading", { name: es.tracking.reservationOverTitle })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: es.tracking.pay })).not.toBeInTheDocument();
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole("button", { name: es.tracking.backToCart }));
    expect(await screen.findByRole("dialog", { name: new RegExp(es.cart.title) })).toBeInTheDocument();
  });

  it("given a device whose clock is wrong, when the server still takes the payment, then it can be paid and the hour shows", async () => {
    const get = stubOrder(answer(200, trackedOrder({ reservationExpiresAt: "2026-10-13T17:30:00Z" })));
    await open();
    const reads = () => callsTo(get, "/api/orders/{token}").length;
    await pass(30_000);

    expect(visible(es.tracking.reservedUntil("14:30"))).toBeInTheDocument();
    expect(pay()).toBeEnabled();
    expect(reads()).toBe(1);
  });

  it("given a card being charged, when the time is up, then the order is not read again until the answer", async () => {
    const get = stubOrderAndKey("TEST-key", answer(200, trackedOrder({ reservationExpiresAt: soon(4_000) })));
    vi.spyOn(api, "POST").mockImplementation((() => new Promise(() => undefined)) as never);
    await open({ payOnSite: true });
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(await screen.findByRole("button", { name: "Pagar con la tarjeta de prueba" }));
    await pass(20_000);

    expect(screen.getByText(es.tracking.card.charging)).toBeInTheDocument();
    expect(callsTo(get, "/api/orders/{token}")).toHaveLength(1);
  });

  it("given a payment in review, when the order can no longer be paid, then the page keeps saying it is in review", async () => {
    stubOrderAndKey("TEST-key", answer(200, trackedOrder()), answer(200, trackedOrder({ canRetryPayment: false })));
    stubPayOnSite(answer(200, { status: "IN_PROCESS", rejection: null }));
    renderRoute(`/pedido/${TOKEN}`, { state: { payOnSite: true } });
    await sendCard();

    expect(await screen.findByText(es.tracking.card.inProcess)).toBeInTheDocument();
    expect(screen.queryByText(es.tracking.reservationOverTitle)).not.toBeInTheDocument();
  });

  it("given MercadoPago's form on its way, when it takes more than the limit, then its place is drawn first and then the page says so, with WhatsApp and a retry", async () => {
    setStoreContact({ whatsAppNumber: "5493424000000" });
    sdk.form = "silent";
    stubOrderAndKey("TEST-key", answer(200, trackedOrder()));
    await open({ payOnSite: true });

    expect(await screen.findByText(es.tracking.card.loading)).toBeInTheDocument();
    expect(document.querySelector(".tracking-form-skeleton")).toHaveAttribute("aria-hidden", "true");
    expect(ordersCss).toMatch(/\.tracking-form \{[^}]*min-height: \d+px;/);
    expect(screen.queryByText(es.tracking.card.loadError)).not.toBeInTheDocument();

    await pass(FORM_LIMIT_MS);

    const alert = screen.getByText(es.tracking.card.loadError);
    expect(alert.closest('[role="alert"]')).not.toBeNull();
    expect(document.querySelector(".tracking-form-skeleton")).toBeNull();
    expect(screen.getAllByRole("link", { name: es.tracking.whatsApp }).length).toBeGreaterThan(0);

    // Without MercadoPago's script, only a new page brings it.
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(screen.getByRole("button", { name: es.tracking.retry }));
    expect(reloadPage).toHaveBeenCalledOnce();
  });

  it("given a form that broke, when it is tried again and arrives, then it shows and the message is gone", async () => {
    Object.defineProperty(window, "MercadoPago", { value: {}, configurable: true });
    sdk.form = "broken";
    stubOrderAndKey("TEST-key", answer(200, trackedOrder()));
    renderRoute(`/pedido/${TOKEN}`, { state: { payOnSite: true } });
    await screen.findByText(es.tracking.card.loadError);

    sdk.form = "ready";
    await userEvent.click(screen.getByRole("button", { name: es.tracking.retry }));

    expect(await screen.findByRole("button", { name: "Pagar con la tarjeta de prueba" })).toBeInTheDocument();
    expect(screen.queryByText(es.tracking.card.loadError)).not.toBeInTheDocument();
    expect(reloadPage).not.toHaveBeenCalled();
  });

  it("given a pending order, when its end is read, then Instagram waits for the payment and the receipt is promised for later", async () => {
    setStoreContact({ instagramUrl: "https://www.instagram.com/ejemplo/" });
    stubOrder(answer(200, trackedOrder()));
    renderRoute(`/pedido/${TOKEN}`);

    expect(await screen.findByText(new RegExp(es.tracking.emailCorrection.willSend))).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: es.tracking.instagram })).not.toBeInTheDocument();
    expect(screen.queryByText(new RegExp(es.tracking.keptInOrders))).not.toBeInTheDocument();
  });

  it.each([
    [1001, true],
    [2002, false],
  ])("given a signed-in customer whose orders have #%i, when order #1001 waits for its payment, then it is told it is in Mis pedidos: %s", async (number, told) => {
    const get = vi.spyOn(api, "GET").mockImplementation(
      withHeader(
        (path: string) =>
          Promise.resolve(
            path === "/api/account/orders"
              ? answer(200, { orders: [{ id: "00000000-0000-0000-0000-00000000a001", number, status: "AWAITING_PAYMENT", totalCents: 1, createdAt: "2026-10-13T17:00:00Z" }], hasMore: false })
              : (headerRead(path) ?? answer(200, trackedOrder())),
          ),
        answer(200, { id: "00000000-0000-0000-0000-000000000001", email: "ana@example.com", name: "Ana Pérez" }),
      ),
    );
    renderRoute(`/pedido/${TOKEN}`);
    await screen.findByRole("heading", { level: 1 });
    await vi.waitFor(() => {
      expect(callsTo(get, "/api/account/orders")).not.toHaveLength(0);
    });
    await act(() => Promise.resolve());

    if (told) {
      expect(await screen.findByText(new RegExp(es.tracking.keptInOrders))).toBeInTheDocument();
    } else {
      expect(screen.queryByText(new RegExp(es.tracking.keptInOrders))).not.toBeInTheDocument();
    }
  });
});

describe("email correction (UC-17, T-E3-23)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const openForm = async () => {
    await userEvent.click(
      await screen.findByRole("button", {
        name: es.tracking.emailCorrection.open,
      }),
    );
  };

  const save = async (email: string) => {
    await userEvent.type(
      screen.getByLabelText(es.tracking.emailCorrection.label),
      email,
    );
    await userEvent.click(
      screen.getByRole("button", { name: es.tracking.emailCorrection.save }),
    );
  };

  it("given a paid order, when the buyer corrects its email, then it is told the confirmation was sent again there", async () => {
    stubOrder(
      answer(200, trackedOrder({ status: "PAID", canRetryPayment: false })),
    );
    const patch = vi
      .spyOn(api, "PATCH")
      .mockResolvedValue(answer(200, { confirmationResent: true }));
    renderRoute(`/pedido/${TOKEN}`);

    await openForm();
    await save(" ana.perez@gmail.com ");

    expect(patch).toHaveBeenCalledWith("/api/orders/{token}/email", {
      params: { path: { token: TOKEN } },
      body: { email: "ana.perez@gmail.com" },
    });
    expect(
      (
        await screen.findByText(
          es.tracking.emailCorrection.resent("ana.perez@gmail.com"),
        )
      ).closest('[role="status"]'),
    ).not.toBeNull();
    expect(
      screen.queryByLabelText(es.tracking.emailCorrection.label),
    ).not.toBeInTheDocument();
    // WCAG 2.4.3: focus returns to the button when the form closes
    expect(
      screen.getByRole("button", { name: es.tracking.emailCorrection.open }),
    ).toHaveFocus();
  });

  it("given an order awaiting payment, when the buyer corrects its email, then it is told the confirmation will go there once paid", async () => {
    stubOrder(answer(200, trackedOrder()));
    vi.spyOn(api, "PATCH").mockResolvedValue(
      answer(200, { confirmationResent: false }),
    );
    renderRoute(`/pedido/${TOKEN}`);

    await openForm();
    await save("ana.perez@gmail.com");

    expect(
      await screen.findByText(
        es.tracking.emailCorrection.savedForLater("ana.perez@gmail.com"),
      ),
    ).toBeInTheDocument();
  });

  it("given the form open, when it is still empty, then it cannot be saved", async () => {
    stubOrder(
      answer(200, trackedOrder({ status: "PAID", canRetryPayment: false })),
    );
    renderRoute(`/pedido/${TOKEN}`);

    await openForm();

    expect(
      screen.getByLabelText(es.tracking.emailCorrection.label),
    ).toHaveValue("");
    expect(
      screen.getByRole("button", { name: es.tracking.emailCorrection.save }),
    ).toBeDisabled();
  });

  it("given an email the server refuses, when saved, then the buyer is asked to check it and the form stays", async () => {
    stubOrder(
      answer(200, trackedOrder({ status: "PAID", canRetryPayment: false })),
    );
    vi.spyOn(api, "PATCH").mockResolvedValue(answer(422));
    renderRoute(`/pedido/${TOKEN}`);

    await openForm();
    await save("ana.perez@");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      es.tracking.emailCorrection.invalid,
    );
    expect(
      screen.getByLabelText(es.tracking.emailCorrection.label),
    ).toHaveValue("ana.perez@");
  });

  it("given more than 3 corrections in an hour, when another is saved, then the buyer is asked to try later", async () => {
    stubOrder(
      answer(200, trackedOrder({ status: "PAID", canRetryPayment: false })),
    );
    vi.spyOn(api, "PATCH").mockResolvedValue(answer(429));
    renderRoute(`/pedido/${TOKEN}`);

    await openForm();
    await save("ana.perez@gmail.com");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      es.tracking.emailCorrection.tooManyAttempts,
    );
  });

  it("given an order that expired meanwhile, when the email is saved, then the order is read again and the form is gone", async () => {
    stubOrder(
      answer(200, trackedOrder()),
      answer(200, trackedOrder({ status: "EXPIRED", canRetryPayment: false })),
    );
    vi.spyOn(api, "PATCH").mockResolvedValue(answer(409));
    renderRoute(`/pedido/${TOKEN}`);

    await openForm();
    await save("ana.perez@gmail.com");

    expect(
      await screen.findByText(es.tracking.statuses.EXPIRED),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText(es.tracking.emailCorrection.label),
    ).not.toBeInTheDocument();
  });

  it("given a cancelled or expired order, when its link opens, then the email cannot be corrected", async () => {
    stubOrder(
      answer(
        200,
        trackedOrder({ status: "CANCELLED", canRetryPayment: false }),
      ),
    );

    renderRoute(`/pedido/${TOKEN}`);

    expect(
      await screen.findByText(es.tracking.statuses.CANCELLED),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: es.tracking.emailCorrection.open }),
    ).not.toBeInTheDocument();
  });
});
