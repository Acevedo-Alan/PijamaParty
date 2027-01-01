package com.pijamaparty.store.payments.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.payments.api.CardPaymentRequest;
import com.pijamaparty.store.payments.api.CardRejection;
import com.pijamaparty.store.payments.api.CardType;
import com.pijamaparty.store.payments.api.PaymentProvider;
import com.pijamaparty.store.payments.application.CardCharges.Charge;
import com.pijamaparty.store.payments.application.CardCharges.ChargeStatus;
import com.pijamaparty.store.platform.domain.Money;
import com.pijamaparty.store.platform.testing.ContractTest;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;

/** Contract of {@link CardCharges} (UC-14, T-E3-29): what every provider charging cards on the page must do. */
public abstract class CardChargesContractTest<T extends CardCharges> extends ContractTest<T> {

    private static final AtomicLong NUMBERS = new AtomicLong(7000);

    /** T-E3-41: 2 x $ 20.000 and 1 x $ 5.000, less $ 2.500, plus $ 2.000 of shipping: the $ 44.500 of the charge. */
    protected static final CardPaymentRequest.Purchase PURCHASE = new CardPaymentRequest.Purchase("Ana", "Pérez",
        "3425551234", new CardPaymentRequest.Address("San Martín", "1234", Optional.of("3"), Optional.of("B"), "Santa Fe",
            "SANTA_FE", "S3000ABC"),
        List.of(new CardPaymentRequest.Item("PL-M-ROSA", "Pijama Luna", "M", "Rosa", Money.of(2_000_000), 2),
            new CardPaymentRequest.Item("MD-U-GRIS", "Medias Sol", "Único", "Gris", Money.of(500_000), 1)),
        Money.of(200_000), Money.of(250_000));

    protected abstract PaymentProvider expectedProvider();

    /** The next cards are rejected for insufficient funds. */
    protected abstract void cardsAreRejectedForInsufficientFunds();

    /** The next cards stay in review at the provider. */
    protected abstract void cardsAreInReview();

    /** The provider refuses the next requests themselves, as for a used card token. */
    protected abstract void tokensAreRefused();

    /** The provider fails or cannot be reached. */
    protected abstract void providerIsDown();

    /** T-E3-34: the provider refuses the store's credentials. */
    protected abstract void credentialsAreRefused();

    protected static CardCharges.CardCharge charge(long orderNumber, UUID key) {
        return new CardCharges.CardCharge(orderNumber, Money.of(4_450_000), "ana@example.com",
            new CardPaymentRequest.Card("card-token-1", "visa", CardType.CREDIT_CARD, Optional.of("310"), 3, "DNI",
                "12345678"), PURCHASE, key);
    }

    @Test
    void givenTheProvider_whenAsked_thenItIsTheExpectedOne() {
        assertThat(subject.provider()).isEqualTo(expectedProvider());
    }

    @Test
    void givenAnApprovedCard_whenCharged_thenThePaymentIsApprovedWithItsId() {
        Charge result = subject.charge(charge(NUMBERS.incrementAndGet(), UUID.randomUUID()));

        assertThat(result).isInstanceOfSatisfying(Charge.Charged.class, charged -> {
            assertThat(charged.paymentId()).isNotBlank();
            assertThat(charged.status()).isEqualTo(ChargeStatus.APPROVED);
            assertThat(charged.rejection()).isEmpty();
        });
    }

    @Test
    void givenTheSameSubmitTwice_whenCharged_thenTheSamePaymentIsAnswered() {
        var submit = charge(NUMBERS.incrementAndGet(), UUID.randomUUID());

        Charge first = subject.charge(submit);
        Charge second = subject.charge(submit);

        assertThat(second).isEqualTo(first);
    }

    @Test
    void givenTwoSubmitsOfTheSameOrder_whenCharged_thenEachIsItsOwnPayment() {
        long number = NUMBERS.incrementAndGet();

        Charge first = subject.charge(charge(number, UUID.randomUUID()));
        Charge second = subject.charge(charge(number, UUID.randomUUID()));

        assertThat(((Charge.Charged) second).paymentId()).isNotEqualTo(((Charge.Charged) first).paymentId());
    }

    @Test
    void givenACardWithoutFunds_whenCharged_thenItIsRejectedForInsufficientFunds() {
        cardsAreRejectedForInsufficientFunds();

        Charge result = subject.charge(charge(NUMBERS.incrementAndGet(), UUID.randomUUID()));

        assertThat(result).isInstanceOfSatisfying(Charge.Charged.class, charged -> {
            assertThat(charged.status()).isEqualTo(ChargeStatus.REJECTED);
            assertThat(charged.rejection()).contains(CardRejection.INSUFFICIENT_FUNDS);
        });
    }

    @Test
    void givenACardInReview_whenCharged_thenItIsInProcess() {
        cardsAreInReview();

        Charge result = subject.charge(charge(NUMBERS.incrementAndGet(), UUID.randomUUID()));

        assertThat(result).isInstanceOfSatisfying(Charge.Charged.class,
            charged -> assertThat(charged.status()).isEqualTo(ChargeStatus.IN_PROCESS));
    }

    @Test
    void givenAUsedToken_whenCharged_thenTheChargeIsRefused() {
        tokensAreRefused();

        assertThat(subject.charge(charge(NUMBERS.incrementAndGet(), UUID.randomUUID())))
            .isInstanceOf(Charge.Refused.class);
    }

    @Test
    void givenTheProviderDown_whenCharged_thenItIsUnavailable() {
        providerIsDown();

        assertThat(subject.charge(charge(NUMBERS.incrementAndGet(), UUID.randomUUID())))
            .isInstanceOf(Charge.Unavailable.class);
    }

    @Test
    void givenTheStoresCredentialsRefused_whenCharged_thenItIsTheCredentialsNotTheCard() {
        credentialsAreRefused();

        assertThat(subject.charge(charge(NUMBERS.incrementAndGet(), UUID.randomUUID())))
            .isInstanceOf(Charge.CredentialsRefused.class);
    }
}
