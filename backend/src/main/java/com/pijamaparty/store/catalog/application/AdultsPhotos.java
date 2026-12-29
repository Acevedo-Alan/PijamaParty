package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.StorageKey;
import java.util.List;

/**
 * Outbound port: which photos the "Adultos" card of the home page has in the {@link ImageStore} (UC-32, T-E7-156). The
 * files themselves say it, through {@link AdultsPhotoKey}, so the photo needs no table. The newest one is the card's.
 */
public interface AdultsPhotos {

    /** The complete photos of the card, newest first; none while it keeps the store's own photo. */
    List<StorageKey> newestFirst();
}
