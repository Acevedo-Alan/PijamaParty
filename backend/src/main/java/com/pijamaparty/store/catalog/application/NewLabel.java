package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.Product;
import java.time.Instant;
import java.util.List;

/** The grid's rows as items at {@code now}, with the "Nuevo" label only while it says something (D-05, T-E7-92). */
final class NewLabel {

    private NewLabel() {}

    static List<ProductListingItem> items(List<ListedProduct> rows, CountNewArrivals arrivals, Instant now) {
        if (rows.isEmpty()) {
            return List.of();
        }
        CountNewArrivals.NewArrivals counted = arrivals.countSince(now.minus(Product.NEW_FOR));
        boolean labelsNew = Product.labelsNewProducts(counted.recent(), counted.listed());
        return rows.stream().map(row -> row.toItem(now, labelsNew)).toList();
    }
}
