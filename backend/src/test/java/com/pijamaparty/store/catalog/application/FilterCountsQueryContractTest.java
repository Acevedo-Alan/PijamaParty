package com.pijamaparty.store.catalog.application;

import static com.pijamaparty.store.catalog.application.ListingFixture.product;
import static com.pijamaparty.store.catalog.application.ListingFixture.variant;
import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.catalog.domain.Audience;
import com.pijamaparty.store.catalog.domain.CategoryId;
import com.pijamaparty.store.catalog.domain.Color;
import com.pijamaparty.store.catalog.domain.Material;
import com.pijamaparty.store.catalog.domain.Product;
import com.pijamaparty.store.catalog.domain.ProductFilter;
import com.pijamaparty.store.catalog.domain.SearchText;
import com.pijamaparty.store.catalog.domain.Season;
import com.pijamaparty.store.catalog.domain.Size;
import com.pijamaparty.store.platform.domain.Money;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.Test;

/** Contract of {@link FilterCountsQuery} (UC-02, T-E7-128). */
public abstract class FilterCountsQueryContractTest extends ListedProductsContractTest<FilterCountsQuery> {

    private static final ProductFilter NONE = ProductFilter.none();

    /** Makes the product findable by its texts (UC-26). */
    protected abstract void givenIndexed(Product product);

    @Test
    void givenNoFilters_whenCounted_thenEveryOptionSaysItsListedProductsAndHiddenOnesDoNotCount() {
        CategoryId summer = category("Verano", true).id();
        stocked(product(summer, "Rosa", 0, List.of("S", "M"), List.of("Rosa"), 1000), 2);
        stocked(product(summer, "Celeste", 1, List.of("M"), List.of("Celeste"), 1000,
            p -> p.material("Modal").season(Season.WINTER).audience(Audience.UNISEX)), 1);
        stocked(product(summer, "Agotado", 2, List.of("L"), List.of("Rosa"), 3000), 0);
        stocked(product(summer, "Oculto", 3, List.of("M"), List.of("Rosa"), 500, p -> p.hidden()), 5);
        stocked(product(category("Cerrada", false).id(), "Cerrado", 4, List.of("M"), List.of("Rosa"), 500), 5);
        persistAndForget();

        assertThat(subject.counts(Optional.empty(), NONE)).isEqualTo(new FilterCounts(3, 2,
            Map.of("S", 1L, "M", 2L), Map.of("Rosa", 1L, "Celeste", 1L), Map.of("Algodón", 2L, "Modal", 1L),
            Map.of(Season.SUMMER, 2L, Season.WINTER, 1L),
            Map.of(Audience.WOMEN, 3L, Audience.MEN, 1L, Audience.UNISEX, 1L),
            List.of(new FilterCounts.PriceCount(Money.of(1000), 2), new FilterCounts.PriceCount(Money.of(3000), 1))));
    }

    @Test
    void givenChosenFilters_whenCounted_thenAGroupIgnoresItsOwnChoiceAndTheOthersNarrowIt() {
        CategoryId summer = category("Verano", true).id();
        Product mixed = stored(product(summer, "Mixto", 0, List.of("S", "M"), List.of("Rosa", "Celeste"), 1000));
        givenAvailable(variant(mixed, "S", "Rosa"), 1);
        givenAvailable(variant(mixed, "M", "Celeste"), 1);
        stocked(product(summer, "Modal", 1, List.of("M"), List.of("Rosa"), 2000, p -> p.material("Modal")), 1);
        persistAndForget();

        // Size M and pink on the same garment: only the second one.
        FilterCounts counts = subject.counts(Optional.empty(), filter(Set.of(new Size("M")), Set.of(new Color("Rosa")),
            Set.of(), Optional.empty(), false));

        assertThat(counts.total()).isEqualTo(1);
        assertThat(counts.sizes()).isEqualTo(Map.of("S", 1L, "M", 1L));
        assertThat(counts.colors()).isEqualTo(Map.of("Rosa", 1L, "Celeste", 1L));
        assertThat(counts.materials()).isEqualTo(Map.of("Modal", 1L));
        assertThat(counts.prices()).containsExactly(new FilterCounts.PriceCount(Money.of(2000), 1));
    }

    @Test
    void givenAPriceRangeAndOnlyInStock_whenCounted_thenThePricesIgnoreTheRangeAndTheRestDoesNot() {
        CategoryId summer = category("Verano", true).id();
        stocked(product(summer, "Barato", 0, List.of("M"), List.of("Rosa"), 1000), 1);
        stocked(product(summer, "Caro", 1, List.of("M"), List.of("Rosa"), 5000, p -> p.material("Seda")), 1);
        stocked(product(summer, "Agotado", 2, List.of("M"), List.of("Rosa"), 1000), 0);
        persistAndForget();

        FilterCounts counts = subject.counts(Optional.empty(),
            filter(Set.of(), Set.of(), Set.of(), Optional.of(Money.of(1000)), true));

        assertThat(counts.total()).isEqualTo(1);
        assertThat(counts.inStock()).isEqualTo(1);
        assertThat(counts.materials()).isEqualTo(Map.of("Algodón", 1L));
        assertThat(counts.prices()).containsExactly(new FilterCounts.PriceCount(Money.of(1000), 1),
            new FilterCounts.PriceCount(Money.of(5000), 1));
    }

    @Test
    void givenASearchAndACategory_whenCounted_thenOnlyTheirProductsCount() {
        CategoryId summer = category("Verano", true).id();
        CategoryId winter = category("Invierno", true).id();
        givenIndexed(stocked(product(summer, "Pijama luna", 0, List.of("S"), List.of("Rosa"), 1000), 1));
        givenIndexed(stocked(product(summer, "Bata sol", 1, List.of("M"), List.of("Rosa"), 1000), 1));
        givenIndexed(stocked(product(winter, "Pijama polar", 2, List.of("L"), List.of("Rosa"), 1000), 1));
        persistAndForget();

        assertThat(subject.counts(SearchText.parse("pijama"), NONE).sizes()).isEqualTo(Map.of("S", 1L, "L", 1L));
        // T-E1-37: as the listing, a dash excludes nothing.
        assertThat(subject.counts(SearchText.parse("pijama - luna"), NONE).sizes()).isEqualTo(Map.of("S", 1L));
        assertThat(subject.counts(Optional.empty(), new ProductFilter(Optional.of(summer), Set.of(), Set.of(),
            Set.of(), Set.of(), Set.of(), Optional.empty(), Optional.empty(), false)).total()).isEqualTo(2);
    }

    private static ProductFilter filter(Set<Size> sizes, Set<Color> colors, Set<Material> materials,
                                        Optional<Money> maxPrice, boolean inStockOnly) {
        return new ProductFilter(Optional.empty(), sizes, colors, materials, Set.of(), Set.of(), Optional.empty(),
            maxPrice, inStockOnly);
    }
}
