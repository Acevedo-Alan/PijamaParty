package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.ImageId;
import com.pijamaparty.store.catalog.domain.ProductId;
import com.pijamaparty.store.platform.domain.Actor;
import java.util.Objects;

/** UC-06 (T-E1-33): the administrator says whether a photo of a product is its size table. */
public interface MarkSizeTable {

    Result execute(Command command);

    record Command(Actor actor, ProductId productId, ImageId imageId, boolean sizeTable) {

        public Command {
            Objects.requireNonNull(actor, "actor");
            Objects.requireNonNull(productId, "productId");
            Objects.requireNonNull(imageId, "imageId");
        }
    }

    sealed interface Result {

        /** Also when the photo already was as asked. */
        record Marked(ProductView product) implements Result {}

        /** No such product or photo. */
        record NotFound() implements Result {}

        record Forbidden() implements Result {}
    }
}
