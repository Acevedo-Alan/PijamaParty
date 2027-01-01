package com.pijamaparty.store.ordering.application;

import com.pijamaparty.store.ordering.application.OrdersToPay.OrderToPay;
import com.pijamaparty.store.ordering.application.PurchasesToPay.Purchase;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;

/** Fake of {@link ChargeCards}: answers what the test chose (approved by default). Records the charged orders. */
public class InMemoryChargeCards implements ChargeCards {

    private final List<OrderToPay> charged = new CopyOnWriteArrayList<>();
    private final List<Purchase> purchases = new CopyOnWriteArrayList<>();
    private volatile PayOrderWithCard.Result answer = new PayOrderWithCard.Result.Approved();

    @Override
    public PayOrderWithCard.Result charge(OrderToPay order, Purchase purchase, PayOrderWithCard.Card card,
                                          UUID idempotencyKey) {
        charged.add(order);
        purchases.add(purchase);
        return answer;
    }

    /** The next charges answer this. */
    public void answers(PayOrderWithCard.Result next) {
        answer = next;
    }

    /** What was bought in each charge, in order (T-E3-41). */
    public List<Purchase> purchases() {
        return List.copyOf(purchases);
    }

    /** Every order charged, in order. */
    public List<OrderToPay> charged() {
        return List.copyOf(charged);
    }
}
