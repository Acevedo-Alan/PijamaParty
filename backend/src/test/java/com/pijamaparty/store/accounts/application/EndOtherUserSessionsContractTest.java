package com.pijamaparty.store.accounts.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.platform.domain.UserId;
import com.pijamaparty.store.platform.testing.ContractTest;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Contract of {@link EndOtherUserSessions} (UC-04, T-E1-25). */
public abstract class EndOtherUserSessionsContractTest<T extends EndOtherUserSessions> extends ContractTest<T> {

    /** Opens a session of {@code user} and returns its id. */
    protected abstract String open(UserId user);

    protected abstract Set<String> sessionsOf(UserId user);

    @Test
    void givenSeveralSessions_whenEndingTheOthers_thenOnlyTheKeptOneAndOtherUsersSessionsStay() {
        UserId administrator = UserId.of(UUID.randomUUID());
        UserId customer = UserId.of(UUID.randomUUID());
        open(administrator);
        String kept = open(administrator);
        open(administrator);
        String ofTheCustomer = open(customer);

        subject.endOthers(administrator, kept);

        assertThat(sessionsOf(administrator)).containsExactly(kept);
        assertThat(sessionsOf(customer)).containsExactly(ofTheCustomer);
    }
}
