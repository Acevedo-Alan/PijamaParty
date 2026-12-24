package com.pijamaparty.store.catalog.domain;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * UC-48: what importing a zip of photos would do, before anything is uploaded. A folder names a product by its slug or
 * its exact name; its photos fill the product up to {@link Product#MAX_IMAGES}, in the order given.
 */
public record PhotoImportPlan(List<PlannedFolder> folders, List<ImportableProduct> productsWithoutPhotos) {

    public PhotoImportPlan {
        folders = List.copyOf(folders);
        productsWithoutPhotos = List.copyOf(productsWithoutPhotos);
    }

    /** A folder of the zip, with the upload keys of its photos in order. */
    public record Folder(String name, List<UploadKey> photos) {

        public Folder {
            Objects.requireNonNull(name, "name");
            photos = List.copyOf(photos);
        }
    }

    /** A product photos can be imported to, with the upload keys of the photos it has. */
    public record ImportableProduct(ProductId id, ProductName name, Slug slug, Set<UploadKey> photos) {

        public ImportableProduct {
            Objects.requireNonNull(id, "id");
            Objects.requireNonNull(name, "name");
            Objects.requireNonNull(slug, "slug");
            photos = Set.copyOf(photos);
        }
    }

    public record PlannedFolder(String name, Outcome outcome) {

        public PlannedFolder {
            Objects.requireNonNull(name, "name");
            Objects.requireNonNull(outcome, "outcome");
        }
    }

    public sealed interface Outcome {

        /** Every photo of the folder is in exactly one of the lists. */
        record Matched(ImportableProduct product, List<UploadKey> toUpload, List<UploadKey> alreadyUploaded,
                       List<UploadKey> beyondLimit) implements Outcome {

            public Matched {
                Objects.requireNonNull(product, "product");
                toUpload = List.copyOf(toUpload);
                alreadyUploaded = List.copyOf(alreadyUploaded);
                beyondLimit = List.copyOf(beyondLimit);
            }
        }

        record UnknownProduct() implements Outcome {}

        /** An earlier folder already names this product. */
        record RepeatedProduct(ImportableProduct product) implements Outcome {}
    }

    /** {@code products} keep their order in {@link #productsWithoutPhotos()}. */
    public static PhotoImportPlan of(List<Folder> folders, List<ImportableProduct> products) {
        // The slug comes from the name, so a text never names two products.
        Map<String, ImportableProduct> byText = new HashMap<>();
        for (ImportableProduct product : products) {
            byText.put(product.slug().value(), product);
            byText.put(composed(product.name().value()), product);
        }
        Set<ProductId> named = new HashSet<>();
        Set<ProductId> receiving = new HashSet<>();
        List<PlannedFolder> planned = new ArrayList<>();
        for (Folder folder : folders) {
            ImportableProduct product = byText.get(composed(folder.name().strip()));
            Outcome outcome;
            if (product == null) {
                outcome = new Outcome.UnknownProduct();
            } else if (!named.add(product.id())) {
                outcome = new Outcome.RepeatedProduct(product);
            } else {
                Outcome.Matched matched = match(product, folder.photos());
                if (!matched.toUpload().isEmpty()) {
                    receiving.add(product.id());
                }
                outcome = matched;
            }
            planned.add(new PlannedFolder(folder.name(), outcome));
        }
        return new PhotoImportPlan(planned, products.stream()
            .filter(product -> product.photos().isEmpty() && !receiving.contains(product.id()))
            .toList());
    }

    private static Outcome.Matched match(ImportableProduct product, List<UploadKey> photos) {
        int free = Math.max(0, Product.MAX_IMAGES - product.photos().size());
        List<UploadKey> toUpload = new ArrayList<>();
        List<UploadKey> already = new ArrayList<>();
        List<UploadKey> beyond = new ArrayList<>();
        for (UploadKey photo : new LinkedHashSet<>(photos)) {
            if (product.photos().contains(photo)) {
                already.add(photo);
            } else if (toUpload.size() < free) {
                toUpload.add(photo);
            } else {
                beyond.add(photo);
            }
        }
        return new Outcome.Matched(product, toUpload, already, beyond);
    }

    /** macOS writes "ñ" in a file name as two characters: both forms are the same name. */
    private static String composed(String text) {
        return Normalizer.normalize(text, Normalizer.Form.NFC);
    }
}
