package com.pijamaparty.store.accounts.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.accounts.api.AdministratorInvited;
import com.pijamaparty.store.accounts.application.InMemorySecondFactorPorts.InMemoryRecoveryCodeGenerator;
import com.pijamaparty.store.accounts.application.InMemorySecondFactorPorts.InMemoryRecoveryCodes;
import com.pijamaparty.store.accounts.application.InMemorySecondFactorPorts.InMemorySecondFactorCipher;
import com.pijamaparty.store.accounts.domain.AdministratorState;
import com.pijamaparty.store.accounts.domain.Email;
import com.pijamaparty.store.accounts.domain.PasswordRules;
import com.pijamaparty.store.accounts.domain.SecondFactorCode;
import com.pijamaparty.store.accounts.domain.TotpSecret;
import com.pijamaparty.store.accounts.domain.User;
import com.pijamaparty.store.activity.api.ActivityAction;
import com.pijamaparty.store.activity.api.ActivityEntry;
import com.pijamaparty.store.activity.api.ActivitySubject;
import com.pijamaparty.store.activity.api.SubjectType;
import com.pijamaparty.store.platform.application.InMemoryTokenGenerator;
import com.pijamaparty.store.platform.domain.Actor;
import com.pijamaparty.store.platform.domain.UserId;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** UC-51: inviting, resending, cancelling, disabling and accepting, and what each refuses. */
class AdministratorTeamServicesTest {

    private static final Instant NOW = Instant.parse("2026-12-30T15:00:10Z");
    private static final String PASSWORD = "correct horse battery";
    private static final String CHOSEN = "a password of my own";

    private final InMemoryUserStore users = new InMemoryUserStore();
    private final InMemoryUserTokens userTokens = new InMemoryUserTokens();
    private final InMemoryAdministratorTeams teams = new InMemoryAdministratorTeams(users, userTokens);
    private final InMemoryRecoveryCodes recoveryCodes = new InMemoryRecoveryCodes();
    private final InMemorySecondFactorCipher cipher = new InMemorySecondFactorCipher();
    private final InMemoryPasswordHasher passwords = new InMemoryPasswordHasher();
    private final InMemoryAccountActivity activity = new InMemoryAccountActivity();
    private final InMemoryAccountEvents events = new InMemoryAccountEvents();
    private final InMemoryUserSessions sessions = new InMemoryUserSessions();
    private final InMemoryTokenGenerator tokens = new InMemoryTokenGenerator();
    private final InMemoryUserSignInStore signIns = new InMemoryUserSignInStore(users);
    private final Deque<String> codes = new ArrayDeque<>();
    private Instant now = NOW;
    private final Clock clock = new Clock() {
        @Override
        public ZoneOffset getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    };
    private final AdministratorConfirmation confirmation = new AdministratorConfirmation(signIns, passwords,
        recoveryCodes, cipher, new InMemoryTotpVerifier(), teams, clock);
    private final UnusablePasswords unusable = new UnusablePasswords(tokens, passwords);
    private final InviteAdministratorService invite = new InviteAdministratorService(confirmation, teams, unusable,
        events, activity, UUID::randomUUID, clock);
    private final InviteAdministratorAgainService inviteAgain = new InviteAdministratorAgainService(confirmation, teams,
        events, activity, clock);
    private final CancelAdministratorInvitationService cancel = new CancelAdministratorInvitationService(confirmation,
        teams, activity, clock);
    private final DisableAdministratorService disable = new DisableAdministratorService(confirmation, teams, unusable,
        sessions, activity, clock);
    private final IssueAdministratorInvitationLinkService links = new IssueAdministratorInvitationLinkService(users,
        userTokens, userTokens, tokens, UUID::randomUUID, clock);
    private final AcceptAdministratorInvitationService accept = new AcceptAdministratorInvitationService(userTokens,
        users, users, passwords, activity, clock);
    private UserId owner;

    @BeforeEach
    void theOwnerWithItsRecoveryCodes() {
        owner = administrator("owner@example.com", 1);
        List<SecondFactorCode.Recovery> all = new InMemoryRecoveryCodeGenerator().newCodes();
        recoveryCodes.replace(owner, all.stream().map(SecondFactorCode.Recovery::hash).toList());
        all.forEach(code -> codes.add(code.value()));
    }

    @Test
    void givenThePasswordAndACode_whenInviting_thenTheAccountIsInvitedAndItsEmailAskedFor() {
        UserId second = invited(" Ana  ", " Ana@Example.com ");

        User stored = users.findById(second).orElseThrow();
        assertThat(stored.administratorState()).contains(AdministratorState.INVITED);
        assertThat(stored.email().value()).isEqualTo("ana@example.com");
        assertThat(stored.name()).isEqualTo("Ana");
        assertThat(events.published()).containsExactly(new AdministratorInvited(second.value()));
        assertThat(activity.entries()).containsExactly(entry(ActivityAction.ADMINISTRATOR_INVITED, second));
    }

    @Test
    void givenWhatIsNotAllowed_whenInviting_thenItSaysWhyAndCreatesNothing() {
        users.save(User.newCustomer(UserId.of(UUID.randomUUID()), new Email("ana@example.com"), "Ana",
            passwords.hash(CHOSEN), NOW));

        assertThat(invite("Ana", "ana@example.com")).isEqualTo(new InviteAdministrator.Result.EmailOfACustomer());
        assertThat(invite("Ana", "owner@example.com"))
            .isEqualTo(new InviteAdministrator.Result.EmailOfAnAdministrator());
        assertThat(invite(" ", "x@example.com")).isEqualTo(new InviteAdministrator.Result.InvalidName());
        assertThat(invite("Ana", "nope")).isEqualTo(new InviteAdministrator.Result.InvalidEmail());
        administrator("second@example.com", 2);
        administrator("third@example.com", 3);
        assertThat(invite("Ana", "x@example.com")).isEqualTo(new InviteAdministrator.Result.LimitReached());

        assertThat(teams.team().members()).hasSize(3);
        assertThat(events.published()).isEmpty();
        assertThat(activity.entries()).isEmpty();
        assertThat(codes).as("none of them spent the code").hasSize(RecoveryCodeGenerator.COUNT);
        assertThat(recoveryCodes.consume(owner, new SecondFactorCode.Recovery(codes.peek()).hash(), now))
            .isTrue();
    }

    @Test
    void givenAWrongPasswordOrCode_whenChangingTheTeam_thenNothingChangesAndTheSignInIsNotLocked() {
        UserId second = administrator("second@example.com", 2);
        Actor actor = Actor.admin(owner);
        for (int i = 0; i < 6; i++) {
            assertThat(disable.execute(new DisableAdministrator.Command(actor, second, "not my password", code())))
                .isEqualTo(new DisableAdministrator.Result.Unconfirmed(new UnconfirmedAdministrator.WrongPassword()));
            assertThat(disable.execute(new DisableAdministrator.Command(actor, second, PASSWORD, "000000")))
                .isEqualTo(new DisableAdministrator.Result.Unconfirmed(new UnconfirmedAdministrator.InvalidCode()));
        }
        String used = codes.poll();
        assertThat(inviteAgain.execute(new InviteAdministratorAgain.Command(actor, second, PASSWORD, used)))
            .isEqualTo(new InviteAdministratorAgain.Result.AlreadyActive());

        assertThat(teams.team().hasActive(second)).isTrue();
        assertThat(users.findById(owner).orElseThrow().failedSignInAttempts()).isZero();
        assertThat(activity.entries()).isEmpty();
    }

    @Test
    void givenACustomerOrADisabledAdministrator_whenChangingTheTeam_thenItIsNotSignedIn() {
        UserId second = administrator("second@example.com", 2);
        disable(second);
        var notSignedIn = new DisableAdministrator.Result.Unconfirmed(new UnconfirmedAdministrator.NotSignedIn());

        assertThat(disable.execute(new DisableAdministrator.Command(
            Actor.customer(owner, Optional.empty(), Optional.empty()), second, PASSWORD, code()))).isEqualTo(notSignedIn);
        assertThat(disable.execute(new DisableAdministrator.Command(Actor.admin(second), owner, PASSWORD, code())))
            .isEqualTo(notSignedIn);
        assertThat(teams.team().hasActive(owner)).isTrue();
    }

    @Test
    void givenAnotherAdministrator_whenDisabled_thenItsSessionsEndAndItsPasswordNoLongerServes() {
        UserId second = administrator("second@example.com", 2);

        assertThat(disable(second)).isEqualTo(new DisableAdministrator.Result.Disabled());

        User stored = users.findById(second).orElseThrow();
        assertThat(stored.administratorState()).contains(AdministratorState.DISABLED);
        assertThat(stored.secondFactor()).isEmpty();
        assertThat(passwords.matches(PASSWORD, stored.passwordHash().orElseThrow())).isFalse();
        assertThat(sessions.ended()).containsExactly(second);
        assertThat(activity.entries()).containsExactly(entry(ActivityAction.ADMINISTRATOR_DISABLED, second));
        assertThat(disable(second)).isEqualTo(new DisableAdministrator.Result.NotActive());
        assertThat(disable(UserId.of(UUID.randomUUID()))).isEqualTo(new DisableAdministrator.Result.NotFound());
    }

    @Test
    void givenItself_whenDisabling_thenItIsRefused() {
        administrator("second@example.com", 2);

        assertThat(disable(owner)).isEqualTo(new DisableAdministrator.Result.OwnAccount());

        assertThat(teams.team().hasActive(owner)).isTrue();
        assertThat(sessions.ended()).isEmpty();
    }

    @Test
    void givenTheLink_whenChoosingAPassword_thenTheAccountIsActiveAndTheLinkWorksOnce() {
        UserId second = invited("Ana", "ana@example.com");
        String token = link(second);

        assertThat(accept(token, "eleven char"))
            .isEqualTo(new AcceptAdministratorInvitation.Result.InvalidPassword(PasswordRules.Violation.TOO_SHORT));
        assertThat(accept(token, CHOSEN)).isEqualTo(new AcceptAdministratorInvitation.Result.Accepted());

        User stored = users.findById(second).orElseThrow();
        assertThat(stored.isActiveAdministrator()).isTrue();
        assertThat(passwords.matches(CHOSEN, stored.passwordHash().orElseThrow())).isTrue();
        assertThat(activity.entries()).contains(new ActivityEntry(second,
            ActivityAction.ADMINISTRATOR_INVITATION_ACCEPTED,
            ActivitySubject.of(SubjectType.ADMINISTRATOR, second.value())));
        assertThat(accept(token, CHOSEN)).isEqualTo(new AcceptAdministratorInvitation.Result.InvalidLink());
        assertThat(links.issue(second.value())).as("no more links once accepted").isEmpty();
    }

    @Test
    void givenAnExpiredReplacedOrInventedLink_whenAccepting_thenTheAnswerIsTheSame() {
        UserId second = invited("Ana", "ana@example.com");
        String replaced = link(second);
        String last = link(second);
        var invalid = new AcceptAdministratorInvitation.Result.InvalidLink();

        assertThat(accept(replaced, CHOSEN)).isEqualTo(invalid);
        assertThat(accept("x".repeat(43), CHOSEN)).isEqualTo(invalid);
        assertThat(accept("not a token", CHOSEN)).isEqualTo(invalid);
        now = NOW.plus(Duration.ofHours(24));
        assertThat(accept(last, CHOSEN)).isEqualTo(invalid);

        assertThat(users.findById(second).orElseThrow().isActiveAdministrator()).isFalse();
    }

    @Test
    void givenAnInvitation_whenSentAgain_thenTheEarlierLinkStopsWorkingBeforeTheNewEmailLeaves() {
        UserId second = invited("Ana", "ana@example.com");
        String earlier = link(second);

        assertThat(again(second)).isEqualTo(new InviteAdministratorAgain.Result.Invited());

        assertThat(accept(earlier, CHOSEN)).isEqualTo(new AcceptAdministratorInvitation.Result.InvalidLink());
        assertThat(accept(link(second), CHOSEN)).isEqualTo(new AcceptAdministratorInvitation.Result.Accepted());
    }

    @Test
    void givenAnInvitation_whenCancelled_thenItsLinkNoLongerWorksAndThePlaceIsFree() {
        UserId second = invited("Ana", "ana@example.com");
        String token = link(second);

        assertThat(cancel.execute(new CancelAdministratorInvitation.Command(Actor.admin(owner), second, PASSWORD,
            code()))).isEqualTo(new CancelAdministratorInvitation.Result.Cancelled());

        assertThat(accept(token, CHOSEN)).isEqualTo(new AcceptAdministratorInvitation.Result.InvalidLink());
        assertThat(links.issue(second.value())).isEmpty();
        assertThat(teams.team().freePlace()).contains(2);
        assertThat(cancel.execute(new CancelAdministratorInvitation.Command(Actor.admin(owner), owner, PASSWORD,
            code()))).isEqualTo(new CancelAdministratorInvitation.Result.NotInvited());
    }

    @Test
    void givenADisabledOne_whenInvitedAgain_thenItTakesAFreePlaceOrIsRefused() {
        UserId second = administrator("second@example.com", 2);
        disable(second);
        administrator("third@example.com", 2);
        UserId fourth = administrator("fourth@example.com", 3);

        assertThat(again(second)).isEqualTo(new InviteAdministratorAgain.Result.LimitReached());
        disable(fourth);
        assertThat(again(second)).isEqualTo(new InviteAdministratorAgain.Result.Invited());
        assertThat(again(second)).as("resent, in the same place")
            .isEqualTo(new InviteAdministratorAgain.Result.Invited());

        assertThat(activity.entries()).extracting(ActivityEntry::action).containsExactly(
            ActivityAction.ADMINISTRATOR_DISABLED, ActivityAction.ADMINISTRATOR_DISABLED,
            ActivityAction.ADMINISTRATOR_INVITED, ActivityAction.ADMINISTRATOR_INVITATION_RESENT);
        assertThat(events.published()).hasSize(2);
    }

    private UserId administrator(String email, int place) {
        User user = User.newAdministrator(UserId.of(UUID.randomUUID()), new Email(email), "Name",
            passwords.hash(PASSWORD), NOW.minus(Duration.ofDays(1)));
        user.enrollSecondFactor(cipher.encrypt(new TotpSecret("JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP")), 1, NOW);
        teams.arrange(user, place);
        return user.id();
    }

    private InviteAdministrator.Result invite(String name, String email) {
        return invite.execute(new InviteAdministrator.Command(Actor.admin(owner), name, email, PASSWORD, codes.peek()));
    }

    private UserId invited(String name, String email) {
        var result = invite(name, email);
        codes.poll();
        assertThat(result).isInstanceOf(InviteAdministrator.Result.Invited.class);
        return ((InviteAdministrator.Result.Invited) result).id();
    }

    private DisableAdministrator.Result disable(UserId administrator) {
        return disable.execute(new DisableAdministrator.Command(Actor.admin(owner), administrator, PASSWORD, code()));
    }

    private InviteAdministratorAgain.Result again(UserId administrator) {
        return inviteAgain.execute(new InviteAdministratorAgain.Command(Actor.admin(owner), administrator, PASSWORD,
            code()));
    }

    private AcceptAdministratorInvitation.Result accept(String token, String password) {
        return accept.execute(new AcceptAdministratorInvitation.Command(token, password));
    }

    /** What the email job does. */
    private String link(UserId invited) {
        return links.issue(invited.value()).orElseThrow().token().value();
    }

    /** The next recovery code; when a refusal came before spending it, it is simply lost. */
    private String code() {
        return codes.isEmpty() ? "" : codes.poll();
    }

    private ActivityEntry entry(ActivityAction action, UserId administrator) {
        return new ActivityEntry(owner, action, ActivitySubject.of(SubjectType.ADMINISTRATOR, administrator.value()));
    }
}
