package com.pijamaparty.store.catalog.adapter.out.persistence;

import com.pijamaparty.store.TestcontainersConfiguration;
import com.pijamaparty.store.catalog.application.ImportableProducts;
import com.pijamaparty.store.catalog.application.ImportableProductsContractTest;
import com.pijamaparty.store.catalog.domain.PhotoImportPlan.ImportableProduct;
import com.pijamaparty.store.catalog.domain.ProductName;
import com.pijamaparty.store.catalog.domain.UploadKey;
import com.pijamaparty.store.platform.testing.ApiTest;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;

/** Runs on committed rows stored as the owner, each read in its own transaction (UC-48). */
@ApiTest
class JdbcImportableProductsContractTest extends ImportableProductsContractTest<ImportableProducts> {

    private final InTransaction inTransaction;
    private final JdbcTemplate owner;
    private final UUID category = UUID.randomUUID();

    JdbcImportableProductsContractTest(JdbcImportableProducts adapter, PlatformTransactionManager transactionManager,
                                       PostgreSQLContainer<?> postgres) {
        this.inTransaction = new InTransaction(adapter, new TransactionTemplate(transactionManager));
        this.owner = new JdbcTemplate(new DriverManagerDataSource(postgres.getJdbcUrl(), "tienda_owner",
            TestcontainersConfiguration.OWNER_PASSWORD));
    }

    @Override
    protected ImportableProducts createSubject() {
        return inTransaction;
    }

    @BeforeEach
    void createCategory() {
        cleanUp();
        owner.update("""
            insert into category (id, name, slug, position, active, created_at, updated_at)
            values (?, 'Verano', 'verano', 0, true, now(), now())
            """, category);
    }

    @AfterEach
    void cleanUp() {
        owner.execute("truncate stock_movement, stock_level, product_image, variant, product, size_guide, category");
    }

    @Override
    protected void givenProduct(String name, boolean published, List<UploadKey> photos) {
        UUID product = UUID.randomUUID();
        owner.update("""
            insert into product (id, category_id, name, slug, description, material, season, audience, active,
                                 created_at, updated_at)
            values (?, ?, ?, ?, '', 'Algodón', 'SUMMER', 'WOMEN', ?, now(), now())
            """, product, category, name, new ProductName(name).slug().value(), published);
        for (int position = 0; position < photos.size(); position++) {
            owner.update("""
                insert into product_image (id, product_id, storage_key, placeholder, position, upload_key,
                                           content_sha256, created_at)
                values (?, ?, ?, 'data:image/webp;base64,AAAA', ?, ?, ?, now())
                """, UUID.randomUUID(), product, "foto-" + UUID.randomUUID(), position,
                photos.get(position).value(), new byte[32]);
        }
    }

    record InTransaction(JdbcImportableProducts adapter, TransactionTemplate transactions)
        implements ImportableProducts {

        @Override
        public List<ImportableProduct> byName(int limit) {
            return transactions.execute(status -> adapter.byName(limit));
        }
    }
}
