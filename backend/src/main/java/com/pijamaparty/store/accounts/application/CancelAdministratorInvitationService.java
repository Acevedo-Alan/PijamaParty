package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.accounts.application.AdministratorConfirmation.Credentials;
import com.pijamaparty.store.accounts.domain.AdministratorState;
import com.pijamaparty.store.accounts.domain.AdministratorTeam.Member;
import com.pijamaparty.store.accounts.domain.AdministratorTeam;
import com.pijamaparty.store.activity.api.ActivityAction;
import com.pijamaparty.store.platform.domain.UserId;
import java.time.Clock;
import java.util.Optional;
import org.springframework.stereotype.Service;

/** The email still waiting to be sent finds no invitation and is dropped. */
@Service
class CancelAdministratorInvitationService implements CancelAdministratorInvitation {

    private final AdministratorConfirmation confirmation;
    private final AdministratorTeams teams;
    private final AccountActivity activity;
    private final Clock clock;

    CancelAdministratorInvitationService(AdministratorConfirmation confirmation, AdministratorTeams teams,
                                         AccountActivity activity, Clock clock) {
        this.confirmation = confirmation;
        this.teams = teams;
        this.activity = activity;
        this.clock = clock;
    }

    @Override
    public Result execute(Command command) {
        return confirmation.confirmed(command.actor(), new Credentials(command.currentPassword(), command.code()),
            team -> refusal(team, command.administrator()),
            team -> cancel(command, team),
            Result.Unconfirmed::new);
    }

    private static Optional<Result> refusal(AdministratorTeam team, UserId administrator) {
        Optional<Member> member = team.member(administrator);
        if (member.isEmpty()) {
            return Optional.of(new Result.NotFound());
        }
        return member.get().is(AdministratorState.INVITED) ? Optional.empty() : Optional.of(new Result.NotInvited());
    }

    private Result cancel(Command command, AdministratorTeam team) {
        Member member = team.member(command.administrator()).orElseThrow();
        teams.cancelInvitation(member, clock.instant());
        activity.record(AdministratorEntries.entry(command.actor().userId().orElseThrow(),
            ActivityAction.ADMINISTRATOR_INVITATION_CANCELLED, member.id()));
        return new Result.Cancelled();
    }
}
