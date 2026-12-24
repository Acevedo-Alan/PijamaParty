package com.pijamaparty.store.catalog.application;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class ListShopCategoriesService implements ListShopCategories {

    private final LoadCategories categories;
    private final ListedCategories listed;

    ListShopCategoriesService(LoadCategories categories, ListedCategories listed) {
        this.categories = categories;
        this.listed = listed;
    }

    @Override
    @Transactional(readOnly = true)
    public Result execute() {
        return new Result.Listed(ShopCategories.shown(categories, listed).stream()
            .map(category -> new ShopCategory(category.slug().value(), category.name().value()))
            .toList());
    }
}
