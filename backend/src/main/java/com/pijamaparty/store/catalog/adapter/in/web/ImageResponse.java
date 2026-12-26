package com.pijamaparty.store.catalog.adapter.in.web;

import com.pijamaparty.store.catalog.application.ProductView;
import com.pijamaparty.store.catalog.domain.StorageKey;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;
import java.util.UUID;

/**
 * A photo of a product (UC-06): {@code color} is null for a photo of the whole product, {@code sizeTable}
 * says it shows the measures and not the product (T-E1-33), and each file is a WebP at
 * most {@code width} pixels wide, served by Caddy under {@code /uploads/}.
 */
record ImageResponse(UUID id, @Schema(nullable = true) String color, boolean sizeTable, String placeholder,
                     List<FileResponse> files) {

    /** Where Caddy serves the uploads volume (deploy/caddy/Caddyfile). */
    static final String UPLOADS_PATH = "/uploads/";
    /** T-E8-40: the narrowest file, for the thumbnails of the back office. */
    private static final int COVER_WIDTH = 400;

    static String cover(StorageKey key) {
        return UPLOADS_PATH + key.fileName(COVER_WIDTH);
    }

    static ImageResponse of(ProductView.ImageView view) {
        return new ImageResponse(view.id().value(), view.color().orElse(null), view.sizeTable(), view.placeholder(),
            view.files().stream().map(file -> new FileResponse(file.width(), UPLOADS_PATH + file.fileName())).toList());
    }

    record FileResponse(int width, String url) {}
}
