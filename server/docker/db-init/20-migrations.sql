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
-- Telemetría (sprint 41, T5): sesiones de juego para el enganche. El game crea la tabla al
-- arrancar si falta (feature/telemetry/PlaySessions.kt); aquí, para una BD nueva.
CREATE TABLE IF NOT EXISTS demonis_login.pippop_play_sessions (
  `id` bigint(20) NOT NULL AUTO_INCREMENT,
  `account_id` int(11) NOT NULL,
  `player_id` int(11) NOT NULL,
  `started_at` datetime NOT NULL,
  `last_seen` datetime NOT NULL,
  `ended_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `account_time` (`account_id`, `started_at`),
  KEY `started` (`started_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- Grafana lee solo esto: las sesiones y el día de registro de las cuentas (nada de contraseñas,
-- correos ni IP). Para una BD ya importada: docker compose exec -T mariadb mariadb -uroot -pdemonis < docker/db-init/20-migrations.sql
CREATE USER IF NOT EXISTS 'pippop_grafana'@'127.0.0.1' IDENTIFIED BY 'pippop_grafana';
CREATE USER IF NOT EXISTS 'pippop_grafana'@'localhost' IDENTIFIED BY 'pippop_grafana';
GRANT SELECT ON demonis_login.pippop_play_sessions TO 'pippop_grafana'@'127.0.0.1', 'pippop_grafana'@'localhost';
GRANT SELECT (guid, dateRegister) ON demonis_login.accounts TO 'pippop_grafana'@'127.0.0.1', 'pippop_grafana'@'localhost';
-- Donaciones por Ko-fi (sprint 42, docs/donaciones.md). El game crea la tabla al arrancar si falta
-- (feature/donations/SqlDonationStore.kt); aquí, para una BD nueva.
CREATE TABLE IF NOT EXISTS demonis_login.pippop_donations (
  `kofi_transaction_id` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `kofi_message_id` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `type` varchar(32) NOT NULL,
  `amount` decimal(10,2) DEFAULT NULL,
  `currency` varchar(8) NOT NULL,
  `from_name` varchar(64) NOT NULL DEFAULT '',
  `account_id` int(11) DEFAULT NULL,
  `points` int(11) NOT NULL DEFAULT 0,
  `status` varchar(16) NOT NULL,
  `notified` tinyint(1) NOT NULL DEFAULT 0,
  `received_at` datetime NOT NULL,
  `credited_at` datetime DEFAULT NULL,
  `refunded_at` datetime DEFAULT NULL,
  PRIMARY KEY (`kofi_transaction_id`),
  KEY `account_status` (`account_id`, `status`),
  KEY `status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- Liga mensual del Kolizeum 1 contra 1 (sprints 44 y 45, docs/pvp-fantasma.md). El game crea las
-- tablas al arrancar si faltan (feature/league/SqlLeagueStore.kt); aquí, para una BD nueva.
CREATE TABLE IF NOT EXISTS demonis_game.pippop_league_players (
  `player_id` int(11) NOT NULL,
  `account_id` int(11) NOT NULL,
  `rating` int(11) NOT NULL DEFAULT 1000,
  `fights` int(11) NOT NULL DEFAULT 0,
  `wins` int(11) NOT NULL DEFAULT 0,
  `losses` int(11) NOT NULL DEFAULT 0,
  `season` varchar(7) NOT NULL DEFAULT '',
  `ai_profile` char(1) NOT NULL DEFAULT 'a',
  `ai_spells` varchar(32) NOT NULL DEFAULT '',
  `updated_at` datetime NOT NULL,
  PRIMARY KEY (`player_id`),
  KEY `account` (`account_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS demonis_game.pippop_league_fights (
  `id` bigint(20) NOT NULL AUTO_INCREMENT,
  `season` varchar(7) NOT NULL,
  `started_at` datetime NOT NULL,
  `duration_ms` bigint(20) NOT NULL DEFAULT 0,
  `mode` varchar(5) NOT NULL,
  `attacker_id` int(11) NOT NULL,
  `attacker_account` int(11) NOT NULL,
  `defender_id` int(11) NOT NULL,
  `defender_account` int(11) NOT NULL,
  `winner_id` int(11) NOT NULL,
  `attacker_before` int(11) NOT NULL,
  `attacker_after` int(11) NOT NULL,
  `defender_before` int(11) NOT NULL,
  `defender_after` int(11) NOT NULL,
  `snapshot_version` int(11) NOT NULL DEFAULT 0,
  `seed` bigint(20) NOT NULL,
  `attacker_spells` int(11) NOT NULL DEFAULT 0,
  `defender_spells` int(11) NOT NULL DEFAULT 0,
  `defender_seen` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `defender_seen` (`defender_id`, `defender_seen`),
  KEY `attacker_time` (`attacker_id`, `started_at`),
  KEY `season` (`season`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS demonis_game.pippop_league_seasons (
  `id` varchar(7) NOT NULL,
  `opened_at` datetime NOT NULL,
  `closed_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS demonis_game.pippop_league_history (
  `season` varchar(7) NOT NULL,
  `player_id` int(11) NOT NULL,
  `account_id` int(11) NOT NULL,
  `position` int(11) NOT NULL,
  `rating` int(11) NOT NULL,
  `division` tinyint(4) NOT NULL,
  `wins` int(11) NOT NULL,
  `losses` int(11) NOT NULL,
  `points` int(11) NOT NULL,
  PRIMARY KEY (`season`, `player_id`)
-- Instantáneas de los fantasmas del Kolizeum puntuado (sprint 44, docs/pvp-fantasma.md). El game crea
-- la tabla al arrancar si falta (feature/league/ghost/SqlGhostSnapshots.kt); aquí, para una BD nueva.
CREATE TABLE IF NOT EXISTS demonis_game.pippop_ghost_snapshots (
  `player_id` int(11) NOT NULL,
  `version` int(11) NOT NULL,
  `account_id` int(11) NOT NULL,
  `hash` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `payload` mediumtext NOT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`player_id`, `version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- Mensajes automáticos de Pippop (sprint 63, T10). Los tres de los volcados eran de Demonis, en francés
-- (wiki y Discord que no son los nuestros); el game los lee de aquí (PubData.kt) y los manda cada
-- 20 minutos con el prefijo «(Mensaje automático)» (WorldPub.kt). Idempotente: borra los franceses y
-- añade los nuestros si faltan.
SET NAMES utf8mb4;
DELETE FROM demonis_login.pubs WHERE `data` LIKE 'Si vous %';
INSERT INTO demonis_login.pubs (`data`, `server`)
  SELECT 'Si te quedas bloqueado en un combate, escribe .fightdeblo para pasar el turno.', 2 FROM DUAL
  WHERE NOT EXISTS (SELECT 1 FROM demonis_login.pubs WHERE `data` LIKE 'Si te quedas bloqueado%');
INSERT INTO demonis_login.pubs (`data`, `server`)
  SELECT '¿Dudas o sugerencias sobre Pippop? Únete a nuestro Discord: https://discord.gg/3XDhuAxR9V', 2 FROM DUAL
  WHERE NOT EXISTS (SELECT 1 FROM demonis_login.pubs WHERE `data` LIKE '%sugerencias sobre Pippop%');
INSERT INTO demonis_login.pubs (`data`, `server`)
  SELECT '¿Has encontrado un fallo? Cuéntalo en el Discord de Pippop: https://discord.gg/3XDhuAxR9V', 2 FROM DUAL
  WHERE NOT EXISTS (SELECT 1 FROM demonis_login.pubs WHERE `data` LIKE '¿Has encontrado un fallo?%');
