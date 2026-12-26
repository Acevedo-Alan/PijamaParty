package com.pijamaparty.store.catalog.adapter.out.persistence;

import com.pijamaparty.store.catalog.application.AdminProductFilter;
import com.pijamaparty.store.catalog.application.LoadProducts;
import com.pijamaparty.store.catalog.application.ProductSummaries;
import com.pijamaparty.store.catalog.application.ProductSummaryView;
import com.pijamaparty.store.catalog.application.SaveProduct;
import com.pijamaparty.store.catalog.domain.Audience;
import com.pijamaparty.store.catalog.domain.CategoryId;
import com.pijamaparty.store.catalog.domain.Color;
import com.pijamaparty.store.catalog.domain.ContentHash;
import com.pijamaparty.store.catalog.domain.Description;
import com.pijamaparty.store.catalog.domain.ImageId;
import com.pijamaparty.store.catalog.domain.ImagePlaceholder;
import com.pijamaparty.store.catalog.domain.Material;
import com.pijamaparty.store.catalog.domain.Product;
import com.pijamaparty.store.catalog.domain.ProductDetails;
import com.pijamaparty.store.catalog.domain.ProductId;
import com.pijamaparty.store.catalog.domain.ProductImage;
import com.pijamaparty.store.catalog.domain.ProductName;
import com.pijamaparty.store.catalog.domain.ProductSearch;
import com.pijamaparty.store.catalog.domain.ProductState;
import com.pijamaparty.store.catalog.domain.Season;
import com.pijamaparty.store.catalog.domain.Size;
import com.pijamaparty.store.catalog.domain.Sku;
import com.pijamaparty.store.catalog.domain.Slug;
import com.pijamaparty.store.catalog.domain.StorageKey;
import com.pijamaparty.store.catalog.domain.UploadKey;
import com.pijamaparty.store.catalog.domain.Variant;
import com.pijamaparty.store.catalog.domain.VariantId;
import com.pijamaparty.store.platform.domain.Money;
import com.pijamaparty.store.platform.persistence.LikePattern;
import com.pijamaparty.store.platform.persistence.Savepoints;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.IntSupplier;
import javax.sql.DataSource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;
import org.springframework.stereotype.Repository;

/**
 * Products in table {@code product}, their variants in {@code variant} (V3) and their photos in {@code product_image}
 * (V3, V7, V50), within the caller's transaction. A product, its variants and its photos are written together inside a
 * savepoint: a used slug or SKU, or a missing category, rolls back only that write and becomes an outcome.
 */
@Repository
class JdbcProductStore implements LoadProducts, SaveProduct, ProductSummaries {

    private static final String SELECT_BY_ID = """
        SELECT id, category_id, name, slug, description, material, season, audience, active, created_at, updated_at
        FROM product
        WHERE id = :id
        """;

    private static final String SELECT_BY_SLUG = """
        SELECT id, category_id, name, slug, description, material, season, audience, active, created_at, updated_at
        FROM product
        WHERE slug = :slug
        """;

    private static final String LOCK_BY_ID = """
        SELECT id, category_id, name, slug, description, material, season, audience, active, created_at, updated_at
        FROM product
        WHERE id = :id
        FOR UPDATE
        """;

    private static final String LOCK_BY_VARIANT_ID = """
        SELECT p.id, p.category_id, p.name, p.slug, p.description, p.material, p.season, p.audience, p.active,
               p.created_at, p.updated_at
        FROM product p
        JOIN variant v ON v.product_id = p.id
        WHERE v.id = :variantId
        FOR UPDATE OF p
        """;

    private static final String SELECT_VARIANTS = """
        SELECT id, sku, size, size_position, color, color_position, price_cents, active, created_at, updated_at
        FROM variant
        WHERE product_id = :productId
        ORDER BY size_position, color_position, id
        """;

    private static final String SELECT_IMAGES = """
        SELECT id, color, storage_key, placeholder, position, size_table, upload_key, content_sha256, created_at
        FROM product_image
        WHERE product_id = :productId
        ORDER BY position, id
        """;

    // UC-06 (T-E8-08): newest first. One constant text whose conditions each switch off with a null parameter, never
    // built by concatenation (RNF-28). The pattern is the search with %, _ and \ escaped (LikePattern), folded like the
    // name; the SKU is compared whole. The stock comes from the ProductStock enum, over the available units of the
    // active variants (the inventory's v_variant_availability; a variant without a stock row has none): any_available
    // is null without active variants, which is OUT. The readiness (T-E1-30) comes from the ProductReadiness enum. Under a few hundred products, the plan need not be specific.
    private static final String SELECT_SUMMARIES = """
        SELECT p.id, p.category_id, p.name, p.slug, p.active,
               (SELECT count(*) FROM variant v WHERE v.product_id = p.id) AS variant_count,
               coalesce(s.any_priced, false) AS priced, coalesce(s.any_available, false) AS in_stock, i.photo_count,
               coalesce(s.units, 0) AS available_units, s.from_price_cents, cover.storage_key AS cover
        FROM product p
        CROSS JOIN LATERAL (
            SELECT bool_or(coalesce(a.available, 0) > 0) AS any_available,
                   bool_or(coalesce(a.available, 0) <= CAST(:threshold AS integer)) AS any_low,
                   bool_or(v.price_cents IS NOT NULL) AS any_priced,
                   sum(greatest(coalesce(a.available, 0), 0)) AS units,
                   min(v.price_cents) AS from_price_cents
            FROM variant v
            LEFT JOIN v_variant_availability a ON a.variant_id = v.id
            WHERE v.product_id = p.id AND v.active
        ) s
        CROSS JOIN LATERAL (SELECT count(*) AS photo_count FROM product_image pi
                            WHERE pi.product_id = p.id AND NOT pi.size_table) i
        LEFT JOIN LATERAL (SELECT storage_key FROM product_image ci
                           WHERE ci.product_id = p.id AND NOT ci.size_table
                           ORDER BY ci.position, ci.id LIMIT 1) cover ON true
        WHERE (CAST(:pattern AS text) IS NULL
               OR lower(unaccent(p.name)) LIKE lower(unaccent(CAST(:pattern AS text))) ESCAPE '\\'
               OR EXISTS (SELECT 1 FROM variant sv
                          WHERE sv.product_id = p.id AND lower(sv.sku) = lower(CAST(:sku AS text))))
          AND (CAST(:categoryId AS uuid) IS NULL OR p.category_id = CAST(:categoryId AS uuid))
          AND (CAST(:published AS boolean) IS NULL OR p.active = CAST(:published AS boolean))
          AND (CAST(:stock AS text) IS NULL
               OR (CAST(:stock AS text) = 'OUT' AND NOT coalesce(s.any_available, false))
               OR (CAST(:stock AS text) = 'LOW' AND coalesce(s.any_available, false) AND s.any_low)
               OR (CAST(:stock AS text) = 'IN_STOCK' AND coalesce(s.any_available, false) AND NOT s.any_low))
          AND (CAST(:readiness AS text) IS NULL
               OR (CAST(:readiness AS text) = 'READY' AND NOT p.active AND coalesce(s.any_priced, false)
                   AND coalesce(s.any_available, false) AND i.photo_count > 0)
               OR (CAST(:readiness AS text) = 'NO_PRICE' AND NOT coalesce(s.any_priced, false))
               OR (CAST(:readiness AS text) = 'NO_STOCK' AND NOT coalesce(s.any_available, false))
               OR (CAST(:readiness AS text) = 'NO_PHOTOS' AND i.photo_count = 0))
        ORDER BY p.created_at DESC, p.id DESC
        LIMIT :limit OFFSET :offset
        """;

    private static final String INSERT_PRODUCT = """
        INSERT INTO product (id, category_id, name, slug, description, material, season, audience, active,
                             created_at, updated_at)
        VALUES (:id, :categoryId, :name, :slug, :description, :material, :season, :audience, :active,
                :createdAt, :updatedAt)
        """;

    private static final String UPDATE_PRODUCT = """
        UPDATE product
        SET category_id = :categoryId,
            name = :name,
            slug = :slug,
            description = :description,
            material = :material,
            season = :season,
            audience = :audience,
            active = :active,
            updated_at = :updatedAt
        WHERE id = :id
        """;

    // SKU, size and color never change, so a stored variant only gets its positions, price and state.
    private static final String UPSERT_VARIANT = """
        INSERT INTO variant (id, product_id, sku, size, size_position, color, color_position, price_cents, active,
                             created_at, updated_at)
        VALUES (:id, :productId, :sku, :size, :sizePosition, :color, :colorPosition, :priceCents, :active,
                :createdAt, :updatedAt)
        ON CONFLICT (id) DO UPDATE
        SET size_position = EXCLUDED.size_position,
            color_position = EXCLUDED.color_position,
            price_cents = EXCLUDED.price_cents,
            active = EXCLUDED.active,
            updated_at = EXCLUDED.updated_at
        WHERE variant.product_id = EXCLUDED.product_id
        """;

    // Only the position of a stored photo and whether it is a size table change.
    private static final String UPSERT_IMAGE = """
        INSERT INTO product_image (id, product_id, color, storage_key, placeholder, position, size_table,
                                   upload_key, content_sha256, created_at)
        VALUES (:id, :productId, :color, :storageKey, :placeholder, :position, :sizeTable, :uploadKey, :contentSha256,
                :createdAt)
        ON CONFLICT (id) DO UPDATE
        SET position = EXCLUDED.position,
            size_table = EXCLUDED.size_table
        WHERE product_image.product_id = EXCLUDED.product_id
        """;

    private static final String DELETE_ALL_IMAGES = """
        DELETE FROM product_image
        WHERE product_id = :productId
        """;

    private static final String DELETE_OTHER_IMAGES = """
        DELETE FROM product_image
        WHERE product_id = :productId AND id NOT IN (:ids)
        """;

    private static final String SLUG_USED_ELSEWHERE = """
        SELECT EXISTS (SELECT 1 FROM product WHERE slug = :slug AND id <> :id)
        """;

    // A stored variant other than the product's own ones that has one of their SKUs.
    private static final String SKUS_USED_ELSEWHERE = """
        SELECT EXISTS (SELECT 1 FROM variant WHERE sku IN (:skus) AND id NOT IN (:ids))
        """;

    private final NamedParameterJdbcTemplate jdbc;
    private final Savepoints savepoints;

    JdbcProductStore(NamedParameterJdbcTemplate jdbc, DataSource dataSource) {
        this.jdbc = jdbc;
        this.savepoints = new Savepoints(dataSource);
    }

    @Override
    public Optional<Product> findById(ProductId id) {
        return withChildren(jdbc.query(SELECT_BY_ID, new MapSqlParameterSource("id", id.value()),
            JdbcProductStore::toProductRow));
    }

    @Override
    public Optional<Product> findBySlug(Slug slug) {
        return withChildren(jdbc.query(SELECT_BY_SLUG, new MapSqlParameterSource("slug", slug.value()),
            JdbcProductStore::toProductRow));
    }

    @Override
    public Optional<Product> lockById(ProductId id) {
        return withChildren(jdbc.query(LOCK_BY_ID, new MapSqlParameterSource("id", id.value()),
            JdbcProductStore::toProductRow));
    }

    @Override
    public Optional<Product> lockByVariantId(VariantId id) {
        return withChildren(jdbc.query(LOCK_BY_VARIANT_ID, new MapSqlParameterSource("variantId", id.value()),
            JdbcProductStore::toProductRow));
    }

    /** The product of the first row, with its variants and photos. */
    private Optional<Product> withChildren(List<ProductRow> rows) {
        return rows.stream().findFirst()
            .map(row -> {
                var productId = new MapSqlParameterSource("productId", row.id().value());
                return row.toProduct(jdbc.query(SELECT_VARIANTS, productId, JdbcProductStore::toVariant),
                    jdbc.query(SELECT_IMAGES, productId, JdbcProductStore::toImage));
            });
    }

    @Override
    public List<ProductSummaryView> list(AdminProductFilter filter, int offset, int limit) {
        var params = new MapSqlParameterSource("offset", offset).addValue("limit", limit)
            .addValue("pattern", filter.search().map(search -> LikePattern.contains(search.text())).orElse(null),
                Types.VARCHAR)
            .addValue("sku", filter.search().map(ProductSearch::text).orElse(null), Types.VARCHAR)
            .addValue("categoryId", filter.category().map(CategoryId::value).orElse(null), Types.OTHER)
            .addValue("published", filter.state().map(state -> state == ProductState.PUBLISHED).orElse(null),
                Types.BOOLEAN)
            .addValue("stock", filter.stock().map(condition -> condition.stock().name()).orElse(null), Types.VARCHAR)
            .addValue("threshold", filter.stock().map(AdminProductFilter.StockCondition::threshold).orElse(0),
                Types.INTEGER)
            .addValue("readiness", filter.readiness().map(Enum::name).orElse(null), Types.VARCHAR);
        return jdbc.query(SELECT_SUMMARIES, params, JdbcProductStore::toSummary);
    }

    @Override
    public SaveProduct.Outcome add(Product product) {
        return save(product, () -> jdbc.update(INSERT_PRODUCT, parametersOf(product)));
    }

    @Override
    public SaveProduct.Outcome update(Product product) {
        return save(product, () -> jdbc.update(UPDATE_PRODUCT, parametersOf(product)));
    }

    /** {@code productRow} writes the product's own row and answers the rows it touched. */
    private SaveProduct.Outcome save(Product product, IntSupplier productRow) {
        return savepoints.run(() -> {
            if (productRow.getAsInt() != 1) {
                throw new IllegalStateException("products are never deleted");
            }
            SqlParameterSource[] variants = product.variants().stream()
                .map(variant -> parametersOf(product.id(), variant))
                .toArray(SqlParameterSource[]::new);
            // A variant id of another product is skipped by the upsert's WHERE: never report it as saved.
            if (Arrays.stream(jdbc.batchUpdate(UPSERT_VARIANT, variants)).anyMatch(rows -> rows != 1)) {
                throw new IllegalStateException("a variant id belongs to another product");
            }
            saveImages(product);
            return SaveProduct.Outcome.SAVED;
        }, violation -> outcomeOf(violation, product));
    }

    /** Photos are the only children that are deleted: the stored ones the product no longer has go. */
    private void saveImages(Product product) {
        List<ProductImage> images = product.images();
        if (images.isEmpty()) {
            jdbc.update(DELETE_ALL_IMAGES, new MapSqlParameterSource("productId", product.id().value()));
            return;
        }
        jdbc.update(DELETE_OTHER_IMAGES, new MapSqlParameterSource()
            .addValue("productId", product.id().value())
            .addValue("ids", images.stream().map(image -> image.id().value()).toList()));
        SqlParameterSource[] rows = images.stream()
            .map(image -> parametersOf(product.id(), image))
            .toArray(SqlParameterSource[]::new);
        if (Arrays.stream(jdbc.batchUpdate(UPSERT_IMAGE, rows)).anyMatch(count -> count != 1)) {
            throw new IllegalStateException("a photo id belongs to another product");
        }
    }

    /** Runs after the savepoint was rolled back, so the queries see only what other transactions committed. */
    private Optional<SaveProduct.Outcome> outcomeOf(DataIntegrityViolationException violation, Product product) {
        if (Savepoints.isForeignKeyViolation(violation)) {
            // The only foreign key a product row has is product_category_fk; variant_product_fk points to this row.
            return Optional.of(SaveProduct.Outcome.UNKNOWN_CATEGORY);
        }
        if (!(violation instanceof DuplicateKeyException)) {
            return Optional.empty();
        }
        Boolean slugUsed = jdbc.queryForObject(SLUG_USED_ELSEWHERE, new MapSqlParameterSource()
            .addValue("slug", product.slug().value()).addValue("id", product.id().value()), Boolean.class);
        if (Boolean.TRUE.equals(slugUsed)) {
            return Optional.of(SaveProduct.Outcome.SLUG_ALREADY_USED);
        }
        List<String> skus = product.variants().stream().map(variant -> variant.sku().value()).toList();
        List<UUID> ids = product.variants().stream().map(variant -> variant.id().value()).toList();
        boolean skuUsed = !skus.isEmpty()
            && (skus.stream().distinct().count() != skus.size()
                || Boolean.TRUE.equals(jdbc.queryForObject(SKUS_USED_ELSEWHERE,
                    new MapSqlParameterSource().addValue("skus", skus).addValue("ids", ids), Boolean.class)));
        return skuUsed ? Optional.of(SaveProduct.Outcome.SKU_ALREADY_USED) : Optional.empty();
    }

    private static MapSqlParameterSource parametersOf(Product product) {
        ProductDetails details = product.details();
        return new MapSqlParameterSource()
            .addValue("id", product.id().value())
            .addValue("categoryId", details.categoryId().value())
            .addValue("name", details.name().value())
            .addValue("slug", product.slug().value())
            .addValue("description", details.description().value())
            .addValue("material", details.material().value())
            .addValue("season", details.season().name())
            .addValue("audience", details.audience().name())
            .addValue("active", product.published())
            .addValue("createdAt", toTimestamp(product.createdAt()))
            .addValue("updatedAt", toTimestamp(product.updatedAt()));
    }

    private static MapSqlParameterSource parametersOf(ProductId productId, Variant variant) {
        return new MapSqlParameterSource()
            .addValue("id", variant.id().value())
            .addValue("productId", productId.value())
            .addValue("sku", variant.sku().value())
            .addValue("size", variant.size().value())
            .addValue("sizePosition", variant.sizePosition())
            .addValue("color", variant.color().value())
            .addValue("colorPosition", variant.colorPosition())
            .addValue("priceCents", variant.price().map(Money::cents).orElse(null), Types.BIGINT)
            .addValue("active", variant.active())
            .addValue("createdAt", toTimestamp(variant.createdAt()))
            .addValue("updatedAt", toTimestamp(variant.updatedAt()));
    }

    private static MapSqlParameterSource parametersOf(ProductId productId, ProductImage image) {
        return new MapSqlParameterSource()
            .addValue("id", image.id().value())
            .addValue("productId", productId.value())
            .addValue("color", image.color().map(Color::value).orElse(null), Types.VARCHAR)
            .addValue("storageKey", image.storageKey().value())
            .addValue("placeholder", image.placeholder().value())
            .addValue("position", image.position())
            .addValue("sizeTable", image.sizeTable())
            .addValue("uploadKey", image.uploadKey().value())
            .addValue("contentSha256", image.contentHash().digest())
            .addValue("createdAt", toTimestamp(image.createdAt()));
    }

    private static OffsetDateTime toTimestamp(Instant instant) {
        return instant.atOffset(ZoneOffset.UTC);
    }

    private static Instant toInstant(ResultSet row, String column) throws SQLException {
        return row.getObject(column, OffsetDateTime.class).toInstant();
    }

    private static ProductRow toProductRow(ResultSet row, int rowNumber) throws SQLException {
        return new ProductRow(
            ProductId.of(row.getObject("id", UUID.class)),
            new ProductDetails(
                CategoryId.of(row.getObject("category_id", UUID.class)),
                new ProductName(row.getString("name")),
                new Description(row.getString("description")),
                new Material(row.getString("material")),
                Season.valueOf(row.getString("season")),
                Audience.valueOf(row.getString("audience"))),
            new Slug(row.getString("slug")),
            row.getBoolean("active"),
            toInstant(row, "created_at"),
            toInstant(row, "updated_at"));
    }

    private static Variant toVariant(ResultSet row, int rowNumber) throws SQLException {
        long priceCents = row.getLong("price_cents");
        Optional<Money> price = row.wasNull() ? Optional.empty() : Optional.of(Money.of(priceCents));
        return Variant.restore(
            VariantId.of(row.getObject("id", UUID.class)),
            new Sku(row.getString("sku")),
            new Size(row.getString("size")),
            row.getInt("size_position"),
            new Color(row.getString("color")),
            row.getInt("color_position"),
            price,
            row.getBoolean("active"),
            toInstant(row, "created_at"),
            toInstant(row, "updated_at"));
    }

    private static ProductImage toImage(ResultSet row, int rowNumber) throws SQLException {
        return ProductImage.restore(
            ImageId.of(row.getObject("id", UUID.class)),
            Optional.ofNullable(row.getString("color")).map(Color::new),
            new StorageKey(row.getString("storage_key")),
            new ImagePlaceholder(row.getString("placeholder")),
            row.getInt("position"),
            row.getBoolean("size_table"),
            UploadKey.of(row.getObject("upload_key", UUID.class)),
            ContentHash.ofDigest(row.getBytes("content_sha256")),
            toInstant(row, "created_at"));
    }

    private static ProductSummaryView toSummary(ResultSet row, int rowNumber) throws SQLException {
        return new ProductSummaryView(
            ProductId.of(row.getObject("id", UUID.class)),
            CategoryId.of(row.getObject("category_id", UUID.class)),
            row.getString("name"),
            row.getString("slug"),
            row.getBoolean("active"),
            row.getInt("variant_count"),
            row.getBoolean("priced"),
            row.getBoolean("in_stock"),
            row.getInt("photo_count"),
            row.getInt("available_units"),
            Optional.ofNullable(row.getObject("from_price_cents", Long.class)).map(Money::of),
            Optional.ofNullable(row.getString("cover")).map(StorageKey::new));
    }

    private record ProductRow(ProductId id, ProductDetails details, Slug slug, boolean published, Instant createdAt,
                              Instant updatedAt) {

        Product toProduct(List<Variant> variants, List<ProductImage> images) {
            return Product.restore(id, details, slug, published, createdAt, updatedAt, variants, images);
        }
    }
}
