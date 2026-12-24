package com.pijamaparty.store.catalog.domain;

import com.pijamaparty.store.platform.domain.Money;
import java.math.BigDecimal;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

/** UC-49: one row of a CSV of products, as the file brings it; an absent column is an empty text. */
public record ProductImportRow(String name, String description, String price, String category, String sizes,
                               String colors, String stock) {

    /** UC-49: the size and the color of a product that has none, so that it has a variant to hold its price. */
    public static final String SINGLE = "Único";

    /** UC-49: a price that is not a multiple of ARS 100 is imported and marked to review. */
    private static final long REVIEWED_MULTIPLE_CENTS = 10_000;

    /** A whole number of pesos with at most two decimals; 11 digits are already over the highest price. */
    private static final Pattern PRICE = Pattern.compile("\\d{1,11}(\\.\\d{1,2})?");
    private static final Pattern ZERO = Pattern.compile("0+(\\.0+)?");

    public ProductImportRow {
        Objects.requireNonNull(name, "name");
        Objects.requireNonNull(description, "description");
        Objects.requireNonNull(price, "price");
        Objects.requireNonNull(category, "category");
        Objects.requireNonNull(sizes, "sizes");
        Objects.requireNonNull(colors, "colors");
        Objects.requireNonNull(stock, "stock");
    }

    /** What the row says, or every reason why it cannot be a product. */
    public Parsed parse() {
        Set<Problem> problems = EnumSet.noneOf(Problem.class);
        Optional<ProductName> parsedName = ProductName.parse(name);
        if (parsedName.isEmpty()) {
            problems.add(name.isBlank() ? Problem.EMPTY_NAME : Problem.INVALID_NAME);
        }
        Optional<Description> parsedDescription = Description.parse(description);
        if (parsedDescription.isEmpty()) {
            String trimmed = description.strip();
            problems.add(trimmed.codePointCount(0, trimmed.length()) > Description.MAX_LENGTH
                ? Problem.DESCRIPTION_TOO_LONG : Problem.INVALID_DESCRIPTION);
        }
        Optional<Money> parsedPrice = parsePrice();
        if (parsedPrice.isEmpty()) {
            problems.add(price.isBlank() ? Problem.EMPTY_PRICE : Problem.INVALID_PRICE);
        }
        Optional<ImportCategory> parsedCategory = ImportCategory.parse(category);
        if (parsedCategory.isEmpty()) {
            problems.add(category.isBlank() ? Problem.EMPTY_CATEGORY : Problem.INVALID_CATEGORY);
        }
        VariantMatrix.Parsed matrix = VariantMatrix.parse(listOrSingle(sizes), listOrSingle(colors));
        if (matrix instanceof VariantMatrix.Parsed.Invalid) {
            problems.add(Problem.INVALID_VARIANTS);
        }
        if (!problems.isEmpty() || !(matrix instanceof VariantMatrix.Parsed.Valid valid)) {
            return new Parsed.Invalid(problems);
        }
        Money amount = parsedPrice.get();
        return new Parsed.Valid(new Draft(parsedName.get(), parsedDescription.get(), amount, parsedCategory.get(),
            valid.request(), amount.cents() % REVIEWED_MULTIPLE_CENTS != 0, bringsStock()));
    }

    private Optional<Money> parsePrice() {
        String trimmed = price.strip();
        if (!PRICE.matcher(trimmed).matches()) {
            return Optional.empty();
        }
        return Variant.priceOf(new BigDecimal(trimmed).movePointRight(2).longValueExact());
    }

    private boolean bringsStock() {
        return !stock.isBlank() && !ZERO.matcher(stock.strip()).matches();
    }

    /** The values between commas, as the variants of a product are typed (UC-06). */
    private static List<String> listOrSingle(String text) {
        List<String> values = Arrays.stream(text.split(",")).map(String::strip).filter(value -> !value.isEmpty())
            .toList();
        return values.isEmpty() ? List.of(SINGLE) : values;
    }

    public enum Problem {
        EMPTY_NAME,
        /** Over 120 characters, on several lines, with invisible characters or without letters or digits. */
        INVALID_NAME,
        /** An earlier row of the file has the same name. */
        REPEATED_NAME,
        DESCRIPTION_TOO_LONG,
        /** With control or invisible characters. */
        INVALID_DESCRIPTION,
        EMPTY_PRICE,
        /** Not a number with a decimal point and up to two decimals, or outside the limits of UC-06. */
        INVALID_PRICE,
        EMPTY_CATEGORY,
        INVALID_CATEGORY,
        /** Sizes or colors that are repeated, too long or too many (UC-06). */
        INVALID_VARIANTS
    }

    /** A row that can be a product. {@code bringsStock}: the file has a stock that is not used. */
    public record Draft(ProductName name, Description description, Money price, ImportCategory category,
                        VariantMatrix.Request variants, boolean reviewPrice, boolean bringsStock) {}

    public sealed interface Parsed {

        record Valid(Draft draft) implements Parsed {}

        record Invalid(Set<Problem> problems) implements Parsed {

            public Invalid {
                problems = Set.copyOf(problems);
            }
        }
    }
}
