package com.pijamaparty.store.payments.adapter.out.mercadopago;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.JsonNode;
import com.pijamaparty.store.payments.api.CardPaymentRequest;
import com.pijamaparty.store.payments.api.CardRejection;
import com.pijamaparty.store.payments.api.PaymentProvider;
import com.pijamaparty.store.payments.application.CardCharges;
import com.pijamaparty.store.payments.application.CardCharges.Charge;
import com.pijamaparty.store.payments.application.CardCharges.ChargeStatus;
import com.pijamaparty.store.payments.application.CardChargesContractTest;
import com.pijamaparty.store.platform.domain.Money;
import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.context.support.ResourceBundleMessageSource;

/**
 * {@link MercadoPagoCardCharges} against a {@link MercadoPagoStub} of the Orders API: the contract of every card
 * provider, plus the order MercadoPago is asked to create (UC-14, T-E3-29, T-E3-34).
 */
class MercadoPagoCardChargesContractTest extends CardChargesContractTest<MercadoPagoCardCharges> {

    private static final String TOKEN = "TEST-1234567890-access-token";

    private final MercadoPagoStub stub = new MercadoPagoStub();

    @Override
    protected MercadoPagoCardCharges createSubject() {
        return charges(TOKEN, "TEST-public-key");
    }

    @Override
    protected PaymentProvider expectedProvider() {
        return PaymentProvider.MERCADOPAGO;
    }

    @Override
    protected void cardsAreRejectedForInsufficientFunds() {
        stub.cardsAnswer("failed", "insufficient_amount");
    }

    @Override
    protected void cardsAreInReview() {
        stub.cardsAnswer("processing", "in_process");
    }

    @Override
    protected void tokensAreRefused() {
        stub.answer(400, "{\"errors\":[{\"code\":\"invalid_card_token\",\"message\":\"Card token not found\"}]}");
    }

    @Override
    protected void providerIsDown() {
        stub.answer(500, "{\"errors\":[{\"code\":\"internal_error\",\"message\":\"internal error\"}]}");
    }

    @Override
    protected void credentialsAreRefused() {
        stub.answer(401, "{\"errors\":[{\"code\":\"unauthorized\",\"message\":\"Unauthorized use of live "
            + "credentials\"}]}");
    }

    @AfterEach
    void stopStub() {
        stub.stop();
    }

    @Test
    void givenACard_whenCharged_thenAnOrderIsCreatedForTheServersAmountWithTheCardAndTheOrderNumber() {
        subject.charge(charge(1042, UUID.randomUUID()));

        var request = stub.lastRequest();
        JsonNode order = request.json();
        assertThat(request.method()).isEqualTo("POST");
        assertThat(request.path()).isEqualTo("/v1/orders");
        assertThat(request.authorization()).isEqualTo("Bearer " + TOKEN);
        assertThat(order.get("type").asText()).isEqualTo("online");
        assertThat(order.get("processing_mode").asText()).isEqualTo("automatic");
        assertThat(order.get("total_amount").asText()).isEqualTo("44500.00");
        assertThat(order.get("external_reference").asText()).isEqualTo("1042");
        assertThat(order.get("description").asText()).isEqualTo("Pedido #1042 - Pijama Party");
        assertThat(order.get("payer").get("email").asText()).isEqualTo("ana@example.com");
        assertThat(order.get("payer").get("identification").get("number").asText()).isEqualTo("12345678");
        assertThat(order.has("notification_url")).isFalse();
        JsonNode payment = order.get("transactions").get("payments").get(0);
        assertThat(order.get("transactions").get("payments")).hasSize(1);
        assertThat(payment.get("amount").asText()).isEqualTo("44500.00");
        JsonNode method = payment.get("payment_method");
        assertThat(method.get("id").asText()).isEqualTo("visa");
        assertThat(method.get("type").asText()).isEqualTo("credit_card");
        assertThat(method.get("token").asText()).isEqualTo("card-token-1");
        assertThat(method.get("installments").asInt()).isEqualTo(3);
        // The Orders API refuses issuer_id (400 unsupported_properties, T-E3-34).
        assertThat(method.has("issuer_id")).isFalse();
    }

    @Test
    void givenASubmit_whenCharged_thenItsIdempotencyKeyIsDerivedFromTheOrderAndTheSubmit() {
        UUID submit = UUID.randomUUID();

        subject.charge(charge(1042, submit));

        assertThat(stub.lastRequest().idempotencyKey())
            .isEqualTo(MercadoPagoCardCharges.idempotencyKeyOf(1042, submit))
            .isNotEqualTo(MercadoPagoCardCharges.idempotencyKeyOf(1043, submit))
            .isNotEqualTo(MercadoPagoCardCharges.idempotencyKeyOf(1042, UUID.randomUUID()));
    }

    @Test
    void givenAnApprovedCard_whenCharged_thenThePaymentIdIsMercadoPagosOrderId() {
        var result = (Charge.Charged) subject.charge(charge(1047, UUID.randomUUID()));

        assertThat(result.paymentId()).startsWith("ORD");
    }

    @Test
    void givenARefusedCard_whenMercadoPagoAnswers402_thenTheRejectionComesWithItsOrder() {
        stub.cardsAnswer("failed", "rejected_by_issuer");

        var result = subject.charge(charge(1048, UUID.randomUUID()));

        assertThat(result).isInstanceOfSatisfying(Charge.Charged.class, charged -> {
            assertThat(charged.paymentId()).startsWith("ORD");
            assertThat(charged.status()).isEqualTo(ChargeStatus.REJECTED);
            assertThat(charged.rejection()).contains(CardRejection.ISSUER_REJECTED);
        });
    }

    @ParameterizedTest
    @CsvSource({
        "insufficient_amount, INSUFFICIENT_FUNDS",
        "card_insufficient_amount, INSUFFICIENT_FUNDS",
        "bad_filled_card_data, BAD_CARD_DATA",
        "required_call_for_authorize, CALL_FOR_AUTHORIZE",
        "card_disabled, CARD_DISABLED",
        "max_attempts_exceeded, MAX_ATTEMPTS",
        "high_risk, HIGH_RISK",
        "rejected_by_issuer, ISSUER_REJECTED",
        "amount_limit_exceeded, AMOUNT_LIMIT",
        "invalid_installments, INSTALLMENTS",
        "processing_error, PROCESSING_ERROR",
        "invalid_card_token, INVALID_CARD_TOKEN",
        "something_new, OTHER"
    })
    void givenARejectionReason_whenCharged_thenItIsTheStoresWord(String detail, CardRejection expected) {
        stub.cardsAnswer("failed", detail);

        var result = subject.charge(charge(1044, UUID.randomUUID()));

        assertThat(((Charge.Charged) result).rejection()).contains(expected);
    }

    @Test
    void givenA402WithoutAnOrder_whenCharged_thenTheChargeIsRefused() {
        stub.answer(402, "{\"errors\":[{\"code\":\"failed\",\"message\":\"The following transactions failed\"}]}");

        assertThat(subject.charge(charge(1049, UUID.randomUUID()))).isInstanceOf(Charge.Refused.class);
    }

    @Test
    void givenTheStoresCredentialsForbidden_whenCharged_thenItIsTheCredentials() {
        stub.answer(403, "{\"errors\":[{\"code\":\"forbidden\",\"message\":\"forbidden\"}]}");

        assertThat(subject.charge(charge(1050, UUID.randomUUID()))).isInstanceOf(Charge.CredentialsRefused.class);
    }

    @Test
    void givenNoAccessToken_whenCharged_thenItIsUnavailableWithoutCallingMercadoPago() {
        var unconfigured = charges("", "");

        assertThat(unconfigured.charge(charge(1045, UUID.randomUUID()))).isInstanceOf(Charge.Unavailable.class);
        assertThat(stub.requests()).isEmpty();
        assertThat(unconfigured.publicKey()).isEmpty();
    }

    @Test
    void givenThePublicKey_whenAsked_thenItIsTheConfiguredOne() {
        assertThat(subject.publicKey()).contains("TEST-public-key");
    }

    @Test
    void givenMercadoPagoTooSlow_whenCharged_thenItIsUnavailable() {
        stub.delay(Duration.ofMillis(1500));

        assertThat(subject.charge(charge(1046, UUID.randomUUID()))).isInstanceOf(Charge.Unavailable.class);
    }

    @Test
    void givenAPurchase_whenCharged_thenTheBuyersNameAndPhoneGoWithThePayer() {
        JsonNode payer = charged(PURCHASE).get("payer");

        assertThat(payer.get("first_name").asText()).isEqualTo("Ana");
        assertThat(payer.get("last_name").asText()).isEqualTo("Pérez");
        // The order keeps the phone in one piece: no area code is made up.
        assertThat(payer.get("phone").toString()).isEqualTo("{\"number\":\"3425551234\"}");
    }

    @Test
    void givenAPurchase_whenCharged_thenTheAddressGoesWithThePayer() {
        JsonNode address = charged(PURCHASE).get("payer").get("address");

        assertThat(address.get("street_name").asText()).isEqualTo("San Martín");
        assertThat(address.get("street_number").asText()).isEqualTo("1234");
        assertThat(address.get("complement").asText()).isEqualTo("Piso 3, Depto. B");
        assertThat(address.get("city").asText()).isEqualTo("Santa Fe");
        assertThat(address.get("state").asText()).isEqualTo("Santa Fe");
        assertThat(address.get("zip_code").asText()).isEqualTo("S3000ABC");
    }

    @Test
    void givenAPurchase_whenCharged_thenTheProductsTheShippingAndTheDiscountAddUpToTheCharge() {
        JsonNode order = charged(PURCHASE);
        JsonNode items = order.get("items");

        assertThat(items).hasSize(4);
        assertThat(items.get(0).toString()).isEqualTo("{\"title\":\"Pijama Luna\",\"description\":\"Rosa, talle M\","
            + "\"unit_price\":\"20000.00\",\"quantity\":2,\"external_code\":\"PL-M-ROSA\"}");
        assertThat(items.get(2).toString())
            .isEqualTo("{\"title\":\"Envío\",\"unit_price\":\"2000.00\",\"quantity\":1}");
        assertThat(items.get(3).toString())
            .isEqualTo("{\"title\":\"Descuento\",\"unit_price\":\"-2500.00\",\"quantity\":1}");
        BigDecimal sum = BigDecimal.ZERO;
        for (JsonNode item : items) {
            sum = sum.add(new BigDecimal(item.get("unit_price").asText()).multiply(new BigDecimal(item.get("quantity").asText())));
        }
        assertThat(sum).isEqualByComparingTo(order.get("total_amount").asText());
    }

    @Test
    void givenFreeShippingAndNoDiscount_whenCharged_thenOnlyTheProductsGo() {
        JsonNode items = charged(purchase("3425551234", "1234", Optional.empty(), "PL-M-ROSA", "Pijama Luna",
            Money.of(4_450_000))).get("items");

        assertThat(items).hasSize(1);
    }

    @Test
    void givenWhatTheOrderLacks_whenCharged_thenItIsLeftOutAndNeverSentEmpty() {
        String body = charged(purchase("", "1234", Optional.empty(), "PL-M-ROSA", "Pijama Luna", Money.of(4_450_000)))
            .toString();

        assertThat(body).doesNotContain("phone", "complement", "\"\"", "null");
    }

    @Test
    void givenValuesOverMercadoPagosLimits_whenCharged_thenTheyAreLeftOutAndTheChargeGoesOn() {
        JsonNode order = charged(purchase("3".repeat(21), "1234567890 bis", Optional.of("F".repeat(61)), "S".repeat(31),
            "Pijama Luna", Money.of(4_450_000)));

        assertThat(order.get("payer").has("phone")).isFalse();
        assertThat(order.get("payer").get("address").has("street_number")).isFalse();
        assertThat(order.get("payer").get("address").has("complement")).isFalse();
        assertThat(order.get("payer").get("address").get("street_name").asText()).isEqualTo("San Martín");
        assertThat(order.get("items").get(0).has("external_code")).isFalse();
    }

    @Test
    void givenProductsThatDoNotAddUpOrATitleTooLong_whenCharged_thenNoItemsAreSent() {
        assertThat(charged(purchase("3425551234", "1234", Optional.empty(), "PL", "Pijama", Money.of(1))).has("items"))
            .isFalse();
        assertThat(charged(purchase("3425551234", "1234", Optional.empty(), "PL", "P".repeat(257), Money.of(4_450_000)))
            .has("items")).isFalse();
    }

    @Test
    void givenAStatementDescriptor_whenCharged_thenItGoesWithThePaymentMethodAndABlankOneDoesNot() {
        assertThat(charged(PURCHASE).at("/transactions/payments/0/payment_method/statement_descriptor").asText())
            .isEqualTo("PIJAMAPARTY");

        charges(TOKEN, "TEST-public-key", " ").charge(charge(1060, UUID.randomUUID()));

        assertThat(stub.lastRequest().json().at("/transactions/payments/0/payment_method").has("statement_descriptor"))
            .isFalse();
    }

    @Test
    void givenAStatementDescriptorTooLong_whenConfigured_thenTheApiDoesNotStartWithIt() {
        assertThatThrownBy(() -> charges(TOKEN, "TEST-public-key", "P".repeat(24)))
            .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("statement-descriptor");
    }

    /** The sandbox refuses additional_info.payer, and its reference does not document shipment for cards. */
    @Test
    void givenAPurchase_whenCharged_thenNothingElseIsSent() {
        assertThat(charged(PURCHASE).fieldNames()).toIterable().containsExactlyInAnyOrder("type", "processing_mode",
            "total_amount", "external_reference", "description", "payer", "items", "transactions");
    }

    private JsonNode charged(CardPaymentRequest.Purchase purchase) {
        var example = charge(1061, UUID.randomUUID());
        subject.charge(new CardCharges.CardCharge(example.orderNumber(), example.amount(), example.payerEmail(),
            example.card(), purchase, example.idempotencyKey()));
        return stub.lastRequest().json();
    }

    private static CardPaymentRequest.Purchase purchase(String phone, String number, Optional<String> floor, String sku,
                                                        String title, Money price) {
        return new CardPaymentRequest.Purchase("Ana", "Pérez", phone,
            new CardPaymentRequest.Address("San Martín", number, floor, Optional.empty(), "Santa Fe", "SANTA_FE",
                "S3000ABC"),
            List.of(new CardPaymentRequest.Item(sku, title, "M", "Rosa", price, 1)), Money.zero(), Money.zero());
    }

    private MercadoPagoCardCharges charges(String token, String publicKey) {
        return charges(token, publicKey, "PIJAMAPARTY");
    }

    private MercadoPagoCardCharges charges(String token, String publicKey, String statementDescriptor) {
        var properties = new MercadoPagoProperties(stub.baseUrl(), Duration.ofSeconds(1), Duration.ofSeconds(1),
            statementDescriptor, false);
        var messages = new ResourceBundleMessageSource();
        messages.setBasename("messages");
        messages.setDefaultEncoding("UTF-8");
        return new MercadoPagoCardCharges(properties, token, publicKey, messages);
    }
}
