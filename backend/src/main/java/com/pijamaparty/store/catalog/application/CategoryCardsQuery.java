package com.pijamaparty.store.catalog.application;

import java.util.List;

/** Outbound read port: the category cards (UC-30, T-E7-155). */
public interface CategoryCardsQuery {

    /** The active categories with at least one listed product (as {@link ListedCategories}), by position. */
    List<CategoryCard> cards();
}
