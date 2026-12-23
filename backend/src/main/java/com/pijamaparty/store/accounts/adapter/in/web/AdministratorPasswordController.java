package com.pijamaparty.store.accounts.adapter.in.web;

import com.pijamaparty.store.accounts.application.ChangeAdministratorPassword;
import com.pijamaparty.store.accounts.domain.PasswordRules;
import com.pijamaparty.store.platform.persistence.CurrentActor;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** UC-04 (T-E1-25): the signed-in administrator changes its password. Only translates. */
@RestController
@RequestMapping("/api/admin/auth/password")
@Tag(name = "Back office authentication")
class AdministratorPasswordController {

    private final ChangeAdministratorPassword changePassword;

    AdministratorPasswordController(ChangeAdministratorPassword changePassword) {
        this.changePassword = changePassword;
    }

    @PutMapping
    @Operation(summary = "Change the administrator's password",
        description = "With the current password and a code of the authenticator app or a recovery code, which is "
            + "spent. Every other session of the administrator ends; this one stays. Requires the CSRF token.")
    @ApiResponse(responseCode = "204", description = "Changed")
    @ApiResponse(responseCode = "401", description = "Not signed in as the administrator",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "403", description = "WRONG_PASSWORD (the current one), or INVALID_CODE (wrong, "
        + "reused or used)",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "422", description = "PASSWORD_TOO_SHORT (under 12 characters) or PASSWORD_TOO_LONG "
        + "(over 72 bytes)",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "423", description = "The sign-in is locked; lockedUntil says until when",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "429", description = "Over 5 attempts per 15 minutes (RNF-22); Retry-After says when "
        + "to retry",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    ResponseEntity<?> changePassword(@Valid @RequestBody ChangeAdministratorPasswordRequest body,
                                     HttpServletRequest request) {
        var command = new ChangeAdministratorPassword.Command(CurrentActor.get().orElseThrow(),
            body.currentPassword(), body.newPassword(), body.code(), request.getSession().getId());
        return switch (changePassword.execute(command)) {
            case ChangeAdministratorPassword.Result.Changed changed -> ResponseEntity.noContent().build();
            case ChangeAdministratorPassword.Result.InvalidPassword invalid -> problem(
                HttpStatus.UNPROCESSABLE_ENTITY, "Invalid password",
                invalid.violation() == PasswordRules.Violation.TOO_SHORT ? "PASSWORD_TOO_SHORT" : "PASSWORD_TOO_LONG");
            case ChangeAdministratorPassword.Result.WrongPassword wrong ->
                problem(HttpStatus.FORBIDDEN, "Wrong password", "WRONG_PASSWORD");
            case ChangeAdministratorPassword.Result.InvalidCode invalid ->
                problem(HttpStatus.FORBIDDEN, "Invalid code", "INVALID_CODE");
            case ChangeAdministratorPassword.Result.Locked locked -> locked(locked.until());
            case ChangeAdministratorPassword.Result.NotSignedIn notSignedIn ->
                ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(ProblemDetail.forStatus(HttpStatus.UNAUTHORIZED));
        };
    }

    private static ResponseEntity<ProblemDetail> locked(Instant until) {
        var problem = ProblemDetail.forStatus(HttpStatus.LOCKED);
        problem.setTitle("Account locked");
        problem.setProperty("lockedUntil", until);
        return ResponseEntity.status(HttpStatus.LOCKED).body(problem);
    }

    private static ResponseEntity<ProblemDetail> problem(HttpStatus status, String title, String code) {
        var problem = ProblemDetail.forStatus(status);
        problem.setTitle(title);
        problem.setProperty("problem", code);
        return ResponseEntity.status(status).body(problem);
    }

    /** Lengths are generous on purpose: the use case names what is wrong with each value. */
    record ChangeAdministratorPasswordRequest(@NotNull @Size(max = 1024) String currentPassword,
                                              @NotNull @Size(max = 1024) String newPassword,
                                              @NotNull @Size(max = 64) String code) {

        @Override
        public String toString() {
            return "ChangeAdministratorPasswordRequest[***]";
        }
    }
}
