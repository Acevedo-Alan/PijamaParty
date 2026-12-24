package com.pijamaparty.store.settings.domain;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

/**
 * UC-36, RNF-30.2, RNF-30.3: a link of the footer to a page of the Argentine State. Its host is under a domain of its
 * target, it has something after the host (a path or a query) and no user info or port, and it has at most 300
 * characters, so it can never send shoppers to another site.
 */
public record OfficialLink(Target target, String url) {

    public static final int MAX_LENGTH = 300;

    /** Where each link may lead. Any host of the State for the consumer pages: their addresses change with the offices. */
    public enum Target {
        /** The form's QR addresses ({@code http://qr.afip.gob.ar/?qr=...}) do not answer over https. */
        DATA_FISCAL(Set.of("http", "https"), List.of("afip.gob.ar", "arca.gob.ar")),
        CONSUMER_DEFENSE(Set.of("https"), List.of("gob.ar")),
        FEDERAL_CLAIMS(Set.of("https"), List.of("gob.ar"));

        private final Set<String> schemes;
        private final List<String> domains;

        Target(Set<String> schemes, List<String> domains) {
            this.schemes = schemes;
            this.domains = domains;
        }

        private boolean has(String host) {
            return domains.stream().anyMatch(domain -> host.endsWith("." + domain));
        }
    }

    public OfficialLink {
        Objects.requireNonNull(target, "target");
        Objects.requireNonNull(url, "url");
        if (!valid(target, url)) {
            throw new IllegalArgumentException("not a link to " + target);
        }
    }

    /** The link trimmed, or empty when it breaks the rule of its target. */
    public static Optional<OfficialLink> parse(Target target, String typed) {
        Objects.requireNonNull(target, "target");
        String url = Objects.requireNonNullElse(typed, "").strip();
        return valid(target, url) ? Optional.of(new OfficialLink(target, url)) : Optional.empty();
    }

    private static boolean valid(Target target, String url) {
        if (url.isEmpty() || url.length() > MAX_LENGTH) {
            return false;
        }
        URI uri;
        try {
            uri = new URI(url);
        } catch (URISyntaxException e) {
            return false;
        }
        String scheme = uri.getScheme();
        String host = uri.getHost();
        if (scheme == null || host == null || uri.getRawUserInfo() != null || uri.getPort() != -1) {
            return false;
        }
        // Exactly the scheme, "://", the host and "/": nothing a browser would read otherwise.
        String start = scheme + "://" + host + "/";
        return target.schemes.contains(scheme.toLowerCase(Locale.ROOT))
            && target.has(host.toLowerCase(Locale.ROOT))
            && url.startsWith(start)
            && (uri.getRawPath().length() > 1 || (uri.getRawQuery() != null && !uri.getRawQuery().isEmpty()));
    }
}
