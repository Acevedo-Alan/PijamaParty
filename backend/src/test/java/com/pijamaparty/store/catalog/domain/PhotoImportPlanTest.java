package com.pijamaparty.store.catalog.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.catalog.domain.PhotoImportPlan.Folder;
import com.pijamaparty.store.catalog.domain.PhotoImportPlan.ImportableProduct;
import com.pijamaparty.store.catalog.domain.PhotoImportPlan.Outcome;
import java.text.Normalizer;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/** UC-48: which photos of a zip go to which product. */
class PhotoImportPlanTest {

    @Test
    void givenFoldersNamedBySlugOrExactName_whenPlanned_thenEachMatchesItsProduct() {
        ImportableProduct luna = product("Pijama Luna", 0);
        ImportableProduct ninas = product("Pijama Niñas", 0);
        String fromMacOs = Normalizer.normalize("Pijama Niñas", Normalizer.Form.NFD);

        PhotoImportPlan plan = PhotoImportPlan.of(
            List.of(folder("pijama-luna", keys(1)), folder(" " + fromMacOs + " ", keys(2))), List.of(luna, ninas));

        assertThat(matched(plan, 0).product()).isEqualTo(luna);
        assertThat(matched(plan, 1).product()).isEqualTo(ninas);
        assertThat(plan.productsWithoutPhotos()).isEmpty();
    }

    @Test
    void givenAFolderThatIsNotTheExactName_whenPlanned_thenItHasNoProduct() {
        ImportableProduct luna = product("Pijama Luna", 0);

        PhotoImportPlan plan = PhotoImportPlan.of(
            List.of(folder("Pijama luna", keys(1)), folder("Luna", keys(1))), List.of(luna));

        assertThat(plan.folders()).extracting(PhotoImportPlan.PlannedFolder::outcome)
            .containsOnly(new Outcome.UnknownProduct());
        assertThat(plan.productsWithoutPhotos()).containsExactly(luna);
    }

    @Test
    void givenTwoFoldersOfOneProduct_whenPlanned_thenTheSecondIsReported() {
        ImportableProduct luna = product("Pijama Luna", 0);

        PhotoImportPlan plan = PhotoImportPlan.of(
            List.of(folder("pijama-luna", keys(1)), folder("Pijama Luna", keys(1))), List.of(luna));

        assertThat(matched(plan, 0).toUpload()).hasSize(1);
        assertThat(plan.folders().get(1).outcome()).isEqualTo(new Outcome.RepeatedProduct(luna));
    }

    @Test
    void givenAProductWith6PhotosAndAFolderWith3_whenPlanned_then2AreUploadedAnd1IsBeyondTheLimit() {
        List<UploadKey> photos = keys(3);

        PhotoImportPlan plan = PhotoImportPlan.of(List.of(folder("pijama-luna", photos)),
            List.of(product("Pijama Luna", 6)));

        assertThat(matched(plan, 0).toUpload()).containsExactly(photos.get(0), photos.get(1));
        assertThat(matched(plan, 0).beyondLimit()).containsExactly(photos.get(2));
    }

    @Test
    void givenPhotosImportedBefore_whenPlanned_thenTheyAreAlreadyUploadedEvenOnAFullProduct() {
        List<UploadKey> stored = keys(Product.MAX_IMAGES);
        var full = new ImportableProduct(ProductId.of(UUID.randomUUID()), new ProductName("Pijama Luna"),
            new Slug("pijama-luna"), Set.copyOf(stored));

        PhotoImportPlan plan = PhotoImportPlan.of(List.of(folder("pijama-luna", stored)), List.of(full));

        assertThat(matched(plan, 0).alreadyUploaded()).containsExactlyElementsOf(stored);
        assertThat(matched(plan, 0).toUpload()).isEmpty();
        assertThat(matched(plan, 0).beyondLimit()).isEmpty();
    }

    @Test
    void givenProductsWithAndWithoutPhotos_whenPlanned_thenOnlyThoseThatStayWithoutAreListedInOrder() {
        ImportableProduct first = product("Bata", 0);
        ImportableProduct receiving = product("Pijama Luna", 0);
        ImportableProduct last = product("Remerón", 0);

        PhotoImportPlan plan = PhotoImportPlan.of(List.of(folder("pijama-luna", keys(1))),
            List.of(first, product("Con fotos", 1), receiving, last));

        assertThat(plan.productsWithoutPhotos()).containsExactly(first, last);
    }

    private static Outcome.Matched matched(PhotoImportPlan plan, int folder) {
        return (Outcome.Matched) plan.folders().get(folder).outcome();
    }

    private static Folder folder(String name, List<UploadKey> photos) {
        return new Folder(name, photos);
    }

    private static List<UploadKey> keys(int count) {
        return Stream.generate(() -> UploadKey.of(UUID.randomUUID())).limit(count).toList();
    }

    private static ImportableProduct product(String name, int photos) {
        var productName = new ProductName(name);
        return new ImportableProduct(ProductId.of(UUID.randomUUID()), productName, productName.slug(),
            keys(photos).stream().collect(Collectors.toSet()));
    }
}
