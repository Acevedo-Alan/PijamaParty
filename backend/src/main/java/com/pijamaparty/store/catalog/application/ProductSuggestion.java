package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.platform.domain.Money;
import java.util.Objects;
import java.util.Optional;

/**
 * A suggestion while the visitor types (UC-26): a listed product with its first photo, if any, and its price and stock
 * as the grid shows them (UC-01).
 */
public record ProductSuggestion(String slug, String name, Optional<ProductListingItem.ListingImage> image,
                                Money fromPrice, boolean priceVaries, boolean soldOut) {

    public ProductSuggestion {
        Objects.requireNonNull(slug, "slug");
        Objects.requireNonNull(name, "name");
        Objects.requireNonNull(image, "image");
        Objects.requireNonNull(fromPrice, "fromPrice");
    }
}
