package com.pijamaparty.store.catalog.adapter.out.image;

import com.pijamaparty.store.catalog.application.ImageProcessor;
import com.pijamaparty.store.catalog.domain.ImageDimensions;
import com.pijamaparty.store.catalog.domain.ImagePlaceholder;
import com.pijamaparty.store.catalog.domain.ProductImage;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Converts photos with the libvips command line (UC-06, RNF-29.4), installed in the API image. Each step is a
 * separate process with a timeout, so a decoder crash or a decompression bomb never reaches the JVM or its heap.
 * {@code VIPS_BLOCK_UNTRUSTED} keeps libvips to its fuzzed loaders, and {@code vipsheader} reads the dimensions without
 * decoding the pixels. A step that fails leaves its cause in the log; one that ran out of memory says nothing about the
 * photo, so it is refused as saturation (T-E8-48). Wired behind {@link ConcurrencyLimitedImageProcessor}
 * (ImageProcessorConfiguration).
 */
class VipsImageProcessor implements ImageProcessor {

    private static final Logger log = LoggerFactory.getLogger(VipsImageProcessor.class);

    private static final int QUALITY = 80;
    private static final int PLACEHOLDER_QUALITY = 40;
    private static final int PLACEHOLDER_BOX = 10;
    /** UC-06 (T-E1-26): no stored photo has a side over 1600 px; only a very tall one gets narrower than its width. */
    private static final int MAX_HEIGHT = 1_600;

    /** 128 + SIGKILL, what the kernel sends to a process when memory runs out. */
    private static final int KILLED = 137;
    /** What libvips, GLib and the C library write when an allocation fails. */
    private static final List<String> OUT_OF_MEMORY =
        List.of("out of memory", "failed to allocate", "cannot allocate memory");
    /** How much of what libvips wrote goes to the log. */
    private static final int MAX_LOGGED = 300;

    private final String vips;
    private final String vipsheader;
    private final Duration timeout;

    /** {@code binDir} empty: the commands are found on the PATH. */
    VipsImageProcessor(String binDir, Duration timeout) {
        this.vips = command(binDir, "vips");
        this.vipsheader = command(binDir, "vipsheader");
        this.timeout = timeout;
    }

    private static String command(String binDir, String name) {
        return binDir.isBlank() ? name : Path.of(binDir).resolve(name).toString();
    }

    @Override
    public Result process(byte[] content) {
        Path work = null;
        try {
            work = Files.createTempDirectory("store-image-");
            Path input = work.resolve("input");
            Files.write(input, content);
            Optional<ImageDimensions> dimensions = dimensionsOf(work, input);
            if (dimensions.isEmpty()) {
                return new Result.Unreadable();
            }
            if (!dimensions.get().withinLimits()) {
                return new Result.TooLarge();
            }
            List<Rendition> renditions = new ArrayList<>();
            for (int width : ProductImage.WIDTHS) {
                Path output = work.resolve(width + ".webp");
                if (!thumbnail(work, input, output, QUALITY, width, "--height", String.valueOf(MAX_HEIGHT))) {
                    return new Result.Unreadable();
                }
                renditions.add(new Rendition(width, Files.readAllBytes(output)));
            }
            // Without --height the box is square: the placeholder fits in 10 x 10 whatever the photo's shape.
            Path placeholder = work.resolve("placeholder.webp");
            if (!thumbnail(work, input, placeholder, PLACEHOLDER_QUALITY, PLACEHOLDER_BOX)) {
                return new Result.Unreadable();
            }
            return new Result.Processed(renditions, ImagePlaceholder.ofWebp(Files.readAllBytes(placeholder)));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        } finally {
            deleteQuietly(work);
        }
    }

    private Optional<ImageDimensions> dimensionsOf(Path work, Path input) throws IOException {
        Optional<Integer> width = run(work, vipsheader, "-f", "width", input.toString()).flatMap(this::integer);
        Optional<Integer> height = run(work, vipsheader, "-f", "height", input.toString()).flatMap(this::integer);
        if (width.isEmpty() || height.isEmpty() || width.get() < 1 || height.get() < 1) {
            return Optional.empty();
        }
        return Optional.of(new ImageDimensions(width.get(), height.get()));
    }

    private Optional<Integer> integer(String output) {
        try {
            return Optional.of(Integer.parseInt(output.strip()));
        } catch (NumberFormatException e) {
            return Optional.empty();
        }
    }

    /**
     * Never enlarges ({@code --size down}), applies the orientation (the default), converts to sRGB and keeps no
     * metadata. An animated image keeps its first frame (the default).
     */
    private boolean thumbnail(Path work, Path input, Path output, int quality, int width, String... options)
        throws IOException {
        List<String> command = new ArrayList<>(List.of(vips, "thumbnail", input.toString(),
            output + "[Q=" + quality + ",keep=none]", String.valueOf(width), "--size", "down",
            "--export-profile", "srgb"));
        command.addAll(List.of(options));
        return run(work, command.toArray(String[]::new)).isPresent();
    }

    /** The standard output of a successful run; empty when the command fails. */
    private Optional<String> run(Path work, String... command) throws IOException {
        Path stdout = Files.createTempFile(work, "stdout-", ".txt");
        Path stderr = Files.createTempFile(work, "stderr-", ".txt");
        String step = step(command);
        ProcessBuilder builder = new ProcessBuilder(command)
            .directory(work.toFile())
            .redirectOutput(stdout.toFile())
            .redirectError(stderr.toFile());
        builder.environment().put("VIPS_BLOCK_UNTRUSTED", "1");
        // RNF-21: conversions are bounded by count (T-E1-14); each one uses a single thread.
        builder.environment().put("VIPS_CONCURRENCY", "1");
        Process process = start(builder, step);
        killFirst(process);
        try {
            if (!process.waitFor(timeout.toMillis(), TimeUnit.MILLISECONDS)) {
                process.destroyForcibly();
                log.error("Image conversion: {} took longer than {}", step, timeout);
                throw new IllegalStateException("libvips took longer than " + timeout);
            }
        } catch (InterruptedException e) {
            process.destroyForcibly();
            Thread.currentThread().interrupt();
            throw new IllegalStateException("interrupted while libvips was converting", e);
        }
        int exit = process.exitValue();
        if (exit == 0) {
            return Optional.of(Files.readString(stdout, StandardCharsets.UTF_8));
        }
        String errors = oneLine(startOf(stderr), work);
        if (outOfMemory(exit, errors)) {
            log.error("Image conversion: {} ran out of memory (exit {}): {}", step, exit, errors);
            throw new RejectedExecutionException("not enough memory to convert an image");
        }
        log.warn("Image conversion: {} failed (exit {}): {}", step, exit, errors);
        return Optional.empty();
    }

    /** The command and its first argument that is not a file, for the log: "vips thumbnail", "vipsheader -f". */
    private static String step(String... command) {
        return Path.of(command[0]).getFileName() + " " + command[1];
    }

    /** With no memory for a new process the JVM cannot start it: "error=12, Cannot allocate memory". */
    private static Process start(ProcessBuilder builder, String step) throws IOException {
        try {
            return builder.start();
        } catch (IOException e) {
            if (outOfMemory(0, String.valueOf(e.getMessage()))) {
                log.error("Image conversion: no memory to start {}", step, e);
                throw new RejectedExecutionException("not enough memory to convert an image", e);
            }
            throw e;
        }
    }

    static boolean outOfMemory(int exit, String errors) {
        String text = errors.toLowerCase(Locale.ROOT);
        return exit == KILLED || OUT_OF_MEMORY.stream().anyMatch(text::contains);
    }

    /**
     * When the container runs out of memory the kernel kills its largest process, which would be the JVM. This asks it to
     * take the conversion instead, so only this upload fails. Linux only and best effort.
     */
    private static void killFirst(Process process) {
        Path score = Path.of("/proc", String.valueOf(process.pid()), "oom_score_adj");
        try {
            if (Files.exists(score)) {
                Files.writeString(score, "1000");
            }
        } catch (IOException e) {
            // Usually it has already ended.
            log.debug("Could not mark an image conversion to be killed first", e);
        }
    }

    private static byte[] startOf(Path file) throws IOException {
        try (InputStream content = Files.newInputStream(file)) {
            return content.readNBytes(4 * MAX_LOGGED);
        }
    }

    /** The start of what libvips wrote, without the temporary path nor control characters, which a photo could inject. */
    static String oneLine(byte[] errors, Path work) {
        String text = new String(errors, StandardCharsets.UTF_8)
            .replace(work.toString(), "").replaceAll("\\p{Cntrl}+", " ").strip();
        return text.length() <= MAX_LOGGED ? text : text.substring(0, MAX_LOGGED);
    }

    private static void deleteQuietly(Path directory) {
        if (directory == null) {
            return;
        }
        try (Stream<Path> paths = Files.walk(directory)) {
            for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) {
                Files.deleteIfExists(path);
            }
        } catch (IOException | UncheckedIOException e) {
            log.warn("Could not remove the temporary directory of an image conversion", e);
        }
    }
}
