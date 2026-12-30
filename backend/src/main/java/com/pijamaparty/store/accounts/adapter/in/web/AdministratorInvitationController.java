package com.pijamaparty.store.accounts.adapter.in.web;

import com.pijamaparty.store.accounts.application.AcceptAdministratorInvitation;
import com.pijamaparty.store.accounts.domain.PasswordRules;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * UC-51 (T-E8-56): the link of an invitation, the only public route about administrators besides signing in. It only
 * activates an account invited from the back office. The token comes in the body, never in the address, so no access log
 * has it.
 */
@RestController
@RequestMapping("/api/admin/auth/invitation")
@Tag(name = "Back office authentication")
class AdministratorInvitationController {

    private final AcceptAdministratorInvitation accept;

    AdministratorInvitationController(AcceptAdministratorInvitation accept) {
        this.accept = accept;
    }

    @PostMapping
    @Operation(summary = "Choose a password with the token of an invitation",
        description = "Uses the token, once, and activates the invited account. Does not sign in: the first sign-in "
            + "enrolls the authenticator app. Requires the CSRF token.")
    @ApiResponse(responseCode = "204", description = "The account is active")
    @ApiResponse(responseCode = "410", description = "INVALID_LINK: unknown, used or expired; does not say which",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "422", description = "PASSWORD_TOO_SHORT (under 12 characters) or PASSWORD_TOO_LONG (over 72 bytes); the link stays unused",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "429", description = "Over 10 attempts per 15 minutes from this IP (RNF-22); Retry-After says when to retry",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    ResponseEntity<?> accept(@Valid @RequestBody AcceptInvitationRequest body) {
        return switch (accept.execute(new AcceptAdministratorInvitation.Command(body.token(), body.password()))) {
            case AcceptAdministratorInvitation.Result.Accepted accepted -> ResponseEntity.noContent().build();
            case AcceptAdministratorInvitation.Result.InvalidLink invalid ->
                problem(HttpStatus.GONE, "Invalid or expired link", "INVALID_LINK");
            case AcceptAdministratorInvitation.Result.InvalidPassword invalid -> problem(
                HttpStatus.UNPROCESSABLE_ENTITY, "Invalid password",
                invalid.violation() == PasswordRules.Violation.TOO_SHORT ? "PASSWORD_TOO_SHORT" : "PASSWORD_TOO_LONG");
        };
    }

    private static ResponseEntity<ProblemDetail> problem(HttpStatus status, String title, String code) {
        var problem = ProblemDetail.forStatus(status);
        problem.setTitle(title);
        problem.setProperty("problem", code);
        return ResponseEntity.status(status).body(problem);
    }

    record AcceptInvitationRequest(@NotNull @Size(max = 1024) String token,
                                   @NotNull @Size(max = 1024) String password) {

        @Override
        public String toString() {
            return "AcceptInvitationRequest[***]";
        }
    }
}
