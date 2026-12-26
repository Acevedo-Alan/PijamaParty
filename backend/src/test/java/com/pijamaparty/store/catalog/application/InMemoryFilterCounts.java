package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.Audience;
import com.pijamaparty.store.catalog.domain.Color;
import com.pijamaparty.store.catalog.domain.Material;
import com.pijamaparty.store.catalog.domain.ProductFilter;
import com.pijamaparty.store.catalog.domain.ProductSort;
import com.pijamaparty.store.catalog.domain.SearchText;
import com.pijamaparty.store.catalog.domain.Season;
import com.pijamaparty.store.catalog.domain.Size;
import com.pijamaparty.store.platform.domain.Money;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Fake of {@link FilterCountsQuery} that asks the listing and search fakes for the count of each option, one by one. */
public class InMemoryFilterCounts implements FilterCountsQuery {

    private final InMemoryProductListing listing;
    private final InMemoryProductSearch search;

    public InMemoryFilterCounts(InMemoryProductListing listing, InMemoryProductSearch search) {
        this.listing = listing;
        this.search = search;
    }

    @Override
    public FilterCounts counts(Optional<SearchText> text, ProductFilter f) {
        FilterOptions options = listing.options(f.category());
        Function<ProductFilter, Long> count = filter -> count(text, filter);
        return new FilterCounts(count.apply(f), count.apply(with(f, f.sizes(), f.colors(), f.materials(), f.seasons(),
                f.audiences(), true)),
            each(options.sizes(), size -> count.apply(with(f, Set.of(new Size(size)), f.colors(), f.materials(),
                f.seasons(), f.audiences(), f.inStockOnly()))),
            each(options.colors(), color -> count.apply(with(f, f.sizes(), Set.of(new Color(color)), f.materials(),
                f.seasons(), f.audiences(), f.inStockOnly()))),
            each(options.materials(), material -> count.apply(with(f, f.sizes(), f.colors(),
                Set.of(new Material(material)), f.seasons(), f.audiences(), f.inStockOnly()))),
            each(Arrays.asList(Season.values()), season -> count.apply(with(f, f.sizes(), f.colors(), f.materials(),
                Set.of(season), f.audiences(), f.inStockOnly()))),
            each(Arrays.asList(Audience.values()), audience -> count.apply(with(f, f.sizes(), f.colors(),
                f.materials(), f.seasons(), Set.of(audience), f.inStockOnly()))),
            prices(text, new ProductFilter(f.category(), f.sizes(), f.colors(), f.materials(), f.seasons(),
                f.audiences(), Optional.empty(), Optional.empty(), f.inStockOnly())));
    }

    private long count(Optional<SearchText> text, ProductFilter filter) {
        return text.map(value -> search.count(value, filter)).orElseGet(() -> listing.count(filter));
    }

    private List<FilterCounts.PriceCount> prices(Optional<SearchText> text, ProductFilter filter) {
        List<ListedProduct> products = text
            .map(value -> search.search(value, filter, Optional.empty(), 0, Integer.MAX_VALUE))
            .orElseGet(() -> listing.list(filter, ProductSort.NEWEST, 0, Integer.MAX_VALUE));
        return products.stream()
            .collect(Collectors.groupingBy(product -> product.fromPrice().cents(), TreeMap::new, Collectors.counting()))
            .entrySet().stream()
            .map(entry -> new FilterCounts.PriceCount(Money.of(entry.getKey()), entry.getValue())).toList();
    }

    private static ProductFilter with(ProductFilter filter, Set<Size> sizes, Set<Color> colors, Set<Material> materials,
                                      Set<Season> seasons, Set<Audience> audiences, boolean inStockOnly) {
        return new ProductFilter(filter.category(), sizes, colors, materials, seasons, audiences, filter.minPrice(),
            filter.maxPrice(), inStockOnly);
    }

    private static <T> Map<T, Long> each(Collection<T> options, Function<T, Long> count) {
        return options.stream().collect(Collectors.toMap(Function.identity(), count)).entrySet().stream()
            .filter(entry -> entry.getValue() > 0)
            .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
    }
}
