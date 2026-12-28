package com.pijamaparty.store.catalog.application;

import static com.pijamaparty.store.catalog.application.ListingFixture.product;
import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.catalog.domain.CategoryId;
import com.pijamaparty.store.catalog.domain.Product;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Contract of {@link CategoryCardsQuery} (UC-30, T-E7-155). */
public abstract class CategoryCardsQueryContractTest<T extends CategoryCardsQuery>
    extends ListedProductsContractTest<T> {

    private static final List<String> M = List.of("M");
    private static final List<String> ROSA = List.of("Rosa");

    private CategoryId summer;

    @BeforeEach
    void createCategory() {
        summer = category("Verano", true).id();
    }

    @Test
    void givenNewerProductsSoldOutOrWithoutPhoto_whenReadingTheCards_thenThePhotoIsOfTheNewestWithStock() {
        stocked(product(summer, "Viejo", 0, M, ROSA, 1000, p -> p.images(1)), 1);
        Product newest = stocked(product(summer, "Con stock", 1, M, ROSA, 1000, p -> p.sizeTable().images(2)), 1);
        stocked(product(summer, "Sin foto", 2, M, ROSA, 1000, p -> p.sizeTable()), 1);
        stored(product(summer, "Agotado", 3, M, ROSA, 1000, p -> p.images(1)));
        persistAndForget();

        assertThat(subject.cards()).containsExactly(new CategoryCard("verano", "Verano", 4, firstPhoto(newest), false));
    }

    @Test
    void givenACategorySoldOutAndOneWithoutPhotos_whenReadingTheCards_thenOneShowsItsNewestPhotoAndTheOtherNone() {
        CategoryId kids = category("Medias", true).id();
        stored(product(summer, "Agotado viejo", 0, M, ROSA, 1000, p -> p.images(1)));
        Product newest = stocked(product(summer, "Agotado nuevo", 1, M, ROSA, 1000, p -> p.images(1)), 0);
        stocked(product(kids, "Sin foto", 2, M, ROSA, 1000), 1);
        persistAndForget();

        assertThat(subject.cards()).containsExactlyInAnyOrder(
            new CategoryCard("verano", "Verano", 2, firstPhoto(newest), true),
            new CategoryCard("medias", "Medias", 1, Optional.empty(), false));
    }

    @Test
    void givenProductsVisitorsCannotSee_whenReadingTheCards_thenTheyNeitherCountNorGiveACard() {
        Product shown = stocked(product(summer, "Visible", 0, M, ROSA, 1000, p -> p.images(1)), 1);
        stocked(product(summer, "Oculto", 1, M, ROSA, 1000, p -> p.images(1).hidden()), 1);
        stocked(product(summer, "Sin precio", 2, M, ROSA, 1000, p -> p.images(1).unpriced("M", "Rosa")), 1);
        stocked(product(summer, "Inactivo", 3, M, ROSA, 1000, p -> p.images(1).inactive("M", "Rosa")), 1);
        stocked(product(category("Invierno", false).id(), "De invierno", 4, M, ROSA, 1000, p -> p.images(1)), 1);
        category("Sin productos", true);
        persistAndForget();

        assertThat(subject.cards()).containsExactly(new CategoryCard("verano", "Verano", 1, firstPhoto(shown), false));
    }

    private static Optional<ProductListingItem.ListingImage> firstPhoto(Product product) {
        return product.images().stream().filter(image -> !image.sizeTable()).findFirst()
            .map(image -> ProductListingItem.ListingImage.of(image.storageKey(), image.placeholder()));
    }
}
