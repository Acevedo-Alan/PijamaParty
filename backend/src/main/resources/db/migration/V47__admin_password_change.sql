-- T-E1-25 (UC-04): the administrator changes its own password from the back office. Until now nobody could: the
-- administrator had no UPDATE policy on app_user, and SYSTEM may replace only a customer's password. This adds
-- permissions only; no table and no row changes.

CREATE POLICY app_user_admin_update ON app_user FOR UPDATE TO tienda_app
    USING (app_role() = 'ADMIN' AND id = app_user_id() AND role = 'ADMIN')
    WITH CHECK (app_role() = 'ADMIN' AND id = app_user_id() AND role = 'ADMIN');

-- The update guard of V34 with a branch for ADMIN: only password_hash and updated_at. SYSTEM and CUSTOMER are as they were.
CREATE OR REPLACE FUNCTION app_user_system_update_guard() RETURNS TRIGGER
    LANGUAGE plpgsql
    AS $$
DECLARE
    verified_by_link BOOLEAN;
BEGIN
    IF app_role() = 'SYSTEM' THEN
        verified_by_link := NOT OLD.email_verified AND NEW.email_verified AND OLD.role = 'CUSTOMER'
            AND (app_user_token_consumed(NEW.id, 'LINK_CONFIRMATION')
                 OR app_user_google_identity_linked(NEW.id, NEW.email));
        IF (NEW.id, NEW.email, NEW.name, NEW.phone, NEW.role, NEW.created_at)
                IS DISTINCT FROM (OLD.id, OLD.email, OLD.name, OLD.phone, OLD.role, OLD.created_at)
            OR (NEW.email_verified IS DISTINCT FROM OLD.email_verified
                AND NOT (NOT OLD.email_verified AND NEW.email_verified
                         AND (app_user_token_consumed(NEW.id, 'EMAIL_VERIFICATION')
                              OR app_user_token_consumed(NEW.id, 'PASSWORD_RESET')
                              OR verified_by_link)))
            OR (NEW.password_hash IS DISTINCT FROM OLD.password_hash
                AND NOT (OLD.role = 'CUSTOMER' AND NEW.password_hash IS NOT NULL
                         AND app_user_token_consumed(NEW.id, 'PASSWORD_RESET'))
                AND NOT (NEW.password_hash IS NULL AND verified_by_link)) THEN
            RAISE EXCEPTION 'the system may only update failed sign-in attempts, the lock and the second factor, '
                            'and verify an email or reset a password with its token'
                USING ERRCODE = 'insufficient_privilege';
        END IF;
        IF (NEW.totp_secret, NEW.totp_enabled_at) IS DISTINCT FROM (OLD.totp_secret, OLD.totp_enabled_at)
            AND OLD.totp_secret IS NOT NULL AND NEW.totp_secret IS NOT NULL THEN
            RAISE EXCEPTION 'a second factor is replaced only by deleting it first'
                USING ERRCODE = 'insufficient_privilege';
        END IF;
        IF OLD.totp_last_step IS NOT NULL AND NEW.totp_last_step IS NOT NULL
            AND NEW.totp_secret IS NOT DISTINCT FROM OLD.totp_secret
            AND NEW.totp_last_step < OLD.totp_last_step THEN
            RAISE EXCEPTION 'the last accepted step only moves forward'
                USING ERRCODE = 'insufficient_privilege';
        END IF;
    ELSIF app_role() = 'CUSTOMER' THEN
        IF (NEW.id, NEW.email, NEW.email_verified, NEW.role, NEW.failed_login_attempts, NEW.locked_until,
            NEW.totp_secret, NEW.totp_enabled_at, NEW.totp_last_step, NEW.created_at)
            IS DISTINCT FROM (OLD.id, OLD.email, OLD.email_verified, OLD.role, OLD.failed_login_attempts,
                              OLD.locked_until, OLD.totp_secret, OLD.totp_enabled_at, OLD.totp_last_step,
                              OLD.created_at)
            OR (OLD.password_hash IS NOT NULL AND NEW.password_hash IS NULL) THEN
            RAISE EXCEPTION 'a customer may only update its name, phone and password'
                USING ERRCODE = 'insufficient_privilege';
        END IF;
    ELSIF app_role() = 'ADMIN' THEN
        IF (NEW.id, NEW.email, NEW.email_verified, NEW.name, NEW.phone, NEW.role, NEW.failed_login_attempts,
            NEW.locked_until, NEW.totp_secret, NEW.totp_enabled_at, NEW.totp_last_step, NEW.created_at)
            IS DISTINCT FROM (OLD.id, OLD.email, OLD.email_verified, OLD.name, OLD.phone, OLD.role,
                              OLD.failed_login_attempts, OLD.locked_until, OLD.totp_secret, OLD.totp_enabled_at,
                              OLD.totp_last_step, OLD.created_at) THEN
            RAISE EXCEPTION 'the administrator may only update its password'
                USING ERRCODE = 'insufficient_privilege';
        END IF;
    END IF;
    RETURN NEW;
END
$$;
