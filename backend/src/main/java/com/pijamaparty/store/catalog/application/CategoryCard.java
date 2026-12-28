package com.pijamaparty.store.catalog.application;

import java.util.Objects;
import java.util.Optional;

/**
 * A category as its card shows it (UC-30, T-E7-155): how many listed products it has and the first photo of the newest
 * one with stock or, when none of those has a photo, of the newest sold-out one ({@code photoSoldOut}).
 */
public record CategoryCard(String slug, String name, long products, Optional<ProductListingItem.ListingImage> photo,
                           boolean photoSoldOut) {

    public CategoryCard {
        Objects.requireNonNull(slug, "slug");
        Objects.requireNonNull(name, "name");
        Objects.requireNonNull(photo, "photo");
    }
}
