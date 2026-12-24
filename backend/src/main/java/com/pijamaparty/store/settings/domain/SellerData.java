package com.pijamaparty.store.settings.domain;

import static com.pijamaparty.store.settings.domain.StoreSettings.optional;

import com.pijamaparty.store.settings.domain.StoreSettings.Field;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

/**
 * UC-36, RNF-30.2, RNF-30.3: who sells, as the footer identifies it, and the official links next to it. Each value is
 * empty when the store has none, and the footer then leaves out its whole line. The store states nothing on its own:
 * every value is what the administrator typed.
 *
 * @param vatCondition as the business's accountant words it: free text, not a list the store would have to keep right
 */
public record SellerData(Optional<PlainText> legalName, Optional<TaxId> taxId, Optional<PlainText> vatCondition,
                         Optional<PlainText> legalAddress, Optional<OfficialLink> dataFiscal,
                         Optional<OfficialLink> consumerDefense, Optional<OfficialLink> federalClaims) {

    public static final int MAX_LEGAL_NAME = 120;
    public static final int MAX_VAT_CONDITION = 60;
    public static final int MAX_LEGAL_ADDRESS = 160;

    public static final SellerData NONE = new SellerData(Optional.empty(), Optional.empty(), Optional.empty(),
        Optional.empty(), Optional.empty(), Optional.empty(), Optional.empty());

    public SellerData {
        Objects.requireNonNull(legalName, "legalName");
        Objects.requireNonNull(taxId, "taxId");
        Objects.requireNonNull(vatCondition, "vatCondition");
        Objects.requireNonNull(legalAddress, "legalAddress");
        requireTarget(dataFiscal, OfficialLink.Target.DATA_FISCAL);
        requireTarget(consumerDefense, OfficialLink.Target.CONSUMER_DEFENSE);
        requireTarget(federalClaims, OfficialLink.Target.FEDERAL_CLAIMS);
    }

    /** The values as the administrator typed them: null or blank is "none". */
    public record Typed(String legalName, String taxId, String vatCondition, String legalAddress,
                        String dataFiscalUrl, String consumerDefenseUrl, String federalClaimsUrl) {

        public static final Typed NONE = new Typed(null, null, null, null, null, null, null);
    }

    /** The typed values; a refused one is left empty and adds its field to {@code invalid}. */
    static SellerData parse(Typed typed, Set<Field> invalid) {
        return new SellerData(
            optional(typed.legalName(), text -> PlainText.parse(text, MAX_LEGAL_NAME), Field.LEGAL_NAME, invalid),
            optional(typed.taxId(), TaxId::parse, Field.TAX_ID, invalid),
            optional(typed.vatCondition(), text -> PlainText.parse(text, MAX_VAT_CONDITION), Field.VAT_CONDITION,
                invalid),
            optional(typed.legalAddress(), text -> PlainText.parse(text, MAX_LEGAL_ADDRESS), Field.LEGAL_ADDRESS,
                invalid),
            optional(typed.dataFiscalUrl(), url -> OfficialLink.parse(OfficialLink.Target.DATA_FISCAL, url),
                Field.DATA_FISCAL_URL, invalid),
            optional(typed.consumerDefenseUrl(), url -> OfficialLink.parse(OfficialLink.Target.CONSUMER_DEFENSE, url),
                Field.CONSUMER_DEFENSE_URL, invalid),
            optional(typed.federalClaimsUrl(), url -> OfficialLink.parse(OfficialLink.Target.FEDERAL_CLAIMS, url),
                Field.FEDERAL_CLAIMS_URL, invalid));
    }

    private static void requireTarget(Optional<OfficialLink> link, OfficialLink.Target target) {
        if (link.filter(candidate -> candidate.target() != target).isPresent()) {
            throw new IllegalArgumentException("not a link to " + target);
        }
    }
}
