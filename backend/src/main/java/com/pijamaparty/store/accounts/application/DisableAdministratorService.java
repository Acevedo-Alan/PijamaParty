package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.accounts.application.AdministratorConfirmation.Credentials;
import com.pijamaparty.store.accounts.domain.AdministratorState;
import com.pijamaparty.store.accounts.domain.AdministratorTeam.Member;
import com.pijamaparty.store.accounts.domain.AdministratorTeam;
import com.pijamaparty.store.accounts.domain.PasswordHash;
import com.pijamaparty.store.activity.api.ActivityAction;
import com.pijamaparty.store.platform.domain.UserId;
import java.time.Clock;
import java.util.Optional;
import org.springframework.stereotype.Service;

/** The sessions end once the change commits; a request already past that finds it disabled ({@code ActiveAdministrators}). */
@Service
class DisableAdministratorService implements DisableAdministrator {

    private final AdministratorConfirmation confirmation;
    private final AdministratorTeams teams;
    private final UnusablePasswords unusablePasswords;
    private final EndUserSessions sessions;
    private final AccountActivity activity;
    private final Clock clock;

    DisableAdministratorService(AdministratorConfirmation confirmation, AdministratorTeams teams,
                                UnusablePasswords unusablePasswords, EndUserSessions sessions, AccountActivity activity,
                                Clock clock) {
        this.confirmation = confirmation;
        this.teams = teams;
        this.unusablePasswords = unusablePasswords;
        this.sessions = sessions;
        this.activity = activity;
        this.clock = clock;
    }

    @Override
    public Result execute(Command command) {
        if (command.actor().userId().equals(Optional.of(command.administrator()))) {
            return new Result.OwnAccount();
        }
        PasswordHash password = unusablePasswords.next();
        Result result = confirmation.confirmed(command.actor(),
            new Credentials(command.currentPassword(), command.code()),
            team -> refusal(team, command.administrator()),
            team -> disable(command, password),
            Result.Unconfirmed::new);
        if (result instanceof Result.Disabled) {
            sessions.endAll(command.administrator());
        }
        return result;
    }

    private static Optional<Result> refusal(AdministratorTeam team, UserId administrator) {
        Optional<Member> member = team.member(administrator);
        if (member.isEmpty()) {
            return Optional.of(new Result.NotFound());
        }
        return member.get().is(AdministratorState.ACTIVE) ? Optional.empty() : Optional.of(new Result.NotActive());
    }

    private Result disable(Command command, PasswordHash password) {
        teams.disable(command.administrator(), password, clock.instant());
        activity.record(AdministratorEntries.entry(command.actor().userId().orElseThrow(),
            ActivityAction.ADMINISTRATOR_DISABLED, command.administrator()));
        return new Result.Disabled();
    }
}
