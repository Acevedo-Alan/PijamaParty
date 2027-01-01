package com.pijamaparty.store.ordering.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.ordering.application.OrdersToPay.OrderToPay;
import com.pijamaparty.store.ordering.application.PurchasesToPay.Purchase;
import com.pijamaparty.store.ordering.domain.OrderAmounts;
import com.pijamaparty.store.ordering.domain.OrderId;
import com.pijamaparty.store.ordering.domain.OrderLine;
import com.pijamaparty.store.ordering.domain.OrderStatus;
import com.pijamaparty.store.ordering.domain.PaymentProvider;
import com.pijamaparty.store.ordering.domain.ShippingAddress;
import com.pijamaparty.store.platform.domain.Money;
import com.pijamaparty.store.platform.testing.ContractTest;
import com.pijamaparty.store.shipping.api.Province;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;

/** Contract of {@link ChargeCards} (UC-14, T-E3-29): what the buyer is told of a card charged on the page. */
public abstract class ChargeCardsContractTest<T extends ChargeCards> extends ContractTest<T> {

    private static final AtomicLong NUMBERS = new AtomicLong(8000);

    protected static final PayOrderWithCard.Card CARD =
        new PayOrderWithCard.Card("card-token-1", "visa", PayOrderWithCard.CardType.CREDIT_CARD, Optional.empty(), 1, "DNI",
            "12345678");

    /** T-E3-41: of the $ 44.500 of {@link #orderToPay()}. */
    protected static final Purchase PURCHASE = new Purchase("Ana", "Pérez", "3425551234",
        new ShippingAddress("San Martín", "1234", Optional.of("3"), Optional.empty(), "Santa Fe", "S3000ABC"),
        Province.SANTA_FE,
        List.of(new OrderLine(UUID.randomUUID(), "PL-M-ROSA", "Pijama Luna", "M", "Rosa", Money.of(2_000_000), 2)),
        OrderAmounts.of(Money.of(4_000_000), Money.zero(), Money.of(450_000)));

    /** The next cards are rejected for insufficient funds. */
    protected abstract void cardsAreRejectedForInsufficientFunds();

    /** The next cards stay in review. */
    protected abstract void cardsAreInReview();

    /** The provider fails or cannot be reached. */
    protected abstract void providerIsDown();

    protected OrderToPay orderToPay() {
        return new OrderToPay(OrderId.of(UUID.randomUUID()), NUMBERS.incrementAndGet(), OrderStatus.AWAITING_PAYMENT,
            Money.of(4_450_000), PaymentProvider.MERCADOPAGO, "Ana Pérez", "ana@example.com",
            Instant.now().plusSeconds(1800));
    }

    @Test
    void givenAnApprovedCard_whenCharged_thenItIsApproved() {
        assertThat(subject.charge(orderToPay(), PURCHASE, CARD, UUID.randomUUID()))
            .isEqualTo(new PayOrderWithCard.Result.Approved());
    }

    @Test
    void givenACardWithoutFunds_whenCharged_thenItIsRejectedForInsufficientFunds() {
        cardsAreRejectedForInsufficientFunds();

        assertThat(subject.charge(orderToPay(), PURCHASE, CARD, UUID.randomUUID()))
            .isEqualTo(new PayOrderWithCard.Result.Rejected(PayOrderWithCard.Rejection.INSUFFICIENT_FUNDS));
    }

    @Test
    void givenACardInReview_whenCharged_thenItIsInProcess() {
        cardsAreInReview();

        assertThat(subject.charge(orderToPay(), PURCHASE, CARD, UUID.randomUUID()))
            .isEqualTo(new PayOrderWithCard.Result.InProcess());
    }

    @Test
    void givenTheProviderDown_whenCharged_thenItIsUnavailable() {
        providerIsDown();

        assertThat(subject.charge(orderToPay(), PURCHASE, CARD, UUID.randomUUID()))
            .isEqualTo(new PayOrderWithCard.Result.ProviderUnavailable());
    }
}
