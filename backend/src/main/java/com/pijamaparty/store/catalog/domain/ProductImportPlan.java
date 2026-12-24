package com.pijamaparty.store.catalog.domain;

import com.pijamaparty.store.catalog.domain.PhotoImportPlan.ImportableProduct;
import com.pijamaparty.store.catalog.domain.ProductImportRow.Draft;
import com.pijamaparty.store.catalog.domain.ProductImportRow.Problem;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

/** UC-49: what importing a CSV of products would do, before anything is created; {@code rows} keep their order. */
public record ProductImportPlan(List<Outcome> rows, List<CategoryName> newCategories) {

    public ProductImportPlan {
        rows = List.copyOf(rows);
        newCategories = List.copyOf(newCategories);
    }

    public sealed interface Outcome {

        /** {@code category} is empty for one that is still to be created. */
        record New(Draft draft, Optional<Category> category) implements Outcome {

            public New {
                Objects.requireNonNull(draft, "draft");
                Objects.requireNonNull(category, "category");
            }
        }

        /** A stored product has the slug of this name: it stays as it is. */
        record Exists(ImportableProduct product) implements Outcome {}

        record Rejected(Set<Problem> problems) implements Outcome {

            public Rejected {
                problems = Set.copyOf(problems);
            }
        }
    }

    public static ProductImportPlan of(List<ProductImportRow> rows, List<ImportableProduct> products,
                                       List<Category> categories) {
        Map<Slug, ImportableProduct> stored = new HashMap<>();
        products.forEach(product -> stored.put(product.slug(), product));
        Map<Slug, Category> bySlug = new HashMap<>();
        categories.forEach(category -> bySlug.put(category.slug(), category));
        Set<Slug> named = new HashSet<>();
        // By slug: two spellings of a new category are one, with the first spelling.
        Map<Slug, CategoryName> missing = new LinkedHashMap<>();
        List<Outcome> outcomes = new ArrayList<>(rows.size());
        for (ProductImportRow row : rows) {
            Optional<Slug> slug = ProductName.parse(row.name()).map(ProductName::slug);
            if (slug.isPresent() && !named.add(slug.get())) {
                outcomes.add(new Outcome.Rejected(Set.of(Problem.REPEATED_NAME)));
            } else if (slug.isPresent() && stored.containsKey(slug.get())) {
                outcomes.add(new Outcome.Exists(stored.get(slug.get())));
            } else {
                outcomes.add(switch (row.parse()) {
                    case ProductImportRow.Parsed.Invalid invalid -> new Outcome.Rejected(invalid.problems());
                    case ProductImportRow.Parsed.Valid valid -> {
                        CategoryName category = valid.draft().category().name();
                        Optional<Category> known = Optional.ofNullable(bySlug.get(category.slug()));
                        if (known.isEmpty()) {
                            missing.putIfAbsent(category.slug(), category);
                        }
                        yield new Outcome.New(valid.draft(), known);
                    }
                });
            }
        }
        return new ProductImportPlan(outcomes, List.copyOf(missing.values()));
    }
}
