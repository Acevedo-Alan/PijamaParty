package com.pijamaparty.store.catalog.adapter.in.web;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pijamaparty.store.TestcontainersConfiguration;
import com.pijamaparty.store.platform.testing.ApiTest;
import java.util.Collections;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.testcontainers.containers.PostgreSQLContainer;

/** UC-48 through the back office API, with the real security filter chain and PostgreSQL. */
@ApiTest
class PhotoImportAdminApiTest {

    private static final String PREVIEW = "/api/admin/catalog/photo-imports/preview";
    private static final RequestPostProcessor ADMIN = user(UUID.randomUUID().toString()).roles("ADMIN");

    private final MockMvc mvc;
    private final JdbcTemplate owner;
    private final UUID luna = UUID.randomUUID();

    PhotoImportAdminApiTest(MockMvc mvc, PostgreSQLContainer<?> postgres) {
        this.mvc = mvc;
        this.owner = new JdbcTemplate(new DriverManagerDataSource(postgres.getJdbcUrl(), "tienda_owner",
            TestcontainersConfiguration.OWNER_PASSWORD));
    }

    @BeforeEach
    void createProducts() {
        cleanUp();
        UUID category = UUID.randomUUID();
        owner.update("""
            insert into category (id, name, slug, position, active, created_at, updated_at)
            values (?, 'Verano', 'verano', 0, true, now(), now())
            """, category);
        product(luna, category, "Pijama Luna", "pijama-luna");
        product(UUID.randomUUID(), category, "Bata", "bata");
    }

    @AfterEach
    void cleanUp() {
        owner.execute("truncate stock_movement, stock_level, product_image, variant, product, size_guide, category");
    }

    @Test
    void givenKnownRepeatedAndUnknownFolders_whenPreviewed_thenEachIsAnsweredAndNothingIsStored() throws Exception {
        String photo = UUID.randomUUID().toString();

        preview("""
            {"folders":[{"name":"pijama-luna","photoKeys":["%s"]},{"name":"Pijama Luna","photoKeys":[]},
                        {"name":"Otro","photoKeys":[]}]}
            """.formatted(photo), ADMIN)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.folders[0].outcome").value("MATCHED"))
            .andExpect(jsonPath("$.folders[0].product.id").value(luna.toString()))
            .andExpect(jsonPath("$.folders[0].product.name").value("Pijama Luna"))
            .andExpect(jsonPath("$.folders[0].toUpload[0]").value(photo))
            .andExpect(jsonPath("$.folders[1].outcome").value("REPEATED_PRODUCT"))
            .andExpect(jsonPath("$.folders[2].outcome").value("UNKNOWN_PRODUCT"))
            .andExpect(jsonPath("$.productsWithoutPhotos.length()").value(1))
            .andExpect(jsonPath("$.productsWithoutPhotos[0].name").value("Bata"));
    }

    @Test
    void givenTooManyFoldersOrAMissingList_whenPreviewed_thenItIsABadRequest() throws Exception {
        String folder = "{\"name\":\"x\",\"photoKeys\":[]}";
        preview("{\"folders\":[" + String.join(",", Collections.nCopies(1001, folder)) + "]}", ADMIN)
            .andExpect(status().isBadRequest())
            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        preview("{}", ADMIN).andExpect(status().isBadRequest());
    }

    @Test
    void givenNobodySignedInACustomerOrNoSecondFactorYet_whenPreviewed_thenItIsRefused() throws Exception {
        String body = "{\"folders\":[]}";
        // Between the password and the second factor there is no signed-in session: the same as nobody (UC-04).
        mvc.perform(post(PREVIEW).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isUnauthorized());
        preview(body, user(UUID.randomUUID().toString()).roles("CUSTOMER")).andExpect(status().isForbidden());
        mvc.perform(post(PREVIEW).with(ADMIN).contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isForbidden());
    }

    private ResultActions preview(String body, RequestPostProcessor who) throws Exception {
        return mvc.perform(post(PREVIEW).with(who).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private void product(UUID id, UUID category, String name, String slug) {
        owner.update("""
            insert into product (id, category_id, name, slug, description, material, season, audience, active,
                                 created_at, updated_at)
            values (?, ?, ?, ?, '', 'Algodón', 'SUMMER', 'WOMEN', false, now(), now())
            """, id, category, name, slug);
    }
}
