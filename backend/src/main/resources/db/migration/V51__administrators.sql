-- T-E8-56 (UC-51, UC-04): up to 3 administrators, invited by email, all with the same permissions. Until now a unique
-- index allowed only one.
--  * accounts: the state of an administrator and its place among the 3; what an administrator may do to another one.
--  * notifications: the invitation email, which an administrator enqueues.
-- The administrator that already exists becomes ACTIVE in place 1. Nothing else of its row changes.

ALTER TABLE app_user
    -- INVITED has not chosen a password yet, ACTIVE enters, DISABLED no longer does. Null for a customer.
    ADD COLUMN admin_state TEXT,
    -- The place it takes, 1 to 3: its unique index is the limit, also with simultaneous requests. A disabled one frees it.
    ADD COLUMN admin_slot  SMALLINT;

UPDATE app_user SET admin_state = 'ACTIVE', admin_slot = 1 WHERE role = 'ADMIN';

ALTER TABLE app_user
    ADD CONSTRAINT app_user_admin_state_ck CHECK (
        (role = 'ADMIN') = (admin_state IS NOT NULL)
        AND (admin_state IS NULL OR admin_state IN ('INVITED', 'ACTIVE', 'DISABLED'))),
    ADD CONSTRAINT app_user_admin_slot_ck CHECK (
        (admin_slot IS NOT NULL) = (COALESCE(admin_state, '') IN ('INVITED', 'ACTIVE'))
        AND (admin_slot IS NULL OR admin_slot BETWEEN 1 AND 3)),
    -- An invited or disabled one has no second factor.
    ADD CONSTRAINT app_user_admin_totp_ck CHECK (
        totp_secret IS NULL OR admin_state IS NULL OR admin_state = 'ACTIVE');

CREATE UNIQUE INDEX app_user_admin_slot_uk ON app_user (admin_slot);
DROP INDEX app_user_single_admin_uk;

-- Whether the administrator of the transaction may still act. Read with the caller's rights.
CREATE FUNCTION app_admin_is_active() RETURNS BOOLEAN
    LANGUAGE sql STABLE
    AS $$
        SELECT app_role() = 'ADMIN'
            AND EXISTS (SELECT 1 FROM app_user WHERE id = app_user_id() AND admin_state = 'ACTIVE')
    $$;

GRANT EXECUTE ON FUNCTION app_admin_is_active() TO tienda_app;

-- RNF-27: the system creates only the initial administrator, in a store that has none, in any state: disabling the one in
-- place 1 lets no public or background path create another. The branch of the customers is the one of V34.
DROP POLICY app_user_system_insert ON app_user;
CREATE POLICY app_user_system_insert ON app_user FOR INSERT TO tienda_app
    WITH CHECK (app_role() = 'SYSTEM' AND (
        (role = 'ADMIN' AND admin_state = 'ACTIVE' AND admin_slot = 1
            AND NOT EXISTS (SELECT 1 FROM app_user existing WHERE existing.role = 'ADMIN'))
        OR (role = 'CUSTOMER' AND (NOT email_verified OR password_hash IS NULL) AND phone IS NULL
            AND failed_login_attempts = 0 AND locked_until IS NULL)));

-- RNF-27: an administrator reads the rows of the administrators (their names in "Actividad" and in the stock history,
-- and the list). No customer policy changes: a customer still reaches its own row only.
CREATE POLICY app_user_admin_admin_select ON app_user FOR SELECT TO tienda_app
    USING (app_role() = 'ADMIN' AND role = 'ADMIN');

-- RNF-27: an active administrator creates another only as invited, with nothing of a sign-in yet.
CREATE POLICY app_user_admin_invite ON app_user FOR INSERT TO tienda_app
    WITH CHECK (role = 'ADMIN' AND admin_state = 'INVITED' AND NOT email_verified AND phone IS NULL
        AND failed_login_attempts = 0 AND locked_until IS NULL AND app_admin_is_active());

-- RNF-27: it reaches another administrator's row; the guard below says what it may change in it.
CREATE POLICY app_user_admin_manage ON app_user FOR UPDATE TO tienda_app
    USING (app_role() = 'ADMIN' AND role = 'ADMIN' AND id <> app_user_id())
    WITH CHECK (app_role() = 'ADMIN' AND role = 'ADMIN' AND id <> app_user_id());

-- RNF-27: cancelling the invitation of somebody that never entered deletes the account, so its email is free again.
CREATE POLICY app_user_admin_cancel ON app_user FOR DELETE TO tienda_app
    USING (role = 'ADMIN' AND admin_state = 'INVITED' AND NOT email_verified AND id <> app_user_id()
        AND app_admin_is_active());

-- The update guard of V47. New: SYSTEM activates an invited administrator with its token; ADMIN disables another or
-- invites it again. CUSTOMER, and ADMIN on its own row, are as they were, and nobody else touches the new columns.
CREATE OR REPLACE FUNCTION app_user_system_update_guard() RETURNS TRIGGER
    LANGUAGE plpgsql
    AS $$
DECLARE
    verified_by_link BOOLEAN;
    accepts_invitation BOOLEAN;
BEGIN
    IF app_role() = 'SYSTEM' THEN
        verified_by_link := NOT OLD.email_verified AND NEW.email_verified AND OLD.role = 'CUSTOMER'
            AND (app_user_token_consumed(NEW.id, 'LINK_CONFIRMATION')
                 OR app_user_google_identity_linked(NEW.id, NEW.email));
        accepts_invitation := OLD.role = 'ADMIN' AND OLD.admin_state = 'INVITED' AND NEW.admin_state = 'ACTIVE'
            AND NEW.admin_slot = OLD.admin_slot AND NEW.email_verified
            AND NEW.password_hash IS DISTINCT FROM OLD.password_hash
            AND app_user_token_consumed(NEW.id, 'ADMIN_INVITATION');
        IF (NEW.id, NEW.email, NEW.name, NEW.phone, NEW.role, NEW.created_at)
                IS DISTINCT FROM (OLD.id, OLD.email, OLD.name, OLD.phone, OLD.role, OLD.created_at)
            OR ((NEW.admin_state, NEW.admin_slot) IS DISTINCT FROM (OLD.admin_state, OLD.admin_slot)
                AND NOT accepts_invitation)
            OR (NEW.email_verified IS DISTINCT FROM OLD.email_verified
                AND NOT (NOT OLD.email_verified AND NEW.email_verified
                         AND (app_user_token_consumed(NEW.id, 'EMAIL_VERIFICATION')
                              OR app_user_token_consumed(NEW.id, 'PASSWORD_RESET')
                              OR verified_by_link))
                AND NOT accepts_invitation)
            OR (NEW.password_hash IS DISTINCT FROM OLD.password_hash
                AND NOT (OLD.role = 'CUSTOMER' AND NEW.password_hash IS NOT NULL
                         AND app_user_token_consumed(NEW.id, 'PASSWORD_RESET'))
                AND NOT (NEW.password_hash IS NULL AND verified_by_link)
                AND NOT accepts_invitation) THEN
            RAISE EXCEPTION 'the system may only update failed sign-in attempts, the lock and the second factor, '
                            'and verify an email, reset a password or accept an invitation with its token'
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
            NEW.totp_secret, NEW.totp_enabled_at, NEW.totp_last_step, NEW.created_at, NEW.admin_state, NEW.admin_slot)
            IS DISTINCT FROM (OLD.id, OLD.email, OLD.email_verified, OLD.role, OLD.failed_login_attempts,
                              OLD.locked_until, OLD.totp_secret, OLD.totp_enabled_at, OLD.totp_last_step,
                              OLD.created_at, OLD.admin_state, OLD.admin_slot)
            OR (OLD.password_hash IS NOT NULL AND NEW.password_hash IS NULL) THEN
            RAISE EXCEPTION 'a customer may only update its name, phone and password'
                USING ERRCODE = 'insufficient_privilege';
        END IF;
    ELSIF app_role() = 'ADMIN' AND NEW.id = app_user_id() THEN
        IF (NEW.id, NEW.email, NEW.email_verified, NEW.name, NEW.phone, NEW.role, NEW.failed_login_attempts,
            NEW.locked_until, NEW.totp_secret, NEW.totp_enabled_at, NEW.totp_last_step, NEW.created_at,
            NEW.admin_state, NEW.admin_slot)
            IS DISTINCT FROM (OLD.id, OLD.email, OLD.email_verified, OLD.name, OLD.phone, OLD.role,
                              OLD.failed_login_attempts, OLD.locked_until, OLD.totp_secret, OLD.totp_enabled_at,
                              OLD.totp_last_step, OLD.created_at, OLD.admin_state, OLD.admin_slot) THEN
            RAISE EXCEPTION 'the administrator may only update its password'
                USING ERRCODE = 'insufficient_privilege';
        END IF;
    ELSIF app_role() = 'ADMIN' THEN
        -- Locked, so of two that disable each other at once the second finds itself disabled (or the database aborts
        -- one of them): there is always an active administrator.
        PERFORM 1 FROM app_user WHERE id = app_user_id() AND admin_state = 'ACTIVE' FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'only an active administrator manages the others'
                USING ERRCODE = 'insufficient_privilege';
        END IF;
        IF (NEW.id, NEW.email, NEW.email_verified, NEW.name, NEW.phone, NEW.role, NEW.created_at)
                IS DISTINCT FROM (OLD.id, OLD.email, OLD.email_verified, OLD.name, OLD.phone, OLD.role, OLD.created_at)
            OR NOT (
                -- Disable an active one: its password stops working, and so does its second factor.
                (OLD.admin_state = 'ACTIVE' AND NEW.admin_state = 'DISABLED'
                    AND NEW.password_hash IS DISTINCT FROM OLD.password_hash AND NEW.totp_secret IS NULL
                    AND NEW.failed_login_attempts = 0 AND NEW.locked_until IS NULL)
                -- Invite: a disabled one again, one more email for an invited one, or cancel the invitation of one that
                -- had entered before. Its password stays the random one that nobody knows.
                OR ((OLD.admin_state, NEW.admin_state) IN (('DISABLED', 'INVITED'), ('INVITED', 'INVITED'),
                                                          ('INVITED', 'DISABLED'))
                    AND (OLD.admin_state <> NEW.admin_state OR NEW.admin_slot = OLD.admin_slot)
                    AND (NEW.password_hash, NEW.failed_login_attempts, NEW.locked_until, NEW.totp_secret)
                        IS NOT DISTINCT FROM (OLD.password_hash, OLD.failed_login_attempts, OLD.locked_until,
                                              OLD.totp_secret))) THEN
            RAISE EXCEPTION 'an administrator may only invite or disable another'
                USING ERRCODE = 'insufficient_privilege';
        END IF;
    END IF;
    RETURN NEW;
END
$$;

-- What must disappear when an administrator is disabled or its invitation cancelled, in that same transaction: its links
-- and its recovery codes. Only when the state changes: counting a failed sign-in, or locking, never spoils a link. Owned
-- by tienda_owner (BYPASSRLS, as unlink_deleted_customer_orders of V36), so ADMIN needs no access to those tables.
CREATE FUNCTION app_user_admin_access_closed() RETURNS TRIGGER
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = public, pg_temp
    AS $$
BEGIN
    DELETE FROM user_token WHERE user_id = NEW.id AND purpose = 'ADMIN_INVITATION';
    DELETE FROM admin_recovery_code WHERE user_id = NEW.id;
    RETURN NULL;
END
$$;
REVOKE ALL ON FUNCTION app_user_admin_access_closed() FROM PUBLIC;

CREATE TRIGGER app_user_admin_access_closed
    AFTER UPDATE ON app_user
    FOR EACH ROW WHEN (NEW.admin_state IS DISTINCT FROM OLD.admin_state AND NEW.admin_state IN ('INVITED', 'DISABLED'))
    EXECUTE FUNCTION app_user_admin_access_closed();

-- Resending an invitation changes no state: the service that resends it calls this, in its transaction, so the earlier
-- links stop working at once. Only an active administrator, and only for another one that is still invited.
CREATE FUNCTION app_revoke_admin_invitation_links(invited UUID) RETURNS VOID
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = public, pg_temp
    AS $$
BEGIN
    IF NOT app_admin_is_active() OR invited = app_user_id()
        OR NOT EXISTS (SELECT 1 FROM app_user WHERE id = invited AND admin_state = 'INVITED') THEN
        RAISE EXCEPTION 'only an active administrator revokes the links of an invited one'
            USING ERRCODE = 'insufficient_privilege';
    END IF;
    DELETE FROM user_token WHERE user_id = invited AND purpose = 'ADMIN_INVITATION';
END
$$;
REVOKE ALL ON FUNCTION app_revoke_admin_invitation_links(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_revoke_admin_invitation_links(UUID) TO tienda_app;

-- The link of the invitation: once, for 24 hours. As every token, only its SHA-256 is stored and only SYSTEM reads it.
ALTER TABLE user_token DROP CONSTRAINT user_token_purpose_ck;
ALTER TABLE user_token ADD CONSTRAINT user_token_purpose_ck CHECK (
    purpose IN ('EMAIL_VERIFICATION', 'PASSWORD_RESET', 'LINK_CONFIRMATION', 'ADMIN_INVITATION'));
ALTER TABLE user_token DROP CONSTRAINT user_token_expiry_ck;
ALTER TABLE user_token ADD CONSTRAINT user_token_expiry_ck CHECK (
    (purpose IN ('EMAIL_VERIFICATION', 'LINK_CONFIRMATION', 'ADMIN_INVITATION')
        AND expires_at = created_at + interval '24 hours')
    OR (purpose = 'PASSWORD_RESET' AND expires_at = created_at + interval '30 minutes'));

ALTER TABLE email_outbox DROP CONSTRAINT email_outbox_type_ck;
ALTER TABLE email_outbox ADD CONSTRAINT email_outbox_type_ck CHECK (type IN (
    'ORDER_PAID_CUSTOMER', 'ORDER_PAID_ADMIN', 'WITHDRAWAL_RECEIVED_CUSTOMER', 'WITHDRAWAL_RECEIVED_ADMIN',
    'EMAIL_VERIFICATION', 'PASSWORD_RESET', 'LINK_CONFIRMATION', 'LINK_ATTEMPT_NOTICE', 'ADMIN_INVITATION'));

-- RNF-27: the administrator enqueues the invitation of an invited account, in the transaction that invites it, and
-- locks one not sent yet (as the buyer does with its confirmation, V24). It changes nothing else of the outbox.
CREATE POLICY email_outbox_admin_invitation_insert ON email_outbox FOR INSERT TO tienda_app
    WITH CHECK (app_role() = 'ADMIN' AND type = 'ADMIN_INVITATION' AND version >= 1
        AND status = 'PENDING' AND attempts = 0 AND provider_message_id IS NULL
        AND EXISTS (SELECT 1 FROM app_user u WHERE u.id = reference AND u.admin_state = 'INVITED'));
CREATE POLICY email_outbox_admin_invitation_lock ON email_outbox FOR UPDATE TO tienda_app
    USING (app_role() = 'ADMIN' AND type = 'ADMIN_INVITATION' AND status = 'PENDING' AND attempts = 0)
    WITH CHECK (false);
