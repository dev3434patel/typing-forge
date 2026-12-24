-- Hindi typing test: verifiable certificates, a weekly leaderboard and manually granted Pro access.
-- Additive only. Certificates store the result summary and nothing else (no keystrokes, email or IP).
SET NAMES utf8mb4;
CREATE TABLE IF NOT EXISTS hindi_certificates (
 id CHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
 holder_name VARCHAR(80) NOT NULL,
 preset_id VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 layout_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 duration_seconds SMALLINT UNSIGNED NOT NULL,
 gross_wpm DOUBLE NOT NULL,
 net_wpm DOUBLE NOT NULL,
 accuracy DOUBLE NOT NULL,
 error_percent DOUBLE NOT NULL,
 kdph INT UNSIGNED NOT NULL,
 full_mistakes SMALLINT UNSIGNED NOT NULL,
 half_mistakes SMALLINT UNSIGNED NOT NULL,
 typed_words SMALLINT UNSIGNED NOT NULL,
 passage_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 taken_at DATETIME(3) NOT NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 revoked TINYINT(1) NOT NULL DEFAULT 0,
 PRIMARY KEY(id),
 KEY hindi_certificates_owner(user_id),
 CONSTRAINT hindi_certificates_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS hindi_leaderboard (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 preset_id VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 layout_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 net_wpm DOUBLE NOT NULL,
 gross_wpm DOUBLE NOT NULL,
 accuracy DOUBLE NOT NULL,
 correct_words SMALLINT UNSIGNED NOT NULL,
 duration_seconds SMALLINT UNSIGNED NOT NULL,
 week_start DATE NOT NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 PRIMARY KEY(id),
 KEY hindi_board_week(preset_id, layout_id, week_start, net_wpm),
 KEY hindi_board_all(preset_id, layout_id, net_wpm),
 KEY hindi_board_user(user_id, preset_id, layout_id, week_start),
 CONSTRAINT hindi_leaderboard_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS hindi_entitlements (
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 plan VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'pro',
 valid_until DATETIME(3) NOT NULL,
 granted_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
 note VARCHAR(200) NULL,
 updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 PRIMARY KEY(user_id),
 CONSTRAINT hindi_entitlements_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT IGNORE INTO schema_metadata(version) VALUES(7);
