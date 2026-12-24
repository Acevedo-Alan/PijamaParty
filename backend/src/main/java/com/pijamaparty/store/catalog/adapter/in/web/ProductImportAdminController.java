package com.pijamaparty.store.catalog.adapter.in.web;

import com.pijamaparty.store.catalog.application.ImportProduct;
import com.pijamaparty.store.catalog.application.PreviewProductImport;
import com.pijamaparty.store.catalog.application.ProductDetailsInput;
import com.pijamaparty.store.catalog.application.ProductView;
import com.pijamaparty.store.catalog.domain.Audience;
import com.pijamaparty.store.catalog.domain.CategoryId;
import com.pijamaparty.store.catalog.domain.CategoryName;
import com.pijamaparty.store.catalog.domain.Description;
import com.pijamaparty.store.catalog.domain.Material;
import com.pijamaparty.store.catalog.domain.PhotoImportPlan.ImportableProduct;
import com.pijamaparty.store.catalog.domain.ProductImportPlan;
import com.pijamaparty.store.catalog.domain.ProductImportPlan.Outcome;
import com.pijamaparty.store.catalog.domain.ProductImportRow;
import com.pijamaparty.store.catalog.domain.ProductImportRow.Problem;
import com.pijamaparty.store.catalog.domain.Season;
import com.pijamaparty.store.platform.persistence.CurrentActor;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** UC-49: the preview of a CSV of products and the creation of each one. Only translates between HTTP and use cases. */
@RestController
@RequestMapping("/api/admin/catalog/product-imports")
@Tag(name = "Back office products")
@ApiResponse(responseCode = "403", description = "Not the administrator",
    content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
class ProductImportAdminController {

    /** UC-49: the products of one file. */
    private static final int MAX_ROWS = 1_000;
    /** Only bound the body: the domain answers the row's problems, from the limits of UC-06. */
    private static final int MAX_TEXT = 1_000;
    private static final int MAX_DESCRIPTION = Description.MAX_LENGTH * 4;
    private static final int MAX_MATERIAL = Material.MAX_LENGTH * 4;

    private final PreviewProductImport preview;
    private final ImportProduct importProduct;

    ProductImportAdminController(PreviewProductImport preview, ImportProduct importProduct) {
        this.preview = preview;
        this.importProduct = importProduct;
    }

    @PostMapping("/preview")
    @Operation(summary = "What importing a CSV of products would do",
        description = "Stores nothing. Answers one outcome per row, in order, and the categories that would be "
            + "created. A product exists when a stored one has the slug of its name. Requires the CSRF token.")
    @ApiResponse(responseCode = "200", description = "The plan, row by row", content = @Content(
        mediaType = "application/json", schema = @Schema(implementation = ProductImportPlanResponse.class)))
    @ApiResponse(responseCode = "400", description = "Over 1000 rows, or a text far over its limit",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    ResponseEntity<?> preview(@Valid @RequestBody ProductImportPreviewRequest body) {
        var query = new PreviewProductImport.Query(CurrentActor.get().orElseThrow(),
            body.rows().stream().map(ProductImportRowRequest::toRow).toList());
        return switch (preview.execute(query)) {
            case PreviewProductImport.Result.Previewed previewed ->
                ResponseEntity.ok(ProductImportPlanResponse.of(previewed.plan()));
            case PreviewProductImport.Result.Forbidden forbidden -> forbidden();
        };
    }

    @PostMapping
    @Operation(summary = "Create the product of one row of a CSV",
        description = "Hidden, with its variants, their price and stock 0, all or nothing. An existing product is "
            + "never changed. Without sizes or colors it gets the single value Único. Requires the CSRF token.")
    @ApiResponse(responseCode = "201", description = "Created", content = @Content(mediaType = "application/json",
        schema = @Schema(implementation = ImportedProductResponse.class)))
    @ApiResponse(responseCode = "409", description = "The product exists; see slug",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "422", description = "The row has problems (see problems), the material, season or "
        + "audience is not valid (see fields), or unknown category",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    ResponseEntity<?> importOne(@Valid @RequestBody ProductImportRequest body) {
        var command = new ImportProduct.Command(CurrentActor.get().orElseThrow(), body.row().toRow(),
            CategoryId.of(body.categoryId()), body.material(), body.season(), body.audience());
        return switch (importProduct.execute(command)) {
            case ImportProduct.Result.Created created ->
                ResponseEntity.status(HttpStatus.CREATED).body(ImportedProductResponse.of(created.product()));
            case ImportProduct.Result.AlreadyExists exists -> {
                ProblemDetail problem = problem(HttpStatus.CONFLICT, "The product exists");
                problem.setProperty("slug", exists.slug());
                yield answer(problem);
            }
            case ImportProduct.Result.InvalidRow invalid -> {
                ProblemDetail problem = problem(HttpStatus.UNPROCESSABLE_ENTITY, "Invalid row");
                problem.setProperty("problems", names(invalid.problems()));
                yield answer(problem);
            }
            case ImportProduct.Result.InvalidDetails invalid -> {
                ProblemDetail problem = problem(HttpStatus.UNPROCESSABLE_ENTITY, "Invalid product details");
                problem.setProperty("fields",
                    invalid.fields().stream().map(ProductDetailsInput.Field::name).sorted().toList());
                yield answer(problem);
            }
            case ImportProduct.Result.UnknownCategory unknown ->
                answer(problem(HttpStatus.UNPROCESSABLE_ENTITY, "Unknown category"));
            case ImportProduct.Result.Forbidden forbidden -> forbidden();
        };
    }

    private static ProblemDetail problem(HttpStatus status, String title) {
        var problem = ProblemDetail.forStatus(status);
        problem.setTitle(title);
        return problem;
    }

    private static ResponseEntity<ProblemDetail> answer(ProblemDetail problem) {
        return ResponseEntity.status(problem.getStatus()).body(problem);
    }

    private static ResponseEntity<ProblemDetail> forbidden() {
        return answer(ProblemDetail.forStatus(HttpStatus.FORBIDDEN));
    }

    private static List<String> names(Collection<Problem> problems) {
        return problems.stream().sorted().map(Enum::name).toList();
    }

    record ProductImportPreviewRequest(
        @NotNull @Size(max = MAX_ROWS) List<@NotNull @Valid ProductImportRowRequest> rows) {}

    /** The texts of the file; an absent one is empty. */
    record ProductImportRowRequest(@Size(max = MAX_TEXT) String name, @Size(max = MAX_DESCRIPTION) String description,
                                   @Size(max = MAX_TEXT) String price, @Size(max = MAX_TEXT) String category,
                                   @Size(max = MAX_TEXT) String sizes, @Size(max = MAX_TEXT) String colors,
                                   @Size(max = MAX_TEXT) String stock) {

        ProductImportRow toRow() {
            return new ProductImportRow(text(name), text(description), text(price), text(category), text(sizes),
                text(colors), text(stock));
        }

        private static String text(String value) {
            return value == null ? "" : value;
        }
    }

    record ProductImportRequest(@NotNull @Valid ProductImportRowRequest row, @NotNull UUID categoryId,
                                @NotNull @Size(max = MAX_MATERIAL) String material, @NotNull Season season,
                                @NotNull Audience audience) {}

    enum ProductImportOutcome { NEW, EXISTS, REJECTED }

    record ProductImportPlanResponse(List<PlannedProductResponse> rows, List<String> newCategories) {

        static ProductImportPlanResponse of(ProductImportPlan plan) {
            return new ProductImportPlanResponse(plan.rows().stream().map(PlannedProductResponse::of).toList(),
                plan.newCategories().stream().map(CategoryName::value).toList());
        }
    }

    /**
     * {@code problems} is empty unless rejected. {@code product} is the stored one of an existing product; the other
     * fields belong to a new one, whose {@code category.id} is null when it is still to be created.
     */
    record PlannedProductResponse(ProductImportOutcome outcome, List<Problem> problems,
                                  StoredProductResponse product, PlannedCategoryResponse category, Long priceCents,
                                  List<String> sizes, List<String> colors, boolean reviewCategory,
                                  boolean reviewPrice, boolean stockIgnored) {

        static PlannedProductResponse of(Outcome outcome) {
            return switch (outcome) {
                case Outcome.New planned -> {
                    ProductImportRow.Draft draft = planned.draft();
                    yield new PlannedProductResponse(ProductImportOutcome.NEW, List.of(), null,
                        planned.category()
                            .map(category -> new PlannedCategoryResponse(category.id().value(),
                                category.name().value()))
                            .orElseGet(() -> new PlannedCategoryResponse(null, draft.category().name().value())),
                        draft.price().cents(),
                        draft.variants().sizes().stream().map(size -> size.value()).toList(),
                        draft.variants().colors().stream().map(color -> color.value()).toList(),
                        draft.category().toReview(), draft.reviewPrice(), draft.bringsStock());
                }
                case Outcome.Exists exists -> withoutDraft(ProductImportOutcome.EXISTS, List.of(),
                    StoredProductResponse.of(exists.product()));
                case Outcome.Rejected rejected -> withoutDraft(ProductImportOutcome.REJECTED,
                    rejected.problems().stream().sorted().toList(), null);
            };
        }

        private static PlannedProductResponse withoutDraft(ProductImportOutcome outcome, List<Problem> problems,
                                                           StoredProductResponse product) {
            return new PlannedProductResponse(outcome, problems, product, null, null, List.of(), List.of(), false,
                false, false);
        }
    }

    record PlannedCategoryResponse(UUID id, String name) {}

    record StoredProductResponse(UUID id, String name, String slug) {

        static StoredProductResponse of(ImportableProduct product) {
            return new StoredProductResponse(product.id().value(), product.name().value(), product.slug().value());
        }
    }

    record ImportedProductResponse(UUID id, String name, String slug) {

        static ImportedProductResponse of(ProductView product) {
            return new ImportedProductResponse(product.id().value(), product.name(), product.slug());
        }
    }
}
