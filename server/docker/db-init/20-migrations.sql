-- Migraciones post-import, todas idempotentes (IF NOT EXISTS / WHERE).
-- Origen: Demonis/02-game/sql/Prestige-1.8.58.sql, add_inventory_shortcuts.sql
--         y Demonis/01-login/sql/migration_clear_passwords.sql.
ALTER TABLE demonis_login.players
  ADD COLUMN IF NOT EXISTS prestige INT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS prestige_xp BIGINT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS prestige_accounted_xp BIGINT UNSIGNED NOT NULL DEFAULT 0;
UPDATE demonis_login.players
  SET prestige_accounted_xp = GREATEST(xp, 7407232000)
  WHERE prestige_accounted_xp = 0 AND prestige = 0 AND prestige_xp = 0;
ALTER TABLE demonis_login.players
  ADD COLUMN IF NOT EXISTS inventory_shortcuts TEXT DEFAULT NULL;
-- El login ya no hashea: contraseñas en claro. admin1/admin si existe.
UPDATE demonis_login.accounts SET pass = 'admin' WHERE account = 'admin1';
-- Upstream 1.8.102 (sprint S07): esquema de los dumps del 15-oct-2026 (Demonis/00-kit/db-1.43.7).
-- Bouclier runique: estado en el objeto y recibos de las transacciones.
ALTER TABLE demonis_login.`world.entity.objects`
  ADD COLUMN IF NOT EXISTS rune_shield_state TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS demonis_login.demonis_rune_shield_creation_receipt (
  `operation` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `request_hash` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `player_id` int(11) NOT NULL,
  `account_id` int(11) NOT NULL,
  `server_id` int(11) NOT NULL,
  `shield_id` bigint(20) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`operation`),
  UNIQUE KEY `player_id` (`player_id`),
  UNIQUE KEY `shield_id` (`shield_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE TABLE IF NOT EXISTS demonis_login.demonis_rune_shield_receipt (
  `operation` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `request_hash` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `shield_id` bigint(20) NOT NULL,
  `rune_id` bigint(20) NOT NULL,
  `consumed` int(11) NOT NULL,
  `next_state` text NOT NULL,
  `debit_ledger` text NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`operation`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
-- Fabricación desde el banco: recibos.
CREATE TABLE IF NOT EXISTS demonis_game.modern_craft_receipts (
  `attempt_key` varchar(60) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `player_id` int(11) NOT NULL,
  `account_id` int(11) NOT NULL,
  `payload` mediumtext NOT NULL,
  `committed_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`attempt_key`),
  KEY `owner_time` (`player_id`,`committed_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- HDV: índices por objeto.
CREATE INDEX IF NOT EXISTS idx_demonis_system_hdv_item ON demonis_game.demonis_system_hdv_entries (item_id);
CREATE INDEX IF NOT EXISTS idx_demonis_hdv_item ON demonis_game.hdvs_items (itemID);
