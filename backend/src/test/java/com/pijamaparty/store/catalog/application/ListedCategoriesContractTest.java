package com.pijamaparty.store.catalog.application;

import static com.pijamaparty.store.catalog.application.ListingFixture.product;
import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.catalog.domain.CategoryId;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Contract of {@link ListedCategories} (UC-01). */
public abstract class ListedCategoriesContractTest<T extends ListedCategories>
    extends ListedProductsContractTest<T> {

    private static final List<String> M = List.of("M");
    private static final List<String> ROSA = List.of("Rosa");

    private CategoryId summer;

    @BeforeEach
    void createCategory() {
        summer = category("Verano", true).id();
    }

    @Test
    void givenListedProductsWithStockOrNot_whenAskingTheirCategories_thenEachComesOnce() {
        CategoryId kids = category("Niños", true).id();
        category("Vacía", true);
        stocked(product(summer, "Pijama", 0, M, ROSA, 1000), 3);
        stored(product(summer, "Camison", 1, M, ROSA, 1000));
        stocked(product(kids, "Enterito", 2, M, ROSA, 1000), 0);
        persistAndForget();

        assertThat(subject.withListedProducts()).containsExactlyInAnyOrder(summer, kids);
    }

    @Test
    void givenProductsVisitorsCannotSee_whenAskingTheCategories_thenTheirsAreLeftOut() {
        stored(product(summer, "Oculto", 1, M, ROSA, 1000, p -> p.hidden()));
        stored(product(category("Sin precio", true).id(), "Sin precio", 2, M, ROSA, 1000,
            p -> p.unpriced("M", "Rosa")));
        stored(product(category("Inactivos", true).id(), "Inactivo", 3, M, ROSA, 1000,
            p -> p.inactive("M", "Rosa")));
        stored(product(category("Invierno", false).id(), "De invierno", 4, M, ROSA, 1000));
        persistAndForget();

        assertThat(subject.withListedProducts()).isEmpty();
    }
}
