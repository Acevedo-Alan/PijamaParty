package com.pijamaparty.store.catalog.adapter.in.web;

import com.pijamaparty.store.catalog.application.ProductView;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.MessageSource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

/**
 * T-E6-07, T-E6-31 (RNF-31.2): writes the minimal HTML page with the Open Graph tags that the link-preview bots read
 * instead of the storefront, which they cannot run. Every text is escaped here.
 */
@Component
class LinkPreviewPage {

    /** The photo file a preview shows: Facebook asks for at least 1,200 px wide. */
    static final int IMAGE_WIDTH = 1200;

    /** The home page's photo, 1200 x 630 px (frontend/public). */
    static final String HOME_IMAGE_PATH = "/preview-home.jpg";

    private static final Locale CUSTOMER_LOCALE = Locale.forLanguageTag("es-AR");
    private static final MediaType HTML = new MediaType(MediaType.TEXT_HTML, StandardCharsets.UTF_8);

    private final MessageSource messages;
    private final String storefront;

    LinkPreviewPage(MessageSource messages, @Value("${store.public-url}") URI publicUrl) {
        this.messages = messages;
        this.storefront = publicUrl.toString().replaceAll("/+$", "");
    }

    /** A photo by its absolute URL. */
    record Photo(String url, String alt) {}

    /**
     * What a page's preview says. {@code path} is the page's own, {@code heading} and {@code lines} are the body for
     * a visitor whose browser carries a bot's user agent, and {@code extra} are the tags only its type has.
     */
    record Preview(String type, String title, String description, String path, Optional<Photo> photo, String heading,
                   List<String> lines, String linkText, Map<String, String> extra) {}

    /** The store's own preview: the home page's, and the answer for a page nobody can see. */
    ResponseEntity<String> store(HttpStatus status) {
        String name = message("catalog.preview.site-name");
        return answer(status, new Preview("website", name, message("catalog.preview.home-description"), "/",
            Optional.of(homePhoto()), name, List.of(), message("catalog.preview.store-link"), Map.of()));
    }

    Photo homePhoto() {
        return new Photo(storefront + HOME_IMAGE_PATH, message("catalog.preview.home-photo"));
    }

    /** The {@link #IMAGE_WIDTH} file of an uploaded photo, or its largest one when the photo is smaller. */
    Photo uploaded(List<ProductView.ImageFile> files, String alt) {
        var file = files.stream().filter(candidate -> candidate.width() == IMAGE_WIDTH).findFirst()
            .or(() -> files.stream().max(Comparator.comparingInt(ProductView.ImageFile::width)))
            .orElseThrow();
        return new Photo(storefront + ImageResponse.UPLOADS_PATH + file.fileName(), alt);
    }

    ResponseEntity<String> answer(HttpStatus status, Preview preview) {
        return ResponseEntity.status(status).contentType(HTML).cacheControl(CacheControl.noCache())
            .body(html(preview));
    }

    String message(String key, Object... arguments) {
        return messages.getMessage(key, arguments, CUSTOMER_LOCALE);
    }

    private String html(Preview preview) {
        String url = storefront + preview.path();
        var page = new StringBuilder();
        page.append("<!doctype html>\n<html lang=\"es-AR\">\n<head>\n<meta charset=\"utf-8\">\n");
        page.append("<title>").append(escape(preview.title())).append("</title>\n");
        meta(page, "name", "description", preview.description());
        page.append("<link rel=\"canonical\" href=\"").append(escape(url)).append("\">\n");
        meta(page, "property", "og:site_name", message("catalog.preview.site-name"));
        meta(page, "property", "og:locale", "es_AR");
        meta(page, "property", "og:type", preview.type());
        meta(page, "property", "og:title", preview.title());
        meta(page, "property", "og:description", preview.description());
        meta(page, "property", "og:url", url);
        preview.photo().ifPresent(photo -> {
            meta(page, "property", "og:image", photo.url());
            meta(page, "property", "og:image:alt", photo.alt());
        });
        preview.extra().forEach((property, content) -> meta(page, "property", property, content));
        meta(page, "name", "twitter:card", preview.photo().isPresent() ? "summary_large_image" : "summary");
        page.append("</head>\n<body>\n<h1>").append(escape(preview.heading())).append("</h1>\n");
        preview.lines().forEach(line -> page.append("<p>").append(escape(line)).append("</p>\n"));
        page.append("<p><a href=\"").append(escape(url)).append("\">").append(escape(preview.linkText()))
            .append("</a></p>\n</body>\n</html>\n");
        return page.toString();
    }

    private static void meta(StringBuilder page, String attribute, String name, String content) {
        page.append("<meta ").append(attribute).append("=\"").append(name).append("\" content=\"")
            .append(escape(content)).append("\">\n");
    }

    private static String escape(String text) {
        return HtmlUtils.htmlEscape(text, "UTF-8");
    }
}
