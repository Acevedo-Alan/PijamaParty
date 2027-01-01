package com.pijamaparty.store.payments.api;

import com.pijamaparty.store.platform.domain.Money;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

/**
 * UC-14 (T-E3-29): what charging a card for an order needs. The amount is the order total the server calculated
 * (R-02), and the payer's email is the order's, never the browser's.
 *
 * @param purchase       who buys, where it goes and what (T-E3-41)
 * @param idempotencyKey the buyer's {@code Idempotency-Key} of this submit (RNF-20): the same key never charges twice
 */
public record CardPaymentRequest(UUID orderId, long orderNumber, Money amount, String payerEmail, Card card,
                                 Purchase purchase, UUID idempotencyKey) {

    public CardPaymentRequest {
        Objects.requireNonNull(orderId, "orderId");
        Objects.requireNonNull(amount, "amount");
        Objects.requireNonNull(payerEmail, "payerEmail");
        Objects.requireNonNull(card, "card");
        Objects.requireNonNull(purchase, "purchase");
        Objects.requireNonNull(idempotencyKey, "idempotencyKey");
        if (orderNumber <= 0) {
            throw new IllegalArgumentException("orderNumber must be positive");
        }
        if (amount.isZero()) {
            throw new IllegalArgumentException("a payment needs an amount");
        }
    }

    /** Personal data (R-05): {@link #toString()} hides it, and nothing logs it. */
    @Override
    public String toString() {
        return "CardPaymentRequest[orderNumber=" + orderNumber + ", ***]";
    }

    /**
     * T-E3-41: what the order says of the purchase, which the provider's security review weighs. Personal data (R-05):
     * sent to the provider to charge, never logged.
     *
     * @param phone    digits only
     * @param shipping zero when it is free
     * @param discount zero without one
     */
    public record Purchase(String firstName, String lastName, String phone, Address address, List<Item> items,
                           Money shipping, Money discount) {

        public Purchase {
            Objects.requireNonNull(firstName, "firstName");
            Objects.requireNonNull(lastName, "lastName");
            Objects.requireNonNull(phone, "phone");
            Objects.requireNonNull(address, "address");
            items = List.copyOf(items);
            Objects.requireNonNull(shipping, "shipping");
            Objects.requireNonNull(discount, "discount");
        }

        @Override
        public String toString() {
            return "Purchase[***]";
        }
    }

    /** @param province the constant of {@code shipping.api.Province}, e.g. {@code SANTA_FE} */
    public record Address(String street, String number, Optional<String> floor, Optional<String> apartment,
                          String city, String province, String postalCode) {

        public Address {
            Objects.requireNonNull(street, "street");
            Objects.requireNonNull(number, "number");
            Objects.requireNonNull(floor, "floor");
            Objects.requireNonNull(apartment, "apartment");
            Objects.requireNonNull(city, "city");
            Objects.requireNonNull(province, "province");
            Objects.requireNonNull(postalCode, "postalCode");
        }

        @Override
        public String toString() {
            return "Address[***]";
        }
    }

    public record Item(String sku, String name, String size, String color, Money unitPrice, int quantity) {

        public Item {
            Objects.requireNonNull(sku, "sku");
            Objects.requireNonNull(name, "name");
            Objects.requireNonNull(size, "size");
            Objects.requireNonNull(color, "color");
            Objects.requireNonNull(unitPrice, "unitPrice");
        }
    }

    /**
     * What MercadoPago's card form answered for the card.
     *
     * @param token                the single-use card token
     * @param paymentMethodId      the card's brand at MercadoPago ({@code visa}, {@code master}, {@code debvisa} ...)
     * @param type                 credit or debit, as the form tells (T-E3-34)
     * @param issuerId             the issuing bank at MercadoPago, when the form gives one
     * @param installments         1 to {@value #MAX_INSTALLMENTS}, as the buyer chose
     * @param identificationType   the cardholder's ID type ({@code DNI}, {@code CUIL} ...)
     * @param identificationNumber the cardholder's ID number: personal data, never stored nor logged
     */
    public record Card(String token, String paymentMethodId, CardType type, Optional<String> issuerId,
                       int installments, String identificationType, String identificationNumber) {

        public static final int MAX_INSTALLMENTS = 48;

        public Card {
            Objects.requireNonNull(token, "token");
            Objects.requireNonNull(paymentMethodId, "paymentMethodId");
            Objects.requireNonNull(type, "type");
            Objects.requireNonNull(issuerId, "issuerId");
            Objects.requireNonNull(identificationType, "identificationType");
            Objects.requireNonNull(identificationNumber, "identificationNumber");
            if (installments < 1 || installments > MAX_INSTALLMENTS) {
                throw new IllegalArgumentException("installments go from 1 to " + MAX_INSTALLMENTS);
            }
        }

        @Override
        public String toString() {
            return "Card[***]";
        }
    }
}
