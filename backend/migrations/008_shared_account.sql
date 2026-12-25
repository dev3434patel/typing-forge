-- Optional: sign-in through a shared Sparow account (config 'sparow_account'). Says which local user belongs to
-- which shared account. Installations that keep their own accounts can apply this safely; the table stays empty.
CREATE TABLE IF NOT EXISTS shared_accounts (
 account_uid CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 linked_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 PRIMARY KEY(account_uid),
 UNIQUE KEY shared_accounts_user(user_id),
 CONSTRAINT shared_accounts_user_fk FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT IGNORE INTO schema_metadata(version) VALUES(8);
