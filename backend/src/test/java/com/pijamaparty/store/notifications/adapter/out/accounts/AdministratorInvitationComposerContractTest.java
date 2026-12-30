package com.pijamaparty.store.notifications.adapter.out.accounts;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.notifications.application.EmailComposer.Composition;
import com.pijamaparty.store.notifications.application.EmailComposerContractTest;
import com.pijamaparty.store.notifications.domain.EmailMessage;
import com.pijamaparty.store.notifications.domain.EmailType;
import com.pijamaparty.store.platform.application.InMemoryTokenGenerator;
import com.pijamaparty.store.settings.api.StoreContact;
import java.net.URI;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.context.support.ResourceBundleMessageSource;

/** UC-51 (T-E8-56): the email that lets an invited administrator choose its password. */
class AdministratorInvitationComposerContractTest extends EmailComposerContractTest<AdministratorInvitationComposer> {

    private final InMemoryAdministratorInvitationLinks links = new InMemoryAdministratorInvitationLinks();

    @Override
    protected AdministratorInvitationComposer createSubject() {
        var messages = new ResourceBundleMessageSource();
        messages.setBasename("messages");
        messages.setDefaultEncoding("UTF-8");
        messages.setFallbackToSystemLocale(false);
        return new AdministratorInvitationComposer(links, messages, URI.create("https://pijamaparty.example/"),
            () -> StoreContact.Contact.NONE);
    }

    @Override
    protected EmailType expectedType() {
        return EmailType.ADMIN_INVITATION;
    }

    @Override
    protected UUID existingReference() {
        return links.invite("ana@example.com", "Ana Pérez");
    }

    @Test
    void givenAnInvitation_whenComposed_thenItGetsAFreshLinkInTheFragmentAndNoPassword() {
        UUID invited = links.invite("ana@example.com", "Ana Pérez");

        EmailMessage message = ((Composition.Composed) subject.compose(invited)).message();

        assertThat(message.to()).isEqualTo("ana@example.com");
        assertThat(message.subject()).isEqualTo("Te invitaron a administrar Pijama Party");
        String link = "https://pijamaparty.example/admin/invitacion#" + InMemoryTokenGenerator.nth(1);
        for (String body : new String[] {message.text(), message.html()}) {
            assertThat(body).contains("¡Hola, Ana!", link, "24 horas", "ignorá este correo");
        }
    }

    @Test
    void givenTheNameOfTheInvitation_whenComposed_thenItGreetsWithItAndWithoutOneInANeutralWay() {
        assertThat(greetingOf("Lucía Fernández")).isEqualTo("¡Hola, Lucía!");
        assertThat(greetingOf("  Bruno ")).isEqualTo("¡Hola, Bruno!");
        assertThat(greetingOf(" ")).isEqualTo("¡Hola!");
    }

    /** The first line of the plain text, which the HTML has too. */
    private String greetingOf(String name) {
        EmailMessage message = ((Composition.Composed) subject.compose(links.invite("ana@example.com", name))).message();
        String greeting = message.text().lines().findFirst().orElseThrow();
        assertThat(message.html()).contains(greeting);
        return greeting;
    }

    @Test
    void givenTheSameInvitation_whenComposedAgain_thenTheNewEmailCarriesANewLink() {
        UUID invited = links.invite("ana@example.com", "Ana");

        EmailMessage first = ((Composition.Composed) subject.compose(invited)).message();
        EmailMessage second = ((Composition.Composed) subject.compose(invited)).message();

        assertThat(first.text()).contains(InMemoryTokenGenerator.nth(1));
        assertThat(second.text()).contains(InMemoryTokenGenerator.nth(2)).doesNotContain(InMemoryTokenGenerator.nth(1));
    }
}
