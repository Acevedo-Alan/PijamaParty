package com.pijamaparty.store.catalog.adapter.in.web;

import com.pijamaparty.store.catalog.application.GetAdultsPhoto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** UC-30 and UC-32: the photo of the home page's "Adultos" card. Only translates between HTTP and the use case. */
@RestController
@RequestMapping("/api/home/adults-photo")
@Tag(name = "Catalog")
class AdultsPhotoController {

    private final GetAdultsPhoto getAdultsPhoto;

    AdultsPhotoController(GetAdultsPhoto getAdultsPhoto) {
        this.getAdultsPhoto = getAdultsPhoto;
    }

    @GetMapping
    @Operation(summary = "The photo chosen in the back office for the \"Adultos\" card of the home page")
    @ApiResponse(responseCode = "200", description = "The chosen photo",
        content = @Content(mediaType = "application/json", schema = @Schema(implementation = AdultsPhotoResponse.class)))
    @ApiResponse(responseCode = "204", description = "None: the card shows the store's own photo")
    @ApiResponse(responseCode = "429", description = "Over the catalog limit (RNF-22); Retry-After says when to retry",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    ResponseEntity<?> photo() {
        return switch (getAdultsPhoto.execute()) {
            case GetAdultsPhoto.Result.Chosen chosen -> ResponseEntity.ok(new AdultsPhotoResponse(chosen.files().stream()
                .map(file -> new ImageResponse.FileResponse(file.width(), ImageResponse.UPLOADS_PATH + file.fileName()))
                .toList()));
            case GetAdultsPhoto.Result.StorePhoto none -> ResponseEntity.noContent().build();
        };
    }

    record AdultsPhotoResponse(List<ImageResponse.FileResponse> files) {}
}
