package com.pijamaparty.store.accounts.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pijamaparty.store.accounts.domain.AdministratorState;
import com.pijamaparty.store.accounts.domain.AdministratorTeam.Member;
import com.pijamaparty.store.accounts.domain.Email;
import com.pijamaparty.store.accounts.domain.EncryptedSecret;
import com.pijamaparty.store.accounts.domain.PasswordHash;
import com.pijamaparty.store.accounts.domain.User;
import com.pijamaparty.store.accounts.domain.UserToken;
import com.pijamaparty.store.accounts.domain.UserTokenPurpose;
import com.pijamaparty.store.platform.domain.UserId;
import com.pijamaparty.store.platform.testing.ContractTest;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Contract of {@link AdministratorTeams} (UC-51). */
public abstract class AdministratorTeamsContractTest<T extends AdministratorTeams> extends ContractTest<T> {

    private static final Instant NOW = UserStoreContractTest.NOW;
    private static final PasswordHash UNUSABLE = new PasswordHash("{bcrypt}$2a$12$" + "u".repeat(53));
    private static final Email EMAIL = new Email("second@example.com");

    private User owner;

    /** An active administrator that is already there, in place 1. */
    protected abstract void arrangeInitial(User administrator);

    protected abstract void arrangeCustomer(User customer);

    protected abstract Optional<User> stored(UserId id);

    /** Runs as that administrator, as its signed-in session does. */
    protected <R> R as(UserId administrator, Supplier<R> action) {
        return action.get();
    }

    @BeforeEach
    void theInitialAdministrator() {
        owner = UserStoreContractTest.administrator();
        owner.enrollSecondFactor(new EncryptedSecret(new byte[] {1, 2, 3}), 57_000_000L, NOW);
        arrangeInitial(owner);
    }

    @Test
    void givenTheInitialAdministrator_whenReadingTheTeam_thenItIsActiveInPlaceOne() {
        assertThat(as(owner.id(), subject::team).members()).containsExactly(new Member(owner.id(), owner.name(),
            owner.email(), AdministratorState.ACTIVE, true, Optional.of(1)));
    }

    @Test
    void givenAnInvitation_whenAdded_thenItIsInTheTeamWithoutHavingEntered() {
        UserId second = invite(2);

        Member member = member(second);
        assertThat(member.state()).isEqualTo(AdministratorState.INVITED);
        assertThat(member.hasEntered()).isFalse();
        assertThat(member.place()).contains(2);
        assertThat(stored(second).orElseThrow().secondFactor()).isEmpty();
    }

    @Test
    void givenTheEmailOfACustomer_whenAdded_thenNothingIsCreatedAndTheCustomerIsTheSame() {
        var customer = User.newCustomer(UserId.of(UUID.randomUUID()), EMAIL, "Ana", UNUSABLE, NOW);
        arrangeCustomer(customer);

        assertThat(as(owner.id(), () -> subject.isOfACustomer(EMAIL))).isTrue();
        assertThat(as(owner.id(), () -> subject.isOfACustomer(owner.email()))).isFalse();
        assertThat(as(owner.id(), () -> subject.<Boolean>changing(team -> subject.add(invited(), 2)))).isFalse();
        assertThat(as(owner.id(), subject::team).members()).hasSize(1);
        assertThat(stored(customer.id()).orElseThrow()).usingRecursiveComparison().isEqualTo(customer);
    }

    @Test
    void givenAnActiveOne_whenDisabledInvitedAndCancelled_thenItsRowStaysDisabled() {
        UserId second = invite(2);
        activate(second);

        change(() -> subject.disable(second, UNUSABLE, NOW));
        User disabled = stored(second).orElseThrow();
        assertThat(disabled.administratorState()).contains(AdministratorState.DISABLED);
        assertThat(disabled.passwordHash()).contains(UNUSABLE);
        assertThat(member(second).place()).isEmpty();
        assertThat(member(second).hasEntered()).isTrue();

        change(() -> subject.inviteAgain(second, 3, NOW));
        assertThat(member(second).state()).isEqualTo(AdministratorState.INVITED);
        assertThat(member(second).place()).contains(3);

        change(() -> subject.cancelInvitation(member(second), NOW));
        assertThat(member(second).state()).isEqualTo(AdministratorState.DISABLED);
    }

    @Test
    void givenOneThatNeverEntered_whenItsInvitationIsCancelled_thenItsAccountIsGone() {
        UserId second = invite(2);

        change(() -> subject.cancelInvitation(member(second), NOW));

        assertThat(as(owner.id(), subject::team).member(second)).isEmpty();
        assertThat(stored(second)).isEmpty();
    }

    @Test
    void givenOneInAnotherState_whenChanged_thenItFails() {
        UserId second = invite(2);

        for (Runnable change : List.<Runnable>of(() -> subject.disable(second, UNUSABLE, NOW),
                () -> subject.inviteAgain(owner.id(), 1, NOW))) {
            assertThatThrownBy(() -> change(change)).isInstanceOf(RuntimeException.class);
        }
    }

    @Test
    void givenAnInvitedOneWithItsLink_whenItsLinksAreRevoked_thenTheyAreGoneAndItIsStillInvited() {
        UserId second = invite(2);
        arrangeLink(UserToken.issue(UUID.randomUUID(), second, UserTokenPurpose.ADMIN_INVITATION,
            "a".repeat(64), Instant.now()));
        change(() -> subject.inviteAgain(second, 2, NOW));
        assertThat(links()).as("inviting again alone revokes nothing").isOne();

        change(() -> subject.revokeInvitationLinks(second));

        assertThat(links()).isZero();
        assertThat(member(second).state()).isEqualTo(AdministratorState.INVITED);
        assertThatThrownBy(() -> change(() -> subject.revokeInvitationLinks(owner.id())))
            .isInstanceOf(RuntimeException.class);
    }

    protected abstract void arrangeLink(UserToken token);

    protected abstract long links();

    /** Leaves {@code administrator} as if it had accepted its invitation. */
    protected abstract void activate(UserId administrator);

    private Member member(UserId id) {
        return as(owner.id(), subject::team).member(id).orElseThrow();
    }

    private UserId invite(int place) {
        User invited = invited();
        assertThat(as(owner.id(), () -> subject.<Boolean>changing(team -> subject.add(invited, place)))).isTrue();
        return invited.id();
    }

    private void change(Runnable change) {
        as(owner.id(), () -> subject.changing(team -> {
            change.run();
            return null;
        }));
    }

    private static User invited() {
        return User.newInvitedAdministrator(UserId.of(UUID.randomUUID()), EMAIL, "Second", UNUSABLE,
            NOW.plusSeconds(1));
    }
}
