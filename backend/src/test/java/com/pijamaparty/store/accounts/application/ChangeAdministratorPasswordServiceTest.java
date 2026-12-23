package com.pijamaparty.store.accounts.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.accounts.application.ChangeAdministratorPassword.Result;
import com.pijamaparty.store.accounts.application.InMemorySecondFactorPorts.InMemoryRecoveryCodeGenerator;
import com.pijamaparty.store.accounts.application.InMemorySecondFactorPorts.InMemoryRecoveryCodes;
import com.pijamaparty.store.accounts.application.InMemorySecondFactorPorts.InMemorySecondFactorCipher;
import com.pijamaparty.store.accounts.domain.Email;
import com.pijamaparty.store.accounts.domain.PasswordRules;
import com.pijamaparty.store.accounts.domain.SecondFactorCode;
import com.pijamaparty.store.accounts.domain.TotpSecret;
import com.pijamaparty.store.accounts.domain.User;
import com.pijamaparty.store.activity.api.ActivityAction;
import com.pijamaparty.store.activity.api.ActivityEntry;
import com.pijamaparty.store.activity.api.ActivitySubject;
import com.pijamaparty.store.activity.api.SubjectType;
import com.pijamaparty.store.platform.domain.Actor;
import com.pijamaparty.store.platform.domain.UserId;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** UC-04, T-E1-25: the signed-in administrator changes its password. */
class ChangeAdministratorPasswordServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-23T15:00:10Z");
    private static final long STEP = InMemoryTotpVerifier.stepAt(NOW);
    private static final String CURRENT = "correct horse battery";
    private static final String REPLACEMENT = "a brand new passphrase";
    private static final String THIS_SESSION = "this-session";
    private static final TotpSecret SECRET = new TotpSecret("JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP");

    private final InMemoryUserStore users = new InMemoryUserStore();
    private final InMemoryRecoveryCodes recoveryCodes = new InMemoryRecoveryCodes();
    private final InMemorySecondFactorCipher cipher = new InMemorySecondFactorCipher();
    private final InMemoryPasswordHasher passwords = new InMemoryPasswordHasher();
    private final InMemoryAccountActivity activity = new InMemoryAccountActivity();
    private final InMemoryOpenSessions sessions = new InMemoryOpenSessions();
    private AdministratorPasswordChanges changes = new InMemoryAdministratorPasswordChanges(users);
    private UserId administrator;
    private SecondFactorCode.Recovery recoveryCode;

    @BeforeEach
    void anEnrolledAdministratorWithThreeSessions() {
        User user = User.newAdministrator(UserId.of(UUID.randomUUID()),
            Email.parse("owner@example.com").orElseThrow(), "Owner", passwords.hash(CURRENT),
            NOW.minus(Duration.ofDays(1)));
        user.enrollSecondFactor(cipher.encrypt(SECRET), STEP - 4, NOW.minus(Duration.ofHours(1)));
        users.save(user);
        administrator = user.id();
        List<SecondFactorCode.Recovery> codes = new InMemoryRecoveryCodeGenerator().newCodes();
        recoveryCodes.replace(administrator, codes.stream().map(SecondFactorCode.Recovery::hash).toList());
        recoveryCode = codes.getFirst();
        sessions.open(administrator, "another-phone");
        sessions.open(administrator, THIS_SESSION);
        sessions.open(administrator, "another-computer");
    }

    @Test
    void givenTheCurrentPasswordAndACodeOfTheApp_whenChanging_thenOnlyTheNewPasswordServesAndTheOtherSessionsEnd() {
        assertThat(change(CURRENT, REPLACEMENT, appCode())).isEqualTo(new Result.Changed());

        User stored = stored();
        assertThat(stored.passwordHash()).contains(passwords.hash(REPLACEMENT));
        assertThat(stored.updatedAt()).isEqualTo(NOW);
        assertThat(sessions.of(administrator)).containsExactly(THIS_SESSION);
        assertThat(activity.entries()).containsExactly(new ActivityEntry(administrator,
            ActivityAction.ADMIN_PASSWORD_CHANGED, ActivitySubject.of(SubjectType.ADMINISTRATOR, administrator.value())));
    }

    @Test
    void givenARecoveryCode_whenChanging_thenItServesOnce() {
        String code = recoveryCode.value();

        assertThat(change(CURRENT, REPLACEMENT, code)).isEqualTo(new Result.Changed());
        assertThat(change(REPLACEMENT, "yet another passphrase", code)).isEqualTo(new Result.InvalidCode());

        assertThat(stored().passwordHash()).contains(passwords.hash(REPLACEMENT));
    }

    @Test
    void givenACodeAlreadyUsed_whenChanging_thenItIsRefused() {
        change(CURRENT, REPLACEMENT, appCode());

        assertThat(change(REPLACEMENT, "yet another passphrase", appCode())).isEqualTo(new Result.InvalidCode());
        assertThat(stored().passwordHash()).contains(passwords.hash(REPLACEMENT));
    }

    @Test
    void givenAWrongCurrentPassword_whenChanging_thenNothingChangesAndTheCodeIsNotSpent() {
        assertThat(change("not my password!", REPLACEMENT, appCode())).isEqualTo(new Result.WrongPassword());

        nothingChanged();
        assertThat(change(CURRENT, REPLACEMENT, appCode())).isEqualTo(new Result.Changed());
    }

    @Test
    void givenAWrongCode_whenChanging_thenNothingChangesAndTheSignInIsNotLocked() {
        for (String code : List.of("000000", "ZZZZZ-99999", "not a code", "", "000001", "000002")) {
            assertThat(change(CURRENT, REPLACEMENT, code)).as(code).isEqualTo(new Result.InvalidCode());
        }

        nothingChanged();
        assertThat(stored().failedSignInAttempts()).as("a stolen session cannot lock the owner out").isZero();
    }

    @Test
    void givenANewPasswordThatBreaksTheRules_whenChanging_thenItSaysWhichAndTheCodeIsNotSpent() {
        assertThat(change(CURRENT, "eleven char", appCode()))
            .isEqualTo(new Result.InvalidPassword(PasswordRules.Violation.TOO_SHORT));
        assertThat(change(CURRENT, "ñ".repeat(37), appCode()))
            .isEqualTo(new Result.InvalidPassword(PasswordRules.Violation.TOO_LONG));

        nothingChanged();
        assertThat(change(CURRENT, REPLACEMENT, appCode())).isEqualTo(new Result.Changed());
    }

    @Test
    void givenALockedSignIn_whenChanging_thenItSaysUntilWhen() {
        User user = stored();
        for (int i = 0; i < 5; i++) {
            user.registerFailedSignIn(NOW);
        }
        users.save(user);

        assertThat(change(CURRENT, REPLACEMENT, appCode()))
            .isEqualTo(new Result.Locked(NOW.plus(Duration.ofMinutes(15))));
        nothingChanged();
    }

    @Test
    void givenAnotherSessionChangedThePasswordMeanwhile_whenChanging_thenTheOtherChangeStays() {
        var inMemory = new InMemoryAdministratorPasswordChanges(users);
        changes = new AdministratorPasswordChanges() {
            @Override
            public <R> R changing(UserId id, Function<Optional<User>, R> change) {
                User user = stored();
                user.changePassword(passwords.hash("changed by the other one"), NOW);
                users.save(user);
                return inMemory.changing(id, change);
            }
        };

        assertThat(change(CURRENT, REPLACEMENT, appCode())).isEqualTo(new Result.WrongPassword());

        assertThat(stored().passwordHash()).contains(passwords.hash("changed by the other one"));
        assertThat(activity.entries()).isEmpty();
        assertThat(sessions.of(administrator)).hasSize(3);
    }

    @Test
    void givenAnyoneElse_whenChanging_thenItIsNotSignedIn() {
        for (Actor actor : List.of(Actor.customer(administrator, Optional.empty(), Optional.empty()),
            Actor.admin(UserId.of(UUID.randomUUID())))) {
            assertThat(change(actor, CURRENT, REPLACEMENT, appCode())).isEqualTo(new Result.NotSignedIn());
        }
        nothingChanged();
    }

    @Test
    void givenACommand_whenPrinted_thenItShowsNoSecret() {
        assertThat(new ChangeAdministratorPassword.Command(Actor.admin(administrator), CURRENT, REPLACEMENT, "123456",
            THIS_SESSION).toString()).doesNotContain(CURRENT, REPLACEMENT, "123456", THIS_SESSION);
    }

    private void nothingChanged() {
        assertThat(stored().passwordHash()).contains(passwords.hash(CURRENT));
        assertThat(sessions.of(administrator)).hasSize(3);
        assertThat(activity.entries()).isEmpty();
    }

    private User stored() {
        return users.findById(administrator).orElseThrow();
    }

    private static String appCode() {
        return InMemoryTotpVerifier.codeAt(SECRET, STEP);
    }

    private Result change(String current, String replacement, String code) {
        return change(Actor.admin(administrator), current, replacement, code);
    }

    private Result change(Actor actor, String current, String replacement, String code) {
        return new ChangeAdministratorPasswordService(new InMemoryUserSignInStore(users), recoveryCodes, cipher,
            new InMemoryTotpVerifier(), passwords, changes, activity, sessions, Clock.fixed(NOW, ZoneOffset.UTC))
            .execute(new ChangeAdministratorPassword.Command(actor, current, replacement, code, THIS_SESSION));
    }
}
