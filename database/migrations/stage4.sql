-- Stage 4: Run once in the EXISTING Stage 2 schema after making a backup.
USE inventory_db;
ALTER TABLE email_history
  ADD COLUMN attachment_name VARCHAR(150) NULL,
  ADD COLUMN attachment MEDIUMBLOB NULL;
SHOW COLUMNS FROM email_history;
