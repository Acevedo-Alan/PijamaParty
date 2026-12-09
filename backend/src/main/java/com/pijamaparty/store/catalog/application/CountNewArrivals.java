package com.pijamaparty.store.catalog.application;

import java.time.Instant;

/**
 * Outbound read port (D-05, T-E7-92): how many of the listed products (as {@link ProductListingQuery} lists them,
 * without filters) were created after an instant, and how many are listed, so the grid knows whether its "Nuevo"
 * label still says something.
 */
public interface CountNewArrivals {

    /** The listed products created after {@code since}, out of every listed product. */
    NewArrivals countSince(Instant since);

    /** {@code recent} of the {@code listed} products. */
    record NewArrivals(long recent, long listed) {}
}
