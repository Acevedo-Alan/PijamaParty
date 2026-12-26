package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.ProductId;
import com.pijamaparty.store.catalog.domain.StorageKey;
import com.pijamaparty.store.catalog.domain.VariantId;
import java.util.Objects;
import java.util.Optional;

/**
 * One row of the "Stock" screen (UC-07, T-E8-09): an active variant and its units; one without stock has none.
 *
 * @param cover the files of its product's first photo that is not a size table (T-E8-40)
 */
public record StockOverviewRow(VariantId variantId, ProductId productId, String productName, String size, String color,
                               String sku, boolean published, int onHand, int reserved, int available,
                               Optional<StorageKey> cover) {

    public StockOverviewRow {
        Objects.requireNonNull(variantId, "variantId");
        Objects.requireNonNull(productId, "productId");
        Objects.requireNonNull(productName, "productName");
        Objects.requireNonNull(size, "size");
        Objects.requireNonNull(color, "color");
        Objects.requireNonNull(sku, "sku");
        Objects.requireNonNull(cover, "cover");
    }
}
