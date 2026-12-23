-- MySQL 8.4, InnoDB. Run as the migration owner with the target database selected.
-- No DROP/ALTER, GRANT, passwords or changes to application account records.
CREATE TABLE IF NOT EXISTS yike_users (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  username VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  salt BINARY(16) NOT NULL,
  password_hash BINARY(32) NOT NULL,
  role ENUM('operator','admin') NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY(id), UNIQUE KEY yike_username(username)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS yike_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  token_hash BINARY(32) NOT NULL,
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  expires_at BIGINT NOT NULL, created_at BIGINT NOT NULL,
  PRIMARY KEY(id), UNIQUE KEY yike_session_hash(token_hash),
  KEY yike_user_session_id(user_id,id), KEY yike_user_expiry(user_id,expires_at),
  CONSTRAINT yike_session_user FOREIGN KEY(user_id) REFERENCES yike_users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS yike_auth_schema (
  version INT UNSIGNED NOT NULL PRIMARY KEY
) ENGINE=InnoDB;
INSERT IGNORE INTO yike_auth_schema(version) VALUES (1);
