package com.pijamaparty.store.catalog.adapter.out.persistence;

import com.pijamaparty.store.catalog.application.FilterCounts;
import com.pijamaparty.store.catalog.application.FilterCountsQuery;
import com.pijamaparty.store.catalog.domain.Audience;
import com.pijamaparty.store.catalog.domain.ProductFilter;
import com.pijamaparty.store.catalog.domain.SearchText;
import com.pijamaparty.store.catalog.domain.Season;
import com.pijamaparty.store.platform.domain.Money;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/** The counts of the filter panel (UC-02, T-E7-128) in one constant query (RNF-28), within the caller's transaction. */
@Repository
class JdbcFilterCountsQuery implements FilterCountsQuery {

    // The listed products of ListedProductsSql, each with whether it passes every filter instead of leaving out the
    // ones that do not: a group's counts skip its own filter. "offer" holds the size and color pairs with stock.
    private static final String COUNTS = """
        WITH search AS (
            SELECT websearch_to_tsquery('spanish', unaccent(CAST(:q AS text))) AS query
        ),
        listed AS (
            SELECT p.id, p.material, p.season, p.audience,
                   min(v.price_cents) AS from_price_cents,
                   bool_or(coalesce(a.available, 0) > 0) AS in_stock,
                   (cardinality(CAST(:materials AS text[])) = 0 OR p.material = ANY (CAST(:materials AS text[]))) AS material_ok,
                   (cardinality(CAST(:seasons AS text[])) = 0 OR p.season = ANY (CAST(:seasons AS text[]))) AS season_ok,
                   (cardinality(CAST(:audiences AS text[])) = 0 OR p.audience = ANY (CAST(:audiences AS text[]))) AS audience_ok
            FROM product p
            JOIN category c ON c.id = p.category_id AND c.active
            JOIN variant v ON v.product_id = p.id AND v.active AND v.price_cents IS NOT NULL
            LEFT JOIN v_variant_availability a ON a.variant_id = v.id
            WHERE p.active
              AND (CAST(:q AS text) IS NULL OR p.search_vector @@ (SELECT query FROM search))
              AND (CAST(:categoryId AS uuid) IS NULL OR p.category_id = CAST(:categoryId AS uuid))
            GROUP BY p.id
        ),
        offer AS (
            SELECT v.product_id, v.size, v.color,
                   (cardinality(CAST(:sizes AS text[])) = 0 OR v.size = ANY (CAST(:sizes AS text[]))) AS size_ok,
                   (cardinality(CAST(:colors AS text[])) = 0 OR v.color = ANY (CAST(:colors AS text[]))) AS color_ok
            FROM listed l
            JOIN variant v ON v.product_id = l.id AND v.active AND v.price_cents IS NOT NULL
            JOIN v_variant_availability a ON a.variant_id = v.id AND a.available > 0
        ),
        checked AS (
            SELECT l.*,
                   (NOT :inStockOnly OR l.in_stock) AS stock_ok,
                   (CAST(:minPriceCents AS bigint) IS NULL OR l.from_price_cents >= CAST(:minPriceCents AS bigint))
                       AND (CAST(:maxPriceCents AS bigint) IS NULL OR l.from_price_cents <= CAST(:maxPriceCents AS bigint)) AS price_ok,
                   (cardinality(CAST(:sizes AS text[])) = 0 AND cardinality(CAST(:colors AS text[])) = 0
                       OR EXISTS (SELECT 1 FROM offer o WHERE o.product_id = l.id AND o.size_ok AND o.color_ok)) AS offer_ok
            FROM listed l
        )
        SELECT 'TOTAL' AS facet, '' AS value, count(*) AS products
        FROM checked WHERE material_ok AND season_ok AND audience_ok AND price_ok AND offer_ok AND stock_ok
        UNION ALL
        SELECT 'IN_STOCK', '', count(*)
        FROM checked WHERE material_ok AND season_ok AND audience_ok AND price_ok AND offer_ok AND in_stock
        UNION ALL
        SELECT 'SIZE', o.size, count(DISTINCT k.id)
        FROM checked k JOIN offer o ON o.product_id = k.id AND o.color_ok
        WHERE k.material_ok AND k.season_ok AND k.audience_ok AND k.price_ok
        GROUP BY o.size
        UNION ALL
        SELECT 'COLOR', o.color, count(DISTINCT k.id)
        FROM checked k JOIN offer o ON o.product_id = k.id AND o.size_ok
        WHERE k.material_ok AND k.season_ok AND k.audience_ok AND k.price_ok
        GROUP BY o.color
        UNION ALL
        SELECT 'MATERIAL', material, count(*)
        FROM checked WHERE season_ok AND audience_ok AND price_ok AND offer_ok AND stock_ok
        GROUP BY material
        UNION ALL
        SELECT 'SEASON', season, count(*)
        FROM checked WHERE material_ok AND audience_ok AND price_ok AND offer_ok AND stock_ok
        GROUP BY season
        UNION ALL
        SELECT 'AUDIENCE', audience, count(*)
        FROM checked WHERE material_ok AND season_ok AND price_ok AND offer_ok AND stock_ok
        GROUP BY audience
        UNION ALL
        SELECT 'PRICE', CAST(from_price_cents AS text), count(*)
        FROM checked WHERE material_ok AND season_ok AND audience_ok AND offer_ok AND stock_ok
        GROUP BY from_price_cents
        """;

    private enum Facet { TOTAL, IN_STOCK, SIZE, COLOR, MATERIAL, SEASON, AUDIENCE, PRICE }

    private final NamedParameterJdbcTemplate jdbc;

    JdbcFilterCountsQuery(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public FilterCounts counts(Optional<SearchText> text, ProductFilter filter) {
        Map<Facet, Map<String, Long>> facets = new EnumMap<>(Facet.class);
        jdbc.query(COUNTS, ListedProductsSql.parameters(text.map(SearchText::value).orElse(null), filter), row -> {
            facets.computeIfAbsent(Facet.valueOf(row.getString("facet")), facet -> new HashMap<>())
                .put(row.getString("value"), row.getLong("products"));
        });
        return new FilterCounts(single(facets, Facet.TOTAL), single(facets, Facet.IN_STOCK), of(facets, Facet.SIZE),
            of(facets, Facet.COLOR), of(facets, Facet.MATERIAL), seasons(of(facets, Facet.SEASON)),
            audiences(of(facets, Facet.AUDIENCE)), prices(of(facets, Facet.PRICE)));
    }

    private static Map<String, Long> of(Map<Facet, Map<String, Long>> facets, Facet facet) {
        return facets.getOrDefault(facet, Map.of());
    }

    private static long single(Map<Facet, Map<String, Long>> facets, Facet facet) {
        return of(facets, facet).getOrDefault("", 0L);
    }

    private static Map<Season, Long> seasons(Map<String, Long> bySeason) {
        Map<Season, Long> counts = new EnumMap<>(Season.class);
        bySeason.forEach((season, products) -> counts.put(Season.valueOf(season), products));
        return counts;
    }

    /** What a filter by each audience shows: a unisex product counts for women and for men too. */
    private static Map<Audience, Long> audiences(Map<String, Long> ofProducts) {
        Map<Audience, Long> counts = new EnumMap<>(Audience.class);
        for (Audience audience : Audience.values()) {
            long products = Audience.shownBy(Set.of(audience)).stream()
                .mapToLong(shown -> ofProducts.getOrDefault(shown.name(), 0L)).sum();
            if (products > 0) {
                counts.put(audience, products);
            }
        }
        return counts;
    }

    private static List<FilterCounts.PriceCount> prices(Map<String, Long> byCents) {
        List<FilterCounts.PriceCount> counts = new ArrayList<>();
        byCents.forEach((cents, products) ->
            counts.add(new FilterCounts.PriceCount(Money.of(Long.parseLong(cents)), products)));
        counts.sort((one, other) -> Long.compare(one.price().cents(), other.price().cents()));
        return counts;
    }
}
