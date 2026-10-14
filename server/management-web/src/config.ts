/*
Version: 1.0.0
Script/File: config.ts
Description: Centralise les chemins, ports et réglages du gestionnaire Demonis (port de Demonis-Common.ps1 + constantes PHP).
Context: Linux / Node 24+ / dépôt Pippop-kotlin
*/

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
// src/ ou dist/ → management-web/
const managementDir = path.resolve(moduleDir, '..');

function env(name: string, fallback: string): string {
  const value = process.env[name];
  return value !== undefined && value !== '' ? value : fallback;
}

function envInt(name: string, fallback: number): number {
  const value = Number.parseInt(env(name, String(fallback)), 10);
  return Number.isFinite(value) ? value : fallback;
}

const projectRoot = path.resolve(env('DEMONIS_ROOT', path.resolve(managementDir, '..')));
const loginDir = path.resolve(env('DEMONIS_LOGIN_DIR', path.join(projectRoot, 'login')));
const gameDir = path.resolve(env('DEMONIS_GAME_DIR', path.join(projectRoot, 'game')));

export const config = {
  projectRoot,
  managementDir,
  loginDir,
  gameDir,
  /** Client Retro (03-retro). Optionnel : sert uniquement les icônes d'objets. */
  clientDir: env('DEMONIS_CLIENT_DIR', ''),

  loginConfig: path.join(loginDir, 'config.properties'),
  gameConfig: path.join(gameDir, 'config.properties'),
  smartLootMarker: path.join(gameDir, 'smart-loot-engine.ready'),
  smartLootRuntime: path.join(gameDir, 'smart-loot-runtime.tsv'),

  logsDir: path.join(managementDir, 'Logs'),
  runtimeDir: path.join(managementDir, 'Runtime'),
  backupsDir: path.join(managementDir, 'Backups'),
  configBackupsDir: path.join(managementDir, 'ConfigBackups'),
  dataDir: path.join(managementDir, 'runtime'),
  publicDir: path.join(managementDir, 'public'),
  viewsDir: path.join(managementDir, 'views'),

  loginControlDir: path.join(loginDir, 'management-control'),
  gameControlDir: path.join(gameDir, 'management-control'),
  loginLogsDir: path.join(loginDir, 'Logs'),
  gameLogsDir: path.join(gameDir, 'Logs'),

  mariaDbPort: envInt('DEMONIS_MARIADB_PORT', 3307),
  loginPort: envInt('DEMONIS_LOGIN_PORT', 1135),
  exchangePort: envInt('DEMONIS_EXCHANGE_PORT', 6667),
  gamePort: envInt('DEMONIS_GAME_PORT', 5555),

  backupRetentionDays: envInt('DEMONIS_BACKUP_RETENTION_DAYS', 30),

  publicIP: env('DEMONIS_PUBLIC_IP', '127.0.0.1'),
  lanIP: env('DEMONIS_LAN_IP', '127.0.0.1'),
  gateway: env('DEMONIS_GATEWAY', '192.168.1.1'),

  /** Interface Web : écoute et réseaux autorisés (localhost toujours autorisé). */
  httpHost: env('DEMONIS_ADMIN_HOST', '127.0.0.1'),
  httpPort: envInt('DEMONIS_ADMIN_PORT', 8080),
  allowedNetworks: env('DEMONIS_ADMIN_ALLOW', '192.168.1.0/24')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),

  /**
   * Commandes de démarrage (exécutées depuis projectRoot via /bin/sh -c).
   * Par défaut : Gradle, comme documenté dans README.md.
   */
  loginStartCommand: env('DEMONIS_LOGIN_START_CMD', './gradlew :login:runLogin -q'),
  gameStartCommand: env('DEMONIS_GAME_START_CMD', './gradlew :game:runGame -q'),
  mariaDbStartCommand: env('DEMONIS_MARIADB_START_CMD', 'docker compose up -d mariadb'),
  /** Commande Docker explicite (ex. "sudo -n docker"); vide = détection docker / sudo -n docker. */
  dockerCommand: env('DEMONIS_DOCKER_CMD', ''),
  /** Conteneur MariaDB utilisé en repli pour mariadb-dump quand aucun binaire local n'existe. */
  mariaDbContainer: env('DEMONIS_MARIADB_CONTAINER', 'demonis-mariadb'),
  /** Binaire de dump explicite (sinon détection : mariadb-dump, mysqldump, docker exec). */
  dumpExecutable: env('DEMONIS_DUMP_EXE', ''),

  version: '1.43.7',
  managementVersion: '1.1.0',
} as const;

export type Component = 'Login' | 'Game';
