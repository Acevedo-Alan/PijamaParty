package com.pijamaparty.store.settings.adapter.out.persistence;

import org.springframework.jdbc.core.JdbcTemplate;

/** Puts the single row of {@code store_settings} back as V42 and V48 left it, for the tests that change it. */
public final class StoreSettingsRow {

    private StoreSettingsRow() {
    }

    public static void reset(JdbcTemplate owner) {
        owner.update("""
            update store_settings
            set email = null, whatsapp_number = '5493425304507', opening_hours = null, address = null,
                instagram_url = 'https://www.instagram.com/pijamaparty.zzz/', facebook_url = null, tiktok_url = null,
                announcement = null, low_stock_threshold = 3, legal_name = null, tax_id = null,
                vat_condition = null, legal_address = null, data_fiscal_url = null, consumer_defense_url = null,
                federal_claims_url = null, version = 0
            """);
    }
}
