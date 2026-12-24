package com.pijamaparty.store.catalog.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.catalog.domain.PhotoImportPlan.ImportableProduct;
import com.pijamaparty.store.catalog.domain.UploadKey;
import com.pijamaparty.store.platform.testing.ContractTest;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Contract of {@link ImportableProducts} (UC-48): every product by name with its photos' upload keys, bounded. */
public abstract class ImportableProductsContractTest<T extends ImportableProducts> extends ContractTest<T> {

    /** A product in some category, published or hidden, with a photo per upload key. */
    protected abstract void givenProduct(String name, boolean published, List<UploadKey> photos);

    @Test
    void givenPublishedAndHiddenProducts_whenRead_thenAllComeByNameWithTheirUploadKeys() {
        List<UploadKey> photos = List.of(UploadKey.of(UUID.randomUUID()), UploadKey.of(UUID.randomUUID()));
        givenProduct("Pijama Luna", false, photos);
        givenProduct("Bata", true, List.of());
        persistAndForget();

        List<ImportableProduct> products = subject.byName(10);

        assertThat(products).extracting(product -> product.name().value()).containsExactly("Bata", "Pijama Luna");
        assertThat(products).extracting(product -> product.slug().value()).containsExactly("bata", "pijama-luna");
        assertThat(products.get(0).photos()).isEmpty();
        assertThat(products.get(1).photos()).containsExactlyInAnyOrderElementsOf(photos);
    }

    @Test
    void givenMoreProductsThanTheLimit_whenRead_thenOnlyThatMany() {
        givenProduct("Bata", true, List.of());
        givenProduct("Pijama Luna", true, List.of());
        persistAndForget();

        assertThat(subject.byName(1)).extracting(product -> product.name().value()).containsExactly("Bata");
    }
}
