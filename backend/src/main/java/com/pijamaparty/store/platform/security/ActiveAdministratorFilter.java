package com.pijamaparty.store.platform.security;

import com.pijamaparty.store.platform.domain.Role;
import com.pijamaparty.store.platform.domain.UserId;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Optional;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * UC-51: a session of an administrator that is no longer active ends here, before the authorization of the request,
 * which goes on as a visitor's: the back office answers {@code 401}. Disabling already ends its sessions; this also
 * stops one opened by a sign-in that was halfway through.
 */
final class ActiveAdministratorFilter extends OncePerRequestFilter {

    private static final String ADMIN = SessionActorResolver.AUTHORITY_PREFIX + Role.ADMIN.name();

    private final ActiveAdministrators administrators;

    ActiveAdministratorFilter(ActiveAdministrators administrators) {
        this.administrators = administrators;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
        throws ServletException, IOException {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (isAdministrator(authentication)
            && userId(authentication).filter(administrators::isActive).isEmpty()) {
            SecurityContextHolder.clearContext();
            var session = request.getSession(false);
            if (session != null) {
                session.invalidate();
            }
        }
        chain.doFilter(request, response);
    }

    private static boolean isAdministrator(Authentication authentication) {
        return authentication != null && authentication.isAuthenticated()
            && authentication.getAuthorities().stream().anyMatch(authority -> ADMIN.equals(authority.getAuthority()));
    }

    private static Optional<UserId> userId(Authentication authentication) {
        try {
            return Optional.of(UserId.of(UUID.fromString(authentication.getName())));
        } catch (IllegalArgumentException notAUserId) {
            return Optional.empty();
        }
    }
}
