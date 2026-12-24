package com.pijamaparty.store.catalog.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.catalog.domain.PhotoImportPlan.ImportableProduct;
import com.pijamaparty.store.catalog.domain.ProductImportPlan.Outcome;
import com.pijamaparty.store.catalog.domain.ProductImportRow.Draft;
import com.pijamaparty.store.catalog.domain.ProductImportRow.Problem;
import com.pijamaparty.store.catalog.domain.ProductImportRow.SizePrice;
import com.pijamaparty.store.platform.domain.Money;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

/** UC-49: what each row of a CSV of products means. */
class ProductImportPlanTest {

    private static final Category PIJAMAS = Category.create(CategoryId.of(UUID.randomUUID()),
        new CategoryName("Pijamas"), List.of(), Instant.EPOCH);

    @Test
    void givenARowWithoutSizesOrColors_whenPlanned_thenItHasTheSingleVariantAndItsTextsAsTheyCome() {
        Draft draft = draft(new ProductImportRow(" Pijama  LUNA ", "Suave.\r\n\r\n¡Fresco! ", "27800", "Pijamas",
            "", " , ", "", "", "", "", ""));

        assertThat(draft.name().value()).isEqualTo("Pijama  LUNA");
        assertThat(draft.description().value()).isEqualTo("Suave.\r\n\r\n¡Fresco!");
        assertThat(draft.price().cents()).isEqualTo(2_780_000);
        assertThat(draft.variants().sizes()).containsExactly(new Size("Único"));
        assertThat(draft.variants().colors()).containsExactly(new Color("Único"));
        assertThat(draft.reviewPrice()).isFalse();
        assertThat(draft.bringsStock()).isFalse();
    }

    @Test
    void givenTheSingleSizeWithoutItsAccent_whenPlanned_thenItIsTheSameValueAsWithoutSizes() {
        Draft draft = draft(new ProductImportRow("Luna", "", "100", "Pijamas", "Unico", "UNICO", "", "unico=90", "",
            "", "unisex"));

        assertThat(draft.variants().sizes()).containsExactly(new Size("Único"));
        assertThat(draft.variants().colors()).containsExactly(new Color("Único"));
        assertThat(draft.prices().getFirst().price()).contains(Money.of(9000));
        assertThat(draft.audience()).contains(Audience.UNISEX);
    }

    @Test
    void givenSizesAndColorsBetweenCommas_whenPlanned_thenTheyKeepTheirOrder() {
        Draft draft = draft(new ProductImportRow("Luna", "", "100", "Pijamas", "S, M,,L", "Rosa", "3", "", "", "", ""));

        assertThat(draft.variants().sizes()).extracting(Size::value).containsExactly("S", "M", "L");
        assertThat(draft.variants().colors()).extracting(Color::value).containsExactly("Rosa");
        assertThat(draft.bringsStock()).isTrue();
    }

    @ParameterizedTest
    @CsvSource({"27800,2780000,false", "27800.0,2780000,false", "27850,2785000,true", "27850.50,2785050,true",
        "99.9,9990,true", "10000000,1000000000,false"})
    void givenAPriceWithADecimalPoint_whenPlanned_thenItIsExactAndReviewedUnlessAMultipleOf100(
        String price, long cents, boolean review) {
        Draft draft = draft(row("Luna", price));

        assertThat(draft.price().cents()).isEqualTo(cents);
        assertThat(draft.reviewPrice()).isEqualTo(review);
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "-100", "27.800,50", "27800,50", "1.234", "$ 100", "1e3", "10000000.01",
        "99999999999999", "٣"})
    void givenAnythingElseAsAPrice_whenPlanned_thenItIsAProblem(String price) {
        assertThat(problems(row("Luna", price))).containsExactly(Problem.INVALID_PRICE);
    }

    @Test
    void givenPricesBySize_whenPlanned_thenEachSizeHasItsOwnAndTheOthersTheRowsOne() {
        Draft draft = draft(withPrices("S,M,L,XL", " M = 27500 ,XL=, S=10283.42"));

        assertThat(draft.prices()).containsExactly(priced("S", 1_028_342), priced("M", 2_750_000),
            priced("L", 2_800_000), new SizePrice(new Size("XL"), Optional.empty()));
        assertThat(draft.pricesVary()).isTrue();
        assertThat(draft.reviewPrice()).isTrue();
    }

    @Test
    void givenTheSamePriceForEverySize_whenPlanned_thenItDoesNotVary() {
        assertThat(draft(withPrices("S,M", "S=28000")).pricesVary()).isFalse();
        assertThat(draft(withPrices("", "Único=28000")).pricesVary()).isFalse();
        assertThat(draft(withPrices("S,M", "S=,M=")).pricesVary()).isTrue();
        // The row's own price is not used here, so it is not reviewed.
        assertThat(draft(new ProductImportRow("Luna", "", "99.50", "Pijamas", "S", "", "", "S=100", "", "", ""))
            .reviewPrice()).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {"S", "S:100", "=100", "XS=100", "S=100,S=200", "S=0", "S=1.000,50", "S=$100"})
    void givenPricesBySizeThatAreNotValid_whenPlanned_thenTheyAreAProblem(String prices) {
        assertThat(problems(withPrices("S,M", prices))).containsExactly(Problem.INVALID_SIZE_PRICES);
    }

    @Test
    void givenItsOwnMaterialSeasonAndAudience_whenPlanned_thenTheRowBringsThem() {
        Draft draft = draft(withDetails(" Algodón ", "winter", " KIDS "));

        assertThat(draft.material()).contains(new Material("Algodón"));
        assertThat(draft.season()).contains(Season.WINTER);
        assertThat(draft.audience()).contains(Audience.KIDS);
        Draft without = draft(withDetails(" ", "", ""));
        assertThat(without.material()).isEmpty();
        assertThat(without.season()).isEmpty();
        assertThat(without.audience()).isEmpty();
        assertThat(problems(withDetails("a".repeat(81), "Otoño", "Bebés"))).containsExactlyInAnyOrder(
            Problem.INVALID_MATERIAL, Problem.INVALID_SEASON, Problem.INVALID_AUDIENCE);
    }

    @Test
    void givenARowWithSeveralProblems_whenPlanned_thenAllAreNamed() {
        assertThat(problems(new ProductImportRow(" ", "a".repeat(5001), "", " ", "S,S", "", "", "", "", "", "")))
            .containsExactlyInAnyOrder(Problem.EMPTY_NAME, Problem.DESCRIPTION_TOO_LONG, Problem.EMPTY_PRICE,
                Problem.EMPTY_CATEGORY, Problem.INVALID_VARIANTS);
        assertThat(problems(new ProductImportRow("a".repeat(121), "a\u0000b", "1", "c".repeat(81), "", "", "", "", "", "", "")))
            .containsExactlyInAnyOrder(Problem.INVALID_NAME, Problem.INVALID_DESCRIPTION, Problem.INVALID_CATEGORY);
    }

    @Test
    void givenAStoredProductWithOtherCaseAndAccents_whenPlanned_thenItExistsWhateverElseTheRowSays() {
        ImportableProduct stored = product("Medias 3/4 EL ETERNAUTA");

        ProductImportPlan plan = ProductImportPlan.of(List.of(row("medias 3/4 él eternauta", "")), List.of(stored),
            List.of());

        assertThat(plan.rows()).containsExactly(new Outcome.Exists(stored));
        assertThat(plan.newCategories()).isEmpty();
    }

    @Test
    void givenTwoRowsWithTheSameName_whenPlanned_thenTheSecondIsAProblem() {
        ProductImportPlan plan = plan(row("Pijama Luna", "100"), row("PIJAMA LUNA", "100"));

        assertThat(plan.rows().get(0)).isInstanceOf(Outcome.New.class);
        assertThat(plan.rows().get(1)).isEqualTo(new Outcome.Rejected(Set.of(Problem.REPEATED_NAME)));
    }

    @Test
    void givenKnownNewAndNotedCategories_whenPlanned_thenOnlyTheMissingOnesAreNewOnce() {
        ProductImportPlan plan = plan(inCategory("A", "PIJAMAS"),
            inCategory("B", "Pijamas (revisar adulto/infantil)"), inCategory("C", "Medias (3/4)"),
            inCategory("D", "medias 3/4"), inCategory("E", "Batas (revisar)"));

        assertThat(plan.newCategories()).extracting(CategoryName::value).containsExactly("Medias (3/4)", "Batas");
        assertThat(created(plan, 0).category()).contains(PIJAMAS);
        assertThat(created(plan, 0).draft().category().toReview()).isFalse();
        assertThat(created(plan, 1).category()).contains(PIJAMAS);
        assertThat(created(plan, 1).draft().category().toReview()).isTrue();
        assertThat(created(plan, 2).category()).isEmpty();
        assertThat(created(plan, 4).draft().category().toReview()).isTrue();
    }

    @Test
    void givenARowWithProblems_whenPlanned_thenItsCategoryIsNotNew() {
        assertThat(plan(new ProductImportRow("Luna", "", "", "Batas", "", "", "", "", "", "", "")).newCategories()).isEmpty();
    }

    private static ProductImportPlan plan(ProductImportRow... rows) {
        return ProductImportPlan.of(List.of(rows), List.of(), List.of(PIJAMAS));
    }

    private static Outcome.New created(ProductImportPlan plan, int row) {
        return (Outcome.New) plan.rows().get(row);
    }

    private static Draft draft(ProductImportRow row) {
        return created(plan(row), 0).draft();
    }

    private static Set<Problem> problems(ProductImportRow row) {
        return ((Outcome.Rejected) plan(row).rows().getFirst()).problems();
    }

    private static ProductImportRow row(String name, String price) {
        return new ProductImportRow(name, "", price, "Pijamas", "", "", "", "", "", "", "");
    }

    private static ProductImportRow withPrices(String sizes, String sizePrices) {
        return new ProductImportRow("Luna", "", "28000", "Pijamas", sizes, "", "", sizePrices, "", "", "");
    }

    private static ProductImportRow withDetails(String material, String season, String audience) {
        return new ProductImportRow("Luna", "", "100", "Pijamas", "", "", "", "", material, season, audience);
    }

    private static SizePrice priced(String size, long cents) {
        return new SizePrice(new Size(size), Optional.of(Money.of(cents)));
    }

    private static ProductImportRow inCategory(String name, String category) {
        return new ProductImportRow(name, "", "100", category, "", "", "", "", "", "", "");
    }

    private static ImportableProduct product(String name) {
        var productName = new ProductName(name);
        return new ImportableProduct(ProductId.of(UUID.randomUUID()), productName, productName.slug(), Set.of());
    }
}
