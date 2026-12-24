package com.pijamaparty.store.catalog.application;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class ListSitemapPagesService implements ListSitemapPages {

    private final LoadCategories categories;
    private final ListedCategories listed;
    private final ListedProductSlugs products;

    ListSitemapPagesService(LoadCategories categories, ListedCategories listed, ListedProductSlugs products) {
        this.categories = categories;
        this.listed = listed;
        this.products = products;
    }

    @Override
    @Transactional(readOnly = true)
    public Result execute() {
        return new Result.Listed(
            ShopCategories.shown(categories, listed).stream().map(category -> category.slug().value()).toList(),
            products.newestFirst(MAX_PRODUCTS));
    }
}
