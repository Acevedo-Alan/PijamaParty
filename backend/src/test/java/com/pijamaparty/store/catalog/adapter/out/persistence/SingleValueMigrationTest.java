package com.pijamaparty.store.catalog.adapter.out.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.TestcontainersConfiguration;
import com.pijamaparty.store.platform.testing.ApiTest;
import java.sql.Statement;
import java.util.List;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * T-E1-31: V49 gives every spelling of the single size and color the same text, in a database of its own migrated up
 * to V48 first.
 */
@ApiTest
class SingleValueMigrationTest {

    private static final String DATABASE = "single_value_migration";

    private final PostgreSQLContainer<?> postgres;
    private final JdbcTemplate superuser;

    SingleValueMigrationTest(PostgreSQLContainer<?> postgres) {
        this.postgres = postgres;
        this.superuser = new JdbcTemplate(new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(),
            postgres.getPassword()));
    }

    @BeforeEach
    void createDatabase() {
        superuser.execute("drop database if exists single_value_migration");
        superuser.execute("create database single_value_migration owner tienda_owner");
        new JdbcTemplate(new DriverManagerDataSource(urlOf(DATABASE), postgres.getUsername(), postgres.getPassword()))
            .execute("alter schema public owner to tienda_owner");
    }

    // Without the container's 10-second statement timeout: forcing the drop waits for the other sessions to end, and
    // the full suite keeps the server busy.
    @AfterEach
    void dropDatabase() {
        superuser.execute((ConnectionCallback<Void>) connection -> {
            try (Statement statement = connection.createStatement()) {
                statement.execute("set statement_timeout = 0");
                statement.execute("drop database if exists single_value_migration with (force)");
            }
            return null;
        });
    }

    @Test
    void givenVariantsStoredBeforeV49_whenMigrated_thenTheSingleValueHasOneSpellingUnlessItWouldRepeatAVariant() {
        migrateTo("48");
        var owner = new JdbcTemplate(new DriverManagerDataSource(urlOf(DATABASE), "tienda_owner",
            TestcontainersConfiguration.OWNER_PASSWORD));
        UUID category = UUID.randomUUID();
        owner.update("insert into category (id, name, slug, position, active, created_at, updated_at) "
            + "values (?, 'Medias', 'medias', 0, true, now(), now())", category);
        UUID plain = product(owner, category, "plain");
        variant(owner, plain, "Unico", "Unico");
        UUID sized = product(owner, category, "sized");
        variant(owner, sized, "S", "Rosa");
        UUID both = product(owner, category, "both");
        variant(owner, both, "ÚNICO", "Rosa");
        variant(owner, both, "Único", "Rosa");

        migrateTo("49");

        assertThat(variantsOf(owner, plain)).containsExactly("Único / Único");
        assertThat(variantsOf(owner, sized)).containsExactly("S / Rosa");
        assertThat(variantsOf(owner, both)).containsExactlyInAnyOrder("ÚNICO / Rosa", "Único / Rosa");
        assertThat(owner.update("update product set audience = 'UNISEX' where id = ?", plain)).isOne();
    }

    private static UUID product(JdbcTemplate owner, UUID category, String slug) {
        UUID id = UUID.randomUUID();
        owner.update("insert into product (id, category_id, name, slug, description, material, season, audience, "
            + "active, created_at, updated_at) values (?, ?, ?, ?, '', 'Algodón', 'WINTER', 'WOMEN', false, now(), now())",
            id, category, slug, slug);
        return id;
    }

    private static void variant(JdbcTemplate owner, UUID product, String size, String color) {
        UUID id = UUID.randomUUID();
        owner.update("insert into variant (id, product_id, sku, size, size_position, color, color_position, active, "
            + "created_at, updated_at) values (?, ?, ?, ?, 0, ?, 0, true, now(), now())",
            id, product, id.toString(), size, color);
    }

    private static List<String> variantsOf(JdbcTemplate owner, UUID product) {
        return owner.queryForList("select size || ' / ' || color from variant where product_id = ?", String.class,
            product);
    }

    private void migrateTo(String version) {
        Flyway.configure()
            .dataSource(urlOf(DATABASE), "tienda_owner", TestcontainersConfiguration.OWNER_PASSWORD)
            .locations("classpath:db/migration")
            .target(version)
            .load()
            .migrate();
    }

    private String urlOf(String database) {
        return postgres.getJdbcUrl().replaceFirst("/[^/?]+(\\?|$)", "/" + database + "$1");
    }
}
