package com.pijamaparty.store.catalog.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.catalog.domain.PhotoImportPlan;
import com.pijamaparty.store.catalog.domain.PhotoImportPlan.Outcome;
import com.pijamaparty.store.catalog.domain.UploadKey;
import com.pijamaparty.store.platform.domain.Actor;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** UC-48: the preview of a photo import. */
class PreviewPhotoImportServiceTest {

    private final ProductFixture fixture = new ProductFixture();

    @Test
    void givenAPhotoUploadedWithItsKey_whenPreviewedAgain_thenItIsAlreadyUploaded() {
        ProductView product = fixture.created("Pijama Luna");
        UploadKey stored = UploadKey.of(UUID.randomUUID());
        UploadKey fresh = UploadKey.of(UUID.randomUUID());
        fixture.uploadImage.execute(new UploadProductImage.Command(ProductFixture.ADMIN, product.id(), stored,
            Optional.empty(), false, TestImages.png(40, 30)));

        PhotoImportPlan plan = preview(ProductFixture.ADMIN, "Pijama Luna", stored, fresh);

        assertThat(plan.folders()).singleElement().satisfies(folder ->
            assertThat(folder.outcome()).isInstanceOfSatisfying(Outcome.Matched.class, matched -> {
                assertThat(matched.product().id()).isEqualTo(product.id());
                assertThat(matched.alreadyUploaded()).containsExactly(stored);
                assertThat(matched.toUpload()).containsExactly(fresh);
            }));
    }

    @Test
    void givenACustomer_whenPreviewed_thenItIsForbidden() {
        assertThat(fixture.previewImport.execute(new PreviewPhotoImport.Query(ProductFixture.CUSTOMER, List.of())))
            .isEqualTo(new PreviewPhotoImport.Result.Forbidden());
    }

    private PhotoImportPlan preview(Actor actor, String folder, UploadKey... photos) {
        var query = new PreviewPhotoImport.Query(actor, List.of(new PhotoImportPlan.Folder(folder, List.of(photos))));
        return ((PreviewPhotoImport.Result.Previewed) fixture.previewImport.execute(query)).plan();
    }
}
