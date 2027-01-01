package com.pijamaparty.store.payments.adapter.out.mercadopago;

import java.net.URI;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * MercadoPago's Orders API (UC-14, UC-15, T-E3-34).
 *
 * @param baseUrl        the API, {@code https://api.mercadopago.com}; tests point it at a local stub
 * @param connectTimeout RNF-21: 3 s
 * @param readTimeout    RNF-21: 10 s
 * @param statementDescriptor T-E3-41: the store's name on the buyer's card statement; blank, MercadoPago writes its own
 *     choice. At most {@value #MAX_STATEMENT_DESCRIPTOR} characters, the longest the sandbox was seen to take: a longer
 *     one could make MercadoPago refuse every card, so the API does not start with it
 * @param accountButtonEnabled T-E3-44: the button to pay with the MercadoPago account; off unless switched on
 */
@ConfigurationProperties("store.payments.mercadopago")
record MercadoPagoProperties(
    @DefaultValue("https://api.mercadopago.com") URI baseUrl,
    @DefaultValue("3s") Duration connectTimeout,
    @DefaultValue("10s") Duration readTimeout,
    @DefaultValue("PIJAMAPARTY") String statementDescriptor,
    @DefaultValue("false") boolean accountButtonEnabled) {

    static final int MAX_STATEMENT_DESCRIPTOR = 23;

    MercadoPagoProperties {
        statementDescriptor = statementDescriptor.strip();
        if (statementDescriptor.length() > MAX_STATEMENT_DESCRIPTOR) {
            throw new IllegalArgumentException("store.payments.mercadopago.statement-descriptor has more than "
                + MAX_STATEMENT_DESCRIPTOR + " characters");
        }
    }
}
