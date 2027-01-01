package com.pijamaparty.store.payments.adapter.out.mercadopago;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.pijamaparty.store.payments.api.CardPaymentRequest;
import com.pijamaparty.store.platform.domain.Money;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.context.MessageSource;

/**
 * T-E3-41 (UC-14): the buyer, its address and the products of an order, as the Orders API takes them for its security
 * review. MercadoPago refuses the whole charge with {@code 400} for an empty value or one over its limit, so such a value
 * is left out: never sent empty, cut or made up. Limits as the sandbox answered them on 2027-01-01.
 */
class MercadoPagoPurchase {

    private static final int NAME = 50;
    private static final int PHONE = 20;
    private static final int STREET = 100;
    private static final int STREET_NUMBER = 10;
    private static final int CITY = 40;
    private static final int STATE = 50;
    private static final int COMPLEMENT = 60;
    private static final int POSTAL_CODE = 10;
    private static final int ITEM_TITLE = 256;
    private static final int ITEM_CODE = 30;

    private final MessageSource messages;
    private final Locale locale;

    MercadoPagoPurchase(MessageSource messages, Locale locale) {
        this.messages = messages;
        this.locale = locale;
    }

    Payer payerOf(String email, MercadoPagoCardCharges.Identification identification,
                  CardPaymentRequest.Purchase purchase) {
        String phone = within(purchase.phone(), PHONE);
        return new Payer(email, within(purchase.firstName(), NAME), within(purchase.lastName(), NAME), identification,
            phone == null ? null : new Phone(phone), addressOf(purchase.address()));
    }

    private Address addressOf(CardPaymentRequest.Address address) {
        String complement = Stream.of(
                address.floor().map(floor -> text("payments.address.floor", floor)),
                address.apartment().map(apartment -> text("payments.address.apartment", apartment)))
            .flatMap(Optional::stream)
            .collect(Collectors.joining(", "));
        return new Address(within(address.postalCode(), POSTAL_CODE), within(address.street(), STREET),
            within(address.number(), STREET_NUMBER), within(address.city(), CITY),
            within(text("province." + address.province()), STATE), within(complement, COMPLEMENT));
    }

    /**
     * The products, the shipping and the discount (a negative line), which add up to the charge: MercadoPago refuses it
     * otherwise. Null, so they are not sent, when they do not or a name is too long.
     */
    List<Item> itemsOf(CardPaymentRequest.Purchase purchase, Money total) {
        Money sold = purchase.items().stream().map(item -> item.unitPrice().times(item.quantity()))
            .reduce(Money.zero(), Money::plus);
        if (!sold.plus(purchase.shipping()).equals(total.plus(purchase.discount()))
            || purchase.items().stream().anyMatch(item -> within(item.name(), ITEM_TITLE) == null)) {
            return null;
        }
        List<Item> items = new ArrayList<>();
        for (CardPaymentRequest.Item item : purchase.items()) {
            items.add(new Item(item.name(), text("payments.item.detail", item.color(), item.size()),
                MercadoPagoCardCharges.pesos(item.unitPrice()), item.quantity(), within(item.sku(), ITEM_CODE)));
        }
        if (!purchase.shipping().isZero()) {
            items.add(new Item(text("payments.item.shipping"), null,
                MercadoPagoCardCharges.pesos(purchase.shipping()), 1, null));
        }
        if (!purchase.discount().isZero()) {
            items.add(new Item(text("payments.item.discount"), null,
                "-" + MercadoPagoCardCharges.pesos(purchase.discount()), 1, null));
        }
        return List.copyOf(items);
    }

    private String text(String code, Object... arguments) {
        return messages.getMessage(code, arguments, locale);
    }

    private static String within(String value, int limit) {
        return value.isBlank() || value.length() > limit ? null : value;
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Payer(String email, @JsonProperty("first_name") String firstName, @JsonProperty("last_name") String lastName,
                 MercadoPagoCardCharges.Identification identification, Phone phone, Address address) {

        @Override
        public String toString() {
            return "Payer[***]";
        }
    }

    /** The whole number, without {@code area_code}: the order keeps it in one piece, and the sandbox takes it so. */
    record Phone(String number) {

        @Override
        public String toString() {
            return "Phone[***]";
        }
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Address(@JsonProperty("zip_code") String zipCode, @JsonProperty("street_name") String streetName,
                   @JsonProperty("street_number") String streetNumber, String city, String state, String complement) {

        @Override
        public String toString() {
            return "Address[***]";
        }
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Item(String title, String description, @JsonProperty("unit_price") String unitPrice, int quantity,
                @JsonProperty("external_code") String externalCode) {}
}
