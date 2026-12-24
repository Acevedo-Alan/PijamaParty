package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.activity.api.ActivityAction;
import com.pijamaparty.store.catalog.domain.Product;
import com.pijamaparty.store.platform.domain.Role;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class MarkSizeTableService implements MarkSizeTable {

    private final LoadProducts loadProducts;
    private final SaveProduct saveProduct;
    private final CatalogActivity activity;

    MarkSizeTableService(LoadProducts loadProducts, SaveProduct saveProduct, CatalogActivity activity) {
        this.loadProducts = loadProducts;
        this.saveProduct = saveProduct;
        this.activity = activity;
    }

    @Override
    @Transactional
    public Result execute(Command command) {
        if (!command.actor().is(Role.ADMIN)) {
            return new Result.Forbidden();
        }
        Optional<Product> found = loadProducts.lockById(command.productId());
        if (found.isEmpty()) {
            return new Result.NotFound();
        }
        Product product = found.get();
        return switch (product.markSizeTable(command.imageId(), command.sizeTable())) {
            case UNKNOWN_IMAGE -> new Result.NotFound();
            case UNCHANGED -> new Result.Marked(ProductView.of(product));
            case CHANGED -> {
                if (saveProduct.update(product) != SaveProduct.Outcome.SAVED) {
                    throw new IllegalStateException("marking a photo touches no slug, SKU or category");
                }
                activity.record(CatalogEntries.product(command.actor(), ActivityAction.PRODUCT_SIZE_TABLE_MARKED,
                    product));
                yield new Result.Marked(ProductView.of(product));
            }
        };
    }
}
