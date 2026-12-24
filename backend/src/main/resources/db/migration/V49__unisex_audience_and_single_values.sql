-- T-E1-32 (UC-02, UC-06): a product can be for women and men alike.
ALTER TABLE product DROP CONSTRAINT product_audience_ck;
ALTER TABLE product ADD CONSTRAINT product_audience_ck CHECK (audience IN ('WOMEN', 'MEN', 'UNISEX', 'KIDS'));

-- T-E1-31 (UC-06, UC-49): the size or color of a product without them is always "Único" (SingleValue.java). Its other
-- spellings ("Unico", "ÚNICO") become it, unless the product already has that combination: those keep their text, as a
-- variant with stock or orders cannot be merged into another one. Only the text changes; the orders already placed
-- keep the one they were placed with.
UPDATE variant v
SET size = 'Único'
WHERE v.size <> 'Único'
  AND lower(translate(v.size, 'Úú', 'Uu')) = 'unico'
  AND NOT EXISTS (
      SELECT 1
      FROM variant other
      WHERE other.product_id = v.product_id AND other.color = v.color AND other.id <> v.id
        AND lower(translate(other.size, 'Úú', 'Uu')) = 'unico'
  );

UPDATE variant v
SET color = 'Único'
WHERE v.color <> 'Único'
  AND lower(translate(v.color, 'Úú', 'Uu')) = 'unico'
  AND NOT EXISTS (
      SELECT 1
      FROM variant other
      WHERE other.product_id = v.product_id AND other.size = v.size AND other.id <> v.id
        AND lower(translate(other.color, 'Úú', 'Uu')) = 'unico'
  );
