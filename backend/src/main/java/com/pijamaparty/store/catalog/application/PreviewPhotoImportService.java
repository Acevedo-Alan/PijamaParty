package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.PhotoImportPlan;
import com.pijamaparty.store.platform.domain.Role;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class PreviewPhotoImportService implements PreviewPhotoImport {

    /** Bounds the read; far above the shop's catalog. */
    static final int MAX_PRODUCTS = 5_000;

    private final ImportableProducts products;

    PreviewPhotoImportService(ImportableProducts products) {
        this.products = products;
    }

    @Override
    @Transactional(readOnly = true)
    public Result execute(Query query) {
        if (!query.actor().is(Role.ADMIN)) {
            return new Result.Forbidden();
        }
        return new Result.Previewed(PhotoImportPlan.of(query.folders(), products.byName(MAX_PRODUCTS)));
    }
}
