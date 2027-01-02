-- Run ONCE on a database made with the first version (npm run upgrade).
ALTER TABLE products ADD COLUMN mrp INTEGER NOT NULL DEFAULT 0;
ALTER TABLE products ADD COLUMN category TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN sizes TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN featured INTEGER NOT NULL DEFAULT 0;
