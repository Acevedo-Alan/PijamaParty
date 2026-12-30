package com.pijamaparty.store.accounts.adapter.out.persistence;

import com.pijamaparty.store.accounts.application.AdministratorTeams;
import com.pijamaparty.store.accounts.domain.AdministratorState;
import com.pijamaparty.store.accounts.domain.AdministratorTeam;
import com.pijamaparty.store.accounts.domain.Email;
import com.pijamaparty.store.accounts.domain.PasswordHash;
import com.pijamaparty.store.accounts.domain.User;
import com.pijamaparty.store.platform.domain.UserId;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * UC-51: the rows of the administrators, as the current actor (RNF-27). It never reads a password or a second factor. A
 * trigger of V51 deletes the links and the recovery codes of one whose state changes, in the same transaction.
 */
@Repository
class JdbcAdministratorTeams implements AdministratorTeams {

    // In the order of the id, always the same, so two changes wait for each other instead of blocking each other.
    private static final String LOCK = "SELECT id FROM app_user WHERE role = 'ADMIN' ORDER BY id FOR UPDATE";

    private static final String SELECT = """
        SELECT id, name, email, admin_state, admin_slot, email_verified FROM app_user
        WHERE role = 'ADMIN'
        ORDER BY created_at, id
        """;

    private static final String CUSTOMER_EMAIL = """
        SELECT EXISTS (SELECT 1 FROM app_user WHERE email = :email AND role = 'CUSTOMER')
        """;

    private static final String INSERT = """
        INSERT INTO app_user (id, email, email_verified, password_hash, name, role, admin_state, admin_slot,
                              failed_login_attempts, created_at, updated_at)
        VALUES (:id, :email, false, :passwordHash, :name, 'ADMIN', 'INVITED', :place, 0, :now, :now)
        ON CONFLICT (email) DO NOTHING
        """;

    private static final String INVITE_AGAIN = """
        UPDATE app_user SET admin_state = 'INVITED', admin_slot = :place, updated_at = :now
        WHERE id = :id AND admin_state IN ('INVITED', 'DISABLED')
        """;

    private static final String REVOKE_LINKS = "SELECT app_revoke_admin_invitation_links(:id)";

    private static final String DELETE_INVITED = """
        DELETE FROM app_user WHERE id = :id AND admin_state = 'INVITED' AND NOT email_verified
        """;

    private static final String BACK_TO_DISABLED = """
        UPDATE app_user SET admin_state = 'DISABLED', admin_slot = NULL, updated_at = :now
        WHERE id = :id AND admin_state = 'INVITED'
        """;

    private static final String DISABLE = """
        UPDATE app_user SET admin_state = 'DISABLED', admin_slot = NULL, password_hash = :passwordHash,
                            totp_secret = NULL, totp_enabled_at = NULL, totp_last_step = NULL,
                            failed_login_attempts = 0, locked_until = NULL, updated_at = :now
        WHERE id = :id AND admin_state = 'ACTIVE'
        """;

    private final NamedParameterJdbcTemplate jdbc;
    private final TransactionTemplate transactions;

    JdbcAdministratorTeams(NamedParameterJdbcTemplate jdbc, PlatformTransactionManager transactionManager) {
        this.jdbc = jdbc;
        this.transactions = new TransactionTemplate(transactionManager);
    }

    @Override
    public AdministratorTeam team() {
        return transactions.execute(status -> read());
    }

    @Override
    public boolean isOfACustomer(Email email) {
        return Boolean.TRUE.equals(transactions.execute(status -> jdbc.queryForObject(CUSTOMER_EMAIL,
            new MapSqlParameterSource("email", email.value()), Boolean.class)));
    }

    @Override
    public <R> R changing(Function<AdministratorTeam, R> change) {
        return transactions.execute(status -> {
            jdbc.queryForList(LOCK, new MapSqlParameterSource(), UUID.class);
            // A second statement, so it also sees who was invited while this one waited for the locks.
            return change.apply(read());
        });
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean add(User invited, int place) {
        if (invited.administratorState().filter(AdministratorState.INVITED::equals).isEmpty()) {
            throw new IllegalArgumentException("only an invited administrator is added");
        }
        return jdbc.update(INSERT, at(invited.id(), invited.createdAt())
            .addValue("email", invited.email().value())
            .addValue("passwordHash", invited.passwordHash().orElseThrow().value())
            .addValue("name", invited.name())
            .addValue("place", place)) == 1;
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void inviteAgain(UserId administrator, int place, Instant now) {
        one(jdbc.update(INVITE_AGAIN, at(administrator, now).addValue("place", place)));
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void revokeInvitationLinks(UserId invited) {
        jdbc.query(REVOKE_LINKS, new MapSqlParameterSource("id", invited.value()), row -> { });
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void cancelInvitation(AdministratorTeam.Member invited, Instant now) {
        MapSqlParameterSource parameters = at(invited.id(), now);
        one(invited.hasEntered() ? jdbc.update(BACK_TO_DISABLED, parameters) : jdbc.update(DELETE_INVITED, parameters));
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void disable(UserId administrator, PasswordHash unusablePasswordHash, Instant now) {
        one(jdbc.update(DISABLE, at(administrator, now).addValue("passwordHash", unusablePasswordHash.value())));
    }

    private AdministratorTeam read() {
        return new AdministratorTeam(jdbc.query(SELECT, (row, n) -> new AdministratorTeam.Member(
            UserId.of(row.getObject("id", UUID.class)), row.getString("name"), new Email(row.getString("email")),
            AdministratorState.valueOf(row.getString("admin_state")), row.getBoolean("email_verified"),
            Optional.ofNullable(row.getObject("admin_slot", Integer.class)))));
    }

    private static MapSqlParameterSource at(UserId administrator, Instant now) {
        return new MapSqlParameterSource("id", administrator.value()).addValue("now", now.atOffset(ZoneOffset.UTC));
    }

    private static void one(int changed) {
        if (changed != 1) {
            throw new IllegalStateException("the administrator is not in the state read with its row locked");
        }
    }
}
