package com.pijamaparty.store.notifications.adapter.out.ordering;

import com.pijamaparty.store.notifications.adapter.out.mail.EmailWriter;
import com.pijamaparty.store.ordering.api.PaidOrders.Address;
import com.pijamaparty.store.ordering.api.PaidOrders.Line;
import com.pijamaparty.store.ordering.api.PaidOrders.PaidOrder;
import com.pijamaparty.store.platform.domain.Money;
import com.pijamaparty.store.platform.domain.SingleValue;
import com.pijamaparty.store.settings.api.StoreContact.Contact;
import java.net.URI;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.springframework.context.MessageSource;

/** An email about an order: the parts of every email, plus the order's summary, amounts and address. */
final class OrderEmailWriter extends EmailWriter<OrderEmailWriter> {

    OrderEmailWriter(MessageSource messages, URI publicUrl, Contact contact) {
        super(messages, publicUrl, contact);
    }

    @Override
    protected OrderEmailWriter self() {
        return this;
    }

    /** The province whose estimate is the short one: where the store is. */
    static final String SANTA_FE = "SANTA_FE";

    /**
     * {@code $ 44.500}: grouped pesos, as the storefront's {@code formatMoney} writes them, with the cents ({@code
     * $ 44.500,50}) only when there are some. Straight from the cents.
     */
    static String pesos(Money amount) {
        var symbols = new DecimalFormatSymbols(CUSTOMER_LOCALE);
        symbols.setGroupingSeparator('.');
        String pesos = "$ " + new DecimalFormat("#,##0", symbols).format(amount.cents() / 100);
        return amount.cents() % 100 == 0 ? pesos : pesos + "," + String.format(Locale.ROOT, "%02d", amount.cents() % 100);
    }

    /** @param province the constant of {@code shipping.api.Province}, as {@code ordering.api} gives it */
    String province(String province) {
        return message("province." + province);
    }

    /** The courier and the estimate to a province: Santa Fe is the short one (T-E3-35, as the storefront's FAQ). */
    String delivery(Address address) {
        return message(SANTA_FE.equals(address.province())
            ? "notifications.order.delivery.santa-fe"
            : "notifications.order.delivery.elsewhere");
    }

    /** How it was paid, from the order's payment provider (the constant of {@code ordering.domain.PaymentProvider}). */
    String payment(PaidOrder order) {
        return message("notifications.order.payment." + order.paymentProvider());
    }

    /**
     * The lines with their totals, then, apart and without dividers, subtotal, discount (only with a coupon) and
     * shipping, then the total under its own line (T-E3-36).
     */
    OrderEmailWriter summary(PaidOrder order) {
        appendHtml(TABLE_OPEN + "margin:0\">\n");
        for (Line line : order.lines()) {
            String quantity = Integer.toString(line.quantity());
            // T-E1-34: "Único" as a color says nothing, so the line leaves it out.
            boolean named = !SingleValue.is(line.color());
            String detail = named
                ? message("notifications.order.line-detail", line.size(), line.color(), quantity)
                : message("notifications.order.line-detail.no-color", line.size(), quantity);
            String text = named
                ? message("notifications.order.line", line.productName(), line.size(), line.color(), quantity)
                : message("notifications.order.line.no-color", line.productName(), line.size(), quantity);
            row(escape(line.productName()) + "<br><span style=\"font-size:13px;color:" + INK_SOFT + "\">"
                    + escape(detail) + "</span>",
                text, pesos(line.amount()), LINE_ROW);
        }
        appendHtml("</table>\n");
        appendText("\n");
        appendHtml(TABLE_OPEN + "margin:0 0 18px\">\n");
        row(message("notifications.order.subtotal"), pesos(order.subtotal()), AMOUNT_ROW);
        if (!order.discount().isZero()) {
            row(message("notifications.order.discount", order.couponCode().orElse("")),
                "- " + pesos(order.discount()), AMOUNT_ROW);
        }
        row(message("notifications.order.shipping"), order.shipping().isZero()
            ? message("notifications.order.free-shipping")
            : pesos(order.shipping()), AMOUNT_ROW);
        row(message("notifications.order.total"), pesos(order.total()), TOTAL_ROW);
        appendHtml("</table>\n");
        appendText("\n");
        return this;
    }

    /** Street and number, floor and apartment when there are, then city, province and postal code. */
    List<String> address(Address address) {
        List<String> first = new ArrayList<>();
        first.add(address.street() + " " + address.number());
        address.floor().ifPresent(floor -> first.add(message("notifications.order.floor", floor)));
        address.apartment().ifPresent(apartment -> first.add(message("notifications.order.apartment", apartment)));
        return List.of(String.join(", ", first),
            address.city() + ", " + province(address.province()),
            message("notifications.order.postal-code", address.postalCode()));
    }

    private static final String TABLE_OPEN = "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" "
        + "cellspacing=\"0\" style=\"border-collapse:collapse;";

    /** A product: a thin divider under it. */
    private static final String LINE_ROW = "border-bottom:1px solid " + LINE + ";padding:14px 0";
    /** An amount: no divider, muted, with more air than a divider would give. */
    private static final String AMOUNT_ROW = "color:" + INK_SOFT + ";padding:5px 0";
    /** The total: its own heavier line above. */
    private static final String TOTAL_ROW = "font-weight:bold;font-size:17px;color:" + ACCENT + ";border-top:2px solid "
        + LINE + ";padding:14px 0 0";

    private void row(String label, String amount, String style) {
        row(escape(label), label, amount, style);
    }

    /** @param htmlLabel the label already escaped, for the HTML; {@code textLabel} for the plain text */
    private void row(String htmlLabel, String textLabel, String amount, String style) {
        // The first amount row gets the space that tells the products from the breakdown.
        appendHtml("<tr><td style=\"" + style + "\">" + htmlLabel
            + "</td><td style=\"" + style + ";text-align:right;white-space:nowrap;padding-left:12px\">"
            + escape(amount) + "</td></tr>\n");
        appendText(textLabel + ": " + amount + "\n");
    }
}
