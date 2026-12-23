package com.pijamaparty.store.settings.domain;

import java.util.Objects;
import java.util.Optional;
import java.util.regex.Pattern;

/** UC-36, RNF-30.2: the seller's CUIT: 11 digits whose last one checks the others, so a mistyped one is refused. */
public record TaxId(String digits) {

    private static final Pattern DIGITS = Pattern.compile("[0-9]{11}");
    /** What people type between the digits, removed before checking: spaces and dashes. */
    private static final Pattern SEPARATORS = Pattern.compile("[ \\-]");
    private static final int[] WEIGHTS = {5, 4, 3, 2, 7, 6, 5, 4, 3, 2};

    public TaxId {
        Objects.requireNonNull(digits, "digits");
        if (!valid(digits)) {
            throw new IllegalArgumentException("not a CUIT");
        }
    }

    /** {@code 30-00000000-7} as {@code 30000000007}, or empty when it is not a CUIT. */
    public static Optional<TaxId> parse(String typed) {
        String digits = SEPARATORS.matcher(Objects.requireNonNullElse(typed, "")).replaceAll("");
        return valid(digits) ? Optional.of(new TaxId(digits)) : Optional.empty();
    }

    private static boolean valid(String digits) {
        if (!DIGITS.matcher(digits).matches()) {
            return false;
        }
        int sum = 0;
        for (int i = 0; i < WEIGHTS.length; i++) {
            sum += WEIGHTS[i] * (digits.charAt(i) - '0');
        }
        // 10 has no digit: no CUIT is given with it.
        int check = (11 - sum % 11) % 11;
        return check == digits.charAt(WEIGHTS.length) - '0';
    }
}
