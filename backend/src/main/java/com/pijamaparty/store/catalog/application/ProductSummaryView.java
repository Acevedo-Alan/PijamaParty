package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.CategoryId;
import com.pijamaparty.store.catalog.domain.ProductId;
import com.pijamaparty.store.catalog.domain.StorageKey;
import com.pijamaparty.store.platform.domain.Money;
import java.util.Objects;
import java.util.Optional;

/**
 * One row of the back-office product list (UC-06).
 *
 * @param priced  whether an active variant has a price, which publishing needs (T-E1-30)
 * @param inStock whether an active variant has available units (on hand minus reserved)
 * @param availableUnits the available units of its active variants, together (T-E8-40)
 * @param fromPrice the lowest price of its active variants (T-E8-40)
 * @param cover   the files of its first photo that is not a size table (T-E8-40)
 */
public record ProductSummaryView(ProductId id, CategoryId categoryId, String name, String slug, boolean published,
                                 int variantCount, boolean priced, boolean inStock, int photoCount,
                                 int availableUnits, Optional<Money> fromPrice, Optional<StorageKey> cover) {

    public ProductSummaryView {
        Objects.requireNonNull(fromPrice, "fromPrice");
        Objects.requireNonNull(cover, "cover");
    }
}
