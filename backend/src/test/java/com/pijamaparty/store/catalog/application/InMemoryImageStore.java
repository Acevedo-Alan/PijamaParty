package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.ProductImage;
import com.pijamaparty.store.catalog.domain.StorageKey;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;

/** Fake of {@link ImageStore} and {@link AdultsPhotos}: the files by name. */
public class InMemoryImageStore implements ImageStore, AdultsPhotos {

    private final Map<String, byte[]> files = new ConcurrentHashMap<>();
    private final Deque<StorageKey> saved = new ConcurrentLinkedDeque<>();

    @Override
    public void save(StorageKey key, List<ImageProcessor.Rendition> renditions) {
        renditions.forEach(rendition -> files.put(key.fileName(rendition.width()), rendition.webp().clone()));
        saved.remove(key);
        saved.addFirst(key);
    }

    @Override
    public List<StorageKey> newestFirst() {
        return saved.stream()
            .filter(key -> key.value().startsWith(AdultsPhotoKey.PREFIX))
            .filter(key -> ProductImage.WIDTHS.stream().allMatch(width -> files.containsKey(key.fileName(width))))
            .toList();
    }

    @Override
    public void delete(StorageKey key) {
        ProductImage.WIDTHS.forEach(width -> files.remove(key.fileName(width)));
    }

    public Optional<byte[]> file(String fileName) {
        return Optional.ofNullable(files.get(fileName)).map(byte[]::clone);
    }

    public Set<String> fileNames() {
        return Set.copyOf(files.keySet());
    }
}
