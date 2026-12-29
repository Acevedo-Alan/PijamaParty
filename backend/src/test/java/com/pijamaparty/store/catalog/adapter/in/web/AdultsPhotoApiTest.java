package com.pijamaparty.store.catalog.adapter.in.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pijamaparty.store.catalog.application.TestImages;
import com.pijamaparty.store.platform.testing.ApiTest;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.util.FileSystemUtils;

/** UC-32 (T-E7-156): the photo of the "Adultos" card through the back office API and the home page's endpoint. */
@ApiTest
@Import(ProductImageAdminApiTest.FakeImageProcessor.class)
@TestPropertySource(properties = "store.images.uploads-dir=${java.io.tmpdir}/pijamaparty-test-uploads")
class AdultsPhotoApiTest {

    private static final String ADMIN_PHOTO = "/api/admin/home/adults-photo";
    private static final String HOME_PHOTO = "/api/home/adults-photo";
    private static final RequestPostProcessor ADMIN = user(UUID.randomUUID().toString()).roles("ADMIN");
    private static final byte[] PHOTO = TestImages.png(1200, 1500);

    private final MockMvc mvc;
    private final Path uploads;

    AdultsPhotoApiTest(MockMvc mvc, @Value("${store.images.uploads-dir}") Path uploads) {
        this.mvc = mvc;
        this.uploads = uploads;
    }

    @AfterEach
    void cleanUp() throws IOException {
        FileSystemUtils.deleteRecursively(uploads);
    }

    @Test
    void givenAnUploadedPhoto_whenTheHomePageReadsIt_thenItGetsItsFilesUntilItIsRestored() throws Exception {
        mvc.perform(get(HOME_PHOTO)).andExpect(status().isNoContent());

        upload(ADMIN, UUID.randomUUID().toString(), PHOTO).andExpect(status().isNoContent());

        mvc.perform(get(HOME_PHOTO))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.files[*].width", contains(400, 600, 800, 1200)))
            .andExpect(jsonPath("$.files[0].url", startsWith("/uploads/home-adults-")));

        mvc.perform(delete(ADMIN_PHOTO).with(ADMIN).with(csrf())).andExpect(status().isNoContent());
        mvc.perform(get(HOME_PHOTO)).andExpect(status().isNoContent());
        try (var files = Files.list(uploads)) {
            assertThat(files).isEmpty();
        }
    }

    @Test
    void givenAWrongFileOrKey_whenUploaded_thenItIsRefused() throws Exception {
        upload(ADMIN, UUID.randomUUID().toString(), "not a photo".getBytes(StandardCharsets.UTF_8))
            .andExpect(status().isUnprocessableEntity())
            .andExpect(jsonPath("$.problem").value("UNSUPPORTED_FORMAT"));
        upload(ADMIN, "not-a-uuid", PHOTO).andExpect(status().isBadRequest());
        mvc.perform(get(HOME_PHOTO)).andExpect(status().isNoContent());
    }

    @Test
    void givenAVisitorOrACustomer_whenChangingThePhoto_thenTheyGet401Or403() throws Exception {
        RequestPostProcessor customer = user(UUID.randomUUID().toString()).roles("CUSTOMER");

        mvc.perform(delete(ADMIN_PHOTO).with(csrf())).andExpect(status().isUnauthorized());
        mvc.perform(delete(ADMIN_PHOTO).with(customer).with(csrf())).andExpect(status().isForbidden());
        upload(customer, UUID.randomUUID().toString(), PHOTO).andExpect(status().isForbidden());
        mvc.perform(delete(ADMIN_PHOTO).with(ADMIN)).andExpect(status().isForbidden());
    }

    private ResultActions upload(RequestPostProcessor who, String key, byte[] content) throws Exception {
        return mvc.perform(multipart(ADMIN_PHOTO)
            .file(new MockMultipartFile("file", "adultos.jpg", MediaType.IMAGE_JPEG_VALUE, content))
            .header("Idempotency-Key", key).with(who).with(csrf()));
    }
}
