package com.pijamaparty.store.catalog.adapter.in.web;

import java.util.Arrays;
import java.util.Optional;

/** T-E7-156: the storefront's page of each audience, with the texts its link preview carries. */
enum AudiencePage {
    ADULTS("adultos", "catalog.preview.adults"),
    KIDS("ninos", "catalog.preview.kids");

    private final String slug;
    private final String messages;

    AudiencePage(String slug, String messages) {
        this.slug = slug;
        this.messages = messages;
    }

    static Optional<AudiencePage> of(String slug) {
        return Arrays.stream(values()).filter(page -> page.slug.equals(slug)).findFirst();
    }

    /** Its path in the storefront. */
    String path() {
        return "/" + slug;
    }

    String nameKey() {
        return messages + "-name";
    }

    String descriptionKey() {
        return messages + "-description";
    }
}
