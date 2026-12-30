package com.pijamaparty.store.notifications.adapter.out.accounts;

import com.pijamaparty.store.accounts.api.AdministratorInvitationLinks;
import com.pijamaparty.store.accounts.api.AdministratorInvitationLinks.AdministratorInvitationLink;
import com.pijamaparty.store.notifications.adapter.out.mail.EmailWriter;
import com.pijamaparty.store.notifications.application.EmailComposer;
import com.pijamaparty.store.notifications.domain.EmailMessage;
import com.pijamaparty.store.notifications.domain.EmailType;
import com.pijamaparty.store.settings.api.StoreContact;
import java.net.URI;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.MessageSource;

/**
 * UC-51 (T-E8-56): the email that lets an invited administrator choose its password, with a link minted for this email, so
 * its 24 hours count from the sending. It never carries a password. An invitation cancelled or accepted gets none.
 */
class AdministratorInvitationComposer implements EmailComposer {

    /** The page of the invitation; the token goes in the fragment, which never reaches a server or its logs. */
    static final String INVITATION_PATH = "/admin/invitacion#";

    private final AdministratorInvitationLinks links;
    private final MessageSource messages;
    private final StoreContact contact;
    private final String publicUrl;

    AdministratorInvitationComposer(AdministratorInvitationLinks links, MessageSource messages, URI publicUrl,
                                    StoreContact contact) {
        this.links = links;
        this.messages = messages;
        this.contact = contact;
        this.publicUrl = publicUrl.toString().replaceAll("/+$", "");
    }

    @Override
    public EmailType type() {
        return EmailType.ADMIN_INVITATION;
    }

    @Override
    public Composition compose(UUID reference) {
        Optional<AdministratorInvitationLink> found = links.issue(reference);
        if (found.isEmpty()) {
            return new Composition.Gone();
        }
        AdministratorInvitationLink link = found.get();
        String url = publicUrl + INVITATION_PATH + link.token().value();
        var writer = new AccountEmailWriter(messages, URI.create(publicUrl), contact.contact());
        String subject = writer.message("notifications.admin-invitation.subject");
        String name = EmailWriter.firstName(link.name());
        writer.heading(name.isEmpty() ? writer.message("notifications.admin-invitation.greeting-without-name")
                : writer.message("notifications.admin-invitation.greeting", name))
            .paragraph(writer.message("notifications.admin-invitation.intro"))
            .link(writer.message("notifications.admin-invitation.link"),
                writer.message("notifications.admin-invitation.button"), url)
            .paragraph(writer.message("notifications.admin-invitation.expiry"))
            .paragraph(writer.message("notifications.admin-invitation.not-you"));
        return new Composition.Composed(new EmailMessage(link.email(), subject, writer.html(), writer.text()));
    }
}
