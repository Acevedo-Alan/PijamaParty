package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.StorageKey;
import com.pijamaparty.store.platform.domain.Role;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
class RestoreAdultsPhotoService implements RestoreAdultsPhoto {

    private final AdultsPhotos photos;
    private final ImageStore imageStore;
    private final AdultsPhotoRecord history;

    RestoreAdultsPhotoService(AdultsPhotos photos, ImageStore imageStore, AdultsPhotoRecord history) {
        this.photos = photos;
        this.imageStore = imageStore;
        this.history = history;
    }

    @Override
    public Result execute(Command command) {
        if (!command.actor().is(Role.ADMIN)) {
            return new Result.Forbidden();
        }
        List<StorageKey> chosen = photos.newestFirst();
        if (!chosen.isEmpty()) {
            history.restored(command.actor());
            chosen.forEach(imageStore::delete);
        }
        return new Result.Restored();
    }
}
