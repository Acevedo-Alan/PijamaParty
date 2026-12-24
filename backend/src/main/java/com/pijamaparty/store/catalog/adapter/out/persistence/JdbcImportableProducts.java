package com.pijamaparty.store.catalog.adapter.out.persistence;

import com.pijamaparty.store.catalog.application.ImportableProducts;
import com.pijamaparty.store.catalog.domain.PhotoImportPlan.ImportableProduct;
import com.pijamaparty.store.catalog.domain.ProductId;
import com.pijamaparty.store.catalog.domain.ProductName;
import com.pijamaparty.store.catalog.domain.Slug;
import com.pijamaparty.store.catalog.domain.UploadKey;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/** UC-48: the products and their photos' upload keys, over {@code product} and {@code product_image}. */
@Repository
class JdbcImportableProducts implements ImportableProducts {

    private static final String SELECT_PRODUCTS = """
        SELECT p.id, p.name, p.slug,
               ARRAY(SELECT i.upload_key FROM product_image i WHERE i.product_id = p.id) AS upload_keys
        FROM product p
        ORDER BY p.name, p.id
        LIMIT :limit
        """;

    private final NamedParameterJdbcTemplate jdbc;

    JdbcImportableProducts(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<ImportableProduct> byName(int limit) {
        return jdbc.query(SELECT_PRODUCTS, new MapSqlParameterSource("limit", limit), JdbcImportableProducts::product);
    }

    private static ImportableProduct product(ResultSet row, int rowNumber) throws SQLException {
        UUID[] keys = (UUID[]) row.getArray("upload_keys").getArray();
        return new ImportableProduct(ProductId.of(row.getObject("id", UUID.class)),
            new ProductName(row.getString("name")), new Slug(row.getString("slug")),
            Arrays.stream(keys).map(UploadKey::of).collect(Collectors.toUnmodifiableSet()));
    }
}
