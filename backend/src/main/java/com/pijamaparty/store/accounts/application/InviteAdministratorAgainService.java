package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.accounts.application.AdministratorConfirmation.Credentials;
import com.pijamaparty.store.accounts.domain.AdministratorState;
import com.pijamaparty.store.accounts.domain.AdministratorTeam.Member;
import com.pijamaparty.store.accounts.domain.AdministratorTeam;
import com.pijamaparty.store.activity.api.ActivityAction;
import com.pijamaparty.store.platform.domain.UserId;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import org.springframework.stereotype.Service;

/** One still invited keeps its place; one disabled takes a free one. */
@Service
class InviteAdministratorAgainService implements InviteAdministratorAgain {

    private final AdministratorConfirmation confirmation;
    private final AdministratorTeams teams;
    private final AccountEvents events;
    private final AccountActivity activity;
    private final Clock clock;

    InviteAdministratorAgainService(AdministratorConfirmation confirmation, AdministratorTeams teams,
                                    AccountEvents events, AccountActivity activity, Clock clock) {
        this.confirmation = confirmation;
        this.teams = teams;
        this.events = events;
        this.activity = activity;
        this.clock = clock;
    }

    @Override
    public Result execute(Command command) {
        return confirmation.confirmed(command.actor(), new Credentials(command.currentPassword(), command.code()),
            team -> refusal(team, command.administrator()),
            team -> inviteAgain(command, team),
            Result.Unconfirmed::new);
    }

    private static Optional<Result> refusal(AdministratorTeam team, UserId administrator) {
        Optional<Member> member = team.member(administrator);
        if (member.isEmpty()) {
            return Optional.of(new Result.NotFound());
        }
        if (member.get().is(AdministratorState.ACTIVE)) {
            return Optional.of(new Result.AlreadyActive());
        }
        return placeFor(member.get(), team).isEmpty() ? Optional.of(new Result.LimitReached()) : Optional.empty();
    }

    private Result inviteAgain(Command command, AdministratorTeam team) {
        Member member = team.member(command.administrator()).orElseThrow();
        Instant now = clock.instant();
        teams.inviteAgain(member.id(), placeFor(member, team).orElseThrow(), now);
        teams.revokeInvitationLinks(member.id());
        activity.record(AdministratorEntries.entry(command.actor().userId().orElseThrow(),
            member.is(AdministratorState.INVITED)
                ? ActivityAction.ADMINISTRATOR_INVITATION_RESENT
                : ActivityAction.ADMINISTRATOR_INVITED, member.id()));
        events.administratorInvited(member.id());
        return new Result.Invited();
    }

    private static Optional<Integer> placeFor(Member member, AdministratorTeam team) {
        return member.place().or(team::freePlace);
    }
}
