package com.pijamaparty.store.platform.domain;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class SingleValueTest {

    @ParameterizedTest
    @ValueSource(strings = {"Único", "unico", "ÚNICO", " Unico "})
    void givenAnySpelling_whenAsked_thenItIsTheSingleValue(String text) {
        assertThat(SingleValue.is(text)).isTrue();
        assertThat(SingleValue.normalize(text.strip())).isEqualTo("Único");
    }

    @Test
    void givenARealColor_whenAsked_thenItIsNotAndStaysAsItIs() {
        assertThat(SingleValue.is("Rosa")).isFalse();
        assertThat(SingleValue.normalize("Rosa única")).isEqualTo("Rosa única");
    }
}
