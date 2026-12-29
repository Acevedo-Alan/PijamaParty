package com.pijamaparty.store.catalog.adapter.out.image;

import com.pijamaparty.store.catalog.application.AdultsPhotoKey;
import com.pijamaparty.store.catalog.application.AdultsPhotos;
import com.pijamaparty.store.catalog.application.ImageProcessor;
import com.pijamaparty.store.catalog.application.ImageStore;
import com.pijamaparty.store.catalog.domain.ProductImage;
import com.pijamaparty.store.catalog.domain.StorageKey;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.FileTime;
import java.nio.file.attribute.PosixFilePermission;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * The photos' files in the uploads volume, which Caddy serves read-only under {@code /uploads} (UC-06). Each file is
 * written under a temporary name and then moved into place, so Caddy never serves half a file; the temporary names do
 * not end in {@code .webp}, which is all Caddy serves there. The photos are public and Caddy runs as another user without
 * the capability to skip file permissions, so every file is readable by all.
 */
@Component
class FileSystemImageStore implements ImageStore, AdultsPhotos {

    private static final Logger log = LoggerFactory.getLogger(FileSystemImageStore.class);

    private static final Set<PosixFilePermission> PUBLIC_FILE = PosixFilePermissions.fromString("rw-r--r--");
    private static final Set<PosixFilePermission> PUBLIC_DIRECTORY = PosixFilePermissions.fromString("rwxr-xr-x");

    private final Path directory;

    FileSystemImageStore(@Value("${store.images.uploads-dir}") String directory) {
        // An empty UPLOADS_DIR would silently mean the working directory.
        if (directory.isBlank()) {
            throw new IllegalStateException("store.images.uploads-dir (UPLOADS_DIR) is empty");
        }
        this.directory = Path.of(directory);
    }

    @Override
    public void save(StorageKey key, List<ImageProcessor.Rendition> renditions) {
        List<Path> written = new ArrayList<>();
        try {
            if (Files.notExists(directory)) {
                Files.createDirectories(directory);
                setPermissions(directory, PUBLIC_DIRECTORY);
            }
            for (ImageProcessor.Rendition rendition : renditions) {
                Path temporary = Files.createTempFile(directory, ".upload-", ".tmp");
                written.add(temporary);
                Files.write(temporary, rendition.webp());
                // createTempFile makes it private to this user (600), and the move keeps that
                setPermissions(temporary, PUBLIC_FILE);
                Path target = directory.resolve(key.fileName(rendition.width()));
                Files.move(temporary, target, StandardCopyOption.ATOMIC_MOVE);
                written.add(target);
            }
        } catch (IOException e) {
            written.forEach(FileSystemImageStore::deleteQuietly);
            throw new UncheckedIOException(e);
        }
    }

    @Override
    public void delete(StorageKey key) {
        ProductImage.WIDTHS.forEach(width -> deleteQuietly(directory.resolve(key.fileName(width))));
    }

    /**
     * Only photos with all their files: one still being saved, or with a file lost, does not show. The time is that of the
     * widest one's file, which a restored backup keeps.
     */
    @Override
    public List<StorageKey> newestFirst() {
        String suffix = "-" + ProductImage.WIDTHS.getLast() + ".webp";
        if (Files.notExists(directory)) {
            return List.of();
        }
        try (DirectoryStream<Path> files = Files.newDirectoryStream(directory, AdultsPhotoKey.PREFIX + "*" + suffix)) {
            Map<StorageKey, FileTime> found = new HashMap<>();
            for (Path file : files) {
                String name = file.getFileName().toString();
                StorageKey key = new StorageKey(name.substring(0, name.length() - suffix.length()));
                if (ProductImage.WIDTHS.stream().allMatch(width -> Files.exists(directory.resolve(key.fileName(width))))) {
                    lastModified(file).ifPresent(time -> found.put(key, time));
                }
            }
            return found.entrySet().stream()
                .sorted(Map.Entry.<StorageKey, FileTime>comparingByValue().reversed())
                .map(Map.Entry::getKey)
                .toList();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** Empty when it has just been deleted: another photo replaced it meanwhile. */
    private static Optional<FileTime> lastModified(Path file) throws IOException {
        try {
            return Optional.of(Files.getLastModifiedTime(file));
        } catch (NoSuchFileException e) {
            return Optional.empty();
        }
    }

    /** Windows (development only) has no POSIX permissions. */
    private static void setPermissions(Path path, Set<PosixFilePermission> permissions) throws IOException {
        if (Files.getFileStore(path).supportsFileAttributeView("posix")) {
            Files.setPosixFilePermissions(path, permissions);
        }
    }

    /** The storage key is not personal data, so it may be logged. */
    private static void deleteQuietly(Path file) {
        try {
            Files.deleteIfExists(file);
        } catch (IOException e) {
            log.warn("Could not remove the image file {}; it is left behind", file.getFileName(), e);
        }
    }
}
