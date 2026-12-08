-- Online Daily Gauntlet: one counted, server-replayed run per account per UTC day.
SET NAMES utf8mb4;
CREATE TABLE IF NOT EXISTS daily_gauntlet_runs (
 run_date DATE NOT NULL,
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 score INT UNSIGNED NOT NULL,
 wpm DOUBLE NOT NULL,
 accuracy DOUBLE NOT NULL,
 completed_words SMALLINT UNSIGNED NOT NULL,
 elapsed_ms INT UNSIGNED NOT NULL,
 status VARCHAR(16) NOT NULL,
 client_session_id VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 PRIMARY KEY(run_date, user_id),
 KEY daily_board(run_date, status, score, wpm),
 CONSTRAINT daily_gauntlet_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT IGNORE INTO schema_metadata(version) VALUES(6);
