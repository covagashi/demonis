/*
Script/File: ops.ts
Description: Opérations serveur (état, démarrage, sauvegarde, backup, arrêt, redémarrage) — port Linux de Status/Start/Stop/Restart/Backup-Demonis.ps1.
*/

import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import archiver from 'archiver';
import { config } from './config.ts';
import { gameSave, gameStop, loginStop } from './control.ts';
import {
  formatDate,
  portListeners,
  portOpen,
  portOwner,
  processInfo,
  timestampCompact,
  waitPort,
} from './ports.ts';
import { getProperty, RuntimeError } from './properties.ts';

const execFileAsync = promisify(execFile);

// ---------------------------------------------------------------------------
// Status-Demonis.ps1 -Json
// ---------------------------------------------------------------------------

async function portStatus(port: number, name: string) {
  const listener = (await portListeners(port))[0] ?? null;
  const proc = listener?.pid ? processInfo(listener.pid) : null;
  return {
    name,
    port,
    open: listener !== null,
    address: listener?.address ?? null,
    pid: listener?.pid ?? null,
    process: proc?.name ?? listener?.process ?? null,
    executable: proc?.executable ?? null,
    startedAt: proc?.startedAt ?? null,
    uptimeSeconds: proc?.uptimeSeconds ?? null,
  };
}

function backupFiles(): fs.Dirent[] {
  try {
    return fs
      .readdirSync(config.backupsDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && /^Demonis-Backup-.*\.zip$/.test(entry.name))
      .sort(
        (a, b) =>
          fs.statSync(path.join(config.backupsDir, b.name)).mtimeMs -
          fs.statSync(path.join(config.backupsDir, a.name)).mtimeMs,
      );
  } catch {
    return [];
  }
}

export async function status(): Promise<Record<string, unknown>> {
  const loginBind = getProperty(config.loginConfig, 'system.server.login.ip');
  const gameAdvertisedHost = getProperty(config.gameConfig, 'server.host');
  const loginPublicReady = loginBind === '0.0.0.0' || loginBind === config.lanIP;
  const gamePublicReady = gameAdvertisedHost === config.publicIP;

  const endpoints = [
    await portStatus(config.mariaDbPort, 'MariaDB'),
    await portStatus(config.loginPort, 'Login'),
    await portStatus(config.exchangePort, 'Exchange'),
    await portStatus(config.gamePort, 'Game'),
    await portStatus(config.httpPort, 'Admin HTTP'),
  ];

  const backups = backupFiles();
  let latestBackup: Record<string, unknown> | null = null;
  const latest = backups[0];
  if (latest) {
    const full = path.join(config.backupsDir, latest.name);
    const stat = fs.statSync(full);
    latestBackup = { path: full, createdAt: formatDate(stat.mtime), sizeBytes: stat.size };
  }

  const javaPath = await whichJava();
  const loginOpen = endpoints[1]!.open;
  const gameOpen = endpoints[3]!.open;

  return {
    generatedAt: formatDate(new Date()),
    version: config.version,
    managementVersion: config.managementVersion,
    java: { path: javaPath, exists: javaPath !== null },
    network: {
      publicIP: config.publicIP,
      lanIP: config.lanIP,
      gateway: config.gateway,
      loginConfiguredBind: loginBind,
      gameAdvertisedHost,
      loginPublicReady,
      gamePublicReady,
      publicConfigReady: loginPublicReady && gamePublicReady,
      natRequired: [
        `${config.publicIP}:${config.loginPort} -> ${config.lanIP}:${config.loginPort}`,
        `${config.publicIP}:${config.gamePort} -> ${config.lanIP}:${config.gamePort}`,
      ],
    },
    services: {
      mariaDb: endpoints[0]!.open ? 'Running' : 'Stopped',
      apache: endpoints[4]!.open ? 'Running' : 'Stopped',
    },
    management: {
      loginControlPatched: hasClass(config.loginDir, 'org/starloco/locos/kernel/ManagementControl.class'),
      gameControlPatched: hasClass(config.gameDir, 'kernel/ManagementControl.class'),
      loginControlReady: loginOpen && fs.existsSync(config.loginControlDir),
      gameControlReady: gameOpen && fs.existsSync(config.gameControlDir),
      backupDirectory: config.backupsDir,
      backupCount: backups.length,
      latestBackup,
      retentionDays: config.backupRetentionDays,
    },
    endpoints,
  };
}

function hasClass(moduleDir: string, relative: string): boolean {
  return ['build/classes/kotlin/main', 'build/classes/java/main', 'build/classes'].some((base) =>
    fs.existsSync(path.join(moduleDir, base, relative)),
  );
}

async function whichJava(): Promise<string | null> {
  if (process.env.JAVA_HOME) {
    const candidate = path.join(process.env.JAVA_HOME, 'bin', 'java');
    if (fs.existsSync(candidate)) return candidate;
  }
  try {
    const { stdout } = await execFileAsync('sh', ['-c', 'command -v java'], { timeout: 3000 });
    const found = stdout.trim();
    return found === '' ? null : found;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Démarrage (Start-Demonis.ps1 / Start-Game-Demonis.ps1)
// ---------------------------------------------------------------------------

function assertBuilds(): void {
  const required: Array<[string, string]> = [
    [config.loginDir, 'org/starloco/locos/kernel/Main.class'],
    [config.gameDir, 'kernel/Main.class'],
    [config.loginDir, 'org/starloco/locos/kernel/ManagementControl.class'],
    [config.gameDir, 'kernel/ManagementControl.class'],
  ];
  for (const [dir, relative] of required) {
    if (!hasClass(dir, relative)) {
      throw new RuntimeError(
        `Build Demonis incomplet ou patch Management absent : ${path.join(dir, 'build/classes', relative)}`,
      );
    }
  }
}

function launch(
  component: 'Login' | 'Game',
  command: string,
): { pid: number | null; output: string; error: string } {
  const timestamp = timestampCompact();
  const output = path.join(config.logsDir, `${component}-Console-${timestamp}.log`);
  const error = path.join(config.logsDir, `${component}-Error-${timestamp}.log`);
  fs.mkdirSync(config.logsDir, { recursive: true });
  const out = fs.openSync(output, 'a');
  const err = fs.openSync(error, 'a');
  const child = spawn('/bin/sh', ['-c', command], {
    cwd: config.projectRoot,
    detached: true,
    stdio: ['ignore', out, err],
    env: { ...process.env, DEMONIS_WEB_MODE: '1' },
  });
  child.unref();
  fs.closeSync(out);
  fs.closeSync(err);

  const lower = component.toLowerCase();
  fs.writeFileSync(path.join(config.runtimeDir, `${lower}.pid`), String(child.pid ?? ''), 'ascii');
  fs.writeFileSync(path.join(config.runtimeDir, `${lower}-console.path`), output, 'utf8');
  fs.writeFileSync(path.join(config.runtimeDir, `${lower}-error.path`), error, 'utf8');
  return { pid: child.pid ?? null, output, error };
}

export async function startAll(webMode = true): Promise<string[]> {
  const lines: string[] = [];
  fs.mkdirSync(config.logsDir, { recursive: true });
  fs.mkdirSync(config.runtimeDir, { recursive: true });
  assertBuilds();
  lines.push('=== Demonis 1.43.7 - Démarrage ===');

  if (!(await portOpen(config.mariaDbPort))) {
    if (webMode) {
      throw new RuntimeError(
        "MariaDB est arrêté. Démarrer MariaDB (docker compose up -d mariadb) avant d'utiliser le bouton Web.",
      );
    }
    lines.push('Démarrage de MariaDB...');
    await execFileAsync('/bin/sh', ['-c', config.mariaDbStartCommand], {
      cwd: config.projectRoot,
      timeout: 120000,
    });
  }
  if (!(await waitPort(config.mariaDbPort, true, 30))) {
    throw new RuntimeError(`MariaDB n'écoute pas sur le port ${config.mariaDbPort}.`);
  }

  const loginOpen = await portOpen(config.loginPort);
  const exchangeOpen = await portOpen(config.exchangePort);
  if (loginOpen !== exchangeOpen) {
    throw new RuntimeError(
      `État Login incohérent : les ports ${config.loginPort} et ${config.exchangePort} doivent être ouverts ensemble.`,
    );
  }

  if (loginOpen && exchangeOpen) {
    const loginOwner = await portOwner(config.loginPort);
    const exchangeOwner = await portOwner(config.exchangePort);
    if (loginOwner === null || exchangeOwner === null || loginOwner.pid !== exchangeOwner.pid) {
      throw new RuntimeError(
        'Login et Exchange sont ouverts mais ne sont pas détenus par le même processus.',
      );
    }
    if (loginOwner.name !== 'java') {
      throw new RuntimeError(`Le port Login est occupé par ${loginOwner.name ?? 'inconnu'}, pas par Java.`);
    }
    lines.push(`Demonis Login + Exchange déjà démarrés (PID ${loginOwner.pid}).`);
  } else {
    lines.push('Démarrage de Demonis Login...');
    const started = launch('Login', config.loginStartCommand);
    if (!(await waitPort(config.loginPort, true, 45))) {
      throw new RuntimeError(
        `Demonis Login ne s'est pas ouvert sur le port ${config.loginPort}. Consulter ${started.error}`,
      );
    }
    if (!(await waitPort(config.exchangePort, true, 15))) {
      throw new RuntimeError(
        `Demonis Exchange ne s'est pas ouvert sur le port ${config.exchangePort}. Consulter ${started.error}`,
      );
    }
  }

  if (await portOpen(config.gamePort)) {
    const owner = await portOwner(config.gamePort);
    if (owner === null || owner.name !== 'java') {
      throw new RuntimeError(
        `Le port Game ${config.gamePort} est occupé par un processus inattendu : ${owner?.name ?? 'inconnu'}.`,
      );
    }
    lines.push(`Demonis Game déjà démarré (PID ${owner.pid}).`);
  } else {
    lines.push('Démarrage de Demonis Game...');
    const started = launch('Game', config.gameStartCommand);
    if (!(await waitPort(config.gamePort, true, 600))) {
      throw new RuntimeError(
        `Demonis Game ne s'est pas ouvert sur le port ${config.gamePort}. Consulter ${started.error}`,
      );
    }
  }

  lines.push('');
  lines.push('Demonis est opérationnel.');
  lines.push(`Login public cible : ${config.publicIP}:${config.loginPort}`);
  lines.push(`Game public cible  : ${config.publicIP}:${config.gamePort}`);
  lines.push(`Exchange interne   : 127.0.0.1:${config.exchangePort}`);
  lines.push(`MariaDB interne    : 127.0.0.1:${config.mariaDbPort}`);
  return lines;
}

export async function startGame(): Promise<string[]> {
  const lines: string[] = [];
  fs.mkdirSync(config.logsDir, { recursive: true });
  fs.mkdirSync(config.runtimeDir, { recursive: true });
  assertBuilds();
  lines.push('=== Demonis 1.43.7 - Démarrage Game ===');

  if (!(await portOpen(config.mariaDbPort))) {
    throw new RuntimeError(`MariaDB n'écoute pas sur le port ${config.mariaDbPort}.`);
  }
  if (!(await portOpen(config.loginPort)) || !(await portOpen(config.exchangePort))) {
    throw new RuntimeError('Login + Exchange doivent être démarrés avant le Game.');
  }
  if (await portOpen(config.gamePort)) {
    const owner = await portOwner(config.gamePort);
    lines.push(`Demonis Game déjà démarré (PID ${owner?.pid ?? '?'}).`);
    return lines;
  }

  lines.push('Démarrage de Demonis Game...');
  const started = launch('Game', config.gameStartCommand);
  if (!(await waitPort(config.gamePort, true, 600))) {
    throw new RuntimeError(
      `Demonis Game ne s'est pas ouvert sur le port ${config.gamePort}. Consulter ${started.error}`,
    );
  }
  if (!fs.existsSync(config.gameControlDir)) {
    throw new RuntimeError(`Game démarré mais canal de contrôle absent : ${config.gameControlDir}`);
  }
  lines.push(`Demonis Game opérationnel sur le port ${config.gamePort}.`);
  return lines;
}

// ---------------------------------------------------------------------------
// Arrêts / redémarrages / sauvegarde
// ---------------------------------------------------------------------------

export async function save(): Promise<string[]> {
  return ['=== Demonis 1.43.7 - Sauvegarde Game ===', await gameSave(120)];
}

export async function stopGame(): Promise<string[]> {
  return ['=== Demonis 1.43.7 - Arrêt Game ===', await gameStop(120)];
}

export async function stopAll(): Promise<string[]> {
  const lines = ['=== Demonis 1.43.7 - Arrêt ==='];
  if (await portOpen(config.gamePort)) {
    lines.push('Arrêt propre du Game...');
    lines.push(await gameStop(120));
  } else {
    lines.push('Game déjà arrêté.');
  }
  if ((await portOpen(config.loginPort)) || (await portOpen(config.exchangePort))) {
    lines.push('Arrêt propre du Login + Exchange...');
    lines.push(await loginStop(45));
  } else {
    lines.push('Login + Exchange déjà arrêtés.');
  }
  for (const name of ['game.pid', 'login.pid']) {
    fs.rmSync(path.join(config.runtimeDir, name), { force: true });
  }
  lines.push('Demonis est arrêté proprement.');
  return lines;
}

export async function restartGame(): Promise<string[]> {
  const lines = ['=== Demonis 1.43.7 - Redémarrage Game ==='];
  if (await portOpen(config.gamePort)) lines.push(await gameStop(120));
  return lines.concat(await startGame());
}

export async function restartAll(webMode = true): Promise<string[]> {
  const lines = ['=== Demonis 1.43.7 - Redémarrage complet ==='];
  return lines.concat(await stopAll(), await startAll(webMode));
}

// ---------------------------------------------------------------------------
// Backup-Demonis.ps1 + Backup-Achievements.ps1
// ---------------------------------------------------------------------------

interface DbDefinition {
  host: string;
  port: string;
  user: string;
  pass: string;
  name: string;
}

function databaseDefinition(prefix: 'login' | 'game' | 'site'): DbDefinition {
  const base = `database.${prefix}`;
  const def = {
    host: getProperty(config.gameConfig, `${base}.host`),
    port: getProperty(config.gameConfig, `${base}.port`),
    user: getProperty(config.gameConfig, `${base}.user`),
    pass: getProperty(config.gameConfig, `${base}.pass`),
    name: getProperty(config.gameConfig, `${base}.name`),
  };
  for (const [key, value] of Object.entries(def)) {
    if (value === null) throw new RuntimeError(`Configuration MariaDB incomplète pour ${prefix} : ${key}.`);
  }
  return def as DbDefinition;
}

async function commandExists(name: string): Promise<boolean> {
  try {
    await execFileAsync('sh', ['-c', `command -v ${name}`], { timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

/**
 * Commande Docker utilisable par ce processus : `docker` si le socket est accessible,
 * sinon `sudo -n docker` (utilisateur hors du groupe docker mais sudo sans mot de passe),
 * ou la valeur explicite de DEMONIS_DOCKER_CMD.
 */
async function dockerCommand(): Promise<string[] | null> {
  const candidates = config.dockerCommand
    ? [config.dockerCommand.split(/\s+/)]
    : [['docker'], ['sudo', '-n', 'docker']];
  for (const argv of candidates) {
    const [exe, ...rest] = argv;
    if (!exe || !(await commandExists(exe))) continue;
    try {
      await execFileAsync(exe, [...rest, 'version', '--format', '{{.Server.Version}}'], { timeout: 10000 });
      return argv;
    } catch {
      // socket inaccessible ou sudo refusé : candidat suivant
    }
  }
  return null;
}

/** Get-DemonisMariaDbDumpExecutable : binaire local, sinon docker exec. Le mot de passe ne passe jamais par la ligne de commande. */
async function dumpRunner(): Promise<{
  label: string;
  run: (db: DbDefinition, target: string) => Promise<void>;
}> {
  const dumpArgs = (db: DbDefinition, withHost: boolean) => [
    ...(withHost ? [`--host=${db.host}`, `--port=${db.port}`] : []),
    `--user=${db.user}`,
    '--single-transaction',
    '--quick',
    '--triggers',
    '--hex-blob',
    '--default-character-set=utf8mb4',
    db.name,
  ];

  const candidates = config.dumpExecutable ? [config.dumpExecutable] : ['mariadb-dump', 'mysqldump'];
  for (const exe of candidates) {
    if (await commandExists(exe)) {
      return {
        label: exe,
        run: (db, target) =>
          streamDump(db.name, target, exe, dumpArgs(db, true), { ...process.env, MYSQL_PWD: db.pass }, null),
      };
    }
  }

  const docker = await dockerCommand();
  if (docker !== null) {
    const container = config.mariaDbContainer;
    // Le mot de passe est transmis sur stdin (première ligne), jamais dans les arguments.
    const script =
      'IFS= read -r MYSQL_PWD; export MYSQL_PWD; command -v mariadb-dump >/dev/null 2>&1 && exec mariadb-dump "$@"; exec mysqldump "$@"';
    return {
      label: `${docker.join(' ')} exec ${container} mariadb-dump`,
      run: (db, target) =>
        streamDump(
          db.name,
          target,
          docker[0]!,
          [...docker.slice(1), 'exec', '-i', container, 'sh', '-c', script, 'dump', ...dumpArgs(db, false)],
          process.env,
          db.pass + '\n',
        ),
    };
  }

  throw new RuntimeError(
    'mariadb-dump / mysqldump introuvable (ni binaire local, ni conteneur Docker MariaDB).',
  );
}

/** Exécute le dump en diffusant stdout vers le fichier cible ; l'erreur ne reprend que stderr. */
function streamDump(
  dbName: string,
  target: string,
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  stdin: string | null,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(target);
    const child = spawn(command, args, { env, stdio: [stdin === null ? 'ignore' : 'pipe', 'pipe', 'pipe'] });
    let stderr = '';
    child.stderr?.on('data', (chunk: Buffer) => {
      if (stderr.length < 8192) stderr += chunk.toString('utf8');
    });
    child.stdout?.pipe(output);
    if (stdin !== null && child.stdin) {
      child.stdin.end(stdin);
    }
    const timer = setTimeout(() => child.kill('SIGKILL'), 30 * 60 * 1000);
    child.on('error', (error) => {
      clearTimeout(timer);
      output.destroy();
      reject(new RuntimeError(`Échec export ${dbName} : ${error.message}`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      output.end(() => {
        if (code !== 0) {
          reject(new RuntimeError(`Échec export ${dbName}, code ${code ?? '?'} : ${stderr.trim()}`));
          return;
        }
        resolve();
      });
    });
  });
}

function backupAchievements(gameDirectory: string, destination: string): void {
  const source = path.join(gameDirectory, 'achievements');
  if (!fs.existsSync(path.join(source, 'enabled'))) return;
  const target = path.join(destination, 'achievements');
  fs.mkdirSync(target, { recursive: true });
  for (const name of ['enabled', 'catalog.json', 'compatibility-report.json']) {
    const file = path.join(source, name);
    if (fs.existsSync(file) && fs.statSync(file).isFile()) fs.copyFileSync(file, path.join(target, name));
  }
  const pending = path.join(source, 'outbox');
  if (fs.existsSync(pending) && fs.statSync(pending).isDirectory()) {
    const outbox = path.join(target, 'outbox');
    fs.mkdirSync(outbox, { recursive: true });
    for (const entry of fs.readdirSync(pending, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
      try {
        fs.copyFileSync(path.join(pending, entry.name), path.join(outbox, entry.name));
      } catch (error) {
        if (fs.existsSync(path.join(pending, entry.name))) throw error;
      }
    }
  }
}

function zipDirectory(sourceDir: string, archivePath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(archivePath);
    const archive = archiver('zip', { zlib: { level: 9 } });
    output.on('close', () => resolve());
    output.on('error', reject);
    archive.on('error', reject);
    archive.pipe(output);
    archive.directory(sourceDir, false);
    void archive.finalize();
  });
}

export async function backup(): Promise<string[]> {
  const lines = ['=== Demonis 1.43.7 - Backup MariaDB ==='];
  fs.mkdirSync(config.backupsDir, { recursive: true });
  fs.mkdirSync(config.runtimeDir, { recursive: true });

  if (!(await portOpen(config.mariaDbPort))) {
    throw new RuntimeError(`MariaDB n'écoute pas sur le port ${config.mariaDbPort}.`);
  }
  if (await portOpen(config.gamePort)) {
    lines.push('Sauvegarde du monde avant export SQL...');
    lines.push(await gameSave(120));
  } else {
    lines.push('Game arrêté : export SQL sans sauvegarde à chaud préalable.');
  }

  const dump = await dumpRunner();
  const timestamp = timestampCompact();
  const workDir = path.join(config.backupsDir, `.work-${timestamp}`);
  const archive = path.join(config.backupsDir, `Demonis-Backup-${timestamp}.zip`);
  fs.mkdirSync(workDir, { recursive: true });

  try {
    backupAchievements(config.gameDir, workDir);
    const definitions = [databaseDefinition('login'), databaseDefinition('game'), databaseDefinition('site')];
    for (const db of definitions) {
      lines.push(`Export de ${db.name}...`);
      const sqlPath = path.join(workDir, `${db.name}.sql`);
      await dump.run(db, sqlPath);
      if (!fs.existsSync(sqlPath) || fs.statSync(sqlPath).size === 0) {
        throw new RuntimeError(`Export SQL vide ou absent : ${sqlPath}`);
      }
    }

    const metadata = {
      version: config.version,
      createdAt: formatDate(new Date()),
      machine: os.hostname(),
      dumpExecutable: dump.label,
      databases: definitions.map((d) => d.name),
      retentionDays: config.backupRetentionDays,
    };
    fs.writeFileSync(path.join(workDir, 'backup-metadata.json'), JSON.stringify(metadata, null, 2), 'utf8');

    await zipDirectory(workDir, archive);
    if (!fs.existsSync(archive) || fs.statSync(archive).size === 0) {
      throw new RuntimeError(`Archive de backup absente ou vide : ${archive}`);
    }
    fs.writeFileSync(path.join(config.runtimeDir, 'backup.last'), archive, 'utf8');
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }

  const cutoff = Date.now() - config.backupRetentionDays * 86400000;
  for (const entry of backupFiles()) {
    const full = path.join(config.backupsDir, entry.name);
    if (fs.statSync(full).mtimeMs < cutoff) fs.rmSync(full, { force: true });
  }

  const size = fs.statSync(archive).size;
  lines.push(`Backup terminé : ${archive}`);
  lines.push(`Taille : ${(size / 1048576).toFixed(2)} Mo`);
  lines.push(`Rétention : ${config.backupRetentionDays} jours`);
  return lines;
}
