package com.pijamaparty.store.catalog.adapter.out.persistence;

import com.pijamaparty.store.catalog.application.FilterCountsQuery;
import com.pijamaparty.store.catalog.application.FilterCountsQueryContractTest;
import com.pijamaparty.store.catalog.domain.Category;
import com.pijamaparty.store.catalog.domain.Product;
import com.pijamaparty.store.catalog.domain.VariantId;
import com.pijamaparty.store.platform.testing.ApiTest;
import org.junit.jupiter.api.AfterEach;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.testcontainers.containers.PostgreSQLContainer;

/** Runs on committed rows (as {@code JdbcProductStoreContractTest}), with the stock in the inventory's table. */
@ApiTest
class JdbcFilterCountsQueryContractTest extends FilterCountsQueryContractTest {

    private final ListingTables tables;
    private final JdbcFilterCountsQuery adapter;
    private final JdbcProductSearch search;

    JdbcFilterCountsQueryContractTest(JdbcFilterCountsQuery adapter, JdbcProductSearch search,
                                      JdbcCategoryStore categories, JdbcProductStore products,
                                      PlatformTransactionManager transactionManager, JdbcTemplate app,
                                      PostgreSQLContainer<?> postgres) {
        this.tables = new ListingTables(categories, products, transactionManager, app, postgres);
        this.adapter = adapter;
        this.search = search;
    }

    /** Each call in its own transaction, as a use case would run it. */
    @Override
    protected FilterCountsQuery createSubject() {
        return (text, filter) -> tables.transactions().execute(status -> adapter.counts(text, filter));
    }

    @Override
    protected void givenCategory(Category category) {
        tables.add(category);
    }

    @Override
    protected void givenProduct(Product product) {
        tables.add(product);
    }

    @Override
    protected void givenAvailable(VariantId variant, int available) {
        tables.setAvailable(variant, available);
    }

    @Override
    protected void givenIndexed(Product product) {
        tables.transactions().executeWithoutResult(status -> search.refreshProduct(product.id()));
    }

    @AfterEach
    void cleanUp() {
        tables.cleanUp();
    }
}
