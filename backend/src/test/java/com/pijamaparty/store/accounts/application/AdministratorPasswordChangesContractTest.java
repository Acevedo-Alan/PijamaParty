package com.pijamaparty.store.accounts.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pijamaparty.store.accounts.domain.PasswordHash;
import com.pijamaparty.store.accounts.domain.User;
import com.pijamaparty.store.platform.domain.UserId;
import com.pijamaparty.store.platform.testing.ContractTest;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import org.junit.jupiter.api.Test;

/** Contract of {@link AdministratorPasswordChanges} (UC-04, T-E1-25): it saves the password, and only that. */
public abstract class AdministratorPasswordChangesContractTest<T extends AdministratorPasswordChanges>
    extends ContractTest<T> {

    private static final PasswordHash REPLACEMENT = new PasswordHash("{bcrypt}$2a$12$" + "b".repeat(53));
    private static final Instant LATER = UserStoreContractTest.NOW.plusSeconds(60);

    protected abstract void arrange(User user);

    protected abstract Optional<User> stored(UserId id);

    /** Calls the port as that administrator, as the signed-in session does. */
    protected <R> R changingAs(UserId administrator, Function<Optional<User>, R> change) {
        return subject.changing(administrator, change);
    }

    @Test
    void givenTheAdministrator_whenItsPasswordChanges_thenItIsStoredAndTheResultComesBack() {
        User administrator = UserStoreContractTest.administrator();
        arrange(administrator);

        String result = changingAs(administrator.id(), user -> {
            user.orElseThrow().changePassword(REPLACEMENT, LATER);
            return "changed";
        });

        assertThat(result).isEqualTo("changed");
        User stored = stored(administrator.id()).orElseThrow();
        assertThat(stored.passwordHash()).contains(REPLACEMENT);
        assertThat(stored.updatedAt()).isEqualTo(LATER);
        assertThat(stored.email()).isEqualTo(administrator.email());
    }

    @Test
    void givenABlockThatAlsoTouchesTheSignInState_whenChanging_thenOnlyThePasswordIsSaved() {
        User administrator = UserStoreContractTest.administrator();
        arrange(administrator);

        changingAs(administrator.id(), user -> {
            user.orElseThrow().registerFailedSignIn(LATER);
            user.orElseThrow().changePassword(REPLACEMENT, LATER);
            return null;
        });

        User stored = stored(administrator.id()).orElseThrow();
        assertThat(stored.passwordHash()).contains(REPLACEMENT);
        assertThat(stored.failedSignInAttempts()).isZero();
    }

    @Test
    void givenABlockThatFails_whenChanging_thenNothingIsSavedAndTheFailureReachesTheCaller() {
        User administrator = UserStoreContractTest.administrator();
        arrange(administrator);

        assertThatThrownBy(() -> changingAs(administrator.id(), user -> {
            user.orElseThrow().changePassword(REPLACEMENT, LATER);
            throw new IllegalStateException("the activity log failed");
        })).hasMessageContaining("the activity log failed");

        assertThat(stored(administrator.id()).orElseThrow().passwordHash()).isEqualTo(administrator.passwordHash());
    }

    @Test
    void givenAnUnknownUser_whenChanging_thenTheBlockGetsNobody() {
        boolean nobody = changingAs(UserId.of(UUID.randomUUID()), Optional::isEmpty);

        assertThat(nobody).isTrue();
    }
}
