package com.pijamaparty.store.catalog.application;

import java.util.List;
import java.util.Objects;

/** UC-01, UC-26: the categories the shop shows, active and with listed products, by position (the menu and the links to them). */
public interface ListShopCategories {

    Result execute();

    record ShopCategory(String slug, String name) {

        public ShopCategory {
            Objects.requireNonNull(slug, "slug");
            Objects.requireNonNull(name, "name");
        }
    }

    sealed interface Result {

        record Listed(List<ShopCategory> categories) implements Result {

            public Listed {
                categories = List.copyOf(categories);
            }
        }
    }
}
