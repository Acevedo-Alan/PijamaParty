package com.pijamaparty.store.payments.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.payments.api.PaymentProvider;
import com.pijamaparty.store.payments.domain.PaymentReference;
import com.pijamaparty.store.payments.domain.VerifiedPayment;
import com.pijamaparty.store.payments.domain.VerifiedStatus;
import com.pijamaparty.store.platform.domain.Money;
import com.pijamaparty.store.platform.testing.ContractTest;
import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * Contract of {@link PaymentVerifier} (UC-15, Liskov Substitution): every provider reports the payment it holds with
 * what leads to the store's payment (its order number, or its checkout, T-E3b-03), its status and exact amount, tells
 * an unknown payment apart, and turns its failures into {@code Unavailable}.
 */
public abstract class PaymentVerifierContractTest<T extends PaymentVerifier> extends ContractTest<T> {

    protected static final String PAYMENT_ID = "1234567890";

    /**
     * The provider's id of payment {@code seed}, in its format: the number itself by default ({@link #PAYMENT_ID} is
     * seed 1234567890). MercadoPago's orders have ids of their own (T-E3-34).
     */
    protected String paymentId(long seed) {
        return Long.toString(seed);
    }

    protected abstract PaymentProvider expectedProvider();

    /** The provider holds a payment with this id for the order, in this status, for this amount. */
    protected abstract void givenPayment(String id, long orderNumber, VerifiedStatus status, Money amount);

    /** Makes the provider unreachable or failing for the next calls. */
    protected abstract void providerIsDown();

    /** What the provider's payment {@code id} of order {@code orderNumber} refers to: the order number by default. */
    protected PaymentReference expectedReference(String id, long orderNumber) {
        return new PaymentReference.ByOrderNumber(orderNumber);
    }

    /** The statuses the provider can report: all by default. */
    protected List<VerifiedStatus> reportableStatuses() {
        return List.of(VerifiedStatus.values());
    }

    @Test
    void givenTheVerifier_whenAskedForItsProvider_thenItIsTheOneItTalksTo() {
        assertThat(subject.provider()).isEqualTo(expectedProvider());
    }

    @Test
    void givenAnApprovedPayment_whenVerified_thenItIsFoundWithItsOrderAndExactAmount() {
        String id = paymentId(1234567890L);
        givenPayment(id, 1001, VerifiedStatus.APPROVED, Money.of(2_100_050));

        assertThat(subject.verify(id)).isEqualTo(new PaymentVerifier.Verification.Found(
            new VerifiedPayment(id, expectedReference(id, 1001), VerifiedStatus.APPROVED,
                Money.of(2_100_050))));
    }

    @Test
    void givenPaymentsInEveryStatus_whenVerified_thenEachKeepsItsStatus() {
        long number = 1001;
        for (VerifiedStatus status : reportableStatuses()) {
            String id = paymentId(5000 + number);
            givenPayment(id, number, status, Money.of(100));
            PaymentReference reference = expectedReference(id, number);

            // Why it was rejected is each provider's own (T-E3-40)
            assertThat(subject.verify(id)).isInstanceOfSatisfying(PaymentVerifier.Verification.Found.class,
                found -> assertThat(found.payment()).isEqualTo(
                    new VerifiedPayment(id, reference, status, Money.of(100))));
            number++;
        }
    }

    @Test
    void givenAPaymentTheProviderDoesNotHold_whenVerified_thenItIsNotFound() {
        assertThat(subject.verify(paymentId(999))).isInstanceOf(PaymentVerifier.Verification.NotFound.class);
    }

    @Test
    void givenTheProviderDown_whenAPaymentIsVerified_thenItIsUnavailableWithoutThrowing() {
        String id = paymentId(1234567890L);
        givenPayment(id, 1001, VerifiedStatus.APPROVED, Money.of(2_100_050));
        providerIsDown();

        assertThat(subject.verify(id)).isInstanceOf(PaymentVerifier.Verification.Unavailable.class);
    }
}
