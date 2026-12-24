package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.Audience;
import com.pijamaparty.store.catalog.domain.CategoryId;
import com.pijamaparty.store.catalog.domain.ProductImportRow;
import com.pijamaparty.store.catalog.domain.Season;
import com.pijamaparty.store.platform.domain.Actor;
import java.util.Set;

/**
 * UC-49: creates the product of one CSV row with its variants, their prices and their stock at 0, all or nothing. It
 * starts hidden. A product that exists is never changed, so importing a row again creates nothing.
 */
public interface ImportProduct {

    Result execute(Command command);

    /**
     * {@code material}, {@code season} and {@code audience} are the ones given for the whole file, for a row that does
     * not bring its own; null when nobody gave one.
     */
    record Command(Actor actor, ProductImportRow row, CategoryId categoryId, String material, Season season,
                   Audience audience) {}

    sealed interface Result {

        record Created(ProductView product) implements Result {}

        /** A stored product has the slug of this name. */
        record AlreadyExists(String slug) implements Result {}

        record InvalidRow(Set<ProductImportRow.Problem> problems) implements Result {

            public InvalidRow {
                problems = Set.copyOf(problems);
            }
        }

        /** The material, season or audience, when neither the row nor the file's choice has a valid one. */
        record InvalidDetails(Set<ProductDetailsInput.Field> fields) implements Result {

            public InvalidDetails {
                fields = Set.copyOf(fields);
            }
        }

        record UnknownCategory() implements Result {}

        record Forbidden() implements Result {}
    }
}
