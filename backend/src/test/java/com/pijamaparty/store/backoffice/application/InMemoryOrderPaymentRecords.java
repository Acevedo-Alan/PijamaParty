package com.pijamaparty.store.backoffice.application;

import com.pijamaparty.store.payments.api.PaymentRecords.OrderPayments;
import com.pijamaparty.store.payments.api.PaymentRecords.PaymentRecord;
import com.pijamaparty.store.payments.api.PaymentRecords.Status;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArrayList;

/** Fake of {@link OrderPaymentRecords}. */
public class InMemoryOrderPaymentRecords implements OrderPaymentRecords {

    private static final Set<Status> GIVEN_BACK = Set.of(Status.PARTIALLY_REFUNDED, Status.REFUNDED, Status.CHARGED_BACK);

    private final List<OrderPayments> orders = new CopyOnWriteArrayList<>();

    /** Test arrangement: the providers said this of the payments of an order. */
    public void holds(OrderPayments order) {
        orders.add(new OrderPayments(order.orderId(), order.orderNumber(), order.expected(),
            order.records().stream().sorted(Comparator.comparing(PaymentRecord::at)).toList()));
    }

    @Override
    public List<PaymentRecord> ofOrder(long orderNumber) {
        return orders.stream().filter(order -> order.orderNumber() == orderNumber)
            .flatMap(order -> order.records().stream()).toList();
    }

    @Override
    public List<OrderPayments> toReview(Instant since) {
        return orders.stream()
            .filter(order -> latest(order).filter(at -> !at.isBefore(since)).isPresent() && hasSomething(order))
            .sorted(Comparator.comparing((OrderPayments order) -> latest(order).orElseThrow()).reversed())
            .toList();
    }

    private static Optional<Instant> latest(OrderPayments order) {
        return order.records().stream()
            .filter(record -> record.status() == Status.APPROVED || GIVEN_BACK.contains(record.status()))
            .map(PaymentRecord::at).max(Comparator.naturalOrder());
    }

    private static boolean hasSomething(OrderPayments order) {
        List<PaymentRecord> approved =
            order.records().stream().filter(record -> record.status() == Status.APPROVED).toList();
        return approved.size() > 1
            || approved.stream().anyMatch(record -> record.amount().filter(order.expected()::equals).isEmpty()
                && record.amount().isPresent())
            || order.records().stream().anyMatch(record -> GIVEN_BACK.contains(record.status()));
    }
}
