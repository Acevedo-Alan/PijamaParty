package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.Audience;
import com.pijamaparty.store.catalog.domain.Season;
import com.pijamaparty.store.platform.domain.Money;
import java.util.List;
import java.util.Map;

/**
 * How many listed products each option of the filter panel would show (UC-02, T-E7-128). An option's count is that of
 * the current filters with the option alone in its group, so the counts of a group do not depend on what is chosen in
 * it; an option without products is absent. {@code total} counts the current filters, {@code inStock} the same ones
 * with only products in stock, and {@code prices} the "from" prices, ascending, of the products that pass every filter
 * but the price range.
 */
public record FilterCounts(long total, long inStock, Map<String, Long> sizes, Map<String, Long> colors,
                           Map<String, Long> materials, Map<Season, Long> seasons, Map<Audience, Long> audiences,
                           List<PriceCount> prices) {

    public FilterCounts {
        sizes = Map.copyOf(sizes);
        colors = Map.copyOf(colors);
        materials = Map.copyOf(materials);
        seasons = Map.copyOf(seasons);
        audiences = Map.copyOf(audiences);
        prices = List.copyOf(prices);
    }

    /** How many products have this "from" price. */
    public record PriceCount(Money price, long products) {}
}
