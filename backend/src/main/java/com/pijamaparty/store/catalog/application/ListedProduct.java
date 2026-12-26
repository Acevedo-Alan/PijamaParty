package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.Product;
import com.pijamaparty.store.platform.domain.Money;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

/**
 * One product of the public grid as {@link ProductListingQuery} and {@link ProductSearchQuery} read it: the
 * {@link ProductListingItem} before the clock says whether it is new (D-05).
 */
public record ListedProduct(String slug, String name, Optional<ProductListingItem.ListingImage> image,
                            Optional<ProductListingItem.ListingImage> secondImage, Money fromPrice,
                            boolean priceVaries, boolean soldOut, long availableUnits,
                            List<String> colors, List<ProductListingItem.SizeOffer> sizes, Instant createdAt) {

    public ListedProduct {
        Objects.requireNonNull(slug, "slug");
        Objects.requireNonNull(name, "name");
        Objects.requireNonNull(image, "image");
        Objects.requireNonNull(secondImage, "secondImage");
        Objects.requireNonNull(fromPrice, "fromPrice");
        colors = List.copyOf(colors);
        sizes = List.copyOf(sizes);
        Objects.requireNonNull(createdAt, "createdAt");
    }

    /**
     * The item as the grid shows it at {@code now}; {@code labelsNew} says whether the store labels its new products
     * at all (T-E7-92: not while most of the catalog is new).
     */
    public ProductListingItem toItem(Instant now, boolean labelsNew) {
        return new ProductListingItem(slug, name, image, secondImage, fromPrice, priceVaries, soldOut, availableUnits, colors, sizes,
            labelsNew && Product.isNew(createdAt, now));
    }
}
