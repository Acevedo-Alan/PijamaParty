package com.pijamaparty.store.catalog.domain;

import java.util.Locale;
import java.util.Objects;
import java.util.Optional;

/**
 * UC-49: the category a CSV row names. A name that ends in a note such as "(revisar adulto/infantil)" means the
 * category without the note, with its products to classify by hand.
 */
public record ImportCategory(CategoryName name, boolean toReview) {

    private static final String NOTE = "(revisar";

    public ImportCategory {
        Objects.requireNonNull(name, "name");
    }

    /** Empty when it cannot be the name of a category (UC-05). */
    public static Optional<ImportCategory> parse(String raw) {
        String text = raw.strip();
        int note = text.toLowerCase(Locale.ROOT).lastIndexOf(NOTE);
        boolean noted = note > 0 && text.endsWith(")");
        return CategoryName.parse(noted ? text.substring(0, note) : text)
            .map(name -> new ImportCategory(name, noted));
    }
}
