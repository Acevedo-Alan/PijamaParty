package com.pijamaparty.store.notifications.adapter.out.mail;

import com.pijamaparty.store.settings.api.StoreContact.Contact;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import org.springframework.context.MessageSource;
import org.springframework.web.util.HtmlUtils;

/**
 * Writes the body of an email twice, as HTML and as plain text, with the texts of {@code messages.properties} in
 * Spanish (Argentina). Everything given to it is escaped in the HTML. Each kind of email adds its own parts in a
 * subclass. Not thread-safe: one writer per email.
 *
 * <p>The HTML is the store's receipt layout (T-E3-33, T-E3-35): a header with the logo, one white card and a one-line
 * footer, so an email only writes the card's content. Tables and inline styles only, because email clients drop
 * {@code <style>}, web fonts and CSS variables; each background is also given as {@code bgcolor}, which clients that
 * recolor an email for dark mode leave alone more often. The colors are the storefront's tokens ({@code
 * styles/tokens.css}).
 *
 * @param <W> the subclass, so the calls chain through its own parts too
 */
public abstract class EmailWriter<W extends EmailWriter<W>> {

    public static final Locale CUSTOMER_LOCALE = Locale.forLanguageTag("es-AR");

    /** Where the storefront serves the logo as a PNG, relative to its origin (the frontend's {@code public/email}). */
    public static final String LOGO_PATH = "/email/logo.png";
    /** T-E3-37: the baroque floral flourish under the logo, and the filigree divider (frontend/public/email). */
    public static final String FLOURISH_PATH = "/email/flourish.png";
    public static final String DIVIDER_PATH = "/email/divider.png";

    /** The page behind the card, {@code --bg}. */
    protected static final String PAGE = "#fff8f0";
    /** The card, {@code --surface}. */
    protected static final String CARD = "#ffffff";
    /** The text, {@code --ink}. */
    protected static final String INK = "#4a3a3a";
    /** The secondary text, {@code --ink-soft}. */
    protected static final String INK_SOFT = "#7a6a66";
    /** Buttons, the label above the heading and the total, {@code --accent-hover}: 5.7:1 with white. */
    protected static final String ACCENT = "#a83f57";
    /** The separators, {@code --line}. */
    protected static final String LINE = "#f0dcd0";
    /** The panels, {@code --peach-soft}. */
    protected static final String PANEL = "#ffede3";

    private static final String SANS = "font-family:Arial,Helvetica,sans-serif";
    /** Only the heading of each email (its greeting) and the logo's alternative text. */
    private static final String SERIF = "font-family:Georgia,'Times New Roman',serif";

    private static final int LOGO_WIDTH = 140;
    /** 15 % smaller (T-E3-39). */
    private static final int COMPACT_LOGO_WIDTH = 119;

    private final MessageSource messages;
    private final String publicUrl;
    private final Contact contact;
    private final StringBuilder html = new StringBuilder();
    private final StringBuilder text = new StringBuilder();
    private boolean compactHeader;

    /**
     * @param publicUrl the storefront's origin ({@code store.public-url}), where the logo and the footer link point
     * @param contact   the store's contact from "Datos de la tienda" (UC-36), read for this email, for the footer
     */
    protected EmailWriter(MessageSource messages, URI publicUrl, Contact contact) {
        this.messages = messages;
        this.publicUrl = publicUrl.toString().replaceAll("/+$", "");
        this.contact = contact;
    }

    protected abstract W self();

    /** The first word of the name, for the greeting. */
    public static String firstName(String name) {
        return name.strip().split("\s+", 2)[0];
    }

    public String message(String key, Object... arguments) {
        return messages.getMessage(key, arguments, CUSTOMER_LOCALE);
    }

    /**
     * T-E3-39: a smaller logo and less room around it, for an email whose button must show on a phone without
     * scrolling.
     */
    public W compactHeader() {
        compactHeader = true;
        return self();
    }

    /** The small label above the heading, in capitals: what the email is, and which order it is about. */
    public W kicker(String content) {
        String capitals = content.toUpperCase(CUSTOMER_LOCALE);
        html.append("<p style=\"margin:0 0 12px;font-size:11px;line-height:1.4;font-weight:bold;")
            .append("letter-spacing:0.14em;text-transform:uppercase;color:").append(ACCENT).append("\">")
            .append(escape(capitals)).append("</p>\n");
        text.append(capitals).append("\n\n");
        return self();
    }

    /** The email's greeting or title, in the serif. */
    public W heading(String content) {
        html.append("<h1 style=\"margin:0 0 18px;").append(SERIF)
            .append(";font-size:26px;line-height:1.25;font-weight:normal;color:").append(INK).append("\">")
            .append(escape(content)).append("</h1>\n");
        text.append(content).append("\n\n");
        return self();
    }

    public W paragraph(String content) {
        html.append("<p style=\"margin:0 0 18px\">").append(escape(content)).append("</p>\n");
        text.append(content).append("\n\n");
        return self();
    }

    /** A quiet line, smaller and in the soft ink, for what the reader does not need to act on. */
    public W note(String content) {
        html.append("<p style=\"margin:0 0 18px;font-size:13px;color:").append(INK_SOFT).append("\">")
            .append(escape(content)).append("</p>\n");
        text.append(content).append("\n\n");
        return self();
    }

    /** A label and the lines that follow it, kept together in a soft panel. */
    public W block(String label, List<String> lines) {
        html.append("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" ")
            .append("style=\"margin:0 0 18px\"><tr><td bgcolor=\"").append(PANEL).append("\" style=\"background:")
            .append(PANEL).append(";border-radius:8px;padding:14px 18px\"><strong>").append(escape(label))
            .append("</strong><br>")
            .append(String.join("<br>", lines.stream().map(EmailWriter::escape).toList())).append("</td></tr></table>\n");
        text.append(label).append('\n').append(String.join("\n", lines)).append("\n\n");
        return self();
    }

    /** A pill button in the HTML; in the text, the explanation and then the bare address. */
    public W link(String explanation, String button, String url) {
        html.append("<p style=\"margin:0 0 14px;text-align:center\">").append(escape(explanation)).append("</p>\n")
            .append("<table role=\"presentation\" align=\"center\" cellpadding=\"0\" cellspacing=\"0\" style=\"margin:0 auto 24px\">")
            .append("<tr><td align=\"center\" bgcolor=\"").append(ACCENT).append("\" style=\"background:").append(ACCENT)
            .append(";border-radius:9999px\"><a href=\"").append(escape(url))
            .append("\" style=\"display:inline-block;padding:14px 32px;border-radius:9999px;color:#ffffff;")
            .append("font-weight:bold;text-decoration:none\">").append(escape(button)).append("</a></td></tr></table>\n");
        text.append(explanation).append('\n').append(url).append("\n\n");
        return self();
    }

    /** The pill button alone, for a paragraph above that already says what it is for; in the text, its name and address. */
    public W button(String button, String url) {
        html.append("<table role=\"presentation\" align=\"center\" cellpadding=\"0\" cellspacing=\"0\" ")
            .append("style=\"margin:0 auto\"><tr><td align=\"center\" style=\"padding:6px 0 26px\">")
            .append(pill(button, url)).append("</td></tr></table>\n");
        text.append(button).append(":\n").append(url).append("\n\n");
        return self();
    }

    /** A 1 px warm line between what the reader must do and the small print; nothing in the plain text. */
    public W hairline() {
        html.append("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\"><tr><td height=\"1\" ")
            .append("style=\"border-top:1px solid ").append(LINE)
            .append(";font-size:1px;line-height:1px;padding:0 0 16px\">&nbsp;</td></tr></table>\n");
        return self();
    }

    /**
     * The button's address written out, for a client whose button does not work; it breaks anywhere, so it never widens
     * a phone's screen. Nothing in the plain text, where {@link #button} already gives the address.
     */
    public W plainAddress(String explanation, String url) {
        String address = escape(url);
        html.append("<p style=\"margin:0;font-size:12px;line-height:1.5;color:").append(INK_SOFT).append("\">")
            .append(escape(explanation)).append("<br><a href=\"").append(address).append("\" style=\"color:")
            .append(ACCENT).append(";text-decoration:underline;word-break:break-all;overflow-wrap:anywhere\">")
            .append(address).append("</a></p>\n");
        return self();
    }

    private static String pill(String button, String url) {
        return "<table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\"><tr><td align=\"center\" bgcolor=\"" + ACCENT
            + "\" style=\"background:" + ACCENT + ";border-radius:9999px\"><a href=\"" + escape(url)
            + "\" style=\"display:inline-block;padding:14px 32px;border-radius:9999px;color:#ffffff;font-weight:bold;"
            + "text-decoration:none\">" + escape(button) + "</a></td></tr></table>";
    }

    /** The filigree across the card, to set the closing words apart; nothing in the plain text. */
    public W divider() {
        html.append("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" ")
            .append("style=\"margin:0 0 18px\"><tr><td align=\"center\">").append(ornament(DIVIDER_PATH, 360))
            .append("</td></tr></table>\n");
        return self();
    }

    /** A decorative image of the store (T-E3-37): empty alternative text, so skipping images loses nothing. */
    private String ornament(String path, int width) {
        return "<img src=\"" + escape(publicUrl) + path + "\" width=\"" + width
            + "\" alt=\"\" style=\"display:block;margin:0 auto;border:0;height:auto;max-width:100%\">";
    }

    public String html() {
        String shop = escape(publicUrl);
        String name = escape(message("notifications.layout.name"));
        // With images blocked, or a logo that does not load, the alternative text takes the link's and the image's
        // own style: the store's name in the accent color and the serif, not the client's blue underlined link.
        String logoStyle = SERIF + ";font-size:22px;line-height:1.3;color:" + ACCENT + ";text-decoration:none";
        String pagePadding = compactHeader ? "14px 12px 28px" : "28px 12px";
        String logoPadding = compactHeader ? "0 0 2px" : "0 0 6px";
        String flourishPadding = compactHeader ? "0 0 10px" : "0 0 22px";
        String cardPadding = compactHeader ? "24px 24px" : "32px 28px";
        int logoWidth = compactHeader ? COMPACT_LOGO_WIDTH : LOGO_WIDTH;
        int flourishWidth = compactHeader ? 240 : 300;
        return "<!DOCTYPE html>\n<html lang=\"es\">\n<head><meta charset=\"utf-8\">"
            + "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
            + "<meta name=\"color-scheme\" content=\"light\"><meta name=\"supported-color-schemes\" content=\"light\">"
            + "<title>" + name + "</title></head>\n"
            + "<body bgcolor=\"" + PAGE + "\" style=\"margin:0;padding:0;background:" + PAGE + "\">\n"
            + "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" bgcolor=\"" + PAGE
            + "\" style=\"background:" + PAGE + "\"><tr><td align=\"center\" style=\"padding:" + pagePadding + "\">\n"
            + "<table role=\"presentation\" width=\"600\" cellpadding=\"0\" cellspacing=\"0\" "
            + "style=\"width:100%;max-width:600px\">\n"
            + "<tr><td align=\"center\" style=\"padding:" + logoPadding + ";" + logoStyle + "\"><a href=\"" + shop
            + "\" style=\"" + logoStyle + "\"><img src=\"" + shop + LOGO_PATH + "\" width=\"" + logoWidth + "\" alt=\"" + name
            + "\" style=\"display:block;margin:0 auto;border:0;height:auto;" + logoStyle + "\"></a></td></tr>\n"
            + "<tr><td align=\"center\" style=\"padding:" + flourishPadding + "\">"
            + ornament(FLOURISH_PATH, flourishWidth) + "</td></tr>\n"
            + "<tr><td bgcolor=\"" + CARD + "\" style=\"background:" + CARD + ";border:1px solid " + LINE
            + ";border-radius:12px;padding:" + cardPadding + ";" + SANS + ";font-size:15px;line-height:1.55;color:" + INK
            + "\">\n" + html + "</td></tr>\n"
            + "<tr><td align=\"center\" style=\"padding:20px 12px 0;" + SANS + ";font-size:12px;line-height:1.7;color:"
            + INK_SOFT + "\">" + escape(message("notifications.layout.footer")) + "<br>" + linksRow() + "</td></tr>\n"
            + "</table>\n</td></tr></table>\n</body>\n</html>\n";
    }

    public String text() {
        StringBuilder footer = new StringBuilder(message("notifications.layout.footer")).append('\n');
        for (FooterLink link : reachLinks()) {
            footer.append(link.textLine()).append('\n');
        }
        for (FooterLink link : networkLinks()) {
            footer.append(link.textLine()).append('\n');
        }
        return text.toString().strip() + "\n\n--\n" + footer + publicUrl + "\n";
    }

    /** {@code 5493424000000} as {@code +54 9 3424000000}, as the storefront's footer shows it. */
    static String displayWhatsApp(String digits) {
        return "+" + digits.substring(0, 2) + " " + digits.substring(2, 3) + " " + digits.substring(3);
    }

    /** A link of the footer: its text in the HTML, its line in the plain text and its address. */
    private record FooterLink(String label, String textLine, String href) {
    }

    /** How to reach the store: WhatsApp, then the email; each only when set. */
    private List<FooterLink> reachLinks() {
        List<FooterLink> links = new ArrayList<>();
        contact.whatsAppNumber().ifPresent(digits -> {
            String name = message("notifications.layout.whatsapp");
            String shown = displayWhatsApp(digits);
            String href = "https://wa.me/" + digits;
            links.add(new FooterLink(name, name + ": " + shown + " (" + href + ")", href));
        });
        String emailName = message("notifications.layout.email");
        contact.email().ifPresent(email -> links.add(
            new FooterLink(emailName, emailName + ": " + email, "mailto:" + email)));
        return links;
    }

    /** The social networks, named by their network; each only when set. */
    private List<FooterLink> networkLinks() {
        List<FooterLink> links = new ArrayList<>();
        network(links, "notifications.layout.instagram", contact.instagramUrl());
        network(links, "notifications.layout.facebook", contact.facebookUrl());
        network(links, "notifications.layout.tiktok", contact.tiktokUrl());
        return links;
    }

    private void network(List<FooterLink> links, String key, Optional<String> url) {
        url.ifPresent(href -> {
            String name = message(key);
            links.add(new FooterLink(name, name + ": " + href, href));
        });
    }

    /**
     * One row of links separated by " · ": the contact, the networks (each only when set) and last the way back to the
     * store, named, never as the raw address. Muted and without a forced underline.
     */
    private String linksRow() {
        List<FooterLink> links = new ArrayList<>(reachLinks());
        links.addAll(networkLinks());
        links.add(new FooterLink(message("notifications.layout.shop"), "", publicUrl));
        return String.join(" · ", links.stream()
            .map(link -> "<a href=\"" + escape(link.href()) + "\" style=\"color:" + INK_SOFT
                + ";text-decoration:none\">" + escape(link.label()) + "</a>")
            .toList());
    }

    /** HTML already escaped by the subclass. */
    protected void appendHtml(String content) {
        html.append(content);
    }

    protected void appendText(String content) {
        text.append(content);
    }

    protected static String escape(String content) {
        return HtmlUtils.htmlEscape(content, "UTF-8");
    }
}
