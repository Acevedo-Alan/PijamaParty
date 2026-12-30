package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.platform.domain.Actor;
import com.pijamaparty.store.platform.domain.Role;
import org.springframework.stereotype.Service;

@Service
class ListAdministratorsService implements ListAdministrators {

    private final AdministratorTeams teams;

    ListAdministratorsService(AdministratorTeams teams) {
        this.teams = teams;
    }

    @Override
    public Result execute(Actor actor) {
        return actor.is(Role.ADMIN) ? new Result.Listed(teams.team()) : new Result.Forbidden();
    }
}
