-- UC-06, UC-48 (T-E1-33): a photo can be the product's size table. It never stands for the product: it goes after the
-- product's photos, and "Ver tabla de talles" opens it. Stored photos are not marked: nothing says which ones are.
ALTER TABLE product_image ADD COLUMN size_table boolean NOT NULL DEFAULT false;
