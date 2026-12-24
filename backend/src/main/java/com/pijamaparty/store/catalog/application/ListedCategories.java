package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.CategoryId;
import java.util.Set;

/** Outbound read port: the categories with something to show a visitor (UC-01). */
public interface ListedCategories {

    /** The active categories with at least one listed product: published, with an active priced variant. */
    Set<CategoryId> withListedProducts();
}
