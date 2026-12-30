package com.pijamaparty.store.accounts.adapter.in.startup;

import com.pijamaparty.store.accounts.application.ResetAdministratorSecondFactor;
import com.pijamaparty.store.platform.persistence.CurrentActor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/**
 * T-E1-16: with {@code ADMIN_RESET_SECOND_FACTOR=true}, deletes an administrator's second factor and recovery codes
 * at startup, as {@code SYSTEM}, for one who lost both the phone and the codes. The next sign-in enrolls again; the
 * variable must be removed afterwards (runbook, T-E6-08). With several administrators {@code
 * ADMIN_RESET_SECOND_FACTOR_EMAIL} says which (T-E8-56). It never stops the API from starting, and the log never
 * includes the email (R-05).
 */
@Component
class SecondFactorResetRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(SecondFactorResetRunner.class);

    private final ResetAdministratorSecondFactor reset;
    private final boolean requested;
    private final String email;

    SecondFactorResetRunner(ResetAdministratorSecondFactor reset,
                            @Value("${store.admin.reset-second-factor:false}") boolean requested,
                            @Value("${store.admin.reset-second-factor-email:}") String email) {
        this.reset = reset;
        this.requested = requested;
        this.email = email;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!requested) {
            return;
        }
        try {
            resetAndLog();
        } catch (RuntimeException e) {
            // The store sells without this; the transaction of the reset was rolled back.
            log.error("ADMIN_RESET_SECOND_FACTOR is set but the reset of the second factor failed: nothing was reset.", e);
        }
    }

    private void resetAndLog() {
        switch (CurrentActor.callAsSystem(() -> reset.execute(email))) {
            case ResetAdministratorSecondFactor.Result.Reset done -> log.warn(
                "The administrator's second factor was reset (ADMIN_RESET_SECOND_FACTOR); the next sign-in enrolls "
                    + "again. Remove the variable now.");
            case ResetAdministratorSecondFactor.Result.NothingToReset nothing -> log.warn(
                "ADMIN_RESET_SECOND_FACTOR is set but there is no second factor to reset. Remove the variable.");
            case ResetAdministratorSecondFactor.Result.EmailNeeded needed -> log.warn(
                "ADMIN_RESET_SECOND_FACTOR is set but there are several administrators: nothing was reset. Set "
                    + "ADMIN_RESET_SECOND_FACTOR_EMAIL to the email of the one that lost its phone and start again.");
            case ResetAdministratorSecondFactor.Result.UnknownAdministrator unknown -> log.warn(
                "ADMIN_RESET_SECOND_FACTOR_EMAIL is not the email of an active administrator: nothing was reset.");
        }
    }
}
