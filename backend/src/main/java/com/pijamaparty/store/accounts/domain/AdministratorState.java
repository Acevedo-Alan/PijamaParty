package com.pijamaparty.store.accounts.domain;

/** Where an administrator is (UC-51, column {@code admin_state}, V51). Only an active one enters the back office. */
public enum AdministratorState {
    /** Created from the back office; has not chosen a password with its invitation yet. */
    INVITED,
    ACTIVE,
    /** Can no longer enter; its row stays, so its name does not disappear from what it did. */
    DISABLED
}
