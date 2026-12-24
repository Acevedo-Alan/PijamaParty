package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.Sku;
import com.pijamaparty.store.catalog.domain.VariantId;
import com.pijamaparty.store.catalog.domain.VariantIdentities;
import com.pijamaparty.store.platform.application.IdGenerator;

/** The ids and SKUs of new variants, from the generators (UC-06, UC-49). */
record GeneratedVariantIdentities(IdGenerator ids, SkuGenerator skus) implements VariantIdentities {

    @Override
    public VariantId nextId() {
        return VariantId.of(ids.newId());
    }

    @Override
    public Sku nextSku() {
        return skus.newSku();
    }
}
