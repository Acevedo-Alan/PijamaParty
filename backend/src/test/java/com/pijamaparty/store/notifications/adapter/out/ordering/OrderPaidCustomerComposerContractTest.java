package com.pijamaparty.store.notifications.adapter.out.ordering;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.notifications.application.EmailComposer.Composition;
import com.pijamaparty.store.notifications.application.EmailComposerContractTest;
import com.pijamaparty.store.notifications.domain.EmailMessage;
import com.pijamaparty.store.notifications.domain.EmailType;
import com.pijamaparty.store.ordering.api.PaidOrders.PaidOrder;
import com.pijamaparty.store.platform.domain.Money;
import com.pijamaparty.store.settings.api.StoreContact;
import java.net.URI;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.context.support.ResourceBundleMessageSource;

/** UC-17: the buyer's payment-confirmed email, from the order as {@code ordering.api} tells it. */
class OrderPaidCustomerComposerContractTest extends EmailComposerContractTest<OrderPaidCustomerComposer> {

    private final InMemoryPaidOrders orders = new InMemoryPaidOrders();

    static ResourceBundleMessageSource messages() {
        var messages = new ResourceBundleMessageSource();
        messages.setBasename("messages");
        messages.setDefaultEncoding("UTF-8");
        messages.setFallbackToSystemLocale(false);
        return messages;
    }

    @Override
    protected OrderPaidCustomerComposer createSubject() {
        return new OrderPaidCustomerComposer(orders, orders, messages(), URI.create("https://pijamaparty.example/"),
            () -> StoreContact.Contact.NONE);
    }

    @Override
    protected EmailType expectedType() {
        return EmailType.ORDER_PAID_CUSTOMER;
    }

    @Override
    protected UUID existingReference() {
        return orders.paid().orderId();
    }

    @Test
    void givenAPaidOrder_whenComposed_thenTheHtmlHasTheBrandedLayoutAndTheTextTheFooter() {
        EmailMessage message = compose(orders.paid());

        assertThat(message.html()).contains("src=\"https://pijamaparty.example/email/logo.png\"",
            "alt=\"Pijama Party\"", "Pijama Party · Santa Fe", "lang=\"es\"").doesNotContain("<style");
        assertThat(message.text()).endsWith("Pijama Party · Santa Fe\nhttps://pijamaparty.example\n");
    }

    /** T-E3-35: the receipt look; the pieces every email inherits from the layout. */
    @Test
    void givenAPaidOrder_whenComposed_thenTheHtmlIsTheReceiptLayout() {
        EmailMessage message = compose(orders.paid());
        String html = message.html();

        // The label above the greeting, in capitals, and the greeting in the serif.
        assertThat(html).contains("PAGO CONFIRMADO · PEDIDO #1001", "text-transform:uppercase",
            "font-family:Georgia,'Times New Roman',serif;font-size:26px");
        assertThat(message.text()).startsWith("PAGO CONFIRMADO · PEDIDO #1001\n\n¡Hola, María José!");
        // One card with a fine border and no shadow; a full pill button.
        assertThat(html).contains("border:1px solid #f0dcd0", "border-radius:9999px").doesNotContain("box-shadow");
        // With images blocked the logo's alternative text is the store's name in the accent color, not a blue link.
        assertThat(html).contains("<a href=\"https://pijamaparty.example\" style=\"font-family:Georgia,'Times New Roman',"
            + "serif;font-size:22px;line-height:1.3;color:#a83f57;text-decoration:none\"><img");
        // Light colors kept in dark mode where the client allows it.
        assertThat(html).contains("<meta name=\"color-scheme\" content=\"light\">", "bgcolor=\"#fff8f0\"",
            "bgcolor=\"#ffffff\"");
        // The footer: one row, the store by name and never by its address.
        assertThat(html).contains(">Ir a la tienda</a>").doesNotContain(">pijamaparty.example</a>");
    }

    /** T-E3-36: the products and the breakdown read apart; the button is centered over a thin line. */
    @Test
    void givenAPaidOrder_whenComposed_thenTheProductsAreSeparatedFromTheBreakdownAndTheButtonIsCentered() {
        String html = compose(orders.paid()).html();
        String products = html.substring(html.indexOf("Pijama Luna<br>"), html.indexOf("Subtotal"));
        String breakdown = html.substring(html.indexOf("Subtotal"),
            html.lastIndexOf("<tr>", html.indexOf("Total</td>")));

        assertThat(products).contains("border-bottom:1px solid #f0dcd0");
        assertThat(breakdown).doesNotContain("border-bottom", "border-top");
        assertThat(html).contains("border-top:2px solid #f0dcd0", "align=\"center\"");
        assertThat(html.indexOf("border-radius:9999px")).isLessThan(html.indexOf("/email/divider.png"));
        assertThat(html.indexOf("/email/divider.png")).isLessThan(html.indexOf("respondé este correo"));
        assertThat(html).doesNotContain("PL-M-ROSA");
        // T-E3-37: the flourish under the logo, before the card.
        assertThat(html).contains("src=\"https://pijamaparty.example/email/flourish.png\"");
        assertThat(html.indexOf("/email/logo.png")).isLessThan(html.indexOf("/email/flourish.png"));
        assertThat(html.indexOf("/email/flourish.png")).isLessThan(html.indexOf("PAGO CONFIRMADO"));
    }

    @Test
    void givenAProductWithoutColors_whenComposed_thenItsLineHasNoColor() {
        EmailMessage message = compose(orders.paidWithoutColors());

        assertThat(message.text()).contains("Mochila - Talle Único x 1").doesNotContain("Único - Único");
        assertThat(message.html()).contains("Mochila<br>", "Talle Único · x 1").doesNotContain("Único · Único");
    }

    @Test
    void givenAPaidOrderToSantaFe_whenComposed_thenTheShippingEstimateIsTheShortOne() {
        EmailMessage message = compose(orders.paid());

        for (String body : new String[] {message.text(), message.html()}) {
            assertThat(body).contains("Correo Argentino · 1 a 3 días hábiles, contados desde que se acredita el pago").doesNotContain("3 a 7 días");
        }
    }

    @Test
    void givenAPaidOrderToAnotherProvince_whenComposed_thenTheShippingEstimateIsTheLongOne() {
        EmailMessage message = compose(orders.paid(Money.of(300_000), Optional.empty(), Money.zero(), "CORDOBA",
            "MERCADOPAGO"));

        for (String body : new String[] {message.text(), message.html()}) {
            assertThat(body).contains("Correo Argentino · 3 a 7 días hábiles, contados desde que se acredita el pago").doesNotContain("1 a 3 días");
        }
    }

    @Test
    void givenOrdersPaidThroughEachProvider_whenComposed_thenTheEmailSaysHowItWasPaid() {
        EmailMessage mercadoPago = compose(orders.paid());
        EmailMessage modo = compose(orders.paid(Money.of(300_000), Optional.empty(), Money.zero(), "SANTA_FE", "MODO"));

        for (String body : new String[] {mercadoPago.text(), mercadoPago.html()}) {
            assertThat(body).contains("Pagado con MercadoPago").doesNotContain("Pagado con MODO");
        }
        for (String body : new String[] {modo.text(), modo.html()}) {
            assertThat(body).contains("Pagado con MODO").doesNotContain("Pagado con MercadoPago");
        }
    }

    @Test
    void givenAnAmountWithCents_whenComposed_thenTheCentsShowOnlyThere() {
        EmailMessage message = compose(orders.paid(Money.of(123_450), Optional.empty(), Money.zero()));

        assertThat(message.text()).contains("Envío: $ 1.234,50", "Subtotal: $ 50.000");
        assertThat(message.text()).doesNotContain("50.000,00");
    }

    @Test
    void givenAPaidOrder_whenComposed_thenTheTextBeforeTheButtonPointsAtTheButton() {
        EmailMessage message = compose(orders.paid());

        assertThat(message.html()).contains("Podés seguir el estado de tu pedido desde el botón de abajo.")
            .doesNotContain("en este enlace");
    }

    @Test
    void givenTheStoreSetItsWhatsAppAndInstagram_whenComposed_thenTheFooterLinksToThemAndNothingElse() {
        var contact = new StoreContact.Contact(Optional.empty(), Optional.of("5493424000000"),
            Optional.of("https://www.instagram.com/pijamaparty"), Optional.empty(), Optional.empty());
        var withContact = new OrderPaidCustomerComposer(orders, orders, messages(),
            URI.create("https://pijamaparty.example/"), () -> contact);

        EmailMessage message = ((Composition.Composed) withContact.compose(orders.paid().orderId())).message();

        assertThat(message.html()).contains("href=\"https://wa.me/5493424000000\"",
            "href=\"https://www.instagram.com/pijamaparty\"").doesNotContain("mailto:", "Facebook", "TikTok");
        // One row: WhatsApp · Instagram · Ir a la tienda, each named and none underlined by force.
        assertThat(message.html()).containsPattern(">WhatsApp</a> · <a [^>]*>Instagram</a> · <a [^>]*>Ir a la tienda</a>");
        assertThat(message.text()).endsWith("Pijama Party · Santa Fe\n"
            + "WhatsApp: +54 9 3424000000 (https://wa.me/5493424000000)\n"
            + "Instagram: https://www.instagram.com/pijamaparty\n"
            + "https://pijamaparty.example\n");
    }

    @Test
    void givenAPaidOrder_whenComposed_thenItGoesToTheBuyerWithTheOrderNumberInTheSubject() {
        EmailMessage message = compose(orders.paid());

        assertThat(message.to()).isEqualTo("ana@example.com");
        assertThat(message.subject()).isEqualTo("Recibimos tu pago - Pedido #1001");
    }

    @Test
    void givenAPaidOrder_whenComposed_thenBothBodiesGreetTheBuyerAndHaveTheSummaryTotalAndAddress() {
        EmailMessage message = compose(orders.paid());

        assertThat(message.text()).contains("Pijama Luna - Talle M - Rosa x 2", "Talle S - Gris x 1");
        assertThat(message.html()).contains("Pijama Luna<br>", "Talle M · Rosa · x 2", "Talle S · Gris · x 1");
        for (String body : new String[] {message.text(), message.html()}) {
            assertThat(body).contains("¡Hola, María José!", "pedido #1001", "$ 40.000", "$ 10.000",
                "Subtotal", "$ 50.000", "Descuento (VERANO10)", "- $ 5.000", "Envío", "$ 3.000",
                "Total", "$ 48.000",
                "San Martín 1234, piso 3, depto. B", "Santa Fe, Santa Fe", "CP S3000ABC",
                "código de seguimiento", "respondé este correo").doesNotContain(",00");
        }
    }

    @Test
    void givenAPaidOrder_whenComposed_thenItCarriesANewTrackingLinkForThatOrder() {
        PaidOrder order = orders.paid();

        EmailMessage message = compose(order);

        assertThat(orders.linked()).containsExactly(order.orderId());
        assertThat(message.text()).contains("https://pijamaparty.example/pedido/link-token-1");
        assertThat(message.html()).contains("href=\"https://pijamaparty.example/pedido/link-token-1\"");
    }

    @Test
    void givenTheSameOrderComposedTwice_whenComposed_thenEachEmailHasItsOwnLink() {
        PaidOrder order = orders.paid();

        assertThat(compose(order).text()).contains("/pedido/link-token-1");
        assertThat(compose(order).text()).contains("/pedido/link-token-2");
    }

    @Test
    void givenAnOrderWithoutCouponAndWithFreeShipping_whenComposed_thenThereIsNoDiscountAndShippingIsFree() {
        EmailMessage message = compose(orders.paid(Money.zero(), Optional.empty(), Money.zero()));

        assertThat(message.text()).doesNotContain("Descuento").contains("Envío: Gratis", "Total: $ 50.000");
    }

    @Test
    void givenWhatTheBuyerTyped_whenComposed_thenTheHtmlEscapesIt() {
        EmailMessage message = compose(orders.paid());

        assertThat(message.html()).contains("Camisón &lt;Sol&gt;").doesNotContain("<Sol>");
        assertThat(message.text()).contains("Camisón <Sol>");
    }

    @Test
    void givenNoSuchOrder_whenComposed_thenNoLinkIsIssued() {
        subject.compose(UUID.randomUUID());

        assertThat(orders.linked()).isEmpty();
    }

    private EmailMessage compose(PaidOrder order) {
        return ((Composition.Composed) subject.compose(order.orderId())).message();
    }
}
