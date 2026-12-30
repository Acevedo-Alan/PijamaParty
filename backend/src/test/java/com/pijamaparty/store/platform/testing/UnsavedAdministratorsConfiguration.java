package com.pijamaparty.store.platform.testing;

import com.pijamaparty.store.TestcontainersConfiguration;
import com.pijamaparty.store.platform.security.ActiveAdministrators;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * Most MockMvc tests act as an administrator that is only an id, without a row in {@code app_user}. For them, and only
 * for them, the check of every request (UC-51) lets it through; an administrator with a row gets the real answer.
 */
@TestConfiguration(proxyBeanMethods = false)
public class UnsavedAdministratorsConfiguration {

    @Bean
    @Primary
    ActiveAdministrators activeOrUnsavedAdministrators(
        @Qualifier("jdbcActiveAdministrators") ActiveAdministrators real, PostgreSQLContainer<?> postgres) {
        var owner = new JdbcTemplate(new DriverManagerDataSource(postgres.getJdbcUrl(), "tienda_owner",
            TestcontainersConfiguration.OWNER_PASSWORD));
        return administrator -> real.isActive(administrator) || Boolean.FALSE.equals(owner.queryForObject(
            "select exists (select 1 from app_user where id = ?)", Boolean.class, administrator.value()));
    }
}
