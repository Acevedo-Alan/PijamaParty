package com.pijamaparty.store.catalog.adapter.in.web;

import static org.assertj.core.api.Assertions.assertThat;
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

/** UC-49 through the back office API, with the real security filter chain and PostgreSQL. */
@ApiTest
class ProductImportAdminApiTest {

    private static final String IMPORTS = "/api/admin/catalog/product-imports";
    private static final String PREVIEW = IMPORTS + "/preview";
    private static final RequestPostProcessor ADMIN = user(UUID.randomUUID().toString()).roles("ADMIN");

    private final MockMvc mvc;
    private final JdbcTemplate owner;
    private final UUID pijamas = UUID.randomUUID();

    ProductImportAdminApiTest(MockMvc mvc, PostgreSQLContainer<?> postgres) {
        this.mvc = mvc;
        this.owner = new JdbcTemplate(new DriverManagerDataSource(postgres.getJdbcUrl(), "tienda_owner",
            TestcontainersConfiguration.OWNER_PASSWORD));
    }

    @BeforeEach
    void createProducts() {
        cleanUp();
        owner.update("""
            insert into category (id, name, slug, position, active, created_at, updated_at)
            values (?, 'Pijamas', 'pijamas', 0, true, now(), now())
            """, pijamas);
        owner.update("""
            insert into product (id, category_id, name, slug, description, material, season, audience, active,
                                 created_at, updated_at)
            values (?, ?, 'Medias 3/4 EL ETERNAUTA', 'medias-3-4-el-eternauta', '', 'Algodón', 'SUMMER', 'WOMEN',
                    true, now(), now())
            """, UUID.randomUUID(), pijamas);
    }

    @AfterEach
    void cleanUp() {
        owner.execute("truncate stock_movement, stock_level, product_image, variant, product, size_guide, category");
    }

    @Test
    void givenNewExistingAndBadRows_whenPreviewed_thenEachIsAnsweredAndNothingIsStored() throws Exception {
        send(PREVIEW, """
            {"rows":[{"name":"Pijama Luna","price":"27850.50","category":"Pijamas (revisar adulto/infantil)","stock":"4"},
                     {"name":"medias 3/4 el eternauta","price":"100","category":"Medias"},
                     {"name":"Bata","price":"100","category":"Batas","sizes":"S,M","sizePrices":"M=",
                      "material":"Algodón","season":"SUMMER","audience":"KIDS"},
                     {"name":"Sin precio","category":"Pijamas"}]}
            """, ADMIN)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.newCategories.length()").value(1))
            .andExpect(jsonPath("$.newCategories[0]").value("Batas"))
            .andExpect(jsonPath("$.rows[0].outcome").value("NEW"))
            .andExpect(jsonPath("$.rows[0].category.id").value(pijamas.toString()))
            .andExpect(jsonPath("$.rows[0].category.name").value("Pijamas"))
            .andExpect(jsonPath("$.rows[0].priceCents").value(2_785_050))
            .andExpect(jsonPath("$.rows[0].sizes[0]").value("Único"))
            .andExpect(jsonPath("$.rows[0].reviewCategory").value(true))
            .andExpect(jsonPath("$.rows[0].reviewPrice").value(true))
            .andExpect(jsonPath("$.rows[0].stockIgnored").value(true))
            .andExpect(jsonPath("$.rows[0].sizePrices.length()").value(0))
            .andExpect(jsonPath("$.rows[0].season").doesNotExist())
            .andExpect(jsonPath("$.rows[1].outcome").value("EXISTS"))
            .andExpect(jsonPath("$.rows[1].product.name").value("Medias 3/4 EL ETERNAUTA"))
            .andExpect(jsonPath("$.rows[1].product.slug").value("medias-3-4-el-eternauta"))
            .andExpect(jsonPath("$.rows[2].category.id").doesNotExist())
            .andExpect(jsonPath("$.rows[2].sizePrices[0].size").value("S"))
            .andExpect(jsonPath("$.rows[2].sizePrices[0].priceCents").value(10_000))
            .andExpect(jsonPath("$.rows[2].sizePrices[1].priceCents").doesNotExist())
            .andExpect(jsonPath("$.rows[2].material").value("Algodón"))
            .andExpect(jsonPath("$.rows[2].season").value("SUMMER"))
            .andExpect(jsonPath("$.rows[2].audience").value("KIDS"))
            .andExpect(jsonPath("$.rows[3].outcome").value("REJECTED"))
            .andExpect(jsonPath("$.rows[3].problems[0]").value("EMPTY_PRICE"));

        assertThat(count("product")).isOne();
        assertThat(count("category")).isOne();
    }

    @Test
    void givenARow_whenImportedTwice_thenOneHiddenProductWithItsPriceAndStockZeroIsStored() throws Exception {
        send(IMPORTS, importing("Pijama Luna"), ADMIN)
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.name").value("Pijama Luna"))
            .andExpect(jsonPath("$.slug").value("pijama-luna"));
        send(IMPORTS, importing("PIJAMA LÚNA"), ADMIN)
            .andExpect(status().isConflict())
            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
            .andExpect(jsonPath("$.slug").value("pijama-luna"));

        assertThat(owner.queryForMap("""
            select p.active, p.description, v.size, v.color, v.price_cents, s.on_hand
            from product p join variant v on v.product_id = p.id join stock_level s on s.variant_id = v.id
            where p.slug = 'pijama-luna'
            """))
            .containsEntry("active", false).containsEntry("description", "Línea 1\nLínea 2")
            .containsEntry("size", "Único").containsEntry("color", "Único")
            .containsEntry("price_cents", 2_785_050L).containsEntry("on_hand", 0);
    }

    @Test
    void givenARowWithItsOwnPricesAndDetails_whenImportedWithoutAChoiceForTheFile_thenTheyAreStored() throws Exception {
        send(IMPORTS, """
            {"row":{"name":"Pijama Sol","price":"28000","category":"Pijamas","sizes":"S,M,L","sizePrices":"S=27500, L=",
                    "material":"Algodón","season":"SUMMER","audience":"KIDS"},"categoryId":"%s"}
            """.formatted(pijamas), ADMIN)
            .andExpect(status().isCreated());

        assertThat(owner.queryForList("""
            select v.size || '=' || coalesce(v.price_cents::text, '') || ' ' || p.material || ' ' || p.season || ' ' || p.audience
            from product p join variant v on v.product_id = p.id
            where p.slug = 'pijama-sol' order by v.size_position
            """, String.class))
            .containsExactly("S=2750000 Algodón SUMMER KIDS", "M=2800000 Algodón SUMMER KIDS",
                "L= Algodón SUMMER KIDS");
    }

    @Test
    void givenABadRowOrAnUnknownCategory_whenImported_thenItIsUnprocessableAndNothingIsStored() throws Exception {
        send(IMPORTS, importing(" "), ADMIN)
            .andExpect(status().isUnprocessableEntity())
            .andExpect(jsonPath("$.problems[0]").value("EMPTY_NAME"));
        send(IMPORTS, importing("Luna").replace("Sin especificar", " "), ADMIN)
            .andExpect(status().isUnprocessableEntity())
            .andExpect(jsonPath("$.fields[0]").value("MATERIAL"));
        send(IMPORTS, importing("Luna").replace(pijamas.toString(), UUID.randomUUID().toString()), ADMIN)
            .andExpect(status().isUnprocessableEntity());

        assertThat(count("product")).isOne();
    }

    @Test
    void givenTooManyRowsOrAMissingField_whenSent_thenItIsABadRequest() throws Exception {
        send(PREVIEW, "{\"rows\":[" + String.join(",", Collections.nCopies(1001, "{}")) + "]}", ADMIN)
            .andExpect(status().isBadRequest())
            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        send(PREVIEW, "{}", ADMIN).andExpect(status().isBadRequest());
        send(IMPORTS, "{\"row\":{}}", ADMIN).andExpect(status().isBadRequest());
    }

    @Test
    void givenNobodySignedInACustomerOrNoCsrfToken_whenSent_thenItIsRefused() throws Exception {
        for (String url : new String[] {PREVIEW, IMPORTS}) {
            String body = url.equals(PREVIEW) ? "{\"rows\":[]}" : importing("Luna");
            // Between the password and the second factor there is no signed-in session: the same as nobody (UC-04).
            mvc.perform(post(url).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnauthorized());
            send(url, body, user(UUID.randomUUID().toString()).roles("CUSTOMER")).andExpect(status().isForbidden());
            mvc.perform(post(url).with(ADMIN).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        }
        assertThat(count("product")).isOne();
    }

    private String importing(String name) {
        return """
            {"row":{"name":"%s","description":"Línea 1\\nLínea 2","price":"27850.50","category":"Pijamas"},
             "categoryId":"%s","material":"Sin especificar","season":"MID_SEASON","audience":"WOMEN"}
            """.formatted(name, pijamas);
    }

    private ResultActions send(String url, String body, RequestPostProcessor who) throws Exception {
        return mvc.perform(post(url).with(who).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private int count(String table) {
        return owner.queryForObject("product".equals(table) ? "select count(*) from product"
            : "select count(*) from category", Integer.class);
    }
}
