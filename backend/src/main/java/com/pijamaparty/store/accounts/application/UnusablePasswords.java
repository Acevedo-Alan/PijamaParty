package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.accounts.domain.PasswordHash;
import com.pijamaparty.store.platform.application.TokenGenerator;
import org.springframework.stereotype.Component;

/** UC-51: the password of an administrator that cannot enter: random, hashed and forgotten. */
@Component
class UnusablePasswords {

    private final TokenGenerator tokens;
    private final PasswordHasher passwords;

    UnusablePasswords(TokenGenerator tokens, PasswordHasher passwords) {
        this.tokens = tokens;
        this.passwords = passwords;
    }

    PasswordHash next() {
        return passwords.hash(tokens.newToken());
    }
}
