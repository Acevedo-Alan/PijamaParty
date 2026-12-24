package com.pijamaparty.store.platform.domain;

import java.text.Normalizer;
import java.util.regex.Pattern;

/**
 * UC-06, UC-49 (T-E1-31): the one value of a product that has no sizes, or no colors. However it is typed ("Unico",
 * "ÚNICO"), it is stored as {@link #TEXT}, so the filters never offer it twice. As a color it says nothing to the
 * buyer, so the emails leave it out (T-E1-34).
 */
public final class SingleValue {

    public static final String TEXT = "Único";

    private static final Pattern ACCENTS = Pattern.compile("\\p{M}");

    private SingleValue() {
    }

    /** {@link #TEXT} for any spelling of it; any other text as it is. */
    public static String normalize(String trimmed) {
        String plain = ACCENTS.matcher(Normalizer.normalize(trimmed, Normalizer.Form.NFD)).replaceAll("");
        return plain.equalsIgnoreCase("unico") ? TEXT : trimmed;
    }

    /** Whether a text is any spelling of it. */
    public static boolean is(String text) {
        return normalize(text.strip()).equals(TEXT);
    }
}
