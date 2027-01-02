CREATE TABLE IF NOT EXISTS products (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  description TEXT    NOT NULL DEFAULT '',
  price       INTEGER NOT NULL,            -- in paise (100 paise = 1 rupee)
  stock       INTEGER NOT NULL DEFAULT 0,
  active      INTEGER NOT NULL DEFAULT 1,  -- 0 = hidden from the shop
  image       BLOB,
  image_type  TEXT,
  updated_at  INTEGER NOT NULL DEFAULT (unixepoch()),
  mrp         INTEGER NOT NULL DEFAULT 0,   -- original price in paise, for "SAVE %"
  category    TEXT    NOT NULL DEFAULT '',  -- women, men, accessories
  sizes       TEXT    NOT NULL DEFAULT '',  -- like S,M,L,XL
  featured    INTEGER NOT NULL DEFAULT 0    -- 1 = Best Seller
);

CREATE TABLE IF NOT EXISTS orders (
  id                TEXT PRIMARY KEY,
  created_at        INTEGER NOT NULL DEFAULT (unixepoch()),
  status            TEXT NOT NULL DEFAULT 'pending', -- pending, paid, shipped, delivered, cancelled
  name              TEXT NOT NULL,
  email             TEXT NOT NULL,
  phone             TEXT NOT NULL,
  address           TEXT NOT NULL,
  city              TEXT NOT NULL,
  pincode           TEXT NOT NULL,
  items             TEXT NOT NULL,          -- JSON list of what was bought
  shipping          INTEGER NOT NULL,
  total             INTEGER NOT NULL,
  razorpay_order_id TEXT UNIQUE,
  payment_id        TEXT,
  email_status      TEXT,                   -- sent, failed, not set up
  note              TEXT
);
CREATE INDEX IF NOT EXISTS orders_by_date ON orders (created_at);

-- Three sample products (only added when the shop is empty)
INSERT INTO products (name, description, price, stock)
SELECT * FROM (
  SELECT 'Sample Mug', 'A ceramic mug. Edit or hide me from the admin page.', 29900, 20
  UNION ALL SELECT 'Sample T-Shirt', 'Soft cotton tee.', 49900, 15
  UNION ALL SELECT 'Sample Notebook', 'A5, 120 ruled pages.', 14900, 40
) WHERE NOT EXISTS (SELECT 1 FROM products);
