package com.pijamaparty.store.payments.adapter.out.persistence;

import com.pijamaparty.store.payments.api.CardRejection;
import com.pijamaparty.store.payments.api.PaymentProvider;
import com.pijamaparty.store.payments.api.PaymentRecords.OrderPayments;
import com.pijamaparty.store.payments.api.PaymentRecords.PaymentRecord;
import com.pijamaparty.store.payments.api.PaymentRecords.Status;
import com.pijamaparty.store.payments.application.LoadPaymentRecords;
import com.pijamaparty.store.platform.domain.Money;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * T-E3-40: reads {@code payment_event} (V22, V52) for the back office, in the caller's transaction. Row Level Security
 * shows the rows to the administrator and the system only (RNF-27).
 */
@Repository
class JdbcPaymentRecords implements LoadPaymentRecords {

    private static final String SELECT_OF_ORDER = """
        SELECT provider, external_payment_id, status, reason, amount_cents, received_at
        FROM payment_event WHERE order_number = :orderNumber
        ORDER BY received_at, external_payment_id, status
        """;

    // An order_number of no payment is no order of this store (T-E3-15): the join leaves it out. The expected amount is
    // the same in every payment of an order.
    private static final String SELECT_TO_REVIEW = """
        WITH recent AS (
            SELECT e.order_number, max(e.received_at) AS latest
            FROM payment_event e
            WHERE e.status IN ('APPROVED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'CHARGED_BACK') AND e.received_at >= :since
            GROUP BY e.order_number
        ), review AS (
            SELECT r.order_number, r.latest, p.order_id, p.amount_cents AS expected_cents
            FROM recent r
            JOIN LATERAL (
                SELECT order_id, amount_cents FROM payment WHERE order_number = r.order_number
                ORDER BY created_at LIMIT 1) p ON TRUE
            WHERE EXISTS (SELECT 1 FROM payment_event e WHERE e.order_number = r.order_number AND (
                      e.status IN ('PARTIALLY_REFUNDED', 'REFUNDED', 'CHARGED_BACK')
                      OR (e.status = 'APPROVED' AND e.amount_cents <> p.amount_cents)))
               OR (SELECT count(*) FROM payment_event e
                   WHERE e.order_number = r.order_number AND e.status = 'APPROVED') > 1
        )
        SELECT w.order_id, w.order_number, w.expected_cents, e.provider, e.external_payment_id, e.status, e.reason,
               e.amount_cents, e.received_at
        FROM review w JOIN payment_event e ON e.order_number = w.order_number
        ORDER BY w.latest DESC, w.order_number DESC, e.received_at, e.external_payment_id, e.status
        """;

    private final NamedParameterJdbcTemplate jdbc;

    JdbcPaymentRecords(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<PaymentRecord> ofOrder(long orderNumber) {
        return jdbc.query(SELECT_OF_ORDER, new MapSqlParameterSource("orderNumber", orderNumber),
            (row, n) -> recordOf(row));
    }

    @Override
    public List<OrderPayments> toReview(Instant since) {
        Map<UUID, OrderPayments> orders = new LinkedHashMap<>();
        jdbc.query(SELECT_TO_REVIEW, new MapSqlParameterSource("since", since.atOffset(ZoneOffset.UTC)), row -> {
            UUID order = row.getObject("order_id", UUID.class);
            List<PaymentRecord> records = new ArrayList<>(
                orders.containsKey(order) ? orders.get(order).records() : List.of());
            records.add(recordOf(row));
            orders.put(order, new OrderPayments(order, row.getLong("order_number"),
                Money.of(row.getLong("expected_cents")), records));
        });
        return List.copyOf(orders.values());
    }

    private static PaymentRecord recordOf(ResultSet row) throws SQLException {
        return new PaymentRecord(PaymentProvider.valueOf(row.getString("provider")),
            row.getString("external_payment_id"), Status.valueOf(row.getString("status")),
            Optional.ofNullable(row.getString("reason")).map(CardRejection::valueOf),
            Optional.ofNullable(row.getObject("amount_cents", Long.class)).map(Money::of),
            row.getObject("received_at", OffsetDateTime.class).toInstant());
    }
}
