package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.UploadKey;
import java.util.List;
import java.util.Optional;

/** Runs over the fake product store; {@code published} makes no difference to this read. */
class InMemoryImportableProductsContractTest extends ImportableProductsContractTest<ImportableProducts> {

    private final ProductFixture fixture = new ProductFixture();
    private int photos;

    @Override
    protected ImportableProducts createSubject() {
        return fixture.products;
    }

    @Override
    protected void givenProduct(String name, boolean published, List<UploadKey> uploadKeys) {
        ProductView product = fixture.created(name);
        for (UploadKey key : uploadKeys) {
            fixture.uploadImage.execute(new UploadProductImage.Command(ProductFixture.ADMIN, product.id(), key,
                Optional.empty(), false, TestImages.png(10 + photos++, 10)));
        }
    }
}
