package com.pijamaparty.store.catalog.adapter.out.persistence;

import com.pijamaparty.store.catalog.application.ListedCategories;
import com.pijamaparty.store.catalog.domain.CategoryId;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** The categories with listed products over {@code category}, {@code product} and {@code variant}. */
@Repository
class JdbcListedCategories implements ListedCategories {

    // Listed as in ListedProductsSql.LIST: published, of an active category, with an active priced variant.
    private static final String SELECT_IDS = """
        SELECT c.id
        FROM category c
        WHERE c.active
          AND EXISTS (SELECT 1
                      FROM product p
                      JOIN variant v ON v.product_id = p.id AND v.active AND v.price_cents IS NOT NULL
                      WHERE p.category_id = c.id AND p.active)
        """;

    private final JdbcTemplate jdbc;

    JdbcListedCategories(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Set<CategoryId> withListedProducts() {
        return new HashSet<>(jdbc.query(SELECT_IDS, (row, number) -> CategoryId.of(row.getObject("id", UUID.class))));
    }
}
