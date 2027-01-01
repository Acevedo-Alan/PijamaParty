package com.pijamaparty.store.ordering.application;

import com.pijamaparty.store.ordering.domain.OrderAmounts;
import com.pijamaparty.store.ordering.domain.OrderId;
import com.pijamaparty.store.ordering.domain.OrderLine;
import com.pijamaparty.store.ordering.domain.ShippingAddress;
import com.pijamaparty.store.shipping.api.Province;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

/**
 * UC-14 (T-E3-41): what the card provider is told of a purchase to weigh its security, read as the order's buyer. Apart
 * from {@link OrdersToPay}: only a card payment needs the buyer's phone and address (Interface Segregation).
 */
public interface PurchasesToPay {

    /** Empty when there is no such order, or Row Level Security hides it from the actor. */
    Optional<Purchase> purchaseOf(OrderId order);

    /** Personal data (R-05): {@link #toString()} hides it. Never the national ID nor the email. */
    record Purchase(String buyerFirstName, String buyerLastName, String buyerPhone, ShippingAddress address,
                    Province province, List<OrderLine> lines, OrderAmounts amounts) {

        public Purchase {
            Objects.requireNonNull(buyerFirstName, "buyerFirstName");
            Objects.requireNonNull(buyerLastName, "buyerLastName");
            Objects.requireNonNull(buyerPhone, "buyerPhone");
            Objects.requireNonNull(address, "address");
            Objects.requireNonNull(province, "province");
            lines = List.copyOf(lines);
            Objects.requireNonNull(amounts, "amounts");
        }

        @Override
        public String toString() {
            return "Purchase[***]";
        }
    }
}
