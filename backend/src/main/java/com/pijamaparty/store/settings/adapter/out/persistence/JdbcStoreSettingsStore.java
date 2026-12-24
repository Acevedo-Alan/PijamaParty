package com.pijamaparty.store.settings.adapter.out.persistence;

import com.pijamaparty.store.settings.application.LoadStoreSettings;
import com.pijamaparty.store.settings.application.SaveStoreSettings;
import com.pijamaparty.store.settings.domain.ContactEmail;
import com.pijamaparty.store.settings.domain.LowStockThreshold;
import com.pijamaparty.store.settings.domain.OfficialLink;
import com.pijamaparty.store.settings.domain.PlainText;
import com.pijamaparty.store.settings.domain.SellerData;
import com.pijamaparty.store.settings.domain.SocialLink;
import com.pijamaparty.store.settings.domain.StoreSettings;
import com.pijamaparty.store.settings.domain.TaxId;
import com.pijamaparty.store.settings.domain.WhatsAppNumber;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.function.Function;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * The store's settings in table {@code store_settings} (V42, V48), a single row, in the caller's transaction. The database
 * also enforces the rules of UC-36, so a value the domain let through by mistake fails instead of being stored.
 */
@Repository
class JdbcStoreSettingsStore implements LoadStoreSettings, SaveStoreSettings {

    private static final String SELECT = """
        SELECT email, whatsapp_number, opening_hours, address, instagram_url, facebook_url, tiktok_url, announcement,
               low_stock_threshold, legal_name, tax_id, vat_condition, legal_address, data_fiscal_url,
               consumer_defense_url, federal_claims_url, version
        FROM store_settings
        """;

    // Only from the version before: two saves from the same version cannot both win (UC-36).
    private static final String UPDATE = """
        UPDATE store_settings
        SET email = :email,
            whatsapp_number = :whatsAppNumber,
            opening_hours = :openingHours,
            address = :address,
            instagram_url = :instagramUrl,
            facebook_url = :facebookUrl,
            tiktok_url = :tiktokUrl,
            announcement = :announcement,
            low_stock_threshold = :lowStockThreshold,
            legal_name = :legalName,
            tax_id = :taxId,
            vat_condition = :vatCondition,
            legal_address = :legalAddress,
            data_fiscal_url = :dataFiscalUrl,
            consumer_defense_url = :consumerDefenseUrl,
            federal_claims_url = :federalClaimsUrl,
            version = :version,
            updated_at = :at
        WHERE version = :previousVersion
        """;

    private final NamedParameterJdbcTemplate jdbc;

    JdbcStoreSettingsStore(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public StoreSettings load() {
        return jdbc.queryForObject(SELECT, new MapSqlParameterSource(), (row, rowNumber) -> new StoreSettings(
            text(row, "email", ContactEmail::new),
            text(row, "whatsapp_number", WhatsAppNumber::new),
            text(row, "opening_hours", PlainText::new),
            text(row, "address", PlainText::new),
            text(row, "instagram_url", url -> new SocialLink(SocialLink.Network.INSTAGRAM, url)),
            text(row, "facebook_url", url -> new SocialLink(SocialLink.Network.FACEBOOK, url)),
            text(row, "tiktok_url", url -> new SocialLink(SocialLink.Network.TIKTOK, url)),
            text(row, "announcement", PlainText::new),
            new LowStockThreshold(row.getInt("low_stock_threshold")),
            new SellerData(
                text(row, "legal_name", PlainText::new),
                text(row, "tax_id", TaxId::new),
                text(row, "vat_condition", PlainText::new),
                text(row, "legal_address", PlainText::new),
                text(row, "data_fiscal_url", url -> new OfficialLink(OfficialLink.Target.DATA_FISCAL, url)),
                text(row, "consumer_defense_url",
                    url -> new OfficialLink(OfficialLink.Target.CONSUMER_DEFENSE, url)),
                text(row, "federal_claims_url", url -> new OfficialLink(OfficialLink.Target.FEDERAL_CLAIMS, url))),
            row.getLong("version")));
    }

    @Override
    public boolean save(StoreSettings settings, Instant at) {
        SellerData seller = settings.seller();
        int updated = jdbc.update(UPDATE, new MapSqlParameterSource()
            .addValue("email", settings.email().map(ContactEmail::value).orElse(null))
            .addValue("whatsAppNumber", settings.whatsAppNumber().map(WhatsAppNumber::digits).orElse(null))
            .addValue("openingHours", settings.openingHours().map(PlainText::value).orElse(null))
            .addValue("address", settings.address().map(PlainText::value).orElse(null))
            .addValue("instagramUrl", settings.instagram().map(SocialLink::url).orElse(null))
            .addValue("facebookUrl", settings.facebook().map(SocialLink::url).orElse(null))
            .addValue("tiktokUrl", settings.tiktok().map(SocialLink::url).orElse(null))
            .addValue("announcement", settings.announcement().map(PlainText::value).orElse(null))
            .addValue("lowStockThreshold", settings.lowStockThreshold().units())
            .addValue("legalName", seller.legalName().map(PlainText::value).orElse(null))
            .addValue("taxId", seller.taxId().map(TaxId::digits).orElse(null))
            .addValue("vatCondition", seller.vatCondition().map(PlainText::value).orElse(null))
            .addValue("legalAddress", seller.legalAddress().map(PlainText::value).orElse(null))
            .addValue("dataFiscalUrl", seller.dataFiscal().map(OfficialLink::url).orElse(null))
            .addValue("consumerDefenseUrl", seller.consumerDefense().map(OfficialLink::url).orElse(null))
            .addValue("federalClaimsUrl", seller.federalClaims().map(OfficialLink::url).orElse(null))
            .addValue("version", settings.version())
            .addValue("previousVersion", settings.version() - 1)
            .addValue("at", at.atOffset(ZoneOffset.UTC)));
        return updated == 1;
    }

    private static <T> Optional<T> text(ResultSet row, String column, Function<String, T> type) throws SQLException {
        return Optional.ofNullable(row.getString(column)).map(type);
    }
}
