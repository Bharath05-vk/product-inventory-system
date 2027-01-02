-- Run once on working Phase 8 database. Back up first.
USE inventory_db;

CREATE TABLE IF NOT EXISTS business_partners (
    id INT AUTO_INCREMENT PRIMARY KEY,
    partner_type ENUM('customer','supplier') NOT NULL,
    name VARCHAR(100) NOT NULL,
    phone VARCHAR(30) NOT NULL DEFAULT '',
    email VARCHAR(150) NOT NULL DEFAULT '',
    address VARCHAR(500) NOT NULL DEFAULT '',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_partner_type_name (partner_type, name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tax_rates (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    rate DECIMAL(5,2) NOT NULL,
    CHECK (rate >= 0 AND rate <= 100)
) ENGINE=InnoDB;

-- Snapshots keep historical amounts correct after edits to master records.
ALTER TABLE inventory_orders
    ADD COLUMN partner_id INT NULL,
    ADD COLUMN tax_id INT NULL,
    ADD COLUMN subtotal DECIMAL(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN tax_name VARCHAR(100) NOT NULL DEFAULT '',
    ADD COLUMN tax_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
    ADD COLUMN tax_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
    ADD CONSTRAINT fk_order_partner FOREIGN KEY (partner_id) REFERENCES business_partners(id) ON DELETE RESTRICT,
    ADD CONSTRAINT fk_order_tax FOREIGN KEY (tax_id) REFERENCES tax_rates(id) ON DELETE SET NULL;

SET @previous_safe_updates = @@SQL_SAFE_UPDATES;
SET SQL_SAFE_UPDATES = 0;

-- Preserve previous totals; past orders had no separately recorded tax.
UPDATE inventory_orders SET subtotal = order_total
WHERE id > 0 AND subtotal = 0 AND tax_amount = 0 AND order_total > 0;

-- Recover actual names from existing orders (no fabricated contact details).
INSERT IGNORE INTO business_partners (partner_type, name)
SELECT DISTINCT IF(order_type='purchase','supplier','customer'), party_name
FROM inventory_orders;

UPDATE inventory_orders o
JOIN business_partners p ON p.name = o.party_name
    AND p.partner_type = IF(o.order_type='purchase','supplier','customer')
SET o.partner_id = p.id
WHERE o.id > 0 AND o.partner_id IS NULL;

SET SQL_SAFE_UPDATES = @previous_safe_updates;
SHOW TABLES;
SHOW COLUMNS FROM inventory_orders;
