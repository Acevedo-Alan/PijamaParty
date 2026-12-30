package com.pijamaparty.store.accounts.domain;

import com.pijamaparty.store.platform.domain.UserId;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.stream.IntStream;

/**
 * The administrators of the store and the rules between them (UC-51): at most {@value #MAX_MEMBERS} between invited and
 * active ones, all with the same permissions, and nobody disables itself, so one active administrator always remains.
 */
public record AdministratorTeam(List<Member> members) {

    /** Decided on 2026-12-30 (D-E8-01). The database holds the same limit (V51). */
    public static final int MAX_MEMBERS = 3;

    public AdministratorTeam {
        members = List.copyOf(members);
    }

    /**
     * An administrator as the others see it: never its password nor its second factor.
     *
     * @param hasEntered whether it ever accepted an invitation, or is the initial one: its name is in the history
     * @param place 1 to {@value #MAX_MEMBERS}; empty for a disabled one, which takes none
     */
    public record Member(UserId id, String name, Email email, AdministratorState state, boolean hasEntered,
                         Optional<Integer> place) {

        public Member {
            Objects.requireNonNull(id, "id");
            Objects.requireNonNull(name, "name");
            Objects.requireNonNull(email, "email");
            Objects.requireNonNull(state, "state");
            Objects.requireNonNull(place, "place");
        }

        public boolean is(AdministratorState expected) {
            return state == expected;
        }

        /** Personal data (R-05): neither the name nor the email. */
        @Override
        public String toString() {
            return "Member[" + id + ", " + state + "]";
        }
    }

    public Optional<Member> member(UserId id) {
        return members.stream().filter(member -> member.id().equals(id)).findFirst();
    }

    public boolean hasActive(UserId id) {
        return member(id).filter(member -> member.is(AdministratorState.ACTIVE)).isPresent();
    }

    /** Whether the email is of an administrator, in any state. */
    public boolean hasEmail(Email email) {
        return members.stream().anyMatch(member -> member.email().equals(email));
    }

    /** The lowest place nobody takes; empty when the team is full. */
    public Optional<Integer> freePlace() {
        return IntStream.rangeClosed(1, MAX_MEMBERS).boxed()
            .filter(place -> members.stream().noneMatch(member -> member.place().equals(Optional.of(place))))
            .findFirst();
    }
}
