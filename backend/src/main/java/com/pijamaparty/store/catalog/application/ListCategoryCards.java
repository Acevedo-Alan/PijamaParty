package com.pijamaparty.store.catalog.application;

import java.util.List;

/** UC-30 (T-E7-155): the card of every category the shop shows, in a single read. */
public interface ListCategoryCards {

    Result execute();

    sealed interface Result {

        record Listed(List<CategoryCard> cards) implements Result {

            public Listed {
                cards = List.copyOf(cards);
            }
        }
    }
}
