package com.pijamaparty.store.catalog.domain;

import com.pijamaparty.store.platform.domain.Money;
import com.pijamaparty.store.platform.domain.SingleValue;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

/** UC-49: one row of a CSV of products, as the file brings it; an absent column is an empty text. */
public record ProductImportRow(String name, String description, String price, String category, String sizes,
                               String colors, String stock, String sizePrices, String material, String season,
                               String audience) {

    /** UC-49: the size and the color of a product that has none, so that it has a variant to hold its price. */
    public static final String SINGLE = SingleValue.TEXT;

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
        Objects.requireNonNull(sizePrices, "sizePrices");
        Objects.requireNonNull(material, "material");
        Objects.requireNonNull(season, "season");
        Objects.requireNonNull(audience, "audience");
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
        Optional<Money> parsedPrice = parsePrice(price);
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
        Optional<List<SizePrice>> parsedSizePrices = parseSizePrices(matrix);
        if (parsedSizePrices.isEmpty()) {
            problems.add(Problem.INVALID_SIZE_PRICES);
        }
        Optional<Material> parsedMaterial = Material.parse(material);
        if (parsedMaterial.isEmpty() && !material.isBlank()) {
            problems.add(Problem.INVALID_MATERIAL);
        }
        Optional<Season> parsedSeason = choice(Season.values(), season);
        if (parsedSeason.isEmpty() && !season.isBlank()) {
            problems.add(Problem.INVALID_SEASON);
        }
        Optional<Audience> parsedAudience = choice(Audience.values(), audience);
        if (parsedAudience.isEmpty() && !audience.isBlank()) {
            problems.add(Problem.INVALID_AUDIENCE);
        }
        if (!problems.isEmpty() || !(matrix instanceof VariantMatrix.Parsed.Valid valid)) {
            return new Parsed.Invalid(problems);
        }
        return new Parsed.Valid(new Draft(parsedName.get(), parsedDescription.get(), parsedPrice.get(),
            parsedSizePrices.get(), parsedCategory.get(), valid.request(), parsedMaterial, parsedSeason,
            parsedAudience, bringsStock()));
    }

    /**
     * UC-49: "S=28000, M=27500, L=": the price of each size it names, or none for a size with nothing after the
     * equals sign. Empty when a part is not that, or names a size the row does not have or has named already.
     */
    private Optional<List<SizePrice>> parseSizePrices(VariantMatrix.Parsed matrix) {
        List<SizePrice> parsed = new ArrayList<>();
        Set<Size> named = new HashSet<>();
        for (String part : split(sizePrices)) {
            int equals = part.lastIndexOf('=');
            Optional<Size> size = equals < 0 ? Optional.empty() : Size.parse(part.substring(0, equals));
            String amount = equals < 0 ? "" : part.substring(equals + 1);
            Optional<Money> sizePrice = parsePrice(amount);
            if (size.isEmpty() || !named.add(size.get()) || sizePrice.isEmpty() && !amount.isBlank()) {
                return Optional.empty();
            }
            parsed.add(new SizePrice(size.get(), sizePrice));
        }
        // Wrong sizes are a problem of their own.
        return matrix instanceof VariantMatrix.Parsed.Valid valid && !valid.request().sizes().containsAll(named)
            ? Optional.empty() : Optional.of(parsed);
    }

    private static Optional<Money> parsePrice(String text) {
        String trimmed = text.strip();
        if (!PRICE.matcher(trimmed).matches()) {
            return Optional.empty();
        }
        return Variant.priceOf(new BigDecimal(trimmed).movePointRight(2).longValueExact());
    }

    private boolean bringsStock() {
        return !stock.isBlank() && !ZERO.matcher(stock.strip()).matches();
    }

    /** The choice with this name, in any case. */
    private static <E extends Enum<E>> Optional<E> choice(E[] choices, String text) {
        String name = text.strip().toUpperCase(Locale.ROOT);
        return Arrays.stream(choices).filter(choice -> choice.name().equals(name)).findFirst();
    }

    /** The values between commas, as the variants of a product are typed (UC-06). */
    private static List<String> listOrSingle(String text) {
        List<String> values = split(text);
        return values.isEmpty() ? List.of(SINGLE) : values;
    }

    private static List<String> split(String text) {
        return Arrays.stream(text.split(",")).map(String::strip).filter(value -> !value.isEmpty()).toList();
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
        INVALID_VARIANTS,
        /** Not "size=price" between commas, a price that is not valid, or a size that is not of the row or repeated. */
        INVALID_SIZE_PRICES,
        INVALID_MATERIAL,
        INVALID_SEASON,
        INVALID_AUDIENCE
    }

    /** The price of the variants of a size; empty for one whose price is still to be decided. */
    public record SizePrice(Size size, Optional<Money> price) {}

    /**
     * A row that can be a product. {@code price} is the one of every size that {@code sizePrices} does not name;
     * {@code material}, {@code season} and {@code audience} are empty when the file does not bring them;
     * {@code bringsStock}: the file has a stock that is not used.
     */
    public record Draft(ProductName name, Description description, Money price, List<SizePrice> sizePrices,
                        ImportCategory category, VariantMatrix.Request variants, Optional<Material> material,
                        Optional<Season> season, Optional<Audience> audience, boolean bringsStock) {

        public Draft {
            sizePrices = List.copyOf(sizePrices);
        }

        /** Every size of the row with its price, in the row's order. */
        public List<SizePrice> prices() {
            return variants.sizes().stream()
                .map(size -> sizePrices.stream().filter(named -> named.size().equals(size)).findFirst()
                    .orElseGet(() -> new SizePrice(size, Optional.of(price))))
                .toList();
        }

        /** Not every size has the same price, or one has none. */
        public boolean pricesVary() {
            return prices().stream().map(SizePrice::price).distinct().count() > 1
                || prices().stream().anyMatch(one -> one.price().isEmpty());
        }

        public boolean reviewPrice() {
            return prices().stream().flatMap(one -> one.price().stream())
                .anyMatch(amount -> amount.cents() % REVIEWED_MULTIPLE_CENTS != 0);
        }
    }

    public sealed interface Parsed {

        record Valid(Draft draft) implements Parsed {}

        record Invalid(Set<Problem> problems) implements Parsed {

            public Invalid {
                problems = Set.copyOf(problems);
            }
        }
    }
}
