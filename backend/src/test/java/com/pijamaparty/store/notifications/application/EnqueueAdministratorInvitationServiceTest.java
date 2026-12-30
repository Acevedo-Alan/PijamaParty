package com.pijamaparty.store.notifications.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.notifications.application.EnqueueAdministratorInvitation.Command;
import com.pijamaparty.store.notifications.application.EnqueueAdministratorInvitation.Result;
import com.pijamaparty.store.notifications.domain.EmailType;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** UC-51 (T-E8-56): an administrator was invited. */
class EnqueueAdministratorInvitationServiceTest {

    private static final Instant NOW = Instant.parse("2026-10-16T15:00:00Z");

    private final InMemoryEmailOutbox outbox = new InMemoryEmailOutbox();
    private final EnqueueAdministratorInvitationService service =
        new EnqueueAdministratorInvitationService(outbox, Clock.fixed(NOW, ZoneOffset.UTC));
    private final UUID administrator = UUID.randomUUID();

    @Test
    void givenAnInvitation_whenEnqueued_thenItsEmailIsDueAtOnce() {
        assertThat(service.execute(new Command(administrator))).isEqualTo(new Result.Enqueued(1));

        assertThat(outbox.versions(EmailType.ADMIN_INVITATION, administrator)).singleElement().satisfies(email -> {
            assertThat(email.status()).isEqualTo("PENDING");
            assertThat(email.nextAttemptAt()).isEqualTo(NOW);
        });
    }

    @Test
    void givenAnInvitationNotSentYet_whenItIsSentAgain_thenTheWaitingOneTakesIt() {
        service.execute(new Command(administrator));

        assertThat(service.execute(new Command(administrator))).isEqualTo(new Result.PendingTakesIt());
        assertThat(outbox.versions(EmailType.ADMIN_INVITATION, administrator)).hasSize(1);
    }

    @Test
    void givenTheInvitationWasSent_whenItIsSentAgain_thenANewVersionIsDue() {
        service.execute(new Command(administrator));
        outbox.sent(outbox.lockNextDue(NOW).orElseThrow().id(), "re_sent", NOW);
        var later = new EnqueueAdministratorInvitationService(outbox,
            Clock.fixed(NOW.plus(Duration.ofHours(1)), ZoneOffset.UTC));

        assertThat(later.execute(new Command(administrator))).isEqualTo(new Result.Enqueued(2));
        assertThat(outbox.versions(EmailType.ADMIN_INVITATION, administrator)).hasSize(2);
    }
}
