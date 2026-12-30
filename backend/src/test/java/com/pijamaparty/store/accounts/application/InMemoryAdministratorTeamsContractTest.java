package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.accounts.domain.PasswordHash;
import com.pijamaparty.store.accounts.domain.User;
import com.pijamaparty.store.accounts.domain.UserToken;
import com.pijamaparty.store.platform.domain.UserId;
import java.util.Optional;

class InMemoryAdministratorTeamsContractTest extends AdministratorTeamsContractTest<InMemoryAdministratorTeams> {

    private final InMemoryUserStore users = new InMemoryUserStore();
    private final InMemoryUserTokens tokens = new InMemoryUserTokens();

    @Override
    protected InMemoryAdministratorTeams createSubject() {
        return new InMemoryAdministratorTeams(users, tokens);
    }

    @Override
    protected void arrangeInitial(User administrator) {
        subject.arrange(administrator, 1);
    }

    @Override
    protected void arrangeCustomer(User customer) {
        users.save(customer);
    }

    @Override
    protected Optional<User> stored(UserId id) {
        return users.findById(id);
    }

    @Override
    protected void arrangeLink(UserToken token) {
        tokens.add(token);
    }

    @Override
    protected long links() {
        return tokens.all().size();
    }

    @Override
    protected void activate(UserId administrator) {
        User user = users.findById(administrator).orElseThrow();
        user.acceptInvitation(new PasswordHash("{bcrypt}$2a$12$" + "c".repeat(53)), UserStoreContractTest.NOW);
        users.save(user);
    }
}
