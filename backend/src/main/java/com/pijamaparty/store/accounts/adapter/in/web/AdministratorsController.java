package com.pijamaparty.store.accounts.adapter.in.web;

import com.pijamaparty.store.accounts.application.CancelAdministratorInvitation;
import com.pijamaparty.store.accounts.application.DisableAdministrator;
import com.pijamaparty.store.accounts.application.InviteAdministrator;
import com.pijamaparty.store.accounts.application.InviteAdministratorAgain;
import com.pijamaparty.store.accounts.application.ListAdministrators;
import com.pijamaparty.store.accounts.application.UnconfirmedAdministrator;
import com.pijamaparty.store.accounts.domain.AdministratorState;
import com.pijamaparty.store.accounts.domain.AdministratorTeam;
import com.pijamaparty.store.platform.domain.Actor;
import com.pijamaparty.store.platform.domain.UserId;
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
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** UC-51 (T-E8-56): the "Administradores" screen. Only translates; no answer has a password, a code or a token. */
@RestController
@RequestMapping("/api/admin/administrators")
@Tag(name = "Back office administrators")
@ApiResponse(responseCode = "401", description = "Not signed in as an active administrator",
    content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
@ApiResponse(responseCode = "403", description = "Not an administrator; in the writes, WRONG_PASSWORD (one's own) or "
    + "INVALID_CODE (wrong, reused or used)",
    content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
class AdministratorsController {

    private final ListAdministrators list;
    private final InviteAdministrator invite;
    private final InviteAdministratorAgain inviteAgain;
    private final CancelAdministratorInvitation cancelInvitation;
    private final DisableAdministrator disable;

    AdministratorsController(ListAdministrators list, InviteAdministrator invite, InviteAdministratorAgain inviteAgain,
                             CancelAdministratorInvitation cancelInvitation, DisableAdministrator disable) {
        this.list = list;
        this.invite = invite;
        this.inviteAgain = inviteAgain;
        this.cancelInvitation = cancelInvitation;
        this.disable = disable;
    }

    @GetMapping
    @Operation(summary = "The administrators, the oldest first",
        description = "Every state. `limit` is how many there may be between invited and active ones.")
    @ApiResponse(responseCode = "200", description = "The administrators", content = @Content(
        mediaType = "application/json", schema = @Schema(implementation = AdministratorsResponse.class)))
    ResponseEntity<?> list() {
        return switch (list.execute(actor())) {
            case ListAdministrators.Result.Listed listed ->
                ResponseEntity.ok(AdministratorsResponse.of(listed.team(), actor().userId()));
            case ListAdministrators.Result.Forbidden forbidden ->
                ResponseEntity.status(HttpStatus.FORBIDDEN).body(ProblemDetail.forStatus(HttpStatus.FORBIDDEN));
        };
    }

    @PostMapping
    @Operation(summary = "Invite an administrator",
        description = "Creates the account as invited and sends an email with a link to choose a password, which works "
            + "once and for 24 hours. With one's own password and a code, which is spent. Requires the CSRF token.")
    @ApiResponse(responseCode = "201", description = "Invited", content = @Content(mediaType = "application/json",
        schema = @Schema(implementation = InvitedAdministratorResponse.class)))
    @ApiResponse(responseCode = "409", description = "EMAIL_OF_A_CUSTOMER, EMAIL_OF_AN_ADMINISTRATOR or LIMIT_REACHED; nothing was created",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "422", description = "INVALID_NAME or INVALID_EMAIL",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "423", description = "One's own sign-in is locked; lockedUntil says until when",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "429", description = "Over 10 changes of the administrators per 15 minutes (RNF-22); Retry-After says when to retry",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    ResponseEntity<?> invite(@Valid @RequestBody InviteAdministratorRequest body) {
        var command = new InviteAdministrator.Command(actor(), body.name(), body.email(), body.currentPassword(),
            body.code());
        return switch (invite.execute(command)) {
            case InviteAdministrator.Result.Invited invited -> ResponseEntity.status(HttpStatus.CREATED)
                .body(new InvitedAdministratorResponse(invited.id().value()));
            case InviteAdministrator.Result.InvalidName invalid ->
                problem(HttpStatus.UNPROCESSABLE_ENTITY, "Invalid name", "INVALID_NAME");
            case InviteAdministrator.Result.InvalidEmail invalid ->
                problem(HttpStatus.UNPROCESSABLE_ENTITY, "Invalid email", "INVALID_EMAIL");
            case InviteAdministrator.Result.EmailOfACustomer taken ->
                problem(HttpStatus.CONFLICT, "The email is a customer's", "EMAIL_OF_A_CUSTOMER");
            case InviteAdministrator.Result.EmailOfAnAdministrator taken ->
                problem(HttpStatus.CONFLICT, "The email is an administrator's", "EMAIL_OF_AN_ADMINISTRATOR");
            case InviteAdministrator.Result.LimitReached full -> limitReached();
            case InviteAdministrator.Result.Unconfirmed unconfirmed -> unconfirmed(unconfirmed.reason());
        };
    }

    @PostMapping("/{id}/invitation")
    @Operation(summary = "Send the invitation again, or invite a disabled administrator back",
        description = "The earlier link stops working. With one's own password and a code, which is spent. Requires the "
            + "CSRF token.")
    @ApiResponse(responseCode = "204", description = "Invited")
    @ApiResponse(responseCode = "404", description = "No such administrator",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "409", description = "ALREADY_ACTIVE or LIMIT_REACHED",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "423", description = "One's own sign-in is locked; lockedUntil says until when",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    ResponseEntity<?> inviteAgain(@PathVariable UUID id, @Valid @RequestBody ConfirmationRequest body) {
        var command = new InviteAdministratorAgain.Command(actor(), UserId.of(id), body.currentPassword(), body.code());
        return switch (inviteAgain.execute(command)) {
            case InviteAdministratorAgain.Result.Invited invited -> ResponseEntity.noContent().build();
            case InviteAdministratorAgain.Result.NotFound missing -> notFound();
            case InviteAdministratorAgain.Result.AlreadyActive active ->
                problem(HttpStatus.CONFLICT, "The administrator is already active", "ALREADY_ACTIVE");
            case InviteAdministratorAgain.Result.LimitReached full -> limitReached();
            case InviteAdministratorAgain.Result.Unconfirmed unconfirmed -> unconfirmed(unconfirmed.reason());
        };
    }

    @PostMapping("/{id}/invitation/cancellation")
    @Operation(summary = "Cancel an invitation",
        description = "The link stops working and the place is free. The account of who never entered is deleted. With "
            + "one's own password and a code, which is spent. Requires the CSRF token.")
    @ApiResponse(responseCode = "204", description = "Cancelled")
    @ApiResponse(responseCode = "404", description = "No such administrator",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "409", description = "NOT_INVITED",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "423", description = "One's own sign-in is locked; lockedUntil says until when",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    ResponseEntity<?> cancelInvitation(@PathVariable UUID id, @Valid @RequestBody ConfirmationRequest body) {
        var command = new CancelAdministratorInvitation.Command(actor(), UserId.of(id), body.currentPassword(),
            body.code());
        return switch (cancelInvitation.execute(command)) {
            case CancelAdministratorInvitation.Result.Cancelled cancelled -> ResponseEntity.noContent().build();
            case CancelAdministratorInvitation.Result.NotFound missing -> notFound();
            case CancelAdministratorInvitation.Result.NotInvited other ->
                problem(HttpStatus.CONFLICT, "The administrator has no invitation", "NOT_INVITED");
            case CancelAdministratorInvitation.Result.Unconfirmed unconfirmed -> unconfirmed(unconfirmed.reason());
        };
    }

    @PostMapping("/{id}/deactivation")
    @Operation(summary = "Disable another administrator",
        description = "Ends its sessions and deletes its second factor, its recovery codes and its password; its name "
            + "stays in the history. With one's own password and a code, which is spent. Requires the CSRF token.")
    @ApiResponse(responseCode = "204", description = "Disabled")
    @ApiResponse(responseCode = "404", description = "No such administrator",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "409", description = "NOT_ACTIVE, or OWN_ACCOUNT: nobody disables itself",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "423", description = "One's own sign-in is locked; lockedUntil says until when",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    ResponseEntity<?> disable(@PathVariable UUID id, @Valid @RequestBody ConfirmationRequest body) {
        var command = new DisableAdministrator.Command(actor(), UserId.of(id), body.currentPassword(), body.code());
        return switch (disable.execute(command)) {
            case DisableAdministrator.Result.Disabled disabled -> ResponseEntity.noContent().build();
            case DisableAdministrator.Result.NotFound missing -> notFound();
            case DisableAdministrator.Result.NotActive other ->
                problem(HttpStatus.CONFLICT, "The administrator is not active", "NOT_ACTIVE");
            case DisableAdministrator.Result.OwnAccount own ->
                problem(HttpStatus.CONFLICT, "Nobody disables itself", "OWN_ACCOUNT");
            case DisableAdministrator.Result.Unconfirmed unconfirmed -> unconfirmed(unconfirmed.reason());
        };
    }

    private static Actor actor() {
        return CurrentActor.get().orElseThrow();
    }

    private static ResponseEntity<ProblemDetail> unconfirmed(UnconfirmedAdministrator reason) {
        return switch (reason) {
            case UnconfirmedAdministrator.WrongPassword wrong ->
                problem(HttpStatus.FORBIDDEN, "Wrong password", "WRONG_PASSWORD");
            case UnconfirmedAdministrator.InvalidCode invalid ->
                problem(HttpStatus.FORBIDDEN, "Invalid code", "INVALID_CODE");
            case UnconfirmedAdministrator.Locked locked -> {
                var problem = ProblemDetail.forStatus(HttpStatus.LOCKED);
                problem.setTitle("Account locked");
                problem.setProperty("lockedUntil", locked.until());
                yield ResponseEntity.status(HttpStatus.LOCKED).body(problem);
            }
            case UnconfirmedAdministrator.NotSignedIn notSignedIn ->
                ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(ProblemDetail.forStatus(HttpStatus.UNAUTHORIZED));
        };
    }

    private static ResponseEntity<ProblemDetail> limitReached() {
        return problem(HttpStatus.CONFLICT, "There are already " + AdministratorTeam.MAX_MEMBERS + " administrators",
            "LIMIT_REACHED");
    }

    private static ResponseEntity<ProblemDetail> notFound() {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(ProblemDetail.forStatus(HttpStatus.NOT_FOUND));
    }

    private static ResponseEntity<ProblemDetail> problem(HttpStatus status, String title, String code) {
        var problem = ProblemDetail.forStatus(status);
        problem.setTitle(title);
        problem.setProperty("problem", code);
        return ResponseEntity.status(status).body(problem);
    }

    record AdministratorsResponse(List<ListedAdministratorResponse> administrators, int limit) {

        static AdministratorsResponse of(AdministratorTeam team, Optional<UserId> reader) {
            return new AdministratorsResponse(team.members().stream()
                .map(member -> new ListedAdministratorResponse(member.id().value(), member.name(),
                    member.email().value(), member.state(), reader.equals(Optional.of(member.id()))))
                .toList(), AdministratorTeam.MAX_MEMBERS);
        }
    }

    /** @param you whether it is the administrator that asks */
    record ListedAdministratorResponse(UUID id, String name, String email, AdministratorState state, boolean you) {}

    record InvitedAdministratorResponse(UUID id) {}

    /** Lengths are generous on purpose: the use case names what is wrong with each value. */
    record InviteAdministratorRequest(@NotNull @Size(max = 1024) String name, @NotNull @Size(max = 1024) String email,
                                      @NotNull @Size(max = 1024) String currentPassword,
                                      @NotNull @Size(max = 64) String code) {

        @Override
        public String toString() {
            return "InviteAdministratorRequest[***]";
        }
    }

    record ConfirmationRequest(@NotNull @Size(max = 1024) String currentPassword,
                               @NotNull @Size(max = 64) String code) {

        @Override
        public String toString() {
            return "ConfirmationRequest[***]";
        }
    }
}
