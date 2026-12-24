package com.pijamaparty.store.settings.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.settings.domain.OfficialLink.Target;
import com.pijamaparty.store.settings.domain.StoreSettings.Field;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;

/** T-E6-30 (UC-36, RNF-30.2, RNF-30.3): the rules of the seller data and the official links of the footer. */
class SellerDataTest {

    private static final StoreSettings EMPTY = new StoreSettings(Optional.empty(), Optional.empty(), Optional.empty(),
        Optional.empty(), Optional.empty(), Optional.empty(), Optional.empty(), Optional.empty(),
        LowStockThreshold.DEFAULT, SellerData.NONE, 0);

    private static StoreSettings.Edit edit(SellerData.Typed seller) {
        return EMPTY.edit(new StoreSettings.Typed(null, null, null, null, null, null, null, null, 3L, seller));
    }

    @ParameterizedTest
    @ValueSource(strings = {"30-00000000-7", "30000000007", " 30 00000000 7 ", "33-69345023-9", "20-00000006-0"})
    void givenACuitWithItsCheckDigit_whenParsed_thenOnlyItsDigitsRemain(String typed) {
        assertThat(TaxId.parse(typed)).map(TaxId::digits).contains(typed.replaceAll("[ -]", ""));
    }

    @ParameterizedTest
    @ValueSource(strings = {"30-00000000-8", "20-00000001-9", "20-00000001-0", "03-00000000-7", "30-0000000-7", "30-000000000-7", "30.00000000.7",
        "CUIT 30-00000000-7", "٣٠٠٠٠٠٠٠٠٠٧"})
    void givenAMistypedCuit_whenParsed_thenItIsRefused(String typed) {
        assertThat(TaxId.parse(typed)).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {"http://qr.afip.gob.ar/?qr=prueba,,", "https://qr.afip.gob.ar/?qr=prueba",
        "http://qr.arca.gob.ar/?qr=prueba", "https://www.arca.gob.ar/960/x", "HTTP://QR.AFIP.GOB.AR/?qr=prueba"})
    void givenADataFiscalLinkOfTheTaxAgency_whenParsed_thenItIsAccepted(String url) {
        assertThat(OfficialLink.parse(Target.DATA_FISCAL, url)).map(OfficialLink::url).contains(url);
    }

    @ParameterizedTest
    @ValueSource(strings = {"http://qr.afip.gob.ar/", "http://qr.afip.gob.ar", "http://qr.afip.gob.ar/?",
        "http://qr.afip.gob.ar.evil.example/?qr=x", "http://evilafip.gob.ar/?qr=x", "http://evil.example/?qr=afip.gob.ar/",
        "http://user@qr.afip.gob.ar/?qr=x", "http://qr.afip.gob.ar:8080/?qr=x", "http:///qr.afip.gob.ar/?qr=x",
        "javascript:alert(1)//qr.afip.gob.ar/?qr=x", "ftp://qr.afip.gob.ar/x", "https://www.argentina.gob.ar/x",
        "<a href=\"http://qr.afip.gob.ar/?qr=x\">"})
    void givenADataFiscalLinkThatCouldLeadElsewhere_whenParsed_thenItIsRefused(String url) {
        assertThat(OfficialLink.parse(Target.DATA_FISCAL, url)).isEmpty();
    }

    @ParameterizedTest
    @EnumSource(value = Target.class, names = {"CONSUMER_DEFENSE", "FEDERAL_CLAIMS"})
    void givenAConsumerLink_whenParsed_thenItMustBeAnHttpsPageOfTheState(Target target) {
        assertThat(OfficialLink.parse(target, "https://www.argentina.gob.ar/economia/defensadelconsumidor")).isPresent();
        assertThat(OfficialLink.parse(target, "https://autogestion.produccion.gob.ar/consumidores")).isPresent();
        assertThat(OfficialLink.parse(target, "http://www.argentina.gob.ar/x")).isEmpty();
        assertThat(OfficialLink.parse(target, "https://www.argentina.gob.ar/")).isEmpty();
        assertThat(OfficialLink.parse(target, "https://gob.ar.evil.example/x")).isEmpty();
        assertThat(OfficialLink.parse(target, "https://evilgob.ar/x")).isEmpty();
    }

    @Test
    void givenALinkOver300Characters_whenParsed_thenItIsRefused() {
        String url = "https://www.argentina.gob.ar/" + "a".repeat(300 - 29);
        assertThat(OfficialLink.parse(Target.CONSUMER_DEFENSE, url)).isPresent();
        assertThat(OfficialLink.parse(Target.CONSUMER_DEFENSE, url + "a")).isEmpty();
    }

    @Test
    void givenOnlySomeSellerData_whenEdited_thenTheRestIsNone() {
        var edit = edit(new SellerData.Typed(" Vendedor de Prueba S.A. ", null, "  ", null, null, "", null));

        assertThat(edit).isInstanceOf(StoreSettings.Edit.Edited.class);
        assertThat(((StoreSettings.Edit.Edited) edit).settings().seller()).isEqualTo(new SellerData(
            Optional.of(new PlainText("Vendedor de Prueba S.A.")), Optional.empty(), Optional.empty(),
            Optional.empty(), Optional.empty(), Optional.empty(), Optional.empty()));
    }

    @Test
    void givenEverySellerValueInvalid_whenEdited_thenEachIsNamed() {
        var edit = edit(new SellerData.Typed("a".repeat(121), "30-00000000-8", "a".repeat(61), "a".repeat(161),
            "https://evil.example/x", "https://evil.example/x", "http://www.argentina.gob.ar/x"));

        assertThat(edit).isEqualTo(new StoreSettings.Edit.Invalid(Set.of(Field.LEGAL_NAME, Field.TAX_ID,
            Field.VAT_CONDITION, Field.LEGAL_ADDRESS, Field.DATA_FISCAL_URL, Field.CONSUMER_DEFENSE_URL,
            Field.FEDERAL_CLAIMS_URL)));
    }

    @Test
    void givenSellerTextsAtTheirLimits_whenEdited_thenTheyAreAccepted() {
        assertThat(edit(new SellerData.Typed("a".repeat(120), null, "a".repeat(60), "a".repeat(160), null, null,
            null))).isInstanceOf(StoreSettings.Edit.Edited.class);
    }
}
