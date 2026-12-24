package com.pijamaparty.store.notifications.adapter.out.mail;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.settings.api.StoreContact.Contact;
import java.net.URI;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.context.support.ResourceBundleMessageSource;

/** T-E3-33: the footer of every email, with the store's contact as set in "Datos de la tienda" (UC-36). */
class EmailWriterTest {

    private static final URI SHOP = URI.create("https://pijamaparty.example/");
    private static final Contact ALL = new Contact(Optional.of("hola@pijamaparty.example"),
        Optional.of("5493424000000"), Optional.of("https://www.instagram.com/pijamaparty"),
        Optional.of("https://www.facebook.com/pijamaparty"), Optional.of("https://www.tiktok.com/@pijamaparty"));

    /** The parts of every email, and nothing else. */
    private static final class Writer extends EmailWriter<Writer> {

        Writer(Contact contact) {
            super(messages(), SHOP, contact);
        }

        @Override
        protected Writer self() {
            return this;
        }
    }

    private static ResourceBundleMessageSource messages() {
        var messages = new ResourceBundleMessageSource();
        messages.setBasename("messages");
        messages.setDefaultEncoding("UTF-8");
        messages.setFallbackToSystemLocale(false);
        return messages;
    }

    private static Writer written(Contact contact) {
        return new Writer(contact).paragraph("Hola");
    }

    @Test
    void givenEveryContactSet_whenWritten_thenTheFooterIsOneRowEndingWithTheStoreByName() {
        String html = written(ALL).html();
        String muted = " style=\"color:#7a6a66;text-decoration:none\">";

        assertThat(html).contains("<a href=\"https://wa.me/5493424000000\"" + muted + "WhatsApp</a>"
            + " · <a href=\"mailto:hola@pijamaparty.example\"" + muted + "Email</a>"
            + " · <a href=\"https://www.instagram.com/pijamaparty\"" + muted + "Instagram</a>"
            + " · <a href=\"https://www.facebook.com/pijamaparty\"" + muted + "Facebook</a>"
            + " · <a href=\"https://www.tiktok.com/@pijamaparty\"" + muted + "TikTok</a>"
            + " · <a href=\"https://pijamaparty.example\"" + muted + "Ir a la tienda</a>");
        assertThat(html.indexOf("Pijama Party · Santa Fe")).isLessThan(html.indexOf("wa.me"));
        // Neither the number nor the raw address is shown: the row only names where each link goes.
        assertThat(html).doesNotContain("+54 9 3424000000", ">pijamaparty.example</a>", ">hola@pijamaparty.example<");
    }

    @Test
    void givenEveryContactSet_whenWritten_thenThePlainTextListsThemOnePerLine() {
        assertThat(written(ALL).text()).isEqualTo("""
            Hola

            --
            Pijama Party · Santa Fe
            WhatsApp: +54 9 3424000000 (https://wa.me/5493424000000)
            Email: hola@pijamaparty.example
            Instagram: https://www.instagram.com/pijamaparty
            Facebook: https://www.facebook.com/pijamaparty
            TikTok: https://www.tiktok.com/@pijamaparty
            https://pijamaparty.example
            """);
    }

    @Test
    void givenNoContact_whenWritten_thenTheFooterIsTheNameAndTheStoreLinkAsBefore() {
        Writer writer = written(Contact.NONE);

        assertThat(writer.html()).contains("Pijama Party · Santa Fe<br><a href=\"https://pijamaparty.example\" "
                + "style=\"color:#7a6a66;text-decoration:none\">Ir a la tienda</a></td>")
            .doesNotContain("wa.me", "mailto:", "Instagram");
        assertThat(writer.text()).isEqualTo("Hola\n\n--\nPijama Party · Santa Fe\nhttps://pijamaparty.example\n");
    }

    @Test
    void givenOnlyTheEmail_whenWritten_thenTheRowIsTheEmailAndTheStore() {
        String html = written(new Contact(Optional.of("hola@pijamaparty.example"), Optional.empty(), Optional.empty(),
            Optional.empty(), Optional.empty())).html();

        assertThat(html).contains("Pijama Party · Santa Fe<br><a href=\"mailto:hola@pijamaparty.example\"",
            ">Email</a> · <a href=\"https://pijamaparty.example\"").doesNotContain("<br><br>");
    }

    @Test
    void givenAKickerAndAHeading_whenWritten_thenTheKickerIsInCapitalsAboveTheSerifHeading() {
        Writer writer = new Writer(Contact.NONE).kicker("Pago confirmado · Pedido #7").heading("¡Hola, Ana!");
        String html = writer.html();

        assertThat(html).contains("PAGO CONFIRMADO · PEDIDO #7", "¡Hola, Ana!");
        assertThat(html.indexOf("PAGO CONFIRMADO")).isLessThan(html.indexOf("¡Hola, Ana!"));
        assertThat(writer.text()).startsWith("PAGO CONFIRMADO · PEDIDO #7\n\n¡Hola, Ana!\n\n");
    }

    @Test
    void givenALink_whenWritten_thenTheButtonIsAPill() {
        String html = new Writer(Contact.NONE).link("Mirá tu pedido.", "Ver mi pedido", "https://pijamaparty.example/p")
            .html();

        assertThat(html).contains("border-radius:9999px", "href=\"https://pijamaparty.example/p\"", ">Ver mi pedido</a>");
    }

    @Test
    void givenAButtonAndItsPlainAddress_whenWritten_thenBothOpenTheSameAddressAndTheTextGivesItOnce() {
        String url = "https://pijamaparty.example/p#a&b";
        Writer writer = new Writer(Contact.NONE).button("Verificar", url).hairline().plainAddress("Copiá:", url);

        assertThat(writer.html().split("href=\"https://pijamaparty\\.example/p#a&amp;b\"", -1)).hasSize(3);
        assertThat(writer.html()).contains("word-break:break-all", "border-top:1px solid #f0dcd0");
        assertThat(writer.text().split("https://pijamaparty\\.example/p#a&b", -1)).hasSize(2);
    }

    @Test
    void givenACompactHeader_whenWritten_thenTheLogoIsFifteenPercentSmallerAndTheOtherEmailsKeepTheirs() {
        assertThat(new Writer(Contact.NONE).compactHeader().html()).contains("/email/logo.png\" width=\"119\"");
        assertThat(new Writer(Contact.NONE).html()).contains("/email/logo.png\" width=\"140\"");
    }

    @Test
    void givenAValueWithMarkup_whenWritten_thenTheHtmlEscapesIt() {
        String html = written(new Contact(Optional.of("a\"b@x.example"), Optional.empty(),
            Optional.of("https://www.instagram.com/<b>x"), Optional.empty(), Optional.empty())).html();

        assertThat(html).contains("mailto:a&quot;b@x.example", "https://www.instagram.com/&lt;b&gt;x")
            .doesNotContain("<b>x");
    }

    @Test
    void givenANumberOfThirteenDigits_whenShown_thenItReadsAsTheStorefrontShowsIt() {
        assertThat(EmailWriter.displayWhatsApp("5493424000000")).isEqualTo("+54 9 3424000000");
    }
}
