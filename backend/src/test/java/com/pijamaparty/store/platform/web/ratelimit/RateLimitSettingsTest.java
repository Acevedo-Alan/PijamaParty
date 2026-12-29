package com.pijamaparty.store.platform.web.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;

/** T-E6-33: the catalog limit of application.yml changes with its variable, and only that one. */
class RateLimitSettingsTest {

    private final ApplicationContextRunner application = new ApplicationContextRunner()
        .withInitializer(new ConfigDataApplicationContextInitializer())
        .withUserConfiguration(Settings.class);

    @Test
    void givenNoVariable_whenTheApplicationStarts_thenTheCatalogAllows600AndTheOthersKeepTheirs() {
        application.run(context -> assertThat(capacities(context.getBean(RateLimitProperties.class)))
            .containsEntry("catalog", 600L)
            .containsEntry("search", 60L)
            .containsEntry("purchase-info", 120L)
            .containsEntry("login-ip", 5L)
            .containsEntry("login-account", 5L)
            .containsEntry("account-email", 3L)
            .containsEntry("checkout", 5L));
    }

    @Test
    void givenTheVariable_whenTheApplicationStarts_thenOnlyTheCatalogChanges() {
        application.run(byDefault -> application.withPropertyValues("CATALOG_RATE_LIMIT_PER_MINUTE=250").run(changed -> {
            Map<String, Long> expected = capacities(byDefault.getBean(RateLimitProperties.class));
            expected.put("catalog", 250L);
            assertThat(capacities(changed.getBean(RateLimitProperties.class))).isEqualTo(expected);
        }));
    }

    private static Map<String, Long> capacities(RateLimitProperties properties) {
        return properties.policies().stream()
            .collect(Collectors.toMap(RateLimitProperties.Policy::name, RateLimitProperties.Policy::capacity));
    }

    @Configuration(proxyBeanMethods = false)
    @EnableConfigurationProperties(RateLimitProperties.class)
    static class Settings {
    }
}
