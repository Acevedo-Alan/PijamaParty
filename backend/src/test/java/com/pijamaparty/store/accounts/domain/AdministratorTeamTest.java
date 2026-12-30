package com.pijamaparty.store.accounts.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pijamaparty.store.accounts.domain.AdministratorTeam.Member;
import com.pijamaparty.store.platform.domain.UserId;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** UC-51: the places of the administrators, and what an invited one becomes. */
class AdministratorTeamTest {

    private static final Instant NOW = Instant.parse("2026-12-30T15:00:00Z");
    private static final PasswordHash HASH = new PasswordHash("{bcrypt}$2a$12$" + "a".repeat(53));

    @Test
    void givenPlacesTaken_whenAskingForAFreeOne_thenItIsTheLowestAndADisabledOneTakesNone() {
        assertThat(team(member(AdministratorState.ACTIVE, 1)).freePlace()).contains(2);
        assertThat(team(member(AdministratorState.ACTIVE, 1), member(AdministratorState.INVITED, 3),
            member(AdministratorState.DISABLED, null)).freePlace()).contains(2);
        assertThat(team(member(AdministratorState.ACTIVE, 1), member(AdministratorState.ACTIVE, 2),
            member(AdministratorState.INVITED, 3), member(AdministratorState.DISABLED, null)).freePlace()).isEmpty();
    }

    @Test
    void givenAnInvitedAdministrator_whenItAccepts_thenItIsActiveVerifiedAndHasNoSecondFactorYet() {
        User user = invited();
        assertThat(user.isActiveAdministrator()).isFalse();
        PasswordHash chosen = new PasswordHash("{bcrypt}$2a$12$" + "b".repeat(53));

        user.acceptInvitation(chosen, NOW);

        assertThat(user.isActiveAdministrator()).isTrue();
        assertThat(user.emailVerified()).isTrue();
        assertThat(user.passwordHash()).contains(chosen);
        assertThat(user.secondFactor()).isEmpty();
        assertThatThrownBy(() -> user.acceptInvitation(chosen, NOW)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void givenAnInvitedAdministrator_whenEnrollingASecondFactor_thenItIsRefused() {
        assertThatThrownBy(() -> invited().enrollSecondFactor(new EncryptedSecret(new byte[] {1}), 1, NOW))
            .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void givenAMember_whenPrinted_thenItHasNoPersonalData() {
        assertThat(member(AdministratorState.ACTIVE, 1).toString()).doesNotContain("Ana", "ana@example.com");
    }

    private static User invited() {
        return User.newInvitedAdministrator(UserId.of(UUID.randomUUID()), new Email("ana@example.com"), "Ana", HASH, NOW);
    }

    private static AdministratorTeam team(Member... members) {
        return new AdministratorTeam(List.of(members));
    }

    private static Member member(AdministratorState state, Integer place) {
        return new Member(UserId.of(UUID.randomUUID()), "Ana", new Email("ana@example.com"), state, true,
            Optional.ofNullable(place));
    }
}
