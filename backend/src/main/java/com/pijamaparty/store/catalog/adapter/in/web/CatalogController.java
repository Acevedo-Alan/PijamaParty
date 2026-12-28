package com.pijamaparty.store.catalog.adapter.in.web;

import com.pijamaparty.store.catalog.application.CategoryCard;
import com.pijamaparty.store.catalog.application.CountFilterMatches;
import com.pijamaparty.store.catalog.application.FilterCounts;
import com.pijamaparty.store.catalog.application.FilterOptions;
import com.pijamaparty.store.catalog.application.GetFilterOptions;
import com.pijamaparty.store.catalog.application.GetProductDetail;
import com.pijamaparty.store.catalog.application.ListCategoryCards;
import com.pijamaparty.store.catalog.application.ListProducts;
import com.pijamaparty.store.catalog.application.ListShopCategories;
import com.pijamaparty.store.catalog.application.ListSizeGuides;
import com.pijamaparty.store.catalog.application.ProductDetail;
import com.pijamaparty.store.catalog.application.ProductListingItem;
import com.pijamaparty.store.catalog.application.ProductSuggestion;
import com.pijamaparty.store.catalog.application.ProductView;
import com.pijamaparty.store.catalog.application.SearchProducts;
import com.pijamaparty.store.catalog.application.SuggestProducts;
import com.pijamaparty.store.catalog.domain.Audience;
import com.pijamaparty.store.catalog.domain.ProductFilter;
import com.pijamaparty.store.catalog.domain.ProductSort;
import com.pijamaparty.store.catalog.domain.SearchText;
import com.pijamaparty.store.catalog.domain.Season;
import com.pijamaparty.store.catalog.domain.Slug;
import com.pijamaparty.store.platform.domain.Money;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.enums.ParameterIn;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** UC-01 to UC-03 and T-E7-29: the public catalog. Only translates between HTTP and the use cases. */
@RestController
@RequestMapping("/api/catalog")
@Tag(name = "Catalog")
@ApiResponse(responseCode = "400", description = "Invalid parameters",
    content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
@ApiResponse(responseCode = "404", description = "No active category has this slug",
    content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
@ApiResponse(responseCode = "429", description = "Over the catalog limit (RNF-22); Retry-After says when to retry",
    content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
class CatalogController {

    /** Bounds the offset; 1,000 pages of 24 are far beyond the catalog of the shop. */
    private static final int MAX_PAGE = 1_000;

    /** A slug is only capped to bound the request, at 4 times the longest slug. */
    private static final int SLACK = 4;

    private final ListProducts listProducts;
    private final SearchProducts searchProducts;
    private final SuggestProducts suggestProducts;
    private final GetFilterOptions getFilterOptions;
    private final CountFilterMatches countFilterMatches;
    private final GetProductDetail getProductDetail;
    private final ListShopCategories listShopCategories;
    private final ListCategoryCards listCategoryCards;
    private final ListSizeGuides listSizeGuides;

    CatalogController(ListProducts listProducts, SearchProducts searchProducts, SuggestProducts suggestProducts,
                      GetFilterOptions getFilterOptions, CountFilterMatches countFilterMatches,
                      GetProductDetail getProductDetail, ListShopCategories listShopCategories,
                      ListCategoryCards listCategoryCards, ListSizeGuides listSizeGuides) {
        this.listProducts = listProducts;
        this.searchProducts = searchProducts;
        this.suggestProducts = suggestProducts;
        this.getFilterOptions = getFilterOptions;
        this.countFilterMatches = countFilterMatches;
        this.getProductDetail = getProductDetail;
        this.listShopCategories = listShopCategories;
        this.listCategoryCards = listCategoryCards;
        this.listSizeGuides = listSizeGuides;
    }

    @GetMapping("/categories")
    @Operation(summary = "The active categories, by position")
    @ApiResponse(responseCode = "200", description = "The categories", content = @Content(
        mediaType = "application/json", schema = @Schema(implementation = ShopCategoriesResponse.class)))
    ResponseEntity<?> listCategories() {
        return switch (listShopCategories.execute()) {
            case ListShopCategories.Result.Listed listed -> ResponseEntity.ok(new ShopCategoriesResponse(
                listed.categories().stream().map(c -> new ShopCategoryResponse(c.slug(), c.name())).toList()));
        };
    }

    @GetMapping("/categories/cards")
    @Operation(summary = "The card of every active category with listed products, by position",
        description = "The photo is the first one of the newest product with stock or, without one, of the newest "
            + "sold-out product (photoSoldOut); null when no product has photos.")
    @ApiResponse(responseCode = "200", description = "The cards", content = @Content(
        mediaType = "application/json", schema = @Schema(implementation = CategoryCardsResponse.class)))
    ResponseEntity<?> listCategoryCards() {
        return switch (listCategoryCards.execute()) {
            case ListCategoryCards.Result.Listed listed -> ResponseEntity.ok(new CategoryCardsResponse(
                listed.cards().stream().map(CategoryCardResponse::of).toList()));
        };
    }

    @GetMapping("/size-guides")
    @Operation(summary = "The size guide of every active category that has one, by the categories' position",
        description = "The same guides the product pages show (RNF-31.5); blank values show \"–\".")
    @ApiResponse(responseCode = "200", description = "The guides", content = @Content(
        mediaType = "application/json", schema = @Schema(implementation = SizeGuidesResponse.class)))
    ResponseEntity<?> listSizeGuides() {
        return switch (listSizeGuides.execute()) {
            case ListSizeGuides.Result.Listed listed -> ResponseEntity.ok(new SizeGuidesResponse(
                listed.guides().stream().map(CategorySizeGuideResponse::of).toList()));
        };
    }

    @GetMapping("/products")
    @Operation(summary = "Listed products, filtered and sorted, or searched by text",
        description = "24 per page, from page 0. Repeat a filter for several values: they combine with OR, and "
            + "different filters with AND. Size and color apply to one variant with stock; prices are in cents and "
            + "apply to the \"from\" price; inStock=true leaves out the sold-out products. With q, only products matching the text (accents and case ignored, web "
            + "search syntax) and, without a sort, the most relevant first; without q, the default sort is NEWEST.")
    @ApiResponse(responseCode = "200", description = "One page of products", content = @Content(
        mediaType = "application/json", schema = @Schema(implementation = ProductListPageResponse.class)))
    @Parameter(name = "size", in = ParameterIn.QUERY, array = @ArraySchema(schema = @Schema(type = "string")))
    @Parameter(name = "color", in = ParameterIn.QUERY, array = @ArraySchema(schema = @Schema(type = "string")))
    @Parameter(name = "material", in = ParameterIn.QUERY, array = @ArraySchema(schema = @Schema(type = "string")))
    ResponseEntity<?> listProducts(
        @RequestParam(required = false) @Size(max = SLACK * SearchText.MAX_LENGTH) String q,
        @RequestParam(required = false) @Size(max = SLACK * Slug.MAX_LENGTH) String category,
        @RequestParam(name = "season", defaultValue = "") Set<Season> seasons,
        @RequestParam(name = "audience", defaultValue = "") Set<Audience> audiences,
        @RequestParam(required = false) Long minPrice,
        @RequestParam(required = false) Long maxPrice,
        @RequestParam(defaultValue = "false") boolean inStock,
        @RequestParam(required = false) ProductSort sort,
        @RequestParam(defaultValue = "0") @Min(0) @Max(MAX_PAGE) int page,
        @Parameter(hidden = true) @RequestParam MultiValueMap<String, String> parameters) {
        if (q != null) {
            return search(q, category, seasons, audiences, minPrice, maxPrice, inStock, sort, page, parameters);
        }
        var query = new ListProducts.Query(Optional.ofNullable(category), texts(parameters, "size"),
            texts(parameters, "color"), texts(parameters, "material"), seasons, audiences,
            Optional.ofNullable(minPrice), Optional.ofNullable(maxPrice), inStock,
            sort == null ? ProductSort.NEWEST : sort, page);
        return switch (listProducts.execute(query)) {
            case ListProducts.Result.Listed listed -> page(listed.products(), listed.hasMore(), listed.total());
            case ListProducts.Result.UnknownCategory unknown -> unknownCategory();
            case ListProducts.Result.InvalidFilter invalid -> invalidFilter();
        };
    }

    private ResponseEntity<?> search(String q, String category, Set<Season> seasons, Set<Audience> audiences,
                                     Long minPrice, Long maxPrice, boolean inStock, ProductSort sort, int page,
                                     MultiValueMap<String, String> parameters) {
        var query = new SearchProducts.Query(q, Optional.ofNullable(category), texts(parameters, "size"),
            texts(parameters, "color"), texts(parameters, "material"), seasons, audiences,
            Optional.ofNullable(minPrice), Optional.ofNullable(maxPrice), inStock,
            Optional.ofNullable(sort), page);
        return switch (searchProducts.execute(query)) {
            case SearchProducts.Result.Listed listed -> page(listed.products(), listed.hasMore(), listed.total());
            case SearchProducts.Result.UnknownCategory unknown -> unknownCategory();
            case SearchProducts.Result.InvalidFilter invalid -> invalidFilter();
            case SearchProducts.Result.TextTooShort tooShort -> textTooShort();
        };
    }

    @GetMapping("/suggestions")
    @Operation(summary = "Up to 6 listed products while the visitor types",
        description = "Every word of q must match, the last one as a prefix; most relevant first. A text under 2 "
            + "characters gets no suggestions.")
    @ApiResponse(responseCode = "200", description = "The suggestions", content = @Content(
        mediaType = "application/json", schema = @Schema(implementation = SuggestionsResponse.class)))
    ResponseEntity<?> suggest(@RequestParam @Size(max = SLACK * SearchText.MAX_LENGTH) String q) {
        return switch (suggestProducts.execute(new SuggestProducts.Query(q))) {
            case SuggestProducts.Result.Suggested suggested -> ResponseEntity.ok(new SuggestionsResponse(
                suggested.products().stream().map(SuggestionResponse::of).toList()));
        };
    }

    @GetMapping("/products/{slug}")
    @Operation(summary = "A listed product with its sellable variants",
        description = "Each variant has its price in cents and its available stock. Photos of a color have that color; "
            + "the others are of the whole product.")
    @ApiResponse(responseCode = "200", description = "The product", content = @Content(
        mediaType = "application/json", schema = @Schema(implementation = ProductDetailResponse.class)))
    @ApiResponse(responseCode = "404", description = "No listed product has this slug",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    ResponseEntity<?> getProduct(@PathVariable @Size(max = SLACK * Slug.MAX_LENGTH) String slug) {
        return switch (getProductDetail.execute(new GetProductDetail.Query(slug))) {
            case GetProductDetail.Result.Found found -> ResponseEntity.ok(ProductDetailResponse.of(found.product()));
            case GetProductDetail.Result.NotFound notFound -> problem(HttpStatus.NOT_FOUND, "Product not found", null);
        };
    }

    @GetMapping("/filters")
    @Operation(summary = "What the filter panel offers",
        description = "From the listed products of the category, or of the whole shop; the other filters do not "
            + "narrow it. Prices are in cents and null without listed products.")
    @ApiResponse(responseCode = "200", description = "The options", content = @Content(
        mediaType = "application/json", schema = @Schema(implementation = FilterOptionsResponse.class)))
    ResponseEntity<?> getFilterOptions(
        @RequestParam(required = false) @Size(max = SLACK * Slug.MAX_LENGTH) String category) {
        return switch (getFilterOptions.execute(new GetFilterOptions.Query(Optional.ofNullable(category)))) {
            case GetFilterOptions.Result.Found found -> ResponseEntity.ok(FilterOptionsResponse.of(found.options()));
            case GetFilterOptions.Result.UnknownCategory unknown -> unknownCategory();
        };
    }

    @GetMapping("/filters/counts")
    @Operation(summary = "How many listed products each option of the filter panel would show",
        description = "Takes the filters of the listing. The count of an option is that of the current filters with "
            + "the option alone in its group; an option without products is left out. The prices are the \"from\" "
            + "prices, in cents, of the products that pass every filter but the price range.")
    @ApiResponse(responseCode = "200", description = "The counts", content = @Content(
        mediaType = "application/json", schema = @Schema(implementation = FilterCountsResponse.class)))
    @Parameter(name = "size", in = ParameterIn.QUERY, array = @ArraySchema(schema = @Schema(type = "string")))
    @Parameter(name = "color", in = ParameterIn.QUERY, array = @ArraySchema(schema = @Schema(type = "string")))
    @Parameter(name = "material", in = ParameterIn.QUERY, array = @ArraySchema(schema = @Schema(type = "string")))
    ResponseEntity<?> countFilterMatches(
        @RequestParam(required = false) @Size(max = SLACK * SearchText.MAX_LENGTH) String q,
        @RequestParam(required = false) @Size(max = SLACK * Slug.MAX_LENGTH) String category,
        @RequestParam(name = "season", defaultValue = "") Set<Season> seasons,
        @RequestParam(name = "audience", defaultValue = "") Set<Audience> audiences,
        @RequestParam(required = false) Long minPrice,
        @RequestParam(required = false) Long maxPrice,
        @RequestParam(defaultValue = "false") boolean inStock,
        @Parameter(hidden = true) @RequestParam MultiValueMap<String, String> parameters) {
        var query = new CountFilterMatches.Query(Optional.ofNullable(q), Optional.ofNullable(category),
            texts(parameters, "size"), texts(parameters, "color"), texts(parameters, "material"), seasons, audiences,
            Optional.ofNullable(minPrice), Optional.ofNullable(maxPrice), inStock);
        return switch (countFilterMatches.execute(query)) {
            case CountFilterMatches.Result.Counted counted -> ResponseEntity.ok(FilterCountsResponse.of(counted.counts()));
            case CountFilterMatches.Result.UnknownCategory unknown -> unknownCategory();
            case CountFilterMatches.Result.InvalidFilter invalid -> invalidFilter();
            case CountFilterMatches.Result.TextTooShort tooShort -> textTooShort();
        };
    }

    /**
     * The values of a free-text filter exactly as sent. Binding them to a {@code List} would split a single value on
     * its commas, and a color may contain one. The use case checks their number and length.
     */
    private static List<String> texts(MultiValueMap<String, String> parameters, String name) {
        return parameters.getOrDefault(name, List.of());
    }

    private static ResponseEntity<ProductListPageResponse> page(List<ProductListingItem> products, boolean hasMore,
                                                                long total) {
        return ResponseEntity.ok(new ProductListPageResponse(products.stream().map(ProductListItemResponse::of).toList(),
            hasMore, total));
    }

    private static ResponseEntity<ProblemDetail> invalidFilter() {
        return problem(HttpStatus.BAD_REQUEST, "Invalid filter",
            "At most " + ProductFilter.MAX_VALUES + " values per filter, sizes, colors and materials as the shop "
                + "names them, and prices from 0 with the minimum not above the maximum.");
    }

    private static ResponseEntity<ProblemDetail> textTooShort() {
        return problem(HttpStatus.BAD_REQUEST, "Search text too short",
            "Search with at least " + SearchText.MIN_LENGTH + " characters.");
    }

    private static ResponseEntity<ProblemDetail> unknownCategory() {
        return problem(HttpStatus.NOT_FOUND, "Category not found", null);
    }

    private static ResponseEntity<ProblemDetail> problem(HttpStatus status, String title, String detail) {
        var problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setTitle(title);
        return ResponseEntity.status(status).body(problem);
    }

    /** {@code total} counts every matching product, not only this page. */
    record ProductListPageResponse(List<ProductListItemResponse> items, boolean hasMore, long total) {}

    /**
     * {@code image} is the product's first photo, null when it has none; {@code secondImage} the one after it, shown
     * on hover, null without one; {@code colors} are those with available stock, in display order; {@code sizes} all
     * of them in display order, each saying whether it has available stock; {@code priceVaries} says its variants have
     * more than one price, so the card says "Desde" only then; {@code availableUnits} is the available stock of all its
     * variants together, for "Últimas unidades" (T-E1-36); {@code isNew} says it was created in the
     * last 30 days.
     */
    record ProductListItemResponse(String slug, String name, @Schema(nullable = true) ListingImageResponse image,
                                   @Schema(nullable = true) ListingImageResponse secondImage, long fromPriceCents,
                                   boolean priceVaries, boolean soldOut, long availableUnits,
                                   List<String> colors, List<SizeOfferResponse> sizes,
                                   boolean isNew) {

        static ProductListItemResponse of(ProductListingItem item) {
            return new ProductListItemResponse(item.slug(), item.name(),
                item.image().map(ListingImageResponse::of).orElse(null),
                item.secondImage().map(ListingImageResponse::of).orElse(null), item.fromPrice().cents(),
                item.priceVaries(), item.soldOut(), item.availableUnits(), item.colors(), item.sizes().stream().map(SizeOfferResponse::of).toList(),
                item.isNew());
        }
    }

    /** A size of the product (T-E7-35); {@code inStock} when one of its colors has available stock. */
    record SizeOfferResponse(String size, boolean inStock) {

        static SizeOfferResponse of(ProductListingItem.SizeOffer offer) {
            return new SizeOfferResponse(offer.size(), offer.inStock());
        }
    }

    /** The blur-up placeholder and WebP files at most {@code width} pixels wide, served under {@code /uploads/}. */
    record ListingImageResponse(String placeholder, List<ImageResponse.FileResponse> files) {

        static ListingImageResponse of(ProductListingItem.ListingImage image) {
            return new ListingImageResponse(image.placeholder(), image.files().stream()
                .map(file -> new ImageResponse.FileResponse(file.width(), ImageResponse.UPLOADS_PATH + file.fileName()))
                .toList());
        }
    }

    record ShopCategoriesResponse(List<ShopCategoryResponse> items) {}

    record ShopCategoryResponse(String slug, String name) {}

    record CategoryCardsResponse(List<CategoryCardResponse> items) {}

    /** {@code products} counts the listed ones; {@code photoSoldOut} says the photo is of a sold-out product. */
    record CategoryCardResponse(String slug, String name, long products,
                                @Schema(nullable = true) ListingImageResponse photo, boolean photoSoldOut) {

        static CategoryCardResponse of(CategoryCard card) {
            return new CategoryCardResponse(card.slug(), card.name(), card.products(),
                card.photo().map(ListingImageResponse::of).orElse(null), card.photoSoldOut());
        }
    }

    record SizeGuidesResponse(List<CategorySizeGuideResponse> items) {}

    /** A category and its guide, as the product page shows it: each row has one value per column. */
    record CategorySizeGuideResponse(ShopCategoryResponse category, List<String> columns,
                                     List<SizeGuideResponse.SizeGuideRowResponse> rows,
                                     @Schema(nullable = true) String note) {

        static CategorySizeGuideResponse of(ListSizeGuides.CategoryGuide categoryGuide) {
            var guide = SizeGuideResponse.of(categoryGuide.guide());
            return new CategorySizeGuideResponse(new ShopCategoryResponse(categoryGuide.slug(), categoryGuide.name()),
                guide.columns(), guide.rows(), guide.note());
        }
    }

    record SuggestionsResponse(List<SuggestionResponse> items) {}

    /** {@code image} is the product's first photo, null when it has none; the price and stock are those of the grid. */
    record SuggestionResponse(String slug, String name, @Schema(nullable = true) ListingImageResponse image,
                              long fromPriceCents, boolean priceVaries, boolean soldOut) {

        static SuggestionResponse of(ProductSuggestion suggestion) {
            return new SuggestionResponse(suggestion.slug(), suggestion.name(),
                suggestion.image().map(ListingImageResponse::of).orElse(null), suggestion.fromPrice().cents(),
                suggestion.priceVaries(), suggestion.soldOut());
        }
    }

    /**
     * {@code id} is what the customer's review of the product refers to (UC-24); {@code category} is what the
     * breadcrumbs and "Completá tu look" link to (E7); {@code sizeGuide} is the guide of the product's category, null
     * without one (RNF-31.5).
     */
    record ProductDetailResponse(UUID id, String slug, String name, ShopCategoryResponse category,
                                 String description, String material, Season season, Audience audience, long fromPriceCents, List<String> sizes,
                                 List<String> colors, List<VariantDetailResponse> variants,
                                 List<DetailImageResponse> images,
                                 @Schema(nullable = true) SizeGuideResponse sizeGuide) {

        static ProductDetailResponse of(ProductDetail product) {
            return new ProductDetailResponse(product.id().value(), product.slug(), product.name(),
                new ShopCategoryResponse(product.category().slug(), product.category().name()), product.description(),
                product.material(),
                product.season(), product.audience(), product.fromPrice().cents(), product.sizes(), product.colors(),
                product.variants().stream().map(VariantDetailResponse::of).toList(),
                product.images().stream().map(DetailImageResponse::of).toList(),
                product.sizeGuide().map(SizeGuideResponse::of).orElse(null));
        }
    }

    /**
     * {@code id} is what the cart takes (UC-08); {@code sku} identifies the item in the analytics events (T-E2-12);
     * {@code available} is the stock that can be bought now.
     */
    record VariantDetailResponse(UUID id, String sku, String size, String color, long priceCents, int available) {

        static VariantDetailResponse of(ProductDetail.VariantDetail variant) {
            return new VariantDetailResponse(variant.id().value(), variant.sku(), variant.size(), variant.color(),
                variant.price().cents(), variant.available());
        }
    }

    /**
     * {@code color} is null for a photo of the whole product. The size tables (T-E1-33) come last: they are what "Ver
     * tabla de talles" opens, and never stand for the product.
     */
    record DetailImageResponse(@Schema(nullable = true) String color, boolean sizeTable, String placeholder,
                               List<ImageResponse.FileResponse> files) {

        static DetailImageResponse of(ProductView.ImageView image) {
            return new DetailImageResponse(image.color().orElse(null), image.sizeTable(), image.placeholder(), image.files().stream()
                .map(file -> new ImageResponse.FileResponse(file.width(), ImageResponse.UPLOADS_PATH + file.fileName()))
                .toList());
        }
    }

    record FilterOptionsResponse(List<String> sizes, List<String> colors, List<String> materials,
                                 List<Season> seasons, List<Audience> audiences,
                                 @Schema(nullable = true) Long minPriceCents,
                                 @Schema(nullable = true) Long maxPriceCents) {

        static FilterOptionsResponse of(FilterOptions options) {
            return new FilterOptionsResponse(options.sizes(), options.colors(), options.materials(), options.seasons(),
                options.audiences(), options.minPrice().map(Money::cents).orElse(null),
                options.maxPrice().map(Money::cents).orElse(null));
        }
    }

    /** {@code total} counts the filters sent, {@code inStock} the same ones with only products in stock. */
    record FilterCountsResponse(long total, long inStock, List<OptionCountResponse> sizes,
                                List<OptionCountResponse> colors, List<OptionCountResponse> materials,
                                List<OptionCountResponse> seasons, List<OptionCountResponse> audiences,
                                List<PriceCountResponse> prices) {

        static FilterCountsResponse of(FilterCounts counts) {
            return new FilterCountsResponse(counts.total(), counts.inStock(), options(counts.sizes()),
                options(counts.colors()), options(counts.materials()), options(counts.seasons()),
                options(counts.audiences()), counts.prices().stream()
                    .map(price -> new PriceCountResponse(price.price().cents(), price.products())).toList());
        }

        private static List<OptionCountResponse> options(Map<?, Long> counts) {
            return counts.entrySet().stream()
                .map(entry -> new OptionCountResponse(entry.getKey().toString(), entry.getValue()))
                .sorted(Comparator.comparing(OptionCountResponse::value))
                .toList();
        }
    }

    record OptionCountResponse(String value, long products) {}

    record PriceCountResponse(long priceCents, long products) {}
}
