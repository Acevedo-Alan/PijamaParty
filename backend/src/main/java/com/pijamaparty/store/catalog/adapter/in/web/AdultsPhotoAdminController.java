package com.pijamaparty.store.catalog.adapter.in.web;

import com.pijamaparty.store.catalog.application.ReplaceAdultsPhoto;
import com.pijamaparty.store.catalog.application.RestoreAdultsPhoto;
import com.pijamaparty.store.catalog.domain.ImageDimensions;
import com.pijamaparty.store.catalog.domain.UploadKey;
import com.pijamaparty.store.platform.domain.Actor;
import com.pijamaparty.store.platform.persistence.CurrentActor;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** UC-32: the photo of the "Adultos" card in the back office ("Portada"). Only translates between HTTP and the use cases. */
@RestController
@RequestMapping("/api/admin/home/adults-photo")
@Tag(name = "Back office home page")
@ApiResponse(responseCode = "403", description = "Not the administrator",
    content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
class AdultsPhotoAdminController {

    private final ReplaceAdultsPhoto replace;
    private final RestoreAdultsPhoto restore;

    AdultsPhotoAdminController(ReplaceAdultsPhoto replace, RestoreAdultsPhoto restore) {
        this.replace = replace;
        this.restore = restore;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Upload the photo of the \"Adultos\" card, replacing the current one",
        description = "JPG, PNG or WebP up to 10 MB, recognized by its content, stored as product photos are. The old "
            + "photo's files are deleted. Retrying with the same Idempotency-Key changes nothing. GET "
            + "/api/home/adults-photo reads it. Requires the CSRF token.")
    @ApiResponse(responseCode = "204", description = "Replaced, or already uploaded with this key")
    @ApiResponse(responseCode = "400", description = "Missing or invalid Idempotency-Key, or no file",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "413", description = "Larger than 10 MB",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "422", description = "See problem: UNSUPPORTED_FORMAT, TOO_LARGE or UNREADABLE",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "503", description = "Other photos are being converted; retry with the same "
        + "Idempotency-Key after Retry-After seconds",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    ResponseEntity<?> replace(
        @Parameter(description = "A UUID per photo, repeated on retries") @RequestHeader("Idempotency-Key")
        String idempotencyKey,
        @RequestPart("file") MultipartFile file) {
        if (!ProductImageAdminController.UUID_TEXT.matcher(idempotencyKey).matches()) {
            var problem = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "The Idempotency-Key must be a UUID.");
            problem.setTitle("Invalid Idempotency-Key");
            return ResponseEntity.badRequest().body(problem);
        }
        var command = new ReplaceAdultsPhoto.Command(actor(), UploadKey.of(UUID.fromString(idempotencyKey)), bytesOf(file));
        return switch (replace.execute(command)) {
            case ReplaceAdultsPhoto.Result.Replaced replaced -> ResponseEntity.noContent().build();
            case ReplaceAdultsPhoto.Result.AlreadyUploaded uploaded -> ResponseEntity.noContent().build();
            case ReplaceAdultsPhoto.Result.UnsupportedFormat unsupported -> invalidPhoto("UNSUPPORTED_FORMAT",
                "The file is not a JPG, PNG or WebP image.");
            case ReplaceAdultsPhoto.Result.TooLarge tooLarge -> invalidPhoto("TOO_LARGE",
                "At most " + ImageDimensions.MAX_SIDE + " pixels per side and "
                    + ImageDimensions.MAX_PIXELS / 1_000_000 + " megapixels.");
            case ReplaceAdultsPhoto.Result.Unreadable unreadable -> invalidPhoto("UNREADABLE",
                "The image cannot be read.");
            case ReplaceAdultsPhoto.Result.Forbidden forbidden -> forbidden();
        };
    }

    @DeleteMapping
    @Operation(summary = "Go back to the store's own photo in the \"Adultos\" card",
        description = "Without a chosen photo it changes nothing. Requires the CSRF token.")
    @ApiResponse(responseCode = "204", description = "The card shows the store's own photo")
    ResponseEntity<?> restore() {
        return switch (restore.execute(new RestoreAdultsPhoto.Command(actor()))) {
            case RestoreAdultsPhoto.Result.Restored restored -> ResponseEntity.noContent().build();
            case RestoreAdultsPhoto.Result.Forbidden forbidden -> forbidden();
        };
    }

    private static byte[] bytesOf(MultipartFile file) {
        try {
            return file.getBytes();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static Actor actor() {
        return CurrentActor.get().orElseThrow();
    }

    private static ResponseEntity<ProblemDetail> invalidPhoto(String reason, String detail) {
        var problem = ProblemDetail.forStatusAndDetail(HttpStatus.UNPROCESSABLE_ENTITY, detail);
        problem.setTitle("Invalid photo");
        problem.setProperty("problem", reason);
        return ResponseEntity.unprocessableEntity().body(problem);
    }

    private static ResponseEntity<ProblemDetail> forbidden() {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(ProblemDetail.forStatus(HttpStatus.FORBIDDEN));
    }
}
