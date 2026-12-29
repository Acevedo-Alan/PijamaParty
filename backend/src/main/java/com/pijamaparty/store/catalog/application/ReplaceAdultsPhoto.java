package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.UploadKey;
import com.pijamaparty.store.platform.domain.Actor;
import java.util.Objects;

/**
 * UC-32: the administrator uploads the photo of the "Adultos" card, replacing the current one. It is converted as product
 * photos are (UC-06). A retry with the same upload key stores nothing new.
 */
public interface ReplaceAdultsPhoto {

    Result execute(Command command);

    /** {@code content} is the uploaded file. */
    record Command(Actor actor, UploadKey uploadKey, byte[] content) {

        public Command {
            Objects.requireNonNull(uploadKey, "uploadKey");
            Objects.requireNonNull(content, "content");
        }
    }

    sealed interface Result {

        record Replaced() implements Result {}

        /** A retry: the card already has the photo of this upload key. */
        record AlreadyUploaded() implements Result {}

        /** The content is not a JPG, PNG or WebP. */
        record UnsupportedFormat() implements Result {}

        /** Its dimensions are beyond the limits of {@code ImageDimensions}. */
        record TooLarge() implements Result {}

        /** A JPG, PNG or WebP by its first bytes that cannot be decoded. */
        record Unreadable() implements Result {}

        record Forbidden() implements Result {}
    }
}
