package com.pijamaparty.store.catalog.domain;

import java.text.Normalizer;
import java.util.regex.Pattern;

/**
 * UC-06, UC-49 (T-E1-31): the one value of a product that has no sizes, or no colors. However it is typed ("Unico",
 * "ÚNICO"), it is stored as {@link #TEXT}, so the filters never offer it twice.
 */
final class SingleValue {

    static final String TEXT = "Único";

    private static final Pattern ACCENTS = Pattern.compile("\\p{M}");

    private SingleValue() {
    }

    /** {@link #TEXT} for any spelling of it; any other text as it is. */
    static String normalize(String trimmed) {
        String plain = ACCENTS.matcher(Normalizer.normalize(trimmed, Normalizer.Form.NFD)).replaceAll("");
        return plain.equalsIgnoreCase("unico") ? TEXT : trimmed;
    }
}
