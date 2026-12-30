package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.accounts.application.AdministratorConfirmation.Credentials;
import com.pijamaparty.store.accounts.domain.AdministratorTeam;
import com.pijamaparty.store.accounts.domain.Email;
import com.pijamaparty.store.accounts.domain.PasswordHash;
import com.pijamaparty.store.accounts.domain.User;
import com.pijamaparty.store.activity.api.ActivityAction;
import com.pijamaparty.store.platform.application.IdGenerator;
import com.pijamaparty.store.platform.domain.UserId;
import java.time.Clock;
import java.util.Optional;
import org.springframework.stereotype.Service;

/** The unusable password is hashed before the team is locked, holding no database connection (RNF-21). */
@Service
class InviteAdministratorService implements InviteAdministrator {

    private final AdministratorConfirmation confirmation;
    private final AdministratorTeams teams;
    private final UnusablePasswords unusablePasswords;
    private final AccountEvents events;
    private final AccountActivity activity;
    private final IdGenerator ids;
    private final Clock clock;

    InviteAdministratorService(AdministratorConfirmation confirmation, AdministratorTeams teams,
                               UnusablePasswords unusablePasswords, AccountEvents events, AccountActivity activity,
                               IdGenerator ids, Clock clock) {
        this.confirmation = confirmation;
        this.teams = teams;
        this.unusablePasswords = unusablePasswords;
        this.events = events;
        this.activity = activity;
        this.ids = ids;
        this.clock = clock;
    }

    @Override
    public Result execute(Command command) {
        String name = command.name() == null ? null : command.name().strip();
        if (!User.isValidName(name)) {
            return new Result.InvalidName();
        }
        Optional<Email> email = Email.parse(command.email());
        if (email.isEmpty()) {
            return new Result.InvalidEmail();
        }
        PasswordHash password = unusablePasswords.next();
        return confirmation.confirmed(command.actor(), new Credentials(command.currentPassword(), command.code()),
            team -> refusal(team, email.get()),
            team -> invite(command, team, name, email.get(), password),
            Result.Unconfirmed::new);
    }

    private Optional<Result> refusal(AdministratorTeam team, Email email) {
        if (team.hasEmail(email)) {
            return Optional.of(new Result.EmailOfAnAdministrator());
        }
        if (teams.isOfACustomer(email)) {
            return Optional.of(new Result.EmailOfACustomer());
        }
        return team.freePlace().isEmpty() ? Optional.of(new Result.LimitReached()) : Optional.empty();
    }

    private Result invite(Command command, AdministratorTeam team, String name, Email email, PasswordHash password) {
        UserId actor = command.actor().userId().orElseThrow();
        User invited = User.newInvitedAdministrator(UserId.of(ids.newId()), email, name, password, clock.instant());
        if (!teams.add(invited, team.freePlace().orElseThrow())) {
            // Somebody registered with that email at the same moment.
            return new Result.EmailOfACustomer();
        }
        activity.record(AdministratorEntries.entry(actor, ActivityAction.ADMINISTRATOR_INVITED, invited.id()));
        events.administratorInvited(invited.id());
        return new Result.Invited(invited.id());
    }
}
