-- Stage 1 + Stage 3. Run ONCE on the working Phase 9 database.
-- Back up inventory_db first. Stop both app servers during migration.
USE inventory_db;

ALTER TABLE inventory_orders
  ADD COLUMN order_status ENUM('completed','partially_returned','returned','cancelled') NOT NULL DEFAULT 'completed',
  ADD COLUMN returned_subtotal DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN returned_tax DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN refunded_amount DECIMAL(14,2) NOT NULL DEFAULT 0;

ALTER TABLE inventory_order_items
  ADD COLUMN returned_quantity INT NOT NULL DEFAULT 0;

ALTER TABLE stock_movements MODIFY COLUMN movement_type
  ENUM('opening','purchase','sale','adjustment','deletion','purchase_return','sale_return','purchase_cancel','sale_cancel') NOT NULL;

CREATE TABLE IF NOT EXISTS order_returns (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  action_type ENUM('return','cancel') NOT NULL,
  reason VARCHAR(500) NOT NULL,
  subtotal DECIMAL(14,2) NOT NULL,
  tax_amount DECIMAL(14,2) NOT NULL,
  refund_amount DECIMAL(14,2) NOT NULL,
  recorded_by VARCHAR(100) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES inventory_orders(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_return_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  return_id INT NOT NULL,
  order_item_id INT NOT NULL,
  quantity INT NOT NULL CHECK (quantity > 0),
  FOREIGN KEY (return_id) REFERENCES order_returns(id) ON DELETE RESTRICT,
  FOREIGN KEY (order_item_id) REFERENCES inventory_order_items(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS app_settings (
  id INT PRIMARY KEY,
  company_name VARCHAR(100) NOT NULL DEFAULT 'StockFlow',
  address VARCHAR(500) NOT NULL DEFAULT '',
  email VARCHAR(150) NOT NULL DEFAULT '',
  phone VARCHAR(30) NOT NULL DEFAULT '',
  logo MEDIUMTEXT NULL,
  invoice_footer VARCHAR(500) NOT NULL DEFAULT '',
  low_stock_limit INT NOT NULL DEFAULT 5 CHECK (low_stock_limit BETWEEN 1 AND 1000000),
  reminder_days INT NOT NULL DEFAULT 7 CHECK (reminder_days BETWEEN 0 AND 365)
) ENGINE=InnoDB;
INSERT IGNORE INTO app_settings (id) VALUES (1);

CREATE TABLE IF NOT EXISTS notification_reads (
  user_id BIGINT UNSIGNED NOT NULL,
  alert_key CHAR(64) NOT NULL,
  read_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, alert_key)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  actor VARCHAR(100) NOT NULL,
  role VARCHAR(20) NOT NULL,
  action VARCHAR(100) NOT NULL,
  target VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_date (created_at)
) ENGINE=InnoDB;

SHOW TABLES;
SHOW COLUMNS FROM inventory_orders;
SHOW COLUMNS FROM inventory_order_items LIKE 'returned_quantity';
