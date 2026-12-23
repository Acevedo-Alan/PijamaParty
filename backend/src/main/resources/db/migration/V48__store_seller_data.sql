-- T-E6-30 (UC-36, RNF-30.2, RNF-30.3): who sells and the official links of the footer, edited in "Datos de la tienda".
-- Every column starts null, so the store shows none of it until the administrator types it. The application already has
-- UPDATE on the table (V42). Business data the law asks to publish, no data of buyers: still no Row Level Security.
-- The checks back the domain rules; the CUIT's check digit is the domain's alone.

ALTER TABLE store_settings
    ADD COLUMN legal_name           TEXT,
    -- Digits only.
    ADD COLUMN tax_id               TEXT,
    ADD COLUMN vat_condition        TEXT,
    ADD COLUMN legal_address        TEXT,
    -- ARCA's QR addresses do not answer over https, so this one also takes http.
    ADD COLUMN data_fiscal_url      TEXT,
    ADD COLUMN consumer_defense_url TEXT,
    ADD COLUMN federal_claims_url   TEXT,
    ADD CONSTRAINT store_settings_legal_name_ck CHECK (
        char_length(legal_name) BETWEEN 1 AND 120 AND legal_name !~ '[[:cntrl:]]' AND legal_name = btrim(legal_name)),
    ADD CONSTRAINT store_settings_tax_id_ck CHECK (tax_id ~ '^[0-9]{11}$'),
    ADD CONSTRAINT store_settings_vat_condition_ck CHECK (
        char_length(vat_condition) BETWEEN 1 AND 60 AND vat_condition !~ '[[:cntrl:]]'
        AND vat_condition = btrim(vat_condition)),
    ADD CONSTRAINT store_settings_legal_address_ck CHECK (
        char_length(legal_address) BETWEEN 1 AND 160 AND legal_address !~ '[[:cntrl:]]'
        AND legal_address = btrim(legal_address)),
    ADD CONSTRAINT store_settings_data_fiscal_url_ck CHECK (
        char_length(data_fiscal_url) <= 300
        AND data_fiscal_url ~* '^https?://([a-z0-9-]+\.)+(afip|arca)\.gob\.ar/[^[:space:]]'),
    ADD CONSTRAINT store_settings_consumer_defense_url_ck CHECK (
        char_length(consumer_defense_url) <= 300
        AND consumer_defense_url ~* '^https://([a-z0-9-]+\.)+gob\.ar/[^[:space:]]'),
    ADD CONSTRAINT store_settings_federal_claims_url_ck CHECK (
        char_length(federal_claims_url) <= 300
        AND federal_claims_url ~* '^https://([a-z0-9-]+\.)+gob\.ar/[^[:space:]]');
