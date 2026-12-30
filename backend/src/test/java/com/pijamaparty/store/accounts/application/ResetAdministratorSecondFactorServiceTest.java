package com.pijamaparty.store.accounts.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.accounts.application.InMemorySecondFactorPorts.InMemoryRecoveryCodes;
import com.pijamaparty.store.accounts.application.ResetAdministratorSecondFactor.Result;
import com.pijamaparty.store.accounts.domain.Email;
import com.pijamaparty.store.accounts.domain.EncryptedSecret;
import com.pijamaparty.store.accounts.domain.User;
import com.pijamaparty.store.platform.domain.UserId;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** UC-04 (T-E8-56): ADMIN_RESET_SECOND_FACTOR with one and with two administrators. */
class ResetAdministratorSecondFactorServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-30T15:00:00Z");

    private final InMemoryUserStore users = new InMemoryUserStore();
    private final ResetAdministratorSecondFactorService reset = new ResetAdministratorSecondFactorService(users, users,
        new InMemoryRecoveryCodes(), Clock.fixed(NOW, ZoneOffset.UTC));

    @Test
    void givenOneAdministrator_whenResetWithoutAnEmail_thenItIsReset() {
        UserId only = administrator("owner@example.com");

        assertThat(reset.execute("")).isEqualTo(new Result.Reset());

        assertThat(hasSecondFactor(only)).isFalse();
        assertThat(reset.execute(null)).isEqualTo(new Result.NothingToReset());
    }

    @Test
    void givenTwoAdministrators_whenResetWithoutAnEmail_thenNothingIsDeleted() {
        UserId first = administrator("owner@example.com");
        UserId second = administrator("second@example.com");

        assertThat(reset.execute(" ")).isEqualTo(new Result.EmailNeeded());

        assertThat(hasSecondFactor(first)).isTrue();
        assertThat(hasSecondFactor(second)).isTrue();
    }

    @Test
    void givenTwoAdministrators_whenResetWithAnEmail_thenOnlyThatOneIsReset() {
        UserId first = administrator("owner@example.com");
        UserId second = administrator("second@example.com");

        assertThat(reset.execute(" Second@Example.com ")).isEqualTo(new Result.Reset());

        assertThat(hasSecondFactor(first)).isTrue();
        assertThat(hasSecondFactor(second)).isFalse();
    }

    @Test
    void givenAnEmailOfNobody_whenReset_thenNothingIsDeleted() {
        UserId only = administrator("owner@example.com");

        assertThat(reset.execute("other@example.com")).isEqualTo(new Result.UnknownAdministrator());
        assertThat(reset.execute("not an email")).isEqualTo(new Result.UnknownAdministrator());

        assertThat(hasSecondFactor(only)).isTrue();
    }

    private UserId administrator(String email) {
        User user = User.newAdministrator(UserId.of(UUID.randomUUID()), new Email(email), "Name",
            new InMemoryPasswordHasher().hash("a long enough password"), NOW);
        user.enrollSecondFactor(new EncryptedSecret(new byte[] {1}), 1, NOW);
        users.save(user);
        return user.id();
    }

    private boolean hasSecondFactor(UserId id) {
        return users.findById(id).orElseThrow().secondFactor().isPresent();
    }
}
