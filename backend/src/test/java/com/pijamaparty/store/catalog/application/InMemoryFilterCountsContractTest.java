package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.Category;
import com.pijamaparty.store.catalog.domain.Product;
import com.pijamaparty.store.catalog.domain.VariantId;

class InMemoryFilterCountsContractTest extends FilterCountsQueryContractTest {

    private final InMemoryCategoryStore categories = new InMemoryCategoryStore();
    private final InMemoryProductStore products = new InMemoryProductStore(categories);
    private final InMemoryProductListing listing = new InMemoryProductListing(categories, products);
    private final InMemoryProductSearch search = new InMemoryProductSearch(categories, products, listing);

    @Override
    protected FilterCountsQuery createSubject() {
        return new InMemoryFilterCounts(listing, search);
    }

    @Override
    protected void givenCategory(Category category) {
        categories.save(category);
    }

    @Override
    protected void givenProduct(Product product) {
        products.save(product);
    }

    @Override
    protected void givenAvailable(VariantId variant, int available) {
        listing.setAvailable(variant, available);
    }

    @Override
    protected void givenIndexed(Product product) {
        search.refreshProduct(product.id());
    }
}
