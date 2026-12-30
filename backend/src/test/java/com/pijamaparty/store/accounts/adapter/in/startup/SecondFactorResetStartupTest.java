package com.pijamaparty.store.accounts.adapter.in.startup;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import com.pijamaparty.store.TestcontainersConfiguration;
import com.pijamaparty.store.accounts.application.ResetAdministratorSecondFactor;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.context.TestConstructor;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * UC-04 (T-E8-56): the API starts with ADMIN_RESET_SECOND_FACTOR=true and two administrators, the case that stopped it
 * when it expected only one. The administrators are there before the startup runners, as in production; that this test
 * runs at all is that it started.
 */
@SpringBootTest(properties = {"store.admin.reset-second-factor=true", "store.admin.email=owner@example.com",
    "store.admin.name=Owner", "store.admin.initial-password=ignored because one exists"})
@Import({TestcontainersConfiguration.class, SecondFactorResetStartupTest.TwoAdministratorsBeforeStartup.class})
@ExtendWith(OutputCaptureExtension.class)
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
class SecondFactorResetStartupTest {

    private final JdbcTemplate owner;
    private final SecondFactorResetRunner configured;
    private final ResetAdministratorSecondFactor reset;

    SecondFactorResetStartupTest(PostgreSQLContainer<?> postgres, SecondFactorResetRunner configured,
                                 ResetAdministratorSecondFactor reset) {
        this.owner = ownerOf(postgres);
        this.configured = configured;
        this.reset = reset;
    }

    @Test
    void givenTwoAdministratorsAndTheFlag_whenTheApiStarts_thenItStartsWithoutDeletingAnythingAndOnlyWithTheEmailResets(
        CapturedOutput output) {
        assertThat(withSecondFactor()).containsExactly("owner@example.com", "second@example.com");
        assertThat(owner.queryForObject("select count(*) from app_user where role = 'ADMIN'", Integer.class))
            .as("the runner of the initial administrator creates none").isEqualTo(2);

        configured.run(null);
        assertThat(output).contains("there are several administrators: nothing was reset")
            .doesNotContain("owner@example.com", "second@example.com");

        new SecondFactorResetRunner(reset, true, "nobody@example.com").run(null);
        assertThat(output).contains("is not the email of an active administrator").doesNotContain("nobody@example.com");
        assertThat(withSecondFactor()).hasSize(2);

        new SecondFactorResetRunner(reset, true, "second@example.com").run(null);
        assertThat(withSecondFactor()).containsExactly("owner@example.com");
        assertThat(owner.queryForObject("select count(*) from admin_recovery_code", Integer.class)).isOne();

        // Whatever goes wrong, such as a row changed by hand that the API cannot read, it starts and deletes nothing.
        owner.update("update app_user set failed_login_attempts = 5 where email = 'second@example.com'");
        assertThatCode(() -> new SecondFactorResetRunner(reset, true, "owner@example.com").run(null))
            .doesNotThrowAnyException();
        assertThat(output).contains("the reset of the second factor failed").doesNotContain("owner@example.com");
        assertThat(withSecondFactor()).containsExactly("owner@example.com");
    }

    private List<String> withSecondFactor() {
        return owner.queryForList("select email from app_user where totp_secret is not null order by email", String.class);
    }

    private static JdbcTemplate ownerOf(PostgreSQLContainer<?> postgres) {
        return new JdbcTemplate(new DriverManagerDataSource(postgres.getJdbcUrl(), "tienda_owner",
            TestcontainersConfiguration.OWNER_PASSWORD));
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class TwoAdministratorsBeforeStartup {

        @Bean
        @Order(Ordered.HIGHEST_PRECEDENCE)
        ApplicationRunner twoAdministrators(PostgreSQLContainer<?> postgres) {
            return args -> {
                for (int place = 1; place <= 2; place++) {
                    UUID id = UUID.randomUUID();
                    ownerOf(postgres).update("""
                        insert into app_user (id, email, email_verified, password_hash, name, role, admin_state,
                                              admin_slot, totp_secret, totp_enabled_at, totp_last_step,
                                              failed_login_attempts, created_at, updated_at)
                        values (?, ?, true, '{bcrypt}$2a$12$' || repeat('a', 53), 'Name', 'ADMIN', 'ACTIVE', ?, '\\x01',
                                now(), 1, 0, now(), now())
                        """, id, place == 1 ? "owner@example.com" : "second@example.com", place);
                    ownerOf(postgres).update("""
                        insert into admin_recovery_code (user_id, code_hash, created_at) values (?, sha256('a'), now())
                        """, id);
                }
            };
        }
    }
}
