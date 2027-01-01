package com.pijamaparty.store.backoffice.domain;

import com.pijamaparty.store.platform.domain.Money;
import java.util.Collection;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * UC-18 (T-E3-42): what is wrong with the payments of an order, most urgent first. Only to warn the administrator: it
 * changes neither the order nor its stock.
 */
public enum PaymentProblem {

    CHARGED_BACK,

    /** More than one approved payment that nobody gave back. */
    DUPLICATE,

    /** An approved payment, not given back, for an amount other than the order's. */
    OTHER_AMOUNT,

    REFUNDED,

    PARTIALLY_REFUNDED;

    /** Money of the buyer or of the store is at stake and nobody acted yet. */
    public boolean isUrgent() {
        return this == CHARGED_BACK || this == DUPLICATE || this == OTHER_AMOUNT;
    }

    /** What the provider once said of a payment; the statuses that say nothing here are left out. */
    public enum Said {
        APPROVED,
        PARTIALLY_REFUNDED,
        REFUNDED,
        CHARGED_BACK
    }

    /** @param amount empty when it was not stored */
    public record Payment(String id, Said said, Optional<Money> amount) {}

    /** The problems of the payments of an order that costs {@code total}. */
    public static Set<PaymentProblem> of(Collection<Payment> payments, Money total) {
        Set<PaymentProblem> problems = EnumSet.noneOf(PaymentProblem.class);
        Set<String> refunded = payments.stream().filter(payment -> payment.said() == Said.REFUNDED).map(Payment::id)
            .collect(Collectors.toSet());
        Set<String> givenBack = new HashSet<>(refunded);
        for (Payment payment : payments) {
            switch (payment.said()) {
                case APPROVED -> { }
                case PARTIALLY_REFUNDED -> {
                    // The rest may have been refunded later: then all of it was
                    if (!refunded.contains(payment.id())) {
                        problems.add(PARTIALLY_REFUNDED);
                    }
                }
                case REFUNDED -> problems.add(REFUNDED);
                case CHARGED_BACK -> {
                    problems.add(CHARGED_BACK);
                    givenBack.add(payment.id());
                }
            }
        }
        List<Payment> kept = payments.stream()
            .filter(payment -> payment.said() == Said.APPROVED && !givenBack.contains(payment.id())).toList();
        if (kept.stream().map(Payment::id).distinct().count() > 1) {
            problems.add(DUPLICATE);
        }
        if (kept.stream().anyMatch(payment -> payment.amount().filter(amount -> !amount.equals(total)).isPresent())) {
            problems.add(OTHER_AMOUNT);
        }
        return problems;
    }
}
