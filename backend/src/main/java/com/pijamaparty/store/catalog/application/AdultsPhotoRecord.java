package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.activity.api.ActivityAction;
import com.pijamaparty.store.activity.api.FieldChange;
import com.pijamaparty.store.platform.domain.Actor;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Records the changes of the "Adultos" card's photo (UC-37), each in its own transaction. They are entries of the home
 * page's photos, told apart by their field, so a previous version of the store can still list them.
 */
@Service
class AdultsPhotoRecord {

    private static final String FIELD = "adultsPhoto";
    private static final String STORE = "STORE";
    private static final String CHOSEN = "CHOSEN";

    private final CatalogActivity activity;

    AdultsPhotoRecord(CatalogActivity activity) {
        this.activity = activity;
    }

    @Transactional
    public void replaced(Actor administrator, boolean hadChosenPhoto) {
        record(administrator, hadChosenPhoto ? CHOSEN : STORE, CHOSEN);
    }

    @Transactional
    public void restored(Actor administrator) {
        record(administrator, CHOSEN, STORE);
    }

    private void record(Actor administrator, String before, String after) {
        activity.record(CatalogEntries.homeBanner(administrator, ActivityAction.HOME_BANNER_PHOTO_REPLACED,
            List.of(FieldChange.of(FIELD, before, after))));
    }
}
