package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.api.LowStockVariants.LowStockVariant;
import com.pijamaparty.store.catalog.domain.Audience;
import com.pijamaparty.store.catalog.domain.Category;
import com.pijamaparty.store.catalog.domain.CategoryId;
import com.pijamaparty.store.catalog.domain.Product;
import com.pijamaparty.store.catalog.domain.ProductFilter;
import com.pijamaparty.store.catalog.domain.ProductSort;
import com.pijamaparty.store.catalog.domain.Variant;
import com.pijamaparty.store.catalog.domain.VariantId;
import com.pijamaparty.store.platform.domain.Money;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Fake of {@link ProductListingQuery}, {@link FilterOptionsQuery}, {@link ListedProductSlugs},
 * {@link ListedCategories} and {@link CategoryCardsQuery} over the category and
 * product fakes, with the inventory's available stock set by {@link #setAvailable}. Ids break ties as PostgreSQL
 * orders UUIDs (by their text).
 */
public class InMemoryProductListing implements ProductListingQuery, FilterOptionsQuery, ListedProductSlugs, ListedCategories,
    CategoryCardsQuery, StockWatch, CountPublishedProducts, CountNewArrivals {

    private static final Comparator<Product> NEWEST_FIRST = Comparator.comparing(Product::createdAt)
        .thenComparing((Product product) -> product.id().value().toString())
        .reversed();

    private final LoadCategories categories;
    private final InMemoryProductStore products;
    private final Map<VariantId, Integer> available = new ConcurrentHashMap<>();

    public InMemoryProductListing(LoadCategories categories, InMemoryProductStore products) {
        this.categories = categories;
        this.products = products;
    }

    /** The inventory's available stock of a variant; a variant never set has none. */
    public void setAvailable(VariantId variant, int units) {
        available.put(variant, units);
    }

    @Override
    public List<ListedProduct> list(ProductFilter filter, ProductSort sort, int offset, int limit) {
        Comparator<Product> order = switch (sort) {
            case NEWEST -> NEWEST_FIRST;
            case PRICE_ASC -> Comparator.comparing(InMemoryProductListing::fromPrice).thenComparing(NEWEST_FIRST);
            case PRICE_DESC -> Comparator.comparing(InMemoryProductListing::fromPrice).reversed()
                .thenComparing(NEWEST_FIRST);
        };
        return listed(filter.category()).stream()
            .filter(product -> matches(product, filter))
            .sorted(Comparator.comparing((Product product) -> sellable(product).stream().noneMatch(this::hasStock))
                .thenComparing(order))
            .skip(offset)
            .limit(limit)
            .map(this::toListed)
            .toList();
    }

    @Override
    public List<String> newestFirst(int limit) {
        return listed(Optional.empty()).stream()
            .sorted(NEWEST_FIRST)
            .limit(limit)
            .map(product -> product.slug().value())
            .toList();
    }

    @Override
    public Set<CategoryId> withListedProducts() {
        return listed(Optional.empty()).stream().map(product -> product.details().categoryId())
            .collect(Collectors.toSet());
    }

    @Override
    public List<CategoryCard> cards() {
        return categories.findAll().stream()
            .filter(category -> !listed(Optional.of(category.id())).isEmpty())
            .map(this::card)
            .toList();
    }

    private CategoryCard card(Category category) {
        List<Product> listed = listed(Optional.of(category.id()));
        Optional<ListedProduct> pictured = listed.stream()
            .sorted(NEWEST_FIRST)
            .map(this::toListed)
            .filter(product -> product.image().isPresent())
            .sorted(Comparator.comparing(ListedProduct::soldOut))
            .findFirst();
        return new CategoryCard(category.slug().value(), category.name().value(), listed.size(),
            pictured.flatMap(ListedProduct::image), pictured.map(ListedProduct::soldOut).orElse(false));
    }

    @Override
    public long count(ProductFilter filter) {
        return listed(filter.category()).stream().filter(product -> matches(product, filter)).count();
    }

    @Override
    public NewArrivals countSince(Instant since) {
        List<Product> listed = listed(Optional.empty());
        return new NewArrivals(listed.stream().filter(product -> product.createdAt().isAfter(since)).count(),
            listed.size());
    }

    @Override
    public FilterOptions options(Optional<CategoryId> category) {
        List<Product> listed = listed(category);
        List<Variant> inStock = listed.stream().flatMap(product -> sellable(product).stream())
            .filter(this::hasStock).toList();
        List<Money> prices = listed.stream().map(InMemoryProductListing::fromPrice).sorted().toList();
        return new FilterOptions(
            byPositionThenText(inStock, variant -> variant.size().value(), Variant::sizePosition),
            byPositionThenText(inStock, variant -> variant.color().value(), Variant::colorPosition),
            listed.stream().map(product -> product.details().material().value()).distinct().sorted().toList(),
            listed.stream().map(product -> product.details().season()).distinct().sorted().toList(),
            Audience.offeredFor(listed.stream().map(product -> product.details().audience()).toList()),
            prices.stream().findFirst(), prices.isEmpty() ? Optional.empty() : Optional.of(prices.getLast()));
    }

    /** Published products of an active category with an active priced variant. */
    /** An active variant of a published product with its available units (UC-33). */
    private record Watched(Product product, Variant variant, long available) {}

    private List<Watched> lowStockOf(int threshold) {
        return products.all().stream()
            .filter(Product::published)
            .flatMap(product -> product.variants().stream().filter(Variant::active)
                .map(variant -> new Watched(product, variant, available.getOrDefault(variant.id(), 0))))
            .filter(watched -> watched.available() <= threshold)
            .sorted(Comparator.comparingLong(Watched::available)
                .thenComparing(watched -> watched.product().details().name().value())
                .thenComparingInt(watched -> watched.variant().sizePosition())
                .thenComparingInt(watched -> watched.variant().colorPosition()))
            .toList();
    }

    @Override
    public List<LowStockVariant> lowStock(int threshold, int limit) {
        return lowStockOf(threshold).stream().limit(limit)
            .map(watched -> new LowStockVariant(watched.variant().id().value(), watched.product().id().value(),
                watched.product().details().name().value(), watched.variant().size().value(),
                watched.variant().color().value(), watched.available()))
            .toList();
    }

    @Override
    public long lowStockCount(int threshold) {
        return lowStockOf(threshold).size();
    }

    @Override
    public long publishedProducts() {
        return products.all().stream().filter(Product::published).count();
    }

    private List<Product> listed(Optional<CategoryId> category) {
        List<CategoryId> active = categories.findAll().stream().filter(Category::active).map(Category::id).toList();
        return products.all().stream()
            .filter(Product::published)
            .filter(product -> active.contains(product.details().categoryId()))
            .filter(product -> category.isEmpty() || category.get().equals(product.details().categoryId()))
            .filter(product -> !sellable(product).isEmpty())
            .toList();
    }

    private boolean matches(Product product, ProductFilter filter) {
        Money from = fromPrice(product);
        boolean variantMatches = filter.sizes().isEmpty() && filter.colors().isEmpty()
            || sellable(product).stream().filter(this::hasStock).anyMatch(variant ->
                (filter.sizes().isEmpty() || filter.sizes().contains(variant.size()))
                    && (filter.colors().isEmpty() || filter.colors().contains(variant.color())));
        return variantMatches
            && (!filter.inStockOnly() || sellable(product).stream().anyMatch(this::hasStock))
            && (filter.materials().isEmpty() || filter.materials().contains(product.details().material()))
            && (filter.seasons().isEmpty() || filter.seasons().contains(product.details().season()))
            && (filter.audiences().isEmpty() || Audience.shownBy(filter.audiences()).contains(product.details().audience()))
            && filter.minPrice().map(min -> !from.isLessThan(min)).orElse(true)
            && filter.maxPrice().map(max -> !from.isGreaterThan(max)).orElse(true);
    }

    private ListedProduct toListed(Product product) {
        List<Variant> inStock = sellable(product).stream().filter(this::hasStock).toList();
        return new ListedProduct(product.slug().value(), product.details().name().value(),
            InMemoryProductStore.photosOf(product).stream().findFirst()
                .map(image -> ProductListingItem.ListingImage.of(image.storageKey(), image.placeholder())),
            InMemoryProductStore.photosOf(product).stream().skip(1).findFirst()
                .map(image -> ProductListingItem.ListingImage.of(image.storageKey(), image.placeholder())),
            fromPrice(product), priceVaries(product), inStock.isEmpty(),
            inStock.stream().mapToLong(variant -> available.get(variant.id())).sum(),
            byPositionThenText(inStock, variant -> variant.color().value(), Variant::colorPosition),
            sizes(product), product.createdAt());
    }

    private List<ProductListingItem.SizeOffer> sizes(Product product) {
        List<Variant> sellable = sellable(product);
        return byPositionThenText(sellable, variant -> variant.size().value(), Variant::sizePosition).stream()
            .map(size -> new ProductListingItem.SizeOffer(size, sellable.stream()
                .anyMatch(variant -> variant.size().value().equals(size) && hasStock(variant))))
            .toList();
    }

    private boolean hasStock(Variant variant) {
        return available.getOrDefault(variant.id(), 0) > 0;
    }

    private static List<Variant> sellable(Product product) {
        return product.variants().stream().filter(Variant::isActiveAndPriced).toList();
    }

    private static boolean priceVaries(Product product) {
        return sellable(product).stream().map(variant -> variant.price().orElseThrow()).distinct().count() > 1;
    }

    private static Money fromPrice(Product product) {
        return sellable(product).stream().map(variant -> variant.price().orElseThrow()).min(Comparator.naturalOrder())
            .orElseThrow();
    }

    private static List<String> byPositionThenText(List<Variant> variants, Function<Variant, String> text,
                                                   Function<Variant, Integer> position) {
        Map<String, Integer> smallest = variants.stream()
            .collect(Collectors.toMap(text, position, Math::min));
        return smallest.entrySet().stream()
            .sorted(Map.Entry.<String, Integer>comparingByValue().thenComparing(Map.Entry.comparingByKey()))
            .map(Map.Entry::getKey)
            .toList();
    }
}
