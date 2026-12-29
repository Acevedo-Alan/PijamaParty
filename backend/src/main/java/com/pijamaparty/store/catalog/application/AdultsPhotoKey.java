package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.ContentHash;
import com.pijamaparty.store.catalog.domain.StorageKey;
import com.pijamaparty.store.catalog.domain.UploadKey;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

/** T-E7-156: names the files of the "Adultos" card's photos apart from every other photo's, one name per upload. */
public final class AdultsPhotoKey {

    public static final String PREFIX = "home-adults-";

    private AdultsPhotoKey() {
    }

    /**
     * The same upload always gets the same files, so a retry is recognized. A hash, because the name is public and the
     * upload key is the back office's.
     */
    static StorageKey of(UploadKey uploadKey, byte[] content) {
        byte[] key = uploadKey.value().toString().getBytes(StandardCharsets.UTF_8);
        byte[] upload = Arrays.copyOf(key, key.length + content.length);
        System.arraycopy(content, 0, upload, key.length, content.length);
        return new StorageKey(PREFIX + ContentHash.of(upload).hex());
    }
}
