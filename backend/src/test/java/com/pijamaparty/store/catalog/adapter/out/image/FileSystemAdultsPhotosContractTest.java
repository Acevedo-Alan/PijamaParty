package com.pijamaparty.store.catalog.adapter.out.image;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.catalog.application.AdultsPhotoKey;
import com.pijamaparty.store.catalog.application.AdultsPhotos;
import com.pijamaparty.store.catalog.application.AdultsPhotosContractTest;
import com.pijamaparty.store.catalog.application.ImageStore;
import com.pijamaparty.store.catalog.domain.ProductImage;
import com.pijamaparty.store.catalog.domain.StorageKey;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class FileSystemAdultsPhotosContractTest extends AdultsPhotosContractTest {

    @TempDir
    Path uploads;

    private FileSystemImageStore files;

    @BeforeEach
    void open() {
        files = new FileSystemImageStore(uploads.toString());
    }

    @Override
    protected ImageStore store() {
        return files;
    }

    @Override
    protected AdultsPhotos photos() {
        return files;
    }

    @Test
    void givenTwoPhotos_whenListed_thenTheLastOneWrittenComesFirst() throws IOException {
        written("b", Instant.parse("2026-12-28T10:00:00Z"));
        written("a", Instant.parse("2026-12-28T09:00:00Z"));
        written("c", Instant.parse("2026-12-28T11:00:00Z"));

        assertThat(files.newestFirst()).extracting(StorageKey::value).containsExactly(
            AdultsPhotoKey.PREFIX + "c", AdultsPhotoKey.PREFIX + "b", AdultsPhotoKey.PREFIX + "a");
    }

    @ParameterizedTest
    @ValueSource(ints = {400, 600, 800, 1200})
    void givenAFileOfThePhotoLost_whenListed_thenThePhotoIsLeftOut(int lost) throws IOException {
        written("a", Instant.parse("2026-12-28T09:00:00Z"));
        Files.delete(uploads.resolve(AdultsPhotoKey.PREFIX + "a-" + lost + ".webp"));

        assertThat(files.newestFirst()).isEmpty();
    }

    @Test
    void givenNoUploadsDirectoryYet_whenListed_thenThereIsNone() {
        assertThat(new FileSystemImageStore(uploads.resolve("nested").toString()).newestFirst()).isEmpty();
    }

    private void written(String name, Instant at) throws IOException {
        for (int width : ProductImage.WIDTHS) {
            Path file = Files.write(uploads.resolve(AdultsPhotoKey.PREFIX + name + "-" + width + ".webp"), new byte[] {1});
            Files.setLastModifiedTime(file, FileTime.from(at));
        }
    }
}
