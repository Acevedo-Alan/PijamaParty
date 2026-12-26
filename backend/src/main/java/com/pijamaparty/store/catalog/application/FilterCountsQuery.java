package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.ProductFilter;
import com.pijamaparty.store.catalog.domain.SearchText;
import java.util.Optional;

/** Outbound read port of the filter panel's counts (UC-02), over the same listed products as {@link ProductListingQuery}. */
public interface FilterCountsQuery {

    /** The counts for the listed products, or for those that match {@code text} (UC-26). */
    FilterCounts counts(Optional<SearchText> text, ProductFilter filter);
}
