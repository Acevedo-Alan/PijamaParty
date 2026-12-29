package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.ImageFormat;
import com.pijamaparty.store.catalog.domain.StorageKey;
import com.pijamaparty.store.platform.domain.Role;
import java.util.List;
import org.springframework.stereotype.Service;

/**
 * Not transactional on purpose, as {@link ReplaceHomeBannerPhotoService}: only recording the change is. The older photos
 * go last, so the card always has one, and the new files are removed when the change cannot be recorded.
 */
@Service
class ReplaceAdultsPhotoService implements ReplaceAdultsPhoto {

    private final AdultsPhotos photos;
    private final ImageProcessor processor;
    private final ImageStore imageStore;
    private final AdultsPhotoRecord history;

    ReplaceAdultsPhotoService(AdultsPhotos photos, ImageProcessor processor, ImageStore imageStore,
                              AdultsPhotoRecord history) {
        this.photos = photos;
        this.processor = processor;
        this.imageStore = imageStore;
        this.history = history;
    }

    @Override
    public Result execute(Command command) {
        if (!command.actor().is(Role.ADMIN)) {
            return new Result.Forbidden();
        }
        if (ImageFormat.detect(command.content()).isEmpty()) {
            return new Result.UnsupportedFormat();
        }
        StorageKey key = AdultsPhotoKey.of(command.uploadKey(), command.content());
        List<StorageKey> previous = photos.newestFirst();
        if (previous.contains(key)) {
            return new Result.AlreadyUploaded();
        }
        return switch (processor.process(command.content())) {
            case ImageProcessor.Result.TooLarge tooLarge -> new Result.TooLarge();
            case ImageProcessor.Result.Unreadable unreadable -> new Result.Unreadable();
            case ImageProcessor.Result.Processed processed -> {
                imageStore.save(key, processed.renditions());
                try {
                    history.replaced(command.actor(), !previous.isEmpty());
                } catch (RuntimeException e) {
                    imageStore.delete(key);
                    throw e;
                }
                previous.forEach(imageStore::delete);
                yield new Result.Replaced();
            }
        };
    }
}
