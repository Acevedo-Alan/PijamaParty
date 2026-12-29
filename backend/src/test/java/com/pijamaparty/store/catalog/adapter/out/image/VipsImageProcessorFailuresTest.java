package com.pijamaparty.store.catalog.adapter.out.image;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pijamaparty.store.catalog.application.ImageProcessor;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import java.time.Duration;
import java.util.concurrent.RejectedExecutionException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledOnOs;
import org.junit.jupiter.api.condition.OS;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** T-E8-48: how a failed libvips step is told apart. The commands are shell scripts in place of libvips (Linux only). */
class VipsImageProcessorFailuresTest {

    private static final byte[] PHOTO = {1, 2, 3};

    @TempDir
    private Path bin;

    @ParameterizedTest
    @CsvSource({
        "137, '', true",
        "1, 'vips_tracked: out of memory --- size == 30MB', true",
        "133, 'GLib-ERROR: failed to allocate 4096 bytes', true",
        "0, 'error=12, Cannot allocate memory', true",
        "1, 'VipsJpeg: premature end of JPEG image', false",
        "139, '', false",
    })
    void givenHowAStepEnded_whenClassified_thenOnlyMissingMemoryCountsAsSuch(int exit, String errors, boolean expected) {
        assertThat(VipsImageProcessor.outOfMemory(exit, errors)).isEqualTo(expected);
    }

    @Test
    void givenWhatLibvipsWrote_whenLogged_thenItIsOneShortLineWithoutTheTemporaryPath() {
        Path work = Path.of("store-image-1");
        byte[] errors = ("store-image-1 bad\r\nfake log line " + "x".repeat(500)).getBytes(StandardCharsets.UTF_8);

        assertThat(VipsImageProcessor.oneLine(errors, work)).startsWith("bad fake log line").hasSize(300)
            .doesNotContain("\n", "\r", "store-image-1");
    }

    @Test
    @EnabledOnOs(OS.LINUX)
    void givenTheConversionKilledForMemory_whenProcessed_thenItIsRefusedAndNotUnreadable() throws IOException {
        command("vipsheader", "echo 100");
        command("vips", "kill -9 $$");

        assertThatThrownBy(() -> processor(Duration.ofSeconds(10)).process(PHOTO))
            .isInstanceOf(RejectedExecutionException.class);
    }

    @Test
    @EnabledOnOs(OS.LINUX)
    void givenADamagedPhoto_whenProcessed_thenItIsUnreadable() throws IOException {
        command("vipsheader", "echo 100");
        command("vips", "echo 'premature end of JPEG image' >&2; exit 1");

        assertThat(processor(Duration.ofSeconds(10)).process(PHOTO)).isInstanceOf(ImageProcessor.Result.Unreadable.class);
    }

    @Test
    @EnabledOnOs(OS.LINUX)
    void givenAConversionRunning_whenMemoryRunsOut_thenTheKernelTakesItBeforeTheJvm() throws IOException {
        command("vipsheader", "sleep 0.5; cat /proc/$$/oom_score_adj > '" + bin.resolve("score") + "'; echo 100");
        command("vips", "exit 1");

        processor(Duration.ofSeconds(10)).process(PHOTO);

        assertThat(Files.readString(bin.resolve("score")).strip()).isEqualTo("1000");
    }

    private VipsImageProcessor processor(Duration timeout) {
        return new VipsImageProcessor(bin.toString(), timeout);
    }

    private void command(String name, String script) throws IOException {
        Path file = Files.writeString(bin.resolve(name), "#!/bin/sh\n" + script + "\n");
        Files.setPosixFilePermissions(file, PosixFilePermissions.fromString("rwx------"));
    }
}
