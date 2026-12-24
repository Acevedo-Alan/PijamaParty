package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.ProductImportPlan;
import com.pijamaparty.store.catalog.domain.ProductImportRow;
import com.pijamaparty.store.platform.domain.Actor;
import java.util.List;
import java.util.Objects;

/** UC-49: what importing a CSV of products would do. It stores nothing. */
public interface PreviewProductImport {

    Result execute(Query query);

    record Query(Actor actor, List<ProductImportRow> rows) {

        public Query {
            Objects.requireNonNull(actor, "actor");
            rows = List.copyOf(rows);
        }
    }

    sealed interface Result {

        /** One outcome per row, in the order of the file. */
        record Previewed(ProductImportPlan plan) implements Result {}

        record Forbidden() implements Result {}
    }
}
