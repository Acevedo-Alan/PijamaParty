package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.Category;
import com.pijamaparty.store.catalog.domain.CategoryId;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/** The categories a visitor can open or is shown (UC-01): only active ones. */
final class ShopCategories {

    private ShopCategories() {
    }

    /** The ones the shop shows, by position: a category without listed products still opens, but nothing leads to it. */
    static List<Category> shown(LoadCategories categories, ListedCategories listed) {
        Set<CategoryId> withProducts = listed.withListedProducts();
        return categories.findAll().stream()
            .filter(category -> category.active() && withProducts.contains(category.id()))
            .toList();
    }

    /** The active category with this slug; empty for an unknown or inactive one. A shop has a few dozen at most. */
    static Optional<CategoryId> activeBySlug(LoadCategories categories, String slug) {
        return categories.findAll().stream()
            .filter(category -> category.active() && category.slug().value().equals(slug))
            .map(Category::id)
            .findFirst();
    }
}
