package com.pijamaparty.store.catalog.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.catalog.domain.ProductImage;
import com.pijamaparty.store.catalog.domain.StorageKey;
import com.pijamaparty.store.catalog.domain.UploadKey;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** The contract of {@link AdultsPhotos}, over the files an {@link ImageStore} wrote. */
public abstract class AdultsPhotosContractTest {

    protected abstract ImageStore store();

    protected abstract AdultsPhotos photos();

    @Test
    void givenNoPhotoOfTheCard_whenListed_thenThereIsNone() {
        assertThat(photos().newestFirst()).isEmpty();

        save(StorageKey.of(UUID.randomUUID()));

        assertThat(photos().newestFirst()).as("a product's photo is not the card's").isEmpty();
    }

    @Test
    void givenPhotosOfTheCard_whenListed_thenTheyAreTheCompleteOnesUntilDeleted() {
        StorageKey key = AdultsPhotoKey.of(UploadKey.of(UUID.randomUUID()), new byte[] {1});
        for (int width : ProductImage.WIDTHS) {
            store().save(key, List.of(new ImageProcessor.Rendition(width, new byte[] {1})));
            if (width != ProductImage.WIDTHS.getLast()) {
                assertThat(photos().newestFirst()).as("still being saved").isEmpty();
            }
        }
        store().delete(key);

        save(key);
        assertThat(photos().newestFirst()).containsExactly(key);

        store().delete(key);
        assertThat(photos().newestFirst()).isEmpty();
    }

    private void save(StorageKey key) {
        store().save(key, ProductImage.WIDTHS.stream()
            .map(width -> new ImageProcessor.Rendition(width, new byte[] {1})).toList());
    }
}
