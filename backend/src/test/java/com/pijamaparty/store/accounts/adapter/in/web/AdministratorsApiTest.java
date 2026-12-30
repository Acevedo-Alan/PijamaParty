package com.pijamaparty.store.accounts.adapter.in.web;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pijamaparty.store.TestcontainersConfiguration;
import com.pijamaparty.store.accounts.application.PasswordHasher;
import com.pijamaparty.store.notifications.adapter.out.resend.ResendStub;
import com.pijamaparty.store.notifications.adapter.out.resend.ResendStubConfiguration;
import com.pijamaparty.store.notifications.application.SendNextEmail;
import com.pijamaparty.store.platform.persistence.CurrentActor;
import com.pijamaparty.store.platform.testing.Browser;
import dev.samstevens.totp.code.DefaultCodeGenerator;
import dev.samstevens.totp.code.HashingAlgorithm;
import dev.samstevens.totp.exceptions.CodeGenerationException;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.regex.Pattern;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.context.TestConstructor;
import org.testcontainers.containers.PostgreSQLContainer;

/** UC-51 over real HTTP, with the sessions, the email and the database of production: two administrators at work. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import({TestcontainersConfiguration.class, ResendStubConfiguration.class})
@ExtendWith(OutputCaptureExtension.class)
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
class AdministratorsApiTest {

    private static final String LIST = "/api/admin/administrators";
    private static final String ACCEPT = "/api/admin/auth/invitation";
    private static final String ME = "/api/admin/auth/me";
    private static final String OWNER_PASSWORD = "the owner's passphrase";
    private static final String SECOND_PASSWORD = "the second's passphrase";
    private static final Pattern LINK = Pattern.compile("/admin/invitacion#([A-Za-z0-9_-]{43})");

    private final TestRestTemplate http;
    private final ObjectMapper json;
    private final ResendStub resend;
    private final SendNextEmail sendNextEmail;
    private final PasswordHasher passwords;
    private final JdbcTemplate db;
    private Person owner;

    /** An administrator, its browser and its recovery codes, which serve as the codes of the app. */
    private record Person(String email, String password, Browser browser, Deque<String> codes) {}

    AdministratorsApiTest(TestRestTemplate http, ObjectMapper json, ResendStub resend, SendNextEmail sendNextEmail,
                          PasswordHasher passwords, PostgreSQLContainer<?> postgres) {
        this.http = http;
        this.json = json;
        this.resend = resend;
        this.sendNextEmail = sendNextEmail;
        this.passwords = passwords;
        this.db = new JdbcTemplate(new DriverManagerDataSource(postgres.getJdbcUrl(), "tienda_owner",
            TestcontainersConfiguration.OWNER_PASSWORD));
    }

    @BeforeEach
    void theOwnerIsSignedIn() {
        db.update("""
            insert into app_user (id, email, email_verified, password_hash, name, role, admin_state, admin_slot,
                                  failed_login_attempts, created_at, updated_at)
            values (?, 'owner@example.com', true, ?, 'Dueña', 'ADMIN', 'ACTIVE', 1, 0, now(), now())
            """, UUID.randomUUID(), passwords.hash(OWNER_PASSWORD).value());
        owner = enrolled("owner@example.com", OWNER_PASSWORD);
    }

    @AfterEach
    void cleanUp() {
        resend.reset();
        db.execute("truncate activity_entry, email_outbox, address, user_token, external_identity, pending_link, "
            + "admin_recovery_code, app_user");
        db.update("delete from spring_session");
    }

    @Test
    void givenAnInvitation_whenThePersonChoosesAPassword_thenItEnrollsAndEntersAndTheTokenIsNowhereElse(
        CapturedOutput output) {
        UUID second = invite("Socia", "socia@example.com");
        assertThat(state(second)).isEqualTo("INVITED");
        assertThat(login("socia@example.com", SECOND_PASSWORD).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        String token = sentToken();
        String body = resend.delivered().getLast().json().toString();
        assertThat(body).contains("24 horas");
        assertThat(db.queryForObject("select token_hash from user_token", String.class)).isNotEqualTo(token);

        ResponseEntity<String> tooShort = accept(token, "short");
        assertThat(problem(tooShort)).isEqualTo("PASSWORD_TOO_SHORT");
        ResponseEntity<String> accepted = accept(token, SECOND_PASSWORD);

        assertThat(accepted.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(state(second)).isEqualTo("ACTIVE");
        Person socia = enrolled("socia@example.com", SECOND_PASSWORD);
        assertThat(socia.browser().get(ME).getBody()).contains("socia@example.com");
        assertThat(owner.browser().get(ME).getBody()).as("both at once").contains("owner@example.com");
        assertThat(output.getAll()).doesNotContain(token);
        assertThat(tooShort.getBody()).doesNotContain(token);
        assertThat(db.queryForObject("""
            select count(*) from (select to_jsonb(e)::text t from email_outbox e
                union all select to_jsonb(a)::text from activity_entry a
                union all select to_jsonb(p)::text from event_publication p) x where t like '%' || ? || '%'
            """, Integer.class, token)).isZero();
    }

    @Test
    void givenAUsedAnExpiredAndAnInventedLink_whenOpened_thenTheThreeAnswersAreIdentical() {
        invite("Socia", "socia@example.com");
        String used = sentToken();
        accept(used, SECOND_PASSWORD);
        invite("Tercera", "tercera@example.com");
        String expired = sentToken();
        db.update("""
            with issued as (delete from user_token where used_at is null returning *)
            insert into user_token (id, user_id, purpose, token_hash, created_at, expires_at)
            select id, user_id, purpose, token_hash, created_at - interval '25 hours', expires_at - interval '25 hours'
            from issued
            """);

        ResponseEntity<String> first = accept(used, SECOND_PASSWORD);

        for (String token : List.of(expired, "x".repeat(43), "nope")) {
            ResponseEntity<String> other = accept(token, SECOND_PASSWORD);
            assertThat(other.getStatusCode()).isEqualTo(first.getStatusCode()).isEqualTo(HttpStatus.GONE);
            assertThat(other.getBody()).isEqualTo(first.getBody());
            assertThat(headerNames(other)).isEqualTo(headerNames(first));
        }
        assertThat(db.queryForObject("select admin_state from app_user where email = 'tercera@example.com'",
            String.class)).isEqualTo("INVITED");
    }

    /** Whoever knows the email of an invited person cannot spoil its invitation by trying to sign in as it. */
    @Test
    void givenManyFailedSignInsWithTheEmailOfAnInvitedOne_whenItOpensItsLink_thenItStillWorks() {
        String wrong = login("owner@example.com", "wrong").getBody();
        invite("Socia", "socia@example.com");
        String token = sentToken();

        assertGenericRefusals("socia@example.com", wrong);

        assertThat(accept(token, SECOND_PASSWORD).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        enrolled("socia@example.com", SECOND_PASSWORD);
    }

    @Test
    void givenADisabledAdministrator_whenSigningInManyTimes_thenEachAnswerIsTheOneOfAWrongPassword() {
        String wrong = login("owner@example.com", "wrong").getBody();
        second();
        confirm(owner, "/" + id("socia@example.com") + "/deactivation");

        assertGenericRefusals("socia@example.com", wrong);
    }

    /** Over the 5 failures that lock an active one, in the panel and in the store; also with the right password. */
    private void assertGenericRefusals(String email, String wrongPasswordAnswer) {
        for (int i = 0; i < 7; i++) {
            ResponseEntity<String> refused = login(email, i == 6 ? SECOND_PASSWORD : "wrong");
            assertThat(refused.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
            assertThat(refused.getBody()).isEqualTo(wrongPasswordAnswer);
            assertThat(browser().post("/api/account/login", json(Map.of("email", email, "password", "wrong")))
                .getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        }
    }

    @Test
    void givenAnInvitationSentAgainOrCancelled_whenTheOldLinkIsOpened_thenItNoLongerWorks() {
        UUID second = invite("Socia", "socia@example.com");
        String first = sentToken();
        assertThat(confirm(owner, "/" + second + "/invitation").getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(problem(accept(first, SECOND_PASSWORD))).as("before the new email leaves").isEqualTo("INVALID_LINK");
        String last = sentToken();
        assertThat(last).isNotEqualTo(first);

        assertThat(confirm(owner, "/" + second + "/invitation/cancellation").getStatusCode())
            .isEqualTo(HttpStatus.NO_CONTENT);

        assertThat(problem(accept(last, SECOND_PASSWORD))).isEqualTo("INVALID_LINK");
        assertThat(db.queryForObject("select count(*) from app_user", Integer.class)).isOne();
    }

    @Test
    void givenWhatIsNotAllowed_whenInviting_thenTheProblemSaysWhyAndNothingIsCreated() {
        db.update("""
            insert into app_user (id, email, email_verified, password_hash, name, role, failed_login_attempts,
                                  created_at, updated_at)
            values (gen_random_uuid(), 'ana@example.com', true, null, 'Ana', 'CUSTOMER', 0, now(), now())
            """);

        assertThat(problem(inviting("Ana", "ana@example.com", OWNER_PASSWORD, owner.codes().peek())))
            .isEqualTo("EMAIL_OF_A_CUSTOMER");
        assertThat(problem(inviting("Ana", "owner@example.com", OWNER_PASSWORD, owner.codes().peek())))
            .isEqualTo("EMAIL_OF_AN_ADMINISTRATOR");
        assertThat(problem(inviting("Ana", "x@example.com", "wrong", owner.codes().peek()))).isEqualTo("WRONG_PASSWORD");
        assertThat(problem(inviting("Ana", "x@example.com", OWNER_PASSWORD, "000000"))).isEqualTo("INVALID_CODE");
        assertThat(db.queryForObject("select count(*) from app_user", Integer.class)).isEqualTo(2);
        assertThat(db.queryForObject("select count(*) from email_outbox", Integer.class)).isZero();

        invite("Dos", "dos@example.com");
        invite("Tres", "tres@example.com");
        assertThat(problem(inviting("Cuatro", "cuatro@example.com", OWNER_PASSWORD, owner.codes().peek())))
            .isEqualTo("LIMIT_REACHED");
    }

    @Test
    void givenTwoInvitationsForTheLastPlace_whenTheyArriveAtOnce_thenOnlyOneIsCreated() {
        Person socia = second();
        var one = CompletableFuture.supplyAsync(() -> owner.browser().post(LIST, invitation("A", "a@example.com",
            OWNER_PASSWORD, owner.codes().poll())));
        var other = CompletableFuture.supplyAsync(() -> socia.browser().post(LIST, invitation("B", "b@example.com",
            SECOND_PASSWORD, socia.codes().poll())));

        assertThat(List.of(one.join().getStatusCode(), other.join().getStatusCode()))
            .containsExactlyInAnyOrder(HttpStatus.CREATED, HttpStatus.CONFLICT);
        assertThat(db.queryForObject("select count(*) from app_user", Integer.class)).isEqualTo(3);
    }

    @Test
    void givenAnotherAdministratorAtWork_whenDisabled_thenItIsOutAtOnceAndItsNameStaysInActividad() {
        Person socia = second();
        UUID id = id("socia@example.com");

        assertThat(confirm(owner, "/" + id + "/deactivation").getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        assertThat(socia.browser().get(LIST).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(socia.browser().get(ME).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(login("socia@example.com", SECOND_PASSWORD).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(db.queryForMap("select admin_state, totp_secret from app_user where id = ?", id))
            .containsEntry("admin_state", "DISABLED").containsEntry("totp_secret", null);
        assertThat(db.queryForObject("select count(*) from admin_recovery_code where user_id = ?", Integer.class, id))
            .isZero();
        JsonNode entries = body(owner.browser().get("/api/admin/activity?area=ACCOUNT")).get("items");
        assertThat(entries.get(0).get("action").asText()).isEqualTo("ADMINISTRATOR_DISABLED");
        assertThat(entries.get(0).get("administrator").asText()).isEqualTo("Dueña");
        assertThat(entries.get(0).at("/subject/label").asText()).isEqualTo("Socia");
        assertThat(entries.findValuesAsText("administrator")).contains("Socia");
        assertThat(problem(confirm(owner, "/" + id("owner@example.com") + "/deactivation"))).isEqualTo("OWN_ACCOUNT");
    }

    @Test
    void givenASessionLeftOpenByASignInHalfwayThrough_whenItIsUsed_thenTheDatabaseStopsIt() {
        Person socia = second();
        db.update("""
            update app_user set admin_state = 'DISABLED', admin_slot = null, totp_secret = null, totp_enabled_at = null,
                                totp_last_step = null
            where email = 'socia@example.com'
            """);
        assertThat(db.queryForObject("select count(*) from spring_session where principal_name = ?", Integer.class,
            id("socia@example.com").toString())).as("the session is still there").isPositive();

        for (String path : List.of("/api/admin/orders", "/api/admin/activity", LIST)) {
            assertThat(socia.browser().get(path).getStatusCode()).as(path).isEqualTo(HttpStatus.UNAUTHORIZED);
        }
        assertThat(db.queryForObject("select count(*) from spring_session where principal_name = ?", Integer.class,
            id("socia@example.com").toString())).isZero();
        assertThat(owner.browser().get(ME).getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void givenTwoAdministratorsThatDisableEachOther_whenAtOnce_thenExactlyOneStaysActive() {
        Person socia = second();
        UUID ownerId = id("owner@example.com");
        UUID sociaId = id("socia@example.com");
        String ownerCode = owner.codes().poll();
        String sociaCode = socia.codes().poll();

        var one = CompletableFuture.supplyAsync(() -> owner.browser().post(LIST + "/" + sociaId + "/deactivation",
            confirmation(OWNER_PASSWORD, ownerCode)));
        var other = CompletableFuture.supplyAsync(() -> socia.browser().post(LIST + "/" + ownerId + "/deactivation",
            confirmation(SECOND_PASSWORD, sociaCode)));

        assertThat(List.of(one.join().getStatusCode(), other.join().getStatusCode()))
            .containsExactlyInAnyOrder(HttpStatus.NO_CONTENT, HttpStatus.UNAUTHORIZED);
        assertThat(db.queryForObject("select count(*) from app_user where admin_state = 'ACTIVE'", Integer.class))
            .isOne();
    }

    @Test
    void givenOneAdministratorLocked_whenTheOtherSignsIn_thenItWorksAsUsual() {
        Person socia = second();
        for (int i = 0; i < 5; i++) {
            login("owner@example.com", "wrong");
        }
        assertThat(login("owner@example.com", OWNER_PASSWORD).getStatusCode()).isEqualTo(HttpStatus.LOCKED);

        Browser again = browser();
        again.post("/api/admin/auth/login", json(Map.of("email", "socia@example.com", "password", SECOND_PASSWORD)));
        assertThat(again.post("/api/admin/auth/second-factor", json(Map.of("code", socia.codes().poll())))
            .getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(again.get("/api/admin/orders").getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void givenACustomerOrAVisitor_whenCallingTheRoutes_thenTheyAreRefused() {
        db.update("""
            insert into app_user (id, email, email_verified, password_hash, name, role, failed_login_attempts,
                                  created_at, updated_at)
            values (gen_random_uuid(), 'ana@example.com', true, ?, 'Ana', 'CUSTOMER', 0, now(), now())
            """, passwords.hash("ocho1234").value());
        Browser customer = browser();
        assertThat(customer.post("/api/account/login", json(Map.of("email", "ana@example.com", "password", "ocho1234")))
            .getStatusCode()).isEqualTo(HttpStatus.OK);
        String any = "/" + id("owner@example.com");
        for (var caller : Map.of(customer, HttpStatus.FORBIDDEN, browser(), HttpStatus.UNAUTHORIZED).entrySet()) {
            assertThat(caller.getKey().get(LIST).getStatusCode()).isEqualTo(caller.getValue());
            assertThat(caller.getKey().post(LIST, invitation("A", "a@example.com", "x", "1")).getStatusCode())
                .isEqualTo(caller.getValue());
            for (String path : List.of("/invitation", "/invitation/cancellation", "/deactivation")) {
                assertThat(caller.getKey().post(LIST + any + path, confirmation("x", "1")).getStatusCode()).as(path)
                    .isEqualTo(caller.getValue());
            }
        }
    }

    @Test
    void givenTheList_whenRead_thenItHasTheFiveFieldsOfEachAndNoSecret() {
        second();

        ResponseEntity<String> list = owner.browser().get(LIST);

        assertThat(body(list).get("limit").asInt()).isEqualTo(3);
        assertThat(body(list).get("administrators")).hasSize(2).allSatisfy(administrator ->
            assertThat(administrator.fieldNames()).toIterable()
                .containsExactlyInAnyOrder("id", "name", "email", "state", "you"));
        assertThat(body(list).at("/administrators/0/you").asBoolean()).isTrue();
        assertThat(body(list).at("/administrators/1/you").asBoolean()).isFalse();
        assertThat(list.getBody()).doesNotContain("bcrypt", "totp", "hash", "secret");
    }

    /** Without Connection: Tomcat adds it when it closes a connection that has served many requests, whatever they ask. */
    private static List<String> headerNames(ResponseEntity<String> response) {
        return response.getHeaders().keySet().stream().map(name -> name.toLowerCase(Locale.ROOT))
            .filter(name -> !name.equals("connection")).sorted().toList();
    }

    /** Invites, accepts and enrolls a second administrator, "Socia". */
    private Person second() {
        invite("Socia", "socia@example.com");
        assertThat(accept(sentToken(), SECOND_PASSWORD).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        return enrolled("socia@example.com", SECOND_PASSWORD);
    }

    private UUID invite(String name, String email) {
        ResponseEntity<String> invited = inviting(name, email, OWNER_PASSWORD, owner.codes().poll());
        assertThat(invited.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return UUID.fromString(body(invited).get("id").asText());
    }

    private ResponseEntity<String> inviting(String name, String email, String password, String code) {
        return owner.browser().post(LIST, invitation(name, email, password, code));
    }

    private ResponseEntity<String> confirm(Person actor, String path) {
        return actor.browser().post(LIST + path, confirmation(actor.password(), actor.codes().poll()));
    }

    private ResponseEntity<String> accept(String token, String password) {
        return browser().post(ACCEPT, json(Map.of("token", token, "password", password)));
    }

    private ResponseEntity<String> login(String email, String password) {
        return browser().post("/api/admin/auth/login", json(Map.of("email", email, "password", password)));
    }

    private Person enrolled(String email, String password) {
        Browser browser = browser();
        ResponseEntity<String> login = browser.post("/api/admin/auth/login",
            json(Map.of("email", email, "password", password)));
        assertThat(body(login).get("nextStep").asText()).isEqualTo("ENROLLMENT");
        String secret = body(browser.get("/api/admin/auth/enrollment")).get("secret").asText();
        JsonNode enrolled = body(browser.post("/api/admin/auth/enrollment", json(Map.of("code", appCode(secret)))));
        Deque<String> codes = new ArrayDeque<>();
        enrolled.get("recoveryCodes").forEach(code -> codes.add(code.asText()));
        return new Person(email, password, browser, codes);
    }

    private static String appCode(String secret) {
        try {
            return new DefaultCodeGenerator(HashingAlgorithm.SHA1, 6)
                .generate(secret, Instant.now().getEpochSecond() / 30);
        } catch (CodeGenerationException e) {
            throw new IllegalStateException(e);
        }
    }

    private Browser browser() {
        Browser fresh = new Browser(http);
        fresh.get("/api/health");
        return fresh;
    }

    /** Sends every email due, as the job does, and reads the token of the last one. */
    private String sentToken() {
        while (!(CurrentActor.callAsSystem(sendNextEmail::execute) instanceof SendNextEmail.Result.NoneDue)) {
            // next one
        }
        var link = LINK.matcher(resend.delivered().getLast().json().get("text").asText());
        assertThat(link.find()).as("the email carries the link").isTrue();
        return link.group(1);
    }

    private String state(UUID id) {
        return db.queryForObject("select admin_state from app_user where id = ?", String.class, id);
    }

    private UUID id(String email) {
        return db.queryForObject("select id from app_user where email = ?", UUID.class, email);
    }

    private String invitation(String name, String email, String password, String code) {
        return json(Map.of("name", name, "email", email, "currentPassword", password, "code", code));
    }

    private String confirmation(String password, String code) {
        return json(Map.of("currentPassword", password, "code", code));
    }

    private String problem(ResponseEntity<String> response) {
        return body(response).get("problem").asText();
    }

    private String json(Map<String, String> fields) {
        try {
            return json.writeValueAsString(fields);
        } catch (JsonProcessingException e) {
            throw new AssertionError(e);
        }
    }

    private JsonNode body(ResponseEntity<String> response) {
        try {
            return json.readTree(response.getBody());
        } catch (JsonProcessingException e) {
            throw new AssertionError(e);
        }
    }
}
