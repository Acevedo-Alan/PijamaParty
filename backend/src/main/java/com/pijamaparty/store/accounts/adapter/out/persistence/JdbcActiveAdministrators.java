package com.pijamaparty.store.accounts.adapter.out.persistence;

import com.pijamaparty.store.platform.domain.UserId;
import com.pijamaparty.store.platform.persistence.CurrentActor;
import com.pijamaparty.store.platform.security.ActiveAdministrators;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** UC-51: by primary key, as {@code SYSTEM}, because the request has no actor yet when it is asked. */
@Repository
class JdbcActiveAdministrators implements ActiveAdministrators {

    private static final String ACTIVE = """
        SELECT EXISTS (SELECT 1 FROM app_user WHERE id = :id AND admin_state = 'ACTIVE')
        """;

    private final NamedParameterJdbcTemplate jdbc;
    private final TransactionTemplate readOnly;

    JdbcActiveAdministrators(NamedParameterJdbcTemplate jdbc, PlatformTransactionManager transactionManager) {
        this.jdbc = jdbc;
        this.readOnly = new TransactionTemplate(transactionManager);
        this.readOnly.setReadOnly(true);
    }

    @Override
    public boolean isActive(UserId administrator) {
        return CurrentActor.callAsSystem(() -> Boolean.TRUE.equals(readOnly.execute(status -> jdbc.queryForObject(
            ACTIVE, new MapSqlParameterSource("id", administrator.value()), Boolean.class))));
    }
}
