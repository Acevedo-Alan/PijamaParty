package com.pijamaparty.store.catalog.adapter.in.web;

import com.pijamaparty.store.catalog.adapter.in.web.LinkPreviewPage.Preview;
import com.pijamaparty.store.catalog.application.GetProductDetail;
import com.pijamaparty.store.catalog.application.ProductDetail;
import com.pijamaparty.store.catalog.domain.Slug;
import com.pijamaparty.store.platform.domain.Money;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Size;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * T-E6-07 (RNF-31.2): the page a link-preview bot (WhatsApp, Facebook, Instagram, X, Telegram) reads for a shared
 * product, since bots do not run the storefront's JavaScript. Caddy sends only those bots here, by user agent. Reads
 * the product through UC-03, so a preview shows exactly what a visitor can see; {@link LinkPreviewPage} writes it as HTML.
 */
@RestController
@RequestMapping("/api/catalog/products")
@Tag(name = "Catalog")
class ProductPreviewController {

    /** The longest description in a preview; longer ones are cut at a word. */
    static final int DESCRIPTION_LENGTH = 200;

    private static final Locale CUSTOMER_LOCALE = Locale.forLanguageTag("es-AR");
    private static final Pattern WHITESPACE = Pattern.compile("\\s+");
    private static final int SLACK = 4;

    private final GetProductDetail getProductDetail;
    private final LinkPreviewPage page;

    ProductPreviewController(GetProductDetail getProductDetail, LinkPreviewPage page) {
        this.getProductDetail = getProductDetail;
        this.page = page;
    }

    @GetMapping(value = "/{slug}/preview", produces = MediaType.TEXT_HTML_VALUE)
    @Operation(summary = "The link preview of a listed product, for the bots of WhatsApp, Facebook, Instagram, X and "
        + "Telegram", description = "A minimal HTML page with the Open Graph tags: name, price, description, "
        + "canonical URL and first photo. Caddy sends those bots here from /producto/{slug}.")
    @ApiResponse(responseCode = "200", description = "The preview",
        content = @Content(mediaType = "text/html", schema = @Schema(type = "string")))
    @ApiResponse(responseCode = "404", description = "No listed product has this slug: the store's own preview",
        content = @Content(mediaType = "text/html", schema = @Schema(type = "string")))
    ResponseEntity<String> preview(@PathVariable @Size(max = SLACK * Slug.MAX_LENGTH) String slug) {
        return switch (getProductDetail.execute(new GetProductDetail.Query(slug))) {
            case GetProductDetail.Result.Found found -> page.answer(HttpStatus.OK, preview(found.product()));
            case GetProductDetail.Result.NotFound notFound -> page.store(HttpStatus.NOT_FOUND);
        };
    }

    private Preview preview(ProductDetail product) {
        String price = price(product);
        String summary = description(product.description())
            .map(description -> page.message("catalog.preview.description", price, description))
            .orElse(price);
        var extra = new LinkedHashMap<String, String>();
        extra.put("product:price:amount", amount(product.fromPrice()));
        extra.put("product:price:currency", "ARS");
        return new Preview("product", page.message("catalog.preview.title", product.name()), summary,
            "/producto/" + product.slug(),
            product.images().stream().filter(image -> !image.sizeTable()).findFirst()
                .map(image -> page.uploaded(image.files(), product.name())),
            product.name(), List.of(price), page.message("catalog.preview.link"), extra);
    }

    /** The lowest price, with "Desde" when the variants' prices differ, as the product page shows it. */
    private String price(ProductDetail product) {
        String pesos = pesos(product.fromPrice());
        boolean onePrice = product.variants().stream().allMatch(variant -> variant.price().equals(product.fromPrice()));
        return onePrice ? pesos : page.message("catalog.preview.from-price", pesos);
    }

    /** The description on one line, cut at a word to at most {@link #DESCRIPTION_LENGTH} characters; empty if none. */
    static Optional<String> description(String description) {
        String text = WHITESPACE.matcher(description).replaceAll(" ").strip();
        if (text.isEmpty()) {
            return Optional.empty();
        }
        if (text.length() <= DESCRIPTION_LENGTH) {
            return Optional.of(text);
        }
        String cut = text.substring(0, DESCRIPTION_LENGTH - 1);
        int lastSpace = cut.lastIndexOf(' ');
        if (lastSpace > 0) {
            cut = cut.substring(0, lastSpace);
        }
        return Optional.of(cut.replaceAll("[\\s.,;:\\-]+$", "") + "…");
    }

    /** {@code $ 12.500}, or {@code $ 12.500,50} with cents: as the storefront writes prices. */
    static String pesos(Money amount) {
        var symbols = new DecimalFormatSymbols(CUSTOMER_LOCALE);
        symbols.setGroupingSeparator('.');
        String whole = new DecimalFormat("#,##0", symbols).format(amount.cents() / 100);
        long cents = amount.cents() % 100;
        return "$ " + whole + (cents == 0 ? "" : "," + String.format(Locale.ROOT, "%02d", cents));
    }

    /** {@code product:price:amount}: pesos with two decimals and a point, as Open Graph writes amounts. */
    private static String amount(Money amount) {
        return String.format(Locale.ROOT, "%d.%02d", amount.cents() / 100, amount.cents() % 100);
    }
}
