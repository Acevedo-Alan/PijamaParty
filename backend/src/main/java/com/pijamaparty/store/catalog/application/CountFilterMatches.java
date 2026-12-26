package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.Audience;
import com.pijamaparty.store.catalog.domain.Season;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

/** UC-02 (T-E7-128): how many products the filter panel's choices would show, before they are applied. */
public interface CountFilterMatches {

    Result execute(Query query);

    /** The filters as the visitor sent them (see {@link ListProducts.Query}), and the text of a search, if it is one. */
    record Query(Optional<String> text, Optional<String> category, List<String> sizes, List<String> colors,
                 List<String> materials, Set<Season> seasons, Set<Audience> audiences,
                 Optional<Long> minPriceCents, Optional<Long> maxPriceCents, boolean inStockOnly) {

        public Query {
            Objects.requireNonNull(text, "text");
            Objects.requireNonNull(category, "category");
            sizes = List.copyOf(sizes);
            colors = List.copyOf(colors);
            materials = List.copyOf(materials);
            seasons = Set.copyOf(seasons);
            audiences = Set.copyOf(audiences);
            Objects.requireNonNull(minPriceCents, "minPriceCents");
            Objects.requireNonNull(maxPriceCents, "maxPriceCents");
        }
    }

    sealed interface Result {

        record Counted(FilterCounts counts) implements Result {}

        /** No active category has this slug. */
        record UnknownCategory() implements Result {}

        /** As {@link ListProducts.Result.InvalidFilter}. */
        record InvalidFilter() implements Result {}

        /** As {@link SearchProducts.Result.TextTooShort}. */
        record TextTooShort() implements Result {}
    }
}
