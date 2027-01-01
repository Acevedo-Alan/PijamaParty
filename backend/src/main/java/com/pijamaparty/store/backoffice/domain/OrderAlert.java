package com.pijamaparty.store.backoffice.domain;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/** UC-18: what the back-office order detail warns the administrator about, most urgent first. */
public enum OrderAlert {

    /** The buyer asked to withdraw from the purchase: do not ship it, arrange the return (UC-29, T-E3-26). */
    WITHDRAWAL_REQUESTED,

    /** The buyer disputed the charge with its bank: do not ship it, answer from the provider's panel (T-E3-42). */
    CHARGED_BACK,

    /** More than one approved payment: refund the extra one from the provider's panel (T-E3-42). */
    DUPLICATE_PAYMENT,

    /** A payment approved for an amount other than the order's: it does not pay it (T-E3-42). */
    AMOUNT_MISMATCH,

    /** A payment was refunded at the provider, whole: do not ship it without asking (T-E3-42). */
    PAYMENT_REFUNDED,

    /** Part of a payment was refunded at the provider (T-E3-42). */
    PAYMENT_PARTIALLY_REFUNDED,

    /** The payment was approved after the order expired or was cancelled: refund it from the provider's panel. */
    PAID_AFTER_CLOSING,

    /** The buyer's payment-confirmed email bounced: call the buyer (T-E3-22). */
    BUYER_EMAIL_BOUNCED,

    /** The buyer did not get the payment-confirmed email: call the buyer (decided in T-E3-10). */
    BUYER_EMAIL_FAILED;

    /** Why the buyer did not get the payment-confirmed email. */
    public enum BuyerEmailProblem {
        FAILED,
        BOUNCED
    }

    /** The alerts of an order, most urgent first. */
    public static List<OrderAlert> of(boolean withdrawalRequested, Set<PaymentProblem> payments,
                                      boolean paidAfterClosing, Optional<BuyerEmailProblem> buyerEmail) {
        List<OrderAlert> alerts = new ArrayList<>();
        if (withdrawalRequested) {
            alerts.add(WITHDRAWAL_REQUESTED);
        }
        // In the order of the enum, the most urgent first
        for (PaymentProblem problem : PaymentProblem.values()) {
            if (payments.contains(problem)) {
                alerts.add(switch (problem) {
                    case CHARGED_BACK -> CHARGED_BACK;
                    case DUPLICATE -> DUPLICATE_PAYMENT;
                    case OTHER_AMOUNT -> AMOUNT_MISMATCH;
                    case REFUNDED -> PAYMENT_REFUNDED;
                    case PARTIALLY_REFUNDED -> PAYMENT_PARTIALLY_REFUNDED;
                });
            }
        }
        if (paidAfterClosing) {
            alerts.add(PAID_AFTER_CLOSING);
        }
        buyerEmail.ifPresent(problem -> alerts.add(switch (problem) {
            case FAILED -> BUYER_EMAIL_FAILED;
            case BOUNCED -> BUYER_EMAIL_BOUNCED;
        }));
        return List.copyOf(alerts);
    }
}
