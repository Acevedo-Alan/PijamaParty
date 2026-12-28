package com.pijamaparty.store.catalog.application;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class ListCategoryCardsService implements ListCategoryCards {

    private final CategoryCardsQuery cards;

    ListCategoryCardsService(CategoryCardsQuery cards) {
        this.cards = cards;
    }

    @Override
    @Transactional(readOnly = true)
    public Result execute() {
        return new Result.Listed(cards.cards());
    }
}
