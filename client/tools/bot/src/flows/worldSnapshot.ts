/**
 * Foto y restauración del mundo de los personajes de test (sprint 20, T13): las peleas dan XP,
 * kamas y botín, `ITEM` deja objetos y las misiones dejan filas; los e2e de Héroes II tienen que
 * dejar el mundo como lo encontraron (`docs/TESTING.md`). Sin dependencias del cliente: lo usan los
 * e2e del bot (Vitest) y el de la app (Playwright).
 *
 * Se lee y se escribe la base `demonis_login` del Docker de `server/` (`players`, `world.entity.objects`
 * y `world.entity.players.quests`) con `docker exec demonis-mariadb mariadb`. Escribir con el game
 * encendido no sirve (guarda a los personajes cargados al cerrar), así que `restoreWorld` solo
 * actúa si la foto actual difiere de la guardada: para el game, aplica el SQL de vuelta y lo
 * arranca, esperando a que diga que está listo y a que el login lo vea (cambia `servers.uptime`).
 * Los personajes tienen que estar desconectados antes de llamarla.
 */

import { spawn } from "node:child_process";

const DB_CONTAINER = "demonis-mariadb";
const GAME_CONTAINER = "demonis-game";
const READY_TEXT = "Server is ready ! Waiting for connection..";

export interface WorldSnapshot {
  readonly names: readonly string[];
  /** Sentencias SQL que devuelven `players` y `quests` a lo guardado. */
  readonly restoreSql: readonly string[];
  /** Mayor id de `world.entity.objects` al hacer la foto (lo posterior es de la prueba). */
  readonly maxObjectId: number;
  /** Texto comparable de las filas guardadas. */
  readonly fingerprint: string;
}

interface Out {
  code: number;
  output: string;
}

function run(command: string, args: readonly string[]): Promise<Out> {
  return new Promise<Out>((resolve, reject) => {
    const child = spawn(command, [...args], { shell: false });
    let output = "";
    child.stdout.on("data", (c: Buffer) => {
      output += c.toString("utf8");
    });
    child.stderr.on("data", (c: Buffer) => {
      output += c.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? 1, output }));
  });
}

async function sql(statement: string): Promise<string> {
  const r = await run("docker", [
    "exec",
    DB_CONTAINER,
    "mariadb",
    "-uroot",
    "-pdemonis",
    "-N",
    "-B",
    "demonis_login",
    "-e",
    statement,
  ]);
  if (r.code !== 0) throw new Error(`SQL falló: ${r.output.trim()}`);
  return r.output.trim();
}

const COLUMNS = [
  "level",
  "xp",
  "kamas",
  "capital",
  "spellboost",
  "vitalite",
  "force",
  "sagesse",
  "intelligence",
  "chance",
  "agilite",
  "pdvper",
  "energy",
  "map",
  "cell",
] as const;
const TEXT_COLUMNS = [
  "spells",
  "objets",
  "deadInformation",
  "jobs",
  "inventory_shortcuts",
] as const;

const quoted = (names: readonly string[]): string =>
  names.map((n) => `'${n.replace(/[^A-Za-z0-9_]/g, "")}'`).join(",");

/** Foto de los personajes `names` (nombres de personaje, p. ej. `Dcuno`). */
export async function snapshotWorld(
  names: readonly string[],
): Promise<WorldSnapshot> {
  const set = quoted(names);
  const parts = [
    ...COLUMNS.map((c) => `'\`${c}\`=',\`${c}\``),
    ...TEXT_COLUMNS.map((c) => `'\`${c}\`=',QUOTE(\`${c}\`)`),
  ];
  const players = await sql(
    `SELECT CONCAT('UPDATE players SET ',${parts.join(",',',")},' WHERE id=',id,';') FROM players WHERE name IN (${set}) ORDER BY id`,
  );
  const ids = (
    await sql(`SELECT id FROM players WHERE name IN (${set}) ORDER BY id`)
  )
    .split("\n")
    .filter((l) => l !== "");
  if (ids.length !== names.length) {
    throw new Error(
      `snapshotWorld: faltan personajes (${ids.length} de ${names.length})`,
    );
  }
  const idList = ids.join(",");
  const quests = await sql(
    `SELECT CONCAT('INSERT INTO \`world.entity.players.quests\` VALUES (',id,',',quest,',',finish,',',player,',',IFNULL(QUOTE(stepsValidation),'NULL'),');') FROM \`world.entity.players.quests\` WHERE player IN (${idList}) ORDER BY id`,
  );
  const maxObjectId = Number(
    await sql("SELECT MAX(id) FROM `world.entity.objects`"),
  );
  const banks = await bankRows(set);
  const social = await socialRows(set);
  const restoreSql = [
    ...players.split("\n").filter((l) => l !== ""),
    `DELETE FROM \`world.entity.players.quests\` WHERE player IN (${idList});`,
    ...quests.split("\n").filter((l) => l !== ""),
    ...banks.split("\n").filter((l) => l !== ""),
    ...social.restore,
    `DELETE FROM \`world.entity.objects\` WHERE id > ${maxObjectId};`,
  ];
  return {
    names,
    restoreSql,
    maxObjectId,
    fingerprint: await fingerprintOf(set, quests, maxObjectId),
  };
}

/** Bancos (`demonis_game.banks`, id = cuenta) de las cuentas de los personajes, como sentencias SQL. */
async function bankRows(set: string): Promise<string> {
  return sql(
    `SELECT CONCAT('REPLACE INTO demonis_game.banks (id,kamas,items) VALUES (',id,',',kamas,',',QUOTE(items),');') FROM demonis_game.banks WHERE id IN (SELECT account FROM players WHERE name IN (${set})) ORDER BY id`,
  );
}

/**
 * Estado social (sprint 23): amigos y enemigos (columnas de `accounts`), gremios
 * (`world.entity.guilds`) y miembros (`demonis_game.guild_members`). Los gremios y miembros se
 * guardan enteros (tablas pequeñas); `restore` los deja como estaban, `print` es la huella.
 */
async function socialRows(
  set: string,
): Promise<{ restore: string[]; print: string }> {
  const accounts = await sql(
    `SELECT CONCAT('UPDATE accounts SET friends=',QUOTE(friends),',enemy=',QUOTE(enemy),' WHERE guid=',guid,';') FROM accounts WHERE guid IN (SELECT account FROM players WHERE name IN (${set})) ORDER BY guid`,
  );
  const gcols = [
    "id",
    "name",
    "emblem",
    "lvl",
    "xp",
    "capital",
    "maxCollectors",
    "spells",
    "stats",
    "date",
    "announce",
    "announceDate",
    "announceAuthor",
    "note",
    "noteDate",
    "noteAuthor",
  ];
  const guilds = await sql(
    `SELECT CONCAT('REPLACE INTO \`world.entity.guilds\` (${gcols.map((c) => `\`${c}\``).join(",")}) VALUES (',${gcols.map((c) => `IFNULL(QUOTE(\`${c}\`),'NULL')`).join(",',',")},');') FROM \`world.entity.guilds\` ORDER BY id`,
  );
  const guildIds = (
    await sql("SELECT IFNULL(GROUP_CONCAT(id),'0') FROM `world.entity.guilds`")
  ).trim();
  const mcols = [
    "guid",
    "guild",
    "name",
    "level",
    "gfxid",
    "rank",
    "xpdone",
    "pxp",
    "rights",
    "align",
    "lastConnection",
  ];
  const members = await sql(
    `SELECT CONCAT('INSERT INTO demonis_game.guild_members VALUES (',${mcols.map((c) => `IFNULL(QUOTE(\`${c}\`),'NULL')`).join(",',',")},');') FROM demonis_game.guild_members ORDER BY guid`,
  );
  const lines = (x: string): string[] => x.split("\n").filter((l) => l !== "");
  return {
    restore: [
      ...lines(accounts),
      `DELETE FROM \`world.entity.guilds\` WHERE id NOT IN (${guildIds});`,
      ...lines(guilds),
      "DELETE FROM demonis_game.guild_members;",
      ...lines(members),
    ],
    print: JSON.stringify([accounts, guilds, members]),
  };
}

/**
 * Huella comparable: el game reordena `objets` al guardar, así que la lista se ordena; cuenta
 * también las filas de objetos creadas después de la foto.
 */
async function fingerprintOf(
  set: string,
  quests: string,
  maxObjectId: number,
): Promise<string> {
  const cols = [
    ...COLUMNS,
    "spells",
    "deadInformation",
    "jobs",
    "inventory_shortcuts",
  ]
    .map((c) => `\`${c}\``)
    .join(",'|',");
  const rows = (
    await sql(
      `SELECT CONCAT(id,'|',${cols},'#',objets) FROM players WHERE name IN (${set}) ORDER BY id`,
    )
  )
    .split("\n")
    .map((row) => {
      const at = row.indexOf("#");
      const objets = row
        .slice(at + 1)
        .split("|")
        .filter((x) => x !== "")
        .sort()
        .join(",");
      return `${row.slice(0, at)}#${objets}`;
    });
  const extra = await sql(
    `SELECT COUNT(*) FROM \`world.entity.objects\` WHERE id > ${maxObjectId}`,
  );
  return JSON.stringify([
    rows,
    quests,
    extra,
    await bankRows(set),
    (await socialRows(set)).print,
  ]);
}

/** Huella actual del mundo de la foto. */
async function currentFingerprint(snap: WorldSnapshot): Promise<string> {
  const set = quoted(snap.names);
  const ids = (
    await sql(`SELECT id FROM players WHERE name IN (${set}) ORDER BY id`)
  )
    .split("\n")
    .filter((l) => l !== "")
    .join(",");
  const quests = await sql(
    `SELECT CONCAT('INSERT INTO \`world.entity.players.quests\` VALUES (',id,',',quest,',',finish,',',player,',',IFNULL(QUOTE(stepsValidation),'NULL'),');') FROM \`world.entity.players.quests\` WHERE player IN (${ids}) ORDER BY id`,
  );
  return fingerprintOf(set, quests, snap.maxObjectId);
}

/** `true` si el mundo actual difiere de la foto. */
export async function worldChanged(snap: WorldSnapshot): Promise<boolean> {
  return (await currentFingerprint(snap)) !== snap.fingerprint;
}

const FINGERPRINT_PARTS = ["players", "quests", "objects", "banks", "social"];

/** Partes de la huella que difieren de la foto (para el mensaje de error). */
async function changedParts(snap: WorldSnapshot): Promise<string[]> {
  const now = JSON.parse(await currentFingerprint(snap)) as unknown[];
  const before = JSON.parse(snap.fingerprint) as unknown[];
  return FINGERPRINT_PARTS.filter(
    (_, i) => JSON.stringify(now[i]) !== JSON.stringify(before[i]),
  );
}

const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export interface RestoreResult {
  readonly changed: boolean;
  /** Milisegundos que tardó (0 si no hizo falta tocar nada). */
  readonly ms: number;
}

/** Devuelve el mundo a la foto si cambió; para y arranca el game si hace falta. */
export async function restoreWorld(
  snap: WorldSnapshot,
  log: (line: string) => void = console.log,
): Promise<RestoreResult> {
  if (!(await worldChanged(snap))) return { changed: false, ms: 0 };
  const t0 = Date.now();
  const uptimeBefore = await sql("SELECT uptime FROM servers WHERE id=2");
  log(`restoreWorld: ${snap.names.join(", ")} cambió; paro ${GAME_CONTAINER}`);
  const stopped = await run("docker", ["stop", "-t", "60", GAME_CONTAINER]);
  if (stopped.code !== 0) {
    throw new Error(`docker stop ${GAME_CONTAINER} falló: ${stopped.output}`);
  }
  let sqlError: unknown = null;
  try {
    for (const statement of snap.restoreSql) await sql(statement);
  } catch (err) {
    sqlError = err;
  }
  // El game se arranca siempre, también si el SQL falló.
  await startGame(uptimeBefore);
  if (sqlError !== null) throw sqlError;
  const still = await changedParts(snap);
  if (still.length > 0) {
    throw new Error(
      `restoreWorld: el mundo sigue distinto tras restaurar (${still.join(", ")})`,
    );
  }
  const ms = Date.now() - t0;
  log(`restoreWorld: restaurado en ${(ms / 1000).toFixed(1)} s`);
  return { changed: true, ms };
}

/** `docker start`, espera al mensaje de listo (300 s) y a que el login vea el servidor. */
async function startGame(uptimeBefore: string): Promise<void> {
  const since = new Date().toISOString();
  const started = await run("docker", ["start", GAME_CONTAINER]);
  if (started.code !== 0) {
    throw new Error(`docker start ${GAME_CONTAINER} falló: ${started.output}`);
  }
  const deadline = Date.now() + 300_000;
  for (;;) {
    const logs = await run("docker", [
      "logs",
      "--since",
      since,
      GAME_CONTAINER,
    ]);
    if (logs.output.includes(READY_TEXT)) break;
    if (Date.now() > deadline) {
      throw new Error(`${GAME_CONTAINER} no dijo "${READY_TEXT}" en 300 s`);
    }
    await wait(2000);
  }
  // El game se registra en el login al arrancar: `servers.uptime` cambia.
  for (let i = 0; i < 24; i++) {
    if ((await sql("SELECT uptime FROM servers WHERE id=2")) !== uptimeBefore) {
      break;
    }
    await wait(2500);
  }
  await wait(1500);
}
