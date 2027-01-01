package com.pijamaparty.store.payments.api;

import java.util.Optional;
import java.util.Set;

/**
 * UC-13, UC-14 (T-E3b-02): the providers a buyer may choose at the checkout. MercadoPago always; MODO only while
 * {@code store.payments.modo.enabled} is on. An order placed with a provider that is later switched off still pays
 * through it.
 */
public interface PaymentProviders {

    Set<PaymentProvider> enabled();

    /**
     * T-E3-29: the public key MercadoPago's card form needs in the browser to turn a card into a token; empty when it
     * is not configured, and then the card cannot be paid on the store's page.
     */
    Optional<String> cardFormPublicKey();

    /** T-E3-44: whether buyers may pay with their MercadoPago account; off unless the store switches it on. */
    boolean mercadoPagoAccountEnabled();
}
