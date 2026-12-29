package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.StorageKey;
import com.pijamaparty.store.catalog.domain.UploadKey;

/** T-E7-156: names the files of the "Adultos" card's photos apart from every other photo's, one name per upload. */
public final class AdultsPhotoKey {

    public static final String PREFIX = "home-adults-";

    private AdultsPhotoKey() {
    }

    /** The same upload always gets the same files, so a retry is recognized. */
    static StorageKey of(UploadKey uploadKey) {
        return new StorageKey(PREFIX + uploadKey.value());
    }
}
