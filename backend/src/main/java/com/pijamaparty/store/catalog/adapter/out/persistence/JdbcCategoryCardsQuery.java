package com.pijamaparty.store.catalog.adapter.out.persistence;

import com.pijamaparty.store.catalog.application.CategoryCard;
import com.pijamaparty.store.catalog.application.CategoryCardsQuery;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** The category cards over the tables of {@link ListedProductsSql}, in one constant query (RNF-28). */
@Repository
class JdbcCategoryCardsQuery implements CategoryCardsQuery {

    // Listed and sold out as in ListedProductsSql.LIST; the first photo is also the grid's (never a size table).
    private static final String CARDS = """
        WITH listed AS (
            SELECT p.id, p.category_id, p.created_at, NOT bool_or(coalesce(a.available, 0) > 0) AS sold_out
            FROM product p
            JOIN variant v ON v.product_id = p.id AND v.active AND v.price_cents IS NOT NULL
            LEFT JOIN v_variant_availability a ON a.variant_id = v.id
            WHERE p.active
            GROUP BY p.id
        ),
        counted AS (
            SELECT category_id, count(*) AS products FROM listed GROUP BY category_id
        ),
        photo AS (
            SELECT DISTINCT ON (l.category_id) l.category_id, l.sold_out, i.storage_key, i.placeholder
            FROM listed l
            JOIN LATERAL (
                SELECT storage_key, placeholder
                FROM product_image
                WHERE product_id = l.id AND NOT size_table
                ORDER BY position, id
                LIMIT 1
            ) i ON true
            ORDER BY l.category_id, l.sold_out, l.created_at DESC, l.id DESC
        )
        SELECT c.slug, c.name, n.products, f.storage_key, f.placeholder, coalesce(f.sold_out, false) AS photo_sold_out
        FROM category c
        JOIN counted n ON n.category_id = c.id
        LEFT JOIN photo f ON f.category_id = c.id
        WHERE c.active
        ORDER BY c.position, c.created_at, c.id
        """;

    private final JdbcTemplate jdbc;

    JdbcCategoryCardsQuery(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<CategoryCard> cards() {
        return jdbc.query(CARDS, JdbcCategoryCardsQuery::toCard);
    }

    private static CategoryCard toCard(ResultSet row, int rowNumber) throws SQLException {
        return new CategoryCard(row.getString("slug"), row.getString("name"), row.getLong("products"),
            ListedProductsSql.image(row), row.getBoolean("photo_sold_out"));
    }
}
