package com.pijamaparty.store.catalog.domain;

/**
 * UC-06 (T-E1-30): the preparation filter of the back-office product list. Publishing only needs an active variant with
 * a price; stock and photos are recommendations. The three gaps can overlap.
 */
public enum ProductReadiness {
    /** Hidden, with an active priced variant, available units in some active variant and a photo. */
    READY,
    /** No active variant has a price, which includes a product without variants: it cannot be published. */
    NO_PRICE,
    /** No active variant has available units, as {@link ProductStock#OUT}. */
    NO_STOCK,
    /** Without photos. */
    NO_PHOTOS
}
