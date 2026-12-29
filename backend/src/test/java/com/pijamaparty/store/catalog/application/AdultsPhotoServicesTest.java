package com.pijamaparty.store.catalog.application;

import static com.pijamaparty.store.catalog.application.ProductFixture.ADMIN;
import static com.pijamaparty.store.catalog.application.ProductFixture.CUSTOMER;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pijamaparty.store.activity.api.ActivityAction;
import com.pijamaparty.store.activity.api.FieldChange;
import com.pijamaparty.store.catalog.domain.UploadKey;
import com.pijamaparty.store.platform.domain.Actor;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** UC-32 (T-E7-156): the administrator chooses the photo of the "Adultos" card or goes back to the store's own. */
class AdultsPhotoServicesTest {

    private static final byte[] PHOTO = TestImages.png(1600, 1200);

    private final InMemoryImageStore files = new InMemoryImageStore();
    private final InMemoryImageProcessor processor = new InMemoryImageProcessor();
    private final List<FieldChange> recorded = new ArrayList<>();
    private final AdultsPhotoRecord history = new AdultsPhotoRecord(entry -> {
        assertThat(entry.action()).isEqualTo(ActivityAction.HOME_BANNER_PHOTO_REPLACED);
        recorded.addAll(entry.changes());
    });
    private final GetAdultsPhoto get = new GetAdultsPhotoService(files);
    private final ReplaceAdultsPhoto replace = new ReplaceAdultsPhotoService(files, processor, files, history);
    private final RestoreAdultsPhoto restore = new RestoreAdultsPhotoService(files, files, history);

    @Test
    void givenNoChosenPhoto_whenTheHomePageReadsIt_thenItIsTheStoresOwn() {
        assertThat(get.execute()).isEqualTo(new GetAdultsPhoto.Result.StorePhoto());
    }

    @Test
    void givenAPhoto_whenReplacedByAnother_thenTheHomePageShowsTheNewOneAndTheOldFilesAreGone() {
        assertThat(upload(ADMIN, UUID.randomUUID(), PHOTO)).isEqualTo(new ReplaceAdultsPhoto.Result.Replaced());
        List<ProductView.ImageFile> first = chosen();

        assertThat(upload(ADMIN, UUID.randomUUID(), TestImages.png(800, 1000)))
            .isEqualTo(new ReplaceAdultsPhoto.Result.Replaced());

        assertThat(chosen()).hasSize(4).doesNotContainAnyElementsOf(first);
        assertThat(files.fileNames()).containsExactlyInAnyOrderElementsOf(
            chosen().stream().map(ProductView.ImageFile::fileName).toList());
        assertThat(recorded).containsExactly(FieldChange.of("adultsPhoto", "STORE", "CHOSEN"),
            FieldChange.of("adultsPhoto", "CHOSEN", "CHOSEN"));
    }

    @Test
    void givenAnUploadRetriedWithItsKey_whenReceived_thenNothingChanges() {
        UUID key = UUID.randomUUID();
        upload(ADMIN, key, PHOTO);

        assertThat(upload(ADMIN, key, PHOTO)).isEqualTo(new ReplaceAdultsPhoto.Result.AlreadyUploaded());

        assertThat(processor.conversions()).isEqualTo(1);
        assertThat(recorded).hasSize(1);
    }

    @Test
    void givenAChosenPhoto_whenRestoredTwice_thenTheStoresOwnShowsAndItIsRecordedOnce() {
        upload(ADMIN, UUID.randomUUID(), PHOTO);
        recorded.clear();

        for (int i = 0; i < 2; i++) {
            assertThat(restore.execute(new RestoreAdultsPhoto.Command(ADMIN)))
                .isEqualTo(new RestoreAdultsPhoto.Result.Restored());
        }

        assertThat(get.execute()).isEqualTo(new GetAdultsPhoto.Result.StorePhoto());
        assertThat(files.fileNames()).isEmpty();
        assertThat(recorded).containsExactly(FieldChange.of("adultsPhoto", "CHOSEN", "STORE"));
    }

    @Test
    void givenAFileThatIsNotAValidPhoto_whenUploaded_thenItIsRefusedAndTheCurrentOneStays() {
        upload(ADMIN, UUID.randomUUID(), PHOTO);
        List<ProductView.ImageFile> current = chosen();

        assertThat(upload(ADMIN, UUID.randomUUID(), "text".getBytes(StandardCharsets.UTF_8)))
            .isEqualTo(new ReplaceAdultsPhoto.Result.UnsupportedFormat());

        assertThat(chosen()).isEqualTo(current);
    }

    @Test
    void givenACustomer_whenReplacingOrRestoring_thenItIsForbidden() {
        assertThat(upload(CUSTOMER, UUID.randomUUID(), PHOTO)).isEqualTo(new ReplaceAdultsPhoto.Result.Forbidden());
        assertThat(restore.execute(new RestoreAdultsPhoto.Command(CUSTOMER)))
            .isEqualTo(new RestoreAdultsPhoto.Result.Forbidden());
        assertThat(files.fileNames()).isEmpty();
    }

    @Test
    void givenAChangeThatCannotBeRecorded_whenReplaced_thenTheCurrentPhotoStays() {
        upload(ADMIN, UUID.randomUUID(), PHOTO);
        List<ProductView.ImageFile> current = chosen();
        var failing = new ReplaceAdultsPhotoService(files, processor, files, new AdultsPhotoRecord(entry -> {
            throw new IllegalStateException("no database");
        }));

        assertThatThrownBy(() -> failing.execute(
            new ReplaceAdultsPhoto.Command(ADMIN, UploadKey.of(UUID.randomUUID()), PHOTO)))
            .isInstanceOf(IllegalStateException.class);

        assertThat(chosen()).isEqualTo(current);
        assertThat(files.fileNames()).hasSize(4);
    }

    private ReplaceAdultsPhoto.Result upload(Actor actor, UUID key, byte[] content) {
        return replace.execute(new ReplaceAdultsPhoto.Command(actor, UploadKey.of(key), content));
    }

    private List<ProductView.ImageFile> chosen() {
        return ((GetAdultsPhoto.Result.Chosen) get.execute()).files();
    }
}
