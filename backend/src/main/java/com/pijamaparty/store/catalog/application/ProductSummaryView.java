package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.CategoryId;
import com.pijamaparty.store.catalog.domain.ProductId;

/**
 * One row of the back-office product list (UC-06).
 *
 * @param priced  whether an active variant has a price, which publishing needs (T-E1-30)
 * @param inStock whether an active variant has available units (on hand minus reserved)
 */
public record ProductSummaryView(ProductId id, CategoryId categoryId, String name, String slug, boolean published,
                                 int variantCount, boolean priced, boolean inStock, int photoCount) {
}
