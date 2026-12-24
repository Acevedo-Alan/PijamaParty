package com.pijamaparty.store.catalog.adapter.in.web;

import com.pijamaparty.store.catalog.application.PreviewPhotoImport;
import com.pijamaparty.store.catalog.domain.PhotoImportPlan;
import com.pijamaparty.store.catalog.domain.PhotoImportPlan.ImportableProduct;
import com.pijamaparty.store.catalog.domain.PhotoImportPlan.Outcome;
import com.pijamaparty.store.catalog.domain.UploadKey;
import com.pijamaparty.store.platform.persistence.CurrentActor;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** UC-48: the preview of a photo import. The photos themselves go up through {@link ProductImageAdminController}. */
@RestController
@RequestMapping("/api/admin/catalog/photo-imports")
@Tag(name = "Back office products")
class PhotoImportAdminController {

    /** UC-48: the photos of one zip, so also the most folders with a photo it can have. */
    private static final int MAX_PHOTOS = 1_000;
    /** Only bounds the text; a folder over a product name's length matches nothing. */
    private static final int MAX_FOLDER_NAME = 500;

    private final PreviewPhotoImport preview;

    PhotoImportAdminController(PreviewPhotoImport preview) {
        this.preview = preview;
    }

    @PostMapping("/preview")
    @Operation(summary = "What importing a zip with one folder per product would do",
        description = "Stores nothing. A folder names a product by its slug or its exact name. photoKeys are the "
            + "Idempotency-Keys the photos will be uploaded with, in order. Requires the CSRF token.")
    @ApiResponse(responseCode = "200", description = "The plan, folder by folder", content = @Content(
        mediaType = "application/json", schema = @Schema(implementation = PhotoImportPlanResponse.class)))
    @ApiResponse(responseCode = "400", description = "Over 1000 folders, or 1000 photos in one",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "403", description = "Not the administrator",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    ResponseEntity<?> preview(@Valid @RequestBody PhotoImportRequest body) {
        var query = new PreviewPhotoImport.Query(CurrentActor.get().orElseThrow(), body.folders().stream()
            .map(folder -> new PhotoImportPlan.Folder(folder.name(),
                folder.photoKeys().stream().map(UploadKey::of).toList()))
            .toList());
        return switch (preview.execute(query)) {
            case PreviewPhotoImport.Result.Previewed previewed ->
                ResponseEntity.ok(PhotoImportPlanResponse.of(previewed.plan()));
            case PreviewPhotoImport.Result.Forbidden forbidden ->
                ResponseEntity.status(HttpStatus.FORBIDDEN).body(ProblemDetail.forStatus(HttpStatus.FORBIDDEN));
        };
    }

    record PhotoImportRequest(@NotNull @Size(max = MAX_PHOTOS) List<@NotNull @Valid PhotoImportFolder> folders) {}

    record PhotoImportFolder(@NotNull @Size(max = MAX_FOLDER_NAME) String name,
                             @NotNull @Size(max = MAX_PHOTOS) List<@NotNull UUID> photoKeys) {}

    enum FolderOutcome { MATCHED, UNKNOWN_PRODUCT, REPEATED_PRODUCT }

    record PhotoImportPlanResponse(List<PlannedFolderResponse> folders,
                                   List<ImportProductResponse> productsWithoutPhotos) {

        static PhotoImportPlanResponse of(PhotoImportPlan plan) {
            return new PhotoImportPlanResponse(plan.folders().stream().map(PlannedFolderResponse::of).toList(),
                plan.productsWithoutPhotos().stream().map(ImportProductResponse::of).toList());
        }
    }

    /** {@code product} is null for an unknown one; the lists are empty unless the folder is matched. */
    record PlannedFolderResponse(String name, FolderOutcome outcome, ImportProductResponse product,
                                 List<UUID> toUpload, List<UUID> alreadyUploaded, List<UUID> beyondLimit) {

        static PlannedFolderResponse of(PhotoImportPlan.PlannedFolder folder) {
            return switch (folder.outcome()) {
                case Outcome.Matched matched -> new PlannedFolderResponse(folder.name(), FolderOutcome.MATCHED,
                    ImportProductResponse.of(matched.product()), ids(matched.toUpload()),
                    ids(matched.alreadyUploaded()), ids(matched.beyondLimit()));
                case Outcome.UnknownProduct unknown -> new PlannedFolderResponse(folder.name(),
                    FolderOutcome.UNKNOWN_PRODUCT, null, List.of(), List.of(), List.of());
                case Outcome.RepeatedProduct repeated -> new PlannedFolderResponse(folder.name(),
                    FolderOutcome.REPEATED_PRODUCT, ImportProductResponse.of(repeated.product()), List.of(),
                    List.of(), List.of());
            };
        }

        private static List<UUID> ids(List<UploadKey> keys) {
            return keys.stream().map(UploadKey::value).toList();
        }
    }

    record ImportProductResponse(UUID id, String name) {

        static ImportProductResponse of(ImportableProduct product) {
            return new ImportProductResponse(product.id().value(), product.name().value());
        }
    }
}
