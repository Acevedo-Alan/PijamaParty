package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.PhotoImportPlan.ImportableProduct;
import java.util.List;

/** Outbound read port (UC-48): the products photos can be imported to, with the upload keys of their photos. */
public interface ImportableProducts {

    /** Every product, published or not, by name; at most {@code limit}. */
    List<ImportableProduct> byName(int limit);
}
