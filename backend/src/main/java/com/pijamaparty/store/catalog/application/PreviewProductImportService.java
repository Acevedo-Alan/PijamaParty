package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.ProductImportPlan;
import com.pijamaparty.store.platform.domain.Role;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class PreviewProductImportService implements PreviewProductImport {

    /** Bounds the read; far above the shop's catalog. */
    static final int MAX_PRODUCTS = 5_000;

    private final ImportableProducts products;
    private final LoadCategories categories;

    PreviewProductImportService(ImportableProducts products, LoadCategories categories) {
        this.products = products;
        this.categories = categories;
    }

    @Override
    @Transactional(readOnly = true)
    public Result execute(Query query) {
        if (!query.actor().is(Role.ADMIN)) {
            return new Result.Forbidden();
        }
        return new Result.Previewed(ProductImportPlan.of(query.rows(), products.byName(MAX_PRODUCTS),
            categories.findAll()));
    }
}
