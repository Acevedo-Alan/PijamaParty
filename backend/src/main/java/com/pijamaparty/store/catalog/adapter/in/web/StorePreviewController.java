package com.pijamaparty.store.catalog.adapter.in.web;

import com.pijamaparty.store.catalog.adapter.in.web.LinkPreviewPage.Photo;
import com.pijamaparty.store.catalog.adapter.in.web.LinkPreviewPage.Preview;
import com.pijamaparty.store.catalog.application.ListProducts;
import com.pijamaparty.store.catalog.application.ListShopCategories;
import com.pijamaparty.store.catalog.application.ListShopCategories.ShopCategory;
import com.pijamaparty.store.catalog.domain.ProductSort;
import com.pijamaparty.store.catalog.domain.Slug;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * T-E6-31 (RNF-31.2): the link previews of the home page, of the audiences (T-E7-156) and of the categories, for the bots of T-E6-07. Reads a
 * category through UC-01, so its preview shows what a visitor finds in it.
 */
@RestController
@RequestMapping("/api/catalog")
@Tag(name = "Catalog")
class StorePreviewController {

    private static final int SLACK = 4;

    private final ListShopCategories listShopCategories;
    private final ListProducts listProducts;
    private final LinkPreviewPage page;

    StorePreviewController(ListShopCategories listShopCategories, ListProducts listProducts, LinkPreviewPage page) {
        this.listShopCategories = listShopCategories;
        this.listProducts = listProducts;
        this.page = page;
    }

    @GetMapping(value = "/preview", produces = MediaType.TEXT_HTML_VALUE)
    @Operation(summary = "The link preview of the home page, for the bots of WhatsApp, Facebook, Instagram, X and "
        + "Telegram", description = "Caddy sends those bots here from /.")
    @ApiResponse(responseCode = "200", description = "The preview",
        content = @Content(mediaType = "text/html", schema = @Schema(type = "string")))
    ResponseEntity<String> home() {
        return page.store(HttpStatus.OK);
    }

    @GetMapping(value = "/categories/{slug}/preview", produces = MediaType.TEXT_HTML_VALUE)
    @Operation(summary = "The link preview of a category the shop shows, for the bots of WhatsApp, Facebook, Instagram, X "
        + "and Telegram", description = "Its name and its first photo. Caddy sends those bots here from "
        + "/categoria/{slug}.")
    @ApiResponse(responseCode = "200", description = "The preview",
        content = @Content(mediaType = "text/html", schema = @Schema(type = "string")))
    @ApiResponse(responseCode = "404", description = "No active category with listed products has this slug: the store's own preview",
        content = @Content(mediaType = "text/html", schema = @Schema(type = "string")))
    ResponseEntity<String> category(@PathVariable @Size(max = SLACK * Slug.MAX_LENGTH) String slug) {
        return switch (listShopCategories.execute()) {
            case ListShopCategories.Result.Listed listed -> listed.categories().stream()
                .filter(category -> category.slug().equals(slug)).findFirst()
                .map(category -> page.answer(HttpStatus.OK, preview(category)))
                .orElseGet(() -> page.store(HttpStatus.NOT_FOUND));
        };
    }

    @GetMapping(value = "/audiences/{slug}/preview", produces = MediaType.TEXT_HTML_VALUE)
    @Operation(summary = "The link preview of an audience's page, for the bots of WhatsApp, Facebook, Instagram, X and "
        + "Telegram", description = "Caddy sends those bots here from /adultos and /ninos.")
    @ApiResponse(responseCode = "200", description = "The preview",
        content = @Content(mediaType = "text/html", schema = @Schema(type = "string")))
    @ApiResponse(responseCode = "404", description = "Not adultos nor ninos: the store's own preview",
        content = @Content(mediaType = "text/html", schema = @Schema(type = "string")))
    ResponseEntity<String> audience(@PathVariable @Size(max = SLACK * Slug.MAX_LENGTH) String slug) {
        return AudiencePage.of(slug)
            .map(audience -> page.answer(HttpStatus.OK, preview(audience)))
            .orElseGet(() -> page.store(HttpStatus.NOT_FOUND));
    }

    private Preview preview(AudiencePage audience) {
        String name = page.message(audience.nameKey());
        return new Preview("website", page.message("catalog.preview.title", name), page.message(audience.descriptionKey()),
            audience.path(), Optional.of(page.homePhoto()), name, List.of(), page.message("catalog.preview.store-link"),
            Map.of());
    }

    private Preview preview(ShopCategory category) {
        String name = category.name();
        return new Preview("website", page.message("catalog.preview.title", name),
            page.message("catalog.preview.category-description", name), "/categoria/" + category.slug(),
            Optional.of(firstPhoto(category).orElseGet(page::homePhoto)), name, List.of(),
            page.message("catalog.preview.category-link"), Map.of());
    }

    /** The photo of the first product with one, in the order the category opens with. */
    private Optional<Photo> firstPhoto(ShopCategory category) {
        var query = new ListProducts.Query(Optional.of(category.slug()), List.of(), List.of(), List.of(), Set.of(),
            Set.of(), Optional.empty(), Optional.empty(), false, ProductSort.NEWEST, 0);
        return switch (listProducts.execute(query)) {
            case ListProducts.Result.Listed listed -> listed.products().stream()
                .flatMap(product -> product.image().stream()
                    .map(image -> page.uploaded(image.files(), product.name())))
                .findFirst();
            // Deactivated since the categories were read.
            case ListProducts.Result.UnknownCategory unknown -> Optional.empty();
            case ListProducts.Result.InvalidFilter invalid -> Optional.empty();
        };
    }
}
