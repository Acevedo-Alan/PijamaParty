package com.pijamaparty.store.catalog.application;

import static com.pijamaparty.store.catalog.application.ProductFixture.ADMIN;
import static com.pijamaparty.store.catalog.application.ProductFixture.CATEGORY;
import static com.pijamaparty.store.catalog.application.ProductFixture.CUSTOMER;
import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.activity.api.ActivityAction;
import com.pijamaparty.store.catalog.application.ImportProduct.Command;
import com.pijamaparty.store.catalog.application.ImportProduct.Result;
import com.pijamaparty.store.catalog.domain.Audience;
import com.pijamaparty.store.catalog.domain.CategoryId;
import com.pijamaparty.store.catalog.domain.ProductImportPlan;
import com.pijamaparty.store.catalog.domain.ProductImportRow;
import com.pijamaparty.store.catalog.domain.ProductImportRow.Problem;
import com.pijamaparty.store.catalog.domain.Season;
import com.pijamaparty.store.platform.domain.Actor;
import com.pijamaparty.store.platform.domain.Money;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** UC-49: the preview of a CSV of products and the creation of each one. */
class ProductImportServicesTest {

    private final ProductFixture fixture = new ProductFixture();

    @Test
    void givenARowWithoutSizes_whenImported_thenItIsHiddenWithOnePricedVariantWithoutStock() {
        ProductView product = imported(row("Bata Luna", "", ""));

        assertThat(product.published()).isFalse();
        assertThat(product.images()).isEmpty();
        assertThat(product.description()).isEqualTo("Suave.");
        assertThat(product.material()).isEqualTo("Sin especificar");
        assertThat(product.variants()).singleElement().satisfies(variant -> {
            assertThat(variant.size()).isEqualTo("Único");
            assertThat(variant.color()).isEqualTo("Único");
            assertThat(variant.price()).contains(Money.of(2_785_050));
            assertThat(variant.active()).isTrue();
            assertThat(fixture.stockLevels.onHandOf(variant.id())).contains(0);
        });
        assertThat(fixture.activity.entries()).singleElement().satisfies(entry ->
            assertThat(entry.action()).isEqualTo(ActivityAction.PRODUCT_CREATED));
    }

    @Test
    void givenSizesAndColors_whenImported_thenEveryCombinationHasThePrice() {
        ProductView product = imported(row("Bata Luna", "S,M", "Rosa,Negro"));

        assertThat(product.variants()).hasSize(4)
            .allSatisfy(variant -> assertThat(variant.price()).contains(Money.of(2_785_050)));
        assertThat(fixture.stockLevels.opened()).isEqualTo(4);
    }

    @Test
    void givenPricesBySize_whenImported_thenEveryColorOfASizeHasItsPriceAndOneWithoutAPriceIsNotForSale() {
        ProductView product = imported(new ProductImportRow("Bata Luna", "", "28000", "Verano", "S,M,L",
            "Rosa,Negro", "", "S=27500,L=", "", "", ""));

        assertThat(product.variants()).extracting(variant -> variant.size() + variant.price().map(Money::cents))
            .containsExactlyInAnyOrder("SOptional[2750000]", "SOptional[2750000]", "MOptional[2800000]",
                "MOptional[2800000]", "LOptional.empty", "LOptional.empty");
        assertThat(fixture.activity.entries()).singleElement().satisfies(entry ->
            assertThat(entry.changes()).anySatisfy(change ->
                assertThat(change.after()).contains("S $27.500, M $28.000, L -")));
    }

    @Test
    void givenARowWithItsOwnDetails_whenImported_thenTheyWinOverTheFilesAndTheRestIsTheFiles() {
        ProductView product = imported(new ProductImportRow("Bata Luna", "", "28000", "Verano", "", "", "", "", "",
            "SUMMER", "KIDS"));

        assertThat(product.season()).isEqualTo(Season.SUMMER);
        assertThat(product.audience()).isEqualTo(Audience.KIDS);
        assertThat(product.material()).isEqualTo("Sin especificar");
    }

    @Test
    void givenNoChoiceForTheFile_whenImported_thenOnlyARowWithEverythingIsCreated() {
        var complete = new ProductImportRow("Bata Luna", "", "28000", "Verano", "", "", "", "", "Algodón", "SUMMER",
            "KIDS");

        assertThat(fixture.importProduct.execute(new Command(ADMIN, complete, CATEGORY, null, null, null)))
            .isInstanceOf(Result.Created.class);
        assertThat(fixture.importProduct.execute(new Command(ADMIN, row("Otra", "", ""), CATEGORY, null, null, null)))
            .isEqualTo(new Result.InvalidDetails(Set.of(ProductDetailsInput.Field.MATERIAL,
                ProductDetailsInput.Field.SEASON, ProductDetailsInput.Field.AUDIENCE)));
    }

    @Test
    void givenAProductThatExists_whenImportedAgain_thenNothingChanges() {
        ProductView stored = fixture.created("Bata Luna");

        assertThat(execute(ADMIN, row("BATA LÚNA", "", ""), CATEGORY)).isEqualTo(new Result.AlreadyExists("bata-luna"));
        assertThat(ProductView.of(fixture.products.findById(stored.id()).orElseThrow())).isEqualTo(stored);
        assertThat(fixture.products.all()).hasSize(1);
        assertThat(fixture.stockLevels.opened()).isZero();
    }

    @Test
    void givenASkuThatClashes_whenImported_thenItIsRetriedWithAnother() {
        String used = imported(row("Bata Luna", "", "")).variants().getFirst().sku();
        fixture.skus.thenReturn(used);

        assertThat(imported(row("Bata Sol", "", "")).variants().getFirst().sku()).isNotEqualTo(used);
        assertThat(fixture.products.all()).hasSize(2);
    }

    @Test
    void givenABadRowOrDetailsOrCategory_whenImported_thenItIsNamedAndNothingIsCreated() {
        assertThat(execute(ADMIN, new ProductImportRow("Luna", "", "", "Verano", "", "", "", "", "", "", ""), CATEGORY))
            .isEqualTo(new Result.InvalidRow(Set.of(Problem.EMPTY_PRICE)));
        assertThat(fixture.importProduct.execute(new Command(ADMIN, row("Luna", "", ""), CATEGORY, " ",
            Season.WINTER, Audience.WOMEN)))
            .isEqualTo(new Result.InvalidDetails(Set.of(ProductDetailsInput.Field.MATERIAL)));
        assertThat(execute(ADMIN, row("Luna", "", ""), CategoryId.of(UUID.randomUUID())))
            .isEqualTo(new Result.UnknownCategory());
        assertThat(fixture.products.all()).isEmpty();
    }

    @Test
    void givenStoredProductsAndCategories_whenPreviewed_thenTheyAreRecognizedAndNothingIsCreated() {
        fixture.created("Bata Luna");

        ProductImportPlan plan = ((PreviewProductImport.Result.Previewed) fixture.previewProducts.execute(
            new PreviewProductImport.Query(ADMIN, List.of(row("bata luna", "", ""), row("Bata Sol", "", "")))))
            .plan();

        assertThat(plan.rows().get(0)).isInstanceOf(ProductImportPlan.Outcome.Exists.class);
        assertThat(plan.rows().get(1)).isInstanceOfSatisfying(ProductImportPlan.Outcome.New.class, planned ->
            assertThat(planned.category().orElseThrow().id()).isEqualTo(CATEGORY));
        assertThat(plan.newCategories()).isEmpty();
        assertThat(fixture.products.all()).hasSize(1);
    }

    @Test
    void givenAnotherActor_whenPreviewingOrImporting_thenItIsForbidden() {
        assertThat(execute(CUSTOMER, row("Luna", "", ""), CATEGORY)).isEqualTo(new Result.Forbidden());
        assertThat(execute(Actor.system(), row("Luna", "", ""), CATEGORY)).isEqualTo(new Result.Forbidden());
        assertThat(fixture.previewProducts.execute(new PreviewProductImport.Query(CUSTOMER, List.of())))
            .isEqualTo(new PreviewProductImport.Result.Forbidden());
        assertThat(fixture.products.all()).isEmpty();
    }

    private ProductView imported(ProductImportRow row) {
        return ((Result.Created) execute(ADMIN, row, CATEGORY)).product();
    }

    private Result execute(Actor actor, ProductImportRow row, CategoryId category) {
        return fixture.importProduct.execute(new Command(actor, row, category, "Sin especificar", Season.MID_SEASON,
            Audience.WOMEN));
    }

    private static ProductImportRow row(String name, String sizes, String colors) {
        return new ProductImportRow(name, "Suave.", "27850.50", "Verano", sizes, colors, "", "", "", "", "");
    }
}
