package com.pijamaparty.store.accounts.domain;

import com.pijamaparty.store.platform.domain.UserId;
import java.time.Duration;
import java.time.Instant;
import java.util.Objects;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * A customer or an administrator. Owns the sign-in lock rule of UC-04, which UC-19 applies to customers too: 5
 * consecutive failures lock the account for 15 minutes. Only consecutive failures count (a successful sign-in resets
 * them), and the failure that locks also resets the counter, so after the lock there are 5 attempts again. A wrong
 * second-factor code is a failure too. The administrator's second factor (T-E1-16) accepts each code once.
 */
public final class User {

    public static final int MAX_CONSECUTIVE_FAILURES = 5;
    public static final Duration LOCK_DURATION = Duration.ofMinutes(15);
    /** 00-dominio-y-reglas.md, maximum lengths. */
    public static final int MAX_NAME_LENGTH = 100;
    /** UC-21: digits only, as the order's phone (UC-13) and the check of {@code app_user.phone} (V29). */
    private static final Pattern PHONE = Pattern.compile("[0-9]{8,15}");
    /** UC-40: what the customer may type between the digits, dropped as the order's phone does (UC-13). */
    private static final Pattern PHONE_SEPARATORS = Pattern.compile("[\\s+\\-()]");

    /** UC-40: the outcome of the customer setting its own phone. */
    public sealed interface PhoneOutcome {

        /** @param phone the stored digits: personal data, never logged */
        record Changed(String phone) implements PhoneOutcome {

            @Override
            public String toString() {
                return "Changed[***]";
            }
        }

        /** Not 8 to 15 digits once the separators are dropped: nothing changes. */
        record Invalid() implements PhoneOutcome {}
    }

    private final UserId id;
    private final Email email;
    private boolean emailVerified;
    private PasswordHash passwordHash;
    private final String name;
    private String phone;
    private final UserRole role;
    private int failedSignInAttempts;
    private Instant lockedUntil;
    private SecondFactor secondFactor;
    private AdministratorState administratorState;
    private final Instant createdAt;
    private Instant updatedAt;

    private User(UserId id, Email email, boolean emailVerified, PasswordHash passwordHash, String name, String phone,
                 UserRole role, int failedSignInAttempts, Instant lockedUntil, SecondFactor secondFactor,
                 AdministratorState administratorState, Instant createdAt, Instant updatedAt) {
        this.id = Objects.requireNonNull(id, "id");
        this.email = Objects.requireNonNull(email, "email");
        this.emailVerified = emailVerified;
        this.passwordHash = passwordHash;
        this.name = Objects.requireNonNull(name, "name");
        this.phone = phone;
        this.role = Objects.requireNonNull(role, "role");
        this.failedSignInAttempts = failedSignInAttempts;
        this.lockedUntil = lockedUntil;
        this.secondFactor = secondFactor;
        this.administratorState = administratorState;
        this.createdAt = Objects.requireNonNull(createdAt, "createdAt");
        this.updatedAt = Objects.requireNonNull(updatedAt, "updatedAt");
        if (!isValidName(name)) {
            throw new IllegalArgumentException("name must be trimmed and 1 to " + MAX_NAME_LENGTH + " characters");
        }
        if (phone != null && !isValidPhone(phone)) {
            throw new IllegalArgumentException("phone must be 8 to 15 digits");
        }
        if (failedSignInAttempts < 0 || failedSignInAttempts >= MAX_CONSECUTIVE_FAILURES) {
            throw new IllegalArgumentException("failed sign-in attempts out of range");
        }
        if (role == UserRole.ADMIN && passwordHash == null) {
            throw new IllegalArgumentException("the administrator signs in with a password (R-14)");
        }
        if (secondFactor != null && role != UserRole.ADMIN) {
            throw new IllegalArgumentException("only the administrator has a second factor (T-E1-16)");
        }
        if ((role == UserRole.ADMIN) != (administratorState != null)) {
            throw new IllegalArgumentException("an administrator has a state, and only an administrator (UC-51)");
        }
    }

    /** UC-04: the initial administrator, created from the deployment settings; already active. */
    public static User newAdministrator(UserId id, Email email, String name, PasswordHash passwordHash, Instant now) {
        Objects.requireNonNull(passwordHash, "passwordHash");
        return new User(id, email, true, passwordHash, name, null, UserRole.ADMIN, 0, null, null,
            AdministratorState.ACTIVE, now, now);
    }

    /**
     * UC-51: an administrator invited from the back office. It cannot enter until it accepts.
     *
     * @param unusablePasswordHash the hash of a random password nobody knows
     */
    public static User newInvitedAdministrator(UserId id, Email email, String name, PasswordHash unusablePasswordHash,
                                               Instant now) {
        Objects.requireNonNull(unusablePasswordHash, "unusablePasswordHash");
        return new User(id, email, false, unusablePasswordHash, name, null, UserRole.ADMIN, 0, null, null,
            AdministratorState.INVITED, now, now);
    }

    /** UC-19: a customer who registers with a password; it signs in once its email is verified. */
    public static User newCustomer(UserId id, Email email, String name, PasswordHash passwordHash, Instant now) {
        Objects.requireNonNull(passwordHash, "passwordHash");
        return new User(id, email, false, passwordHash, name, null, UserRole.CUSTOMER, 0, null, null, null, now,
            now);
    }

    /**
     * UC-27: a customer who signs in with a provider, without a password. Verified only when the provider vouched for
     * its email (Google); otherwise it waits for an email link, as a customer who registered.
     */
    public static User newExternalCustomer(UserId id, Email email, String name, boolean emailVerified, Instant now) {
        return new User(id, email, emailVerified, null, name, null, UserRole.CUSTOMER, 0, null, null, null, now,
            now);
    }

    /**
     * UC-27 (T-E4-14): the name of a customer created by a provider: the provider's, trimmed and cut to
     * {@value #MAX_NAME_LENGTH} characters, or the part of the email before {@code @} when the provider gave none.
     */
    public static String nameFromProvider(String providerName, Email email) {
        String name = providerName == null ? "" : providerName.strip();
        if (name.isEmpty()) {
            name = email.value().substring(0, email.value().indexOf('@'));
        }
        if (name.codePointCount(0, name.length()) > MAX_NAME_LENGTH) {
            name = name.substring(0, name.offsetByCodePoints(0, MAX_NAME_LENGTH)).strip();
        }
        return name;
    }

    /** Rebuilds a stored customer or active administrator without a phone or a second factor. */
    public static User restore(UserId id, Email email, boolean emailVerified, PasswordHash passwordHash, String name,
                               UserRole role, int failedSignInAttempts, Instant lockedUntil, Instant createdAt,
                               Instant updatedAt) {
        return restore(id, email, emailVerified, passwordHash, name, null, role, failedSignInAttempts, lockedUntil,
            null, role == UserRole.ADMIN ? AdministratorState.ACTIVE : null, createdAt, updatedAt);
    }

    /**
     * Rebuilds a stored user with its phone, its second factor and its state as administrator, if any; only persistence
     * adapters call it.
     *
     * @param phone null for none
     * @param administratorState null for a customer
     */
    public static User restore(UserId id, Email email, boolean emailVerified, PasswordHash passwordHash, String name,
                               String phone, UserRole role, int failedSignInAttempts, Instant lockedUntil,
                               SecondFactor secondFactor, AdministratorState administratorState, Instant createdAt,
                               Instant updatedAt) {
        return new User(id, email, emailVerified, passwordHash, name, phone, role, failedSignInAttempts, lockedUntil,
            secondFactor, administratorState, createdAt, updatedAt);
    }

    public static boolean isValidName(String name) {
        return name != null && name.equals(name.strip()) && !name.isEmpty()
            && name.codePointCount(0, name.length()) <= MAX_NAME_LENGTH;
    }

    public static boolean isValidPhone(String phone) {
        return phone != null && PHONE.matcher(phone).matches();
    }

    /**
     * UC-21 (T-E4-06): a purchase of the customer leaves its phone, already normalized, for the next checkout. The
     * same phone changes nothing.
     */
    public void rememberPhone(String newPhone, Instant now) {
        if (!isValidPhone(newPhone)) {
            throw new IllegalArgumentException("phone must be 8 to 15 digits");
        }
        if (role != UserRole.CUSTOMER) {
            throw new IllegalStateException("only a customer buys");
        }
        if (!newPhone.equals(phone)) {
            phone = newPhone;
            updatedAt = now;
        }
    }

    /**
     * UC-40: the customer adds or changes its phone from its account, typed as it likes ("342 400-0000"): the
     * separators of the order's phone (UC-13) are dropped, and what is left must be 8 to 15 digits. The same phone
     * changes nothing; a purchase still replaces it afterwards (UC-21).
     */
    public PhoneOutcome changePhone(String typed, Instant now) {
        if (role != UserRole.CUSTOMER) {
            throw new IllegalStateException("only a customer has a phone");
        }
        String digits = PHONE_SEPARATORS.matcher(Objects.requireNonNullElse(typed, "")).replaceAll("");
        if (!isValidPhone(digits)) {
            return new PhoneOutcome.Invalid();
        }
        if (!digits.equals(phone)) {
            phone = digits;
            updatedAt = now;
        }
        return new PhoneOutcome.Changed(digits);
    }

    public boolean isLockedAt(Instant now) {
        return lockedUntil != null && now.isBefore(lockedUntil);
    }

    /** UC-19: the link of the verification email was opened. Verifying twice changes nothing. */
    public void verifyEmail(Instant now) {
        if (!emailVerified) {
            emailVerified = true;
            updatedAt = now;
        }
    }

    /**
     * UC-27 (T-E4-13): a linked Google account vouched for the email, or the link of a link confirmation email was
     * opened. Only a customer. An unverified account is verified and loses its password: whoever set it never proved
     * it owned the inbox, so an account pre-registered with someone else's email cannot be taken over. A verified
     * account changes nothing.
     */
    public void verifyEmailThroughExternalAccount(Instant now) {
        if (role != UserRole.CUSTOMER) {
            throw new IllegalStateException("only a customer links external accounts (R-14)");
        }
        if (!emailVerified) {
            emailVerified = true;
            passwordHash = null;
            updatedAt = now;
        }
    }

    /**
     * UC-19 (T-E4-03): the link of the reset email was opened with a new password. Only a customer: the old password,
     * if any, is replaced, the failed attempts and the lock are cleared, and the email is verified, because the link
     * reached its inbox.
     */
    public void resetPassword(PasswordHash newPasswordHash, Instant now) {
        Objects.requireNonNull(newPasswordHash, "newPasswordHash");
        if (role != UserRole.CUSTOMER) {
            throw new IllegalStateException("only a customer resets its password by email");
        }
        passwordHash = newPasswordHash;
        failedSignInAttempts = 0;
        lockedUntil = null;
        emailVerified = true;
        updatedAt = now;
    }

    /**
     * UC-27 (T-E4-15): a signed-in customer without a password creates one from "Mi cuenta". Changing a password stays
     * with the recovery of UC-19. It does not verify the email.
     *
     * @return false, changing nothing, when the customer already has a password
     */
    public boolean createPassword(PasswordHash newPasswordHash, Instant now) {
        Objects.requireNonNull(newPasswordHash, "newPasswordHash");
        if (role != UserRole.CUSTOMER) {
            throw new IllegalStateException("only a customer creates its password");
        }
        if (passwordHash != null) {
            return false;
        }
        passwordHash = newPasswordHash;
        updatedAt = now;
        return true;
    }

    /** UC-04 (T-E1-25): the administrator replaces its password; the sign-in's counter and lock stay as they are. */
    public void changePassword(PasswordHash newPasswordHash, Instant now) {
        Objects.requireNonNull(newPasswordHash, "newPasswordHash");
        if (role != UserRole.ADMIN) {
            throw new IllegalStateException("only the administrator changes its password knowing the current one");
        }
        passwordHash = newPasswordHash;
        updatedAt = now;
    }

    /** UC-51: whether it enters the back office: an administrator neither invited nor disabled. */
    public boolean isActiveAdministrator() {
        return administratorState == AdministratorState.ACTIVE;
    }

    /**
     * UC-51: the link of the invitation was opened with a password. The account becomes active and its email verified,
     * because the link reached its inbox; the next sign-in enrolls the second factor.
     */
    public void acceptInvitation(PasswordHash newPasswordHash, Instant now) {
        Objects.requireNonNull(newPasswordHash, "newPasswordHash");
        if (administratorState != AdministratorState.INVITED) {
            throw new IllegalStateException("only an invited administrator accepts an invitation");
        }
        passwordHash = newPasswordHash;
        administratorState = AdministratorState.ACTIVE;
        emailVerified = true;
        updatedAt = now;
    }

    /** Records a wrong password. Returns the end of the lock when this failure locks the account. */
    public Optional<Instant> registerFailedSignIn(Instant now) {
        if (isLockedAt(now)) {
            throw new IllegalStateException("a locked account does not check passwords");
        }
        updatedAt = now;
        failedSignInAttempts++;
        if (failedSignInAttempts < MAX_CONSECUTIVE_FAILURES) {
            return Optional.empty();
        }
        failedSignInAttempts = 0;
        lockedUntil = now.plus(LOCK_DURATION);
        return Optional.of(lockedUntil);
    }

    public void registerSuccessfulSignIn(Instant now) {
        if (isLockedAt(now)) {
            throw new IllegalStateException("a locked account cannot sign in");
        }
        if (failedSignInAttempts != 0 || lockedUntil != null) {
            failedSignInAttempts = 0;
            lockedUntil = null;
            updatedAt = now;
        }
    }

    /** How a code of the authenticator app ended (T-E1-16). */
    public enum CodeOutcome {
        ACCEPTED,
        /** Its time step, or a later one, was already used: a code works once. */
        REPLAYED
    }

    /**
     * Records a right code of the authenticator app at time step {@code step}: the sign-in succeeds and that step is
     * spent. A step that is not after the last accepted one changes nothing and is {@link CodeOutcome#REPLAYED}.
     */
    public CodeOutcome acceptCodeAt(long step, Instant now) {
        if (secondFactor == null) {
            throw new IllegalStateException("no second factor to accept a code for");
        }
        if (step <= secondFactor.lastStep()) {
            return CodeOutcome.REPLAYED;
        }
        registerSuccessfulSignIn(now);
        secondFactor = secondFactor.afterStep(step);
        updatedAt = now;
        return CodeOutcome.ACCEPTED;
    }

    /**
     * Enrolls the authenticator app whose code of time step {@code step} was just confirmed; that step is already spent.
     * Only the administrator, and only without a second factor.
     */
    public void enrollSecondFactor(EncryptedSecret secret, long step, Instant now) {
        if (!isActiveAdministrator()) {
            throw new IllegalStateException("only an active administrator has a second factor");
        }
        if (secondFactor != null) {
            throw new IllegalStateException("a second factor is already enrolled");
        }
        registerSuccessfulSignIn(now);
        secondFactor = new SecondFactor(secret, now, step);
        updatedAt = now;
    }

    /** Forgets the second factor (lost phone and recovery codes), so the next sign-in enrolls again. */
    public void resetSecondFactor(Instant now) {
        if (secondFactor != null) {
            secondFactor = null;
            updatedAt = now;
        }
    }

    public Optional<SecondFactor> secondFactor() {
        return Optional.ofNullable(secondFactor);
    }

    public User copy() {
        return new User(id, email, emailVerified, passwordHash, name, phone, role, failedSignInAttempts, lockedUntil,
            secondFactor, administratorState, createdAt, updatedAt);
    }

    public UserId id() {
        return id;
    }

    public Email email() {
        return email;
    }

    public boolean emailVerified() {
        return emailVerified;
    }

    public Optional<PasswordHash> passwordHash() {
        return Optional.ofNullable(passwordHash);
    }

    public String name() {
        return name;
    }

    public Optional<String> phone() {
        return Optional.ofNullable(phone);
    }

    public UserRole role() {
        return role;
    }

    /** Empty for a customer. */
    public Optional<AdministratorState> administratorState() {
        return Optional.ofNullable(administratorState);
    }

    public int failedSignInAttempts() {
        return failedSignInAttempts;
    }

    public Optional<Instant> lockedUntil() {
        return Optional.ofNullable(lockedUntil);
    }

    public Instant createdAt() {
        return createdAt;
    }

    public Instant updatedAt() {
        return updatedAt;
    }
}
