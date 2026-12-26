package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.CategoryId;
import com.pijamaparty.store.catalog.domain.ProductFilter;
import com.pijamaparty.store.catalog.domain.SearchText;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class CountFilterMatchesService implements CountFilterMatches {

    private final LoadCategories categories;
    private final FilterCountsQuery counts;

    CountFilterMatchesService(LoadCategories categories, FilterCountsQuery counts) {
        this.categories = categories;
        this.counts = counts;
    }

    @Override
    @Transactional(readOnly = true)
    public Result execute(Query query) {
        Optional<SearchText> text = query.text().flatMap(SearchText::parse);
        if (query.text().isPresent() && text.isEmpty()) {
            return new Result.TextTooShort();
        }
        Optional<CategoryId> category = query.category().flatMap(slug -> ShopCategories.activeBySlug(categories, slug));
        if (query.category().isPresent() && category.isEmpty()) {
            return new Result.UnknownCategory();
        }
        return ProductFilter.parse(category, query.sizes(), query.colors(), query.materials(), query.seasons(),
                query.audiences(), query.minPriceCents(), query.maxPriceCents(), query.inStockOnly())
            .<Result>map(filter -> new Result.Counted(counts.counts(text, filter)))
            .orElseGet(Result.InvalidFilter::new);
    }
}
