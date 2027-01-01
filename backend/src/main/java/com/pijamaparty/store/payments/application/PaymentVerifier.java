package com.pijamaparty.store.payments.application;

import com.pijamaparty.store.payments.api.CardRejection;
import com.pijamaparty.store.payments.api.PaymentProvider;
import com.pijamaparty.store.payments.domain.VerifiedPayment;
import java.util.Objects;
import java.util.Optional;

/**
 * UC-15: asks one provider for a payment (strategy, ARCHITECTURE.md section 5; R-06). Apart from
 * {@link PaymentGateway}, since confirming a payment never creates a checkout (Interface Segregation). Every
 * implementation passes {@code PaymentVerifierContractTest}. Called outside any transaction.
 */
public interface PaymentVerifier {

    PaymentProvider provider();

    /**
     * T-E3b-03: whether the provider's payments are asked for by the id of the checkout they paid (MODO's payment
     * request), so the attempts without a result can be reconciled ({@link ReconcileCheckouts}).
     */
    default boolean verifiesByCheckout() {
        return false;
    }

    /** The payment as the provider reports it now. Never throws for the provider. */
    Verification verify(String externalPaymentId);

    sealed interface Verification {

        /** @param rejection why the provider rejected it, when it did and said so (T-E3-40) */
        record Found(VerifiedPayment payment, Optional<CardRejection> rejection) implements Verification {

            public Found {
                Objects.requireNonNull(payment, "payment");
                Objects.requireNonNull(rejection, "rejection");
            }

            public Found(VerifiedPayment payment) {
                this(payment, Optional.empty());
            }
        }

        /** The provider has no such payment. */
        record NotFound() implements Verification {}

        /**
         * T-E3-34: the provider has the payment, but it refers to no order number of this store (another integration of
         * the same account made it), so it is nothing to confirm here.
         */
        record NotForThisStore() implements Verification {}

        /** Unreachable, timed out, refused or answered something unusable. */
        record Unavailable() implements Verification {}
    }
}
