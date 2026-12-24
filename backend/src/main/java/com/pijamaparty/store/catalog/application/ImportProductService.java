package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.activity.api.ActivityAction;
import com.pijamaparty.store.activity.api.ActivityValues;
import com.pijamaparty.store.activity.api.FieldChange;
import com.pijamaparty.store.catalog.domain.Color;
import com.pijamaparty.store.catalog.domain.Material;
import com.pijamaparty.store.catalog.domain.Product;
import com.pijamaparty.store.catalog.domain.ProductDetails;
import com.pijamaparty.store.catalog.domain.ProductId;
import com.pijamaparty.store.catalog.domain.ProductImportRow;
import com.pijamaparty.store.catalog.domain.ProductImportRow.SizePrice;
import com.pijamaparty.store.catalog.domain.Size;
import com.pijamaparty.store.catalog.domain.Variant;
import com.pijamaparty.store.catalog.domain.VariantIdentities;
import com.pijamaparty.store.platform.application.IdGenerator;
import com.pijamaparty.store.platform.domain.Money;
import com.pijamaparty.store.platform.domain.Role;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class ImportProductService implements ImportProduct {

    private final LoadCategories loadCategories;
    private final SaveProduct saveProduct;
    private final OpenStockLevels openStockLevels;
    private final CatalogEvents events;
    private final CatalogActivity activity;
    private final IdGenerator ids;
    private final VariantIdentities identities;
    private final Clock clock;

    ImportProductService(LoadCategories loadCategories, SaveProduct saveProduct, OpenStockLevels openStockLevels,
                         CatalogEvents events, CatalogActivity activity, IdGenerator ids, SkuGenerator skus,
                         Clock clock) {
        this.loadCategories = loadCategories;
        this.saveProduct = saveProduct;
        this.openStockLevels = openStockLevels;
        this.events = events;
        this.activity = activity;
        this.ids = ids;
        this.identities = new GeneratedVariantIdentities(ids, skus);
        this.clock = clock;
    }

    @Override
    @Transactional
    public Result execute(Command command) {
        if (!command.actor().is(Role.ADMIN)) {
            return new Result.Forbidden();
        }
        ProductImportRow.Draft draft;
        switch (command.row().parse()) {
            case ProductImportRow.Parsed.Invalid invalid -> {
                return new Result.InvalidRow(invalid.problems());
            }
            case ProductImportRow.Parsed.Valid valid -> draft = valid.draft();
        }
        ProductDetails details;
        switch (new ProductDetailsInput(command.categoryId(), draft.name().value(), draft.description().value(),
            draft.material().map(Material::value).orElse(command.material()),
            draft.season().orElse(command.season()), draft.audience().orElse(command.audience())).parse()) {
            case ProductDetailsInput.Parsed.Invalid invalid -> {
                return new Result.InvalidDetails(invalid.fields());
            }
            case ProductDetailsInput.Parsed.Valid valid -> details = valid.details();
        }
        if (loadCategories.findById(details.categoryId()).isEmpty()) {
            return new Result.UnknownCategory();
        }
        for (int attempt = 0; attempt < GenerateVariantMatrixService.SKU_ATTEMPTS; attempt++) {
            Product product = withVariants(details, draft);
            switch (saveProduct.add(product)) {
                case SAVED -> {
                    openStockLevels.open(product.variants().stream().map(Variant::id).toList());
                    events.productChanged(product.id());
                    record(command, product, draft);
                    return new Result.Created(ProductView.of(product));
                }
                case SLUG_ALREADY_USED -> {
                    return new Result.AlreadyExists(product.slug().value());
                }
                // The category was deleted after it was read.
                case UNKNOWN_CATEGORY -> {
                    return new Result.UnknownCategory();
                }
                case SKU_ALREADY_USED -> {
                    // Try again with new SKUs.
                }
            }
        }
        throw new IllegalStateException("no unique SKUs after " + GenerateVariantMatrixService.SKU_ATTEMPTS
            + " attempts");
    }

    private Product withVariants(ProductDetails details, ProductImportRow.Draft draft) {
        Instant now = clock.instant();
        Product product = Product.create(ProductId.of(ids.newId()), details, now);
        if (!(product.generateVariants(draft.variants(), identities, now)
            instanceof Product.MatrixOutcome.Generated generated)) {
            throw new IllegalStateException("a valid matrix always fits a new product");
        }
        Map<Size, Optional<Money>> prices = draft.prices().stream()
            .collect(Collectors.toMap(SizePrice::size, SizePrice::price));
        for (Variant variant : generated.created()) {
            product.changeVariant(variant.id(), prices.get(variant.size()), Optional.empty(), now);
        }
        return product;
    }

    /** UC-37: one entry per product, with what it was created with. */
    private void record(Command command, Product product, ProductImportRow.Draft draft) {
        activity.record(CatalogEntries.product(command.actor(), ActivityAction.PRODUCT_CREATED, product, List.of(
            FieldChange.of("price", null, prices(draft)),
            FieldChange.of("sizes", null, ActivityValues.list(product.sizes().stream().map(Size::value).toList())),
            FieldChange.of("colors", null,
                ActivityValues.list(product.colors().stream().map(Color::value).toList())))));
    }

    /** One price, or the one of each size: {@code S $28.000, M $27.500, L -}. */
    private static String prices(ProductImportRow.Draft draft) {
        return draft.pricesVary()
            ? ActivityValues.list(draft.prices().stream().map(one -> one.size().value() + " "
                + one.price().map(ActivityValues::pesos).orElse("-")).toList())
            : draft.prices().getFirst().price().map(ActivityValues::pesos).orElse(null);
    }
}
