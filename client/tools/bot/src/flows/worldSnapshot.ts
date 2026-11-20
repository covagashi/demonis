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
  /** Menor y mayor id de `world.entity.mounts` al hacer la foto; se borran las nuevas de los personajes de la foto (el game crea otras para la casa de subastas). */
  readonly mountIds: readonly [number, number];
  /** Plantillas cuyo `sold` y `avgPrice` (precio medio del HDV) se guardan y se restauran. */
  readonly hdvTemplates?: readonly number[];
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
    `SET SESSION group_concat_max_len=1073741824; ${statement}`,
  ]);
  if (r.code !== 0) throw new Error(`SQL falló: ${r.output.trim()}`);
  return r.output.trim();
}

/**
 * Id de `players` de un personaje por su nombre (sprint 62). Los e2e que entran con el lanzador de
 * Héroes lo pasan como `expectedCharacters`: `dctest1` tiene un segundo personaje que no se toca
 * (`Tinstastaand`, `docs/backlog.md`, sprint 36) y sin el id la cuenta se queda en `charPick`.
 */
export async function playerIdByName(name: string): Promise<number> {
  const out = await sql(
    `SELECT id FROM players WHERE name='${name.replace(/'/g, "''")}' ORDER BY id LIMIT 1`,
  );
  const id = Number(out);
  if (out === "" || !Number.isInteger(id)) {
    throw new Error(`playerIdByName: no hay personaje «${name}» en players`);
  }
  return id;
}

/**
 * Objetos de la casa de subastas: el game genera ventas automáticas (`AutoHdvManager`) mientras
 * está encendido, con objetos nuevos que no son de la prueba y que `hdvs_items` y
 * `demonis_system_hdv_entries` referencian; no se cuentan ni se borran.
 */
const NOT_HDV =
  "id NOT IN (SELECT itemID FROM demonis_game.hdvs_items) AND id NOT IN (SELECT item_id FROM demonis_game.demonis_system_hdv_entries)";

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
  "mount",
  "mountxpgive",
  "prestige",
  "prestige_xp",
  "prestige_accounted_xp",
] as const;
const TEXT_COLUMNS = [
  "spells",
  "objets",
  "deadInformation",
  "jobs",
  "inventory_shortcuts",
  "savepos",
  "zaaps",
] as const;

const quoted = (names: readonly string[]): string =>
  names.map((n) => `'${n.replace(/[^A-Za-z0-9_]/g, "")}'`).join(",");

/** Foto de los personajes `names` (nombres de personaje, p. ej. `Dcuno`). */
export async function snapshotWorld(
  names: readonly string[],
  hdvTemplates: readonly number[] = [],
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
  const systems = await systemRows();
  const own = await ownObjectRows(set);
  const mountIds = await mountBounds();
  const hdv = await hdvRows(set, hdvTemplates);
  const fm = await fmReceiptRows(idList);
  const whole = await wholeTableRows();
  const restoreSql = [
    ...players.split("\n").filter((l) => l !== ""),
    `DELETE FROM \`world.entity.players.quests\` WHERE player IN (${idList});`,
    ...quests.split("\n").filter((l) => l !== ""),
    ...banks.split("\n").filter((l) => l !== ""),
    ...social.restore,
    ...systems.restore,
    ...hdv.restore,
    ...fm,
    ...whole.restore,
    ...own.restore,
    `DELETE FROM \`world.entity.mounts\` WHERE (id < ${mountIds[0]} OR id > ${mountIds[1]}) AND owner IN (${idList});`,
    `DELETE FROM \`world.entity.objects\` WHERE id > ${maxObjectId} AND ${NOT_HDV};`,
  ];
  return {
    names,
    restoreSql,
    maxObjectId,
    mountIds,
    hdvTemplates,
    fingerprint: await fingerprintOf(
      set,
      quests,
      maxObjectId,
      mountIds,
      hdvTemplates,
    ),
  };
}

/**
 * Recibos de la forjamagia moderna (sprint 26): cada intento `YFM|C` confirmado deja una fila en
 * `demonis_game.modern_fm_receipts` (`ModernFmStore.java:44`). Se borran los de los personajes de la
 * foto que no estaban al hacerla.
 */
async function fmReceiptRows(idList: string): Promise<string[]> {
  const keys = (
    await sql(
      `SELECT IFNULL(GROUP_CONCAT(QUOTE(attempt_key)),"''") FROM demonis_game.modern_fm_receipts WHERE player_id IN (${idList})`,
    )
  ).trim();
  return [
    `DELETE FROM demonis_game.modern_fm_receipts WHERE player_id IN (${idList}) AND attempt_key NOT IN (${keys});`,
  ];
}

/**
 * Tablas pequeñas que el game reescribe al jugar y que se guardan enteras (sprint 29): estado y recibos
 * de las misiones de Frigost (`FrigostQuestRuntime`) y cuentas y recibos de Gladiatrool (`GladiaStore`).
 * `restore` las vacía y las repone; `print` es la huella (cuenta y MD5 por tabla).
 */
const WHOLE_TABLES: readonly { name: string; key: string; cols: string[] }[] = [
  {
    name: "demonis_login.demonis_frigost_quest_state",
    key: "player_id,quest_id",
    cols: [
      "player_id",
      "quest_id",
      "revision",
      "cycle",
      "native_row_id",
      "state_json",
    ],
  },
  {
    name: "demonis_login.demonis_frigost_receipt",
    key: "player_id,operation_key",
    cols: [
      "player_id",
      "operation_key",
      "quest_id",
      "receipt_json",
      "pending_reconcile",
      "created_at",
    ],
  },
  {
    name: "demonis_game.demonis_gladia_accounts",
    key: "server_id,account_id",
    cols: ["server_id", "account_id", "revision", "state_json"],
  },
  {
    name: "demonis_game.demonis_gladia_receipts",
    key: "server_id,account_id,request_id",
    cols: [
      "server_id",
      "account_id",
      "request_id",
      "payload_sha",
      "revision",
      "created_at",
    ],
  },
];

async function wholeTableRows(): Promise<{ restore: string[]; print: string }> {
  // Primero los DELETE en orden inverso (los recibos de Gladiatrool dependen de las cuentas), luego los INSERT.
  const deletes = WHOLE_TABLES.map((t) => `DELETE FROM ${t.name};`).reverse();
  const restore: string[] = [];
  const prints: string[] = [];
  for (const t of WHOLE_TABLES) {
    const names = t.cols.map((c) => `\`${c}\``).join(",");
    const rows = (
      await sql(
        `SELECT CONCAT('(',${t.cols.map(lit).join(",',',")},')') FROM ${t.name} ORDER BY ${t.key}`,
      )
    )
      .split("\n")
      .filter((l) => l !== "");
    let chunk: string[] = [];
    let size = 0;
    for (const row of rows) {
      chunk.push(row);
      size += row.length;
      if (size > 60_000) {
        restore.push(
          `INSERT INTO ${t.name} (${names}) VALUES ${chunk.join(",")};`,
        );
        chunk = [];
        size = 0;
      }
    }
    if (chunk.length > 0)
      restore.push(
        `INSERT INTO ${t.name} (${names}) VALUES ${chunk.join(",")};`,
      );
    prints.push(
      await sql(
        `SELECT CONCAT(COUNT(*),':',IFNULL(MD5(GROUP_CONCAT(CONCAT_WS('|',${t.cols.map((c) => `\`${c}\``).join(",")}) ORDER BY ${t.key} SEPARATOR '#')),'')) FROM ${t.name}`,
      ),
    );
  }
  return { restore: [...deletes, ...restore], print: JSON.stringify(prints) };
}

/** Menor y mayor id de `world.entity.mounts` (los ids de monturas son negativos y las nuevas bajan). */
async function mountBounds(): Promise<[number, number]> {
  const [lo, hi] = (
    await sql("SELECT MIN(id),MAX(id) FROM `world.entity.mounts`")
  )
    .split("\t")
    .map(Number);
  return [lo ?? 0, hi ?? 0];
}

/**
 * Objetos que llevan los personajes (`players.objets`): las pilas existentes cambian de cantidad
 * (pan que se fabrica, recursos que se gastan) y se pueden consumir. `restore` repone cada fila
 * con `REPLACE`; `print` es la huella (cuenta y MD5).
 */
async function ownObjectRows(
  set: string,
): Promise<{ restore: string[]; print: string }> {
  const cols = [
    "id",
    "template",
    "quantity",
    "position",
    "stats",
    "puit",
    "rarity",
    "mimibiote",
    "rune_shield_state",
  ];
  const from = `\`world.entity.objects\` o JOIN players p ON FIND_IN_SET(o.id, REPLACE(p.objets,'|',',')) WHERE p.name IN (${set})`;
  const names = cols.map((c) => `\`${c}\``).join(",");
  const values = cols
    .map((c) => `IFNULL(QUOTE(o.\`${c}\`),'NULL')`)
    .join(",',',");
  const rows = (
    await sql(`SELECT CONCAT('(',${values},')') FROM ${from} ORDER BY o.id`)
  )
    .split("\n")
    .filter((l) => l !== "");
  const print = await sql(
    `SELECT CONCAT(COUNT(*),':',IFNULL(MD5(GROUP_CONCAT(CONCAT_WS('|',${cols.map((c) => `o.\`${c}\``).join(",")}) ORDER BY o.id SEPARATOR '#')),'')) FROM ${from}`,
  );
  return {
    restore:
      rows.length === 0
        ? []
        : [
            `REPLACE INTO \`world.entity.objects\` (${names}) VALUES ${rows.join(",")};`,
          ],
    print,
  };
}

/** Valores de una fila como literales SQL (`NULL`, número o cadena escapada). */
const lit = (c: string): string => `IFNULL(QUOTE(\`${c}\`),'NULL')`;

/**
 * Sistemas del mundo (sprint 24): casas (`demonis_game.houses`), cofres de casa
 * (`demonis_game.coffres`) y cercados (`demonis_game.mountpark_data`), tablas enteras. `restore`
 * las repone con `REPLACE` y borra lo añadido; `print` es la huella (un MD5 por tabla).
 */
async function systemRows(): Promise<{ restore: string[]; print: string }> {
  const tables: { name: string; key: string; cols: string[] }[] = [
    {
      name: "demonis_game.houses",
      key: "id",
      cols: [
        "id",
        "owner_id",
        "sale",
        "guild_id",
        "access",
        "key",
        "guild_rights",
      ],
    },
    {
      name: "demonis_game.coffres",
      key: "id",
      cols: ["id", "object", "kamas", "key", "owner_id"],
    },
    {
      name: "demonis_game.mountpark_data",
      key: "mapid",
      cols: [
        "mapid",
        "owner",
        "guild",
        "price",
        "data",
        "enclos",
        "ObjetPlacer",
        "durabilite",
      ],
    },
  ];
  const restore: string[] = [];
  const prints: string[] = [];
  for (const t of tables) {
    const names = t.cols.map((c) => `\`${c}\``).join(",");
    const rows = (
      await sql(
        `SELECT CONCAT('(',${t.cols.map(lit).join(",',',")},')') FROM ${t.name} ORDER BY \`${t.key}\``,
      )
    )
      .split("\n")
      .filter((l) => l !== "");
    const keys = (
      await sql(`SELECT IFNULL(GROUP_CONCAT(\`${t.key}\`),'0') FROM ${t.name}`)
    ).trim();
    restore.push(`DELETE FROM ${t.name} WHERE \`${t.key}\` NOT IN (${keys});`);
    // Las filas pueden llevar saltos de línea escapados; QUOTE los deja como \n literal.
    let chunk: string[] = [];
    let size = 0;
    for (const row of rows) {
      chunk.push(row);
      size += row.length;
      if (size > 60_000) {
        restore.push(
          `REPLACE INTO ${t.name} (${names}) VALUES ${chunk.join(",")};`,
        );
        chunk = [];
        size = 0;
      }
    }
    if (chunk.length > 0) {
      restore.push(
        `REPLACE INTO ${t.name} (${names}) VALUES ${chunk.join(",")};`,
      );
    }
    prints.push(
      await sql(
        `SELECT CONCAT(COUNT(*),':',IFNULL(MD5(GROUP_CONCAT(CONCAT_WS('|',${t.cols.map((c) => `\`${c}\``).join(",")}) ORDER BY \`${t.key}\` SEPARATOR '#')),'')) FROM ${t.name}`,
      ),
    );
  }
  return { restore, print: JSON.stringify(prints) };
}

/**
 * Casa de subastas (sprint 25): ofertas de las cuentas de la foto (`demonis_game.hdvs_items`), recibos
 * de venta donde son vendedoras o compradoras (`demonis_hdv_sales`) y las ventas y el precio medio de
 * cada plantilla (`item_template.sold`, `avgPrice`, que el game reescribe al poner o comprar). Las
 * ofertas del HDV automático no se tocan. Estas sentencias van antes de borrar los objetos nuevos, así
 * que los objetos de las ofertas borradas dejan de estar referenciados y se borran también.
 */
async function hdvRows(
  set: string,
  templates: readonly number[],
): Promise<{ restore: string[]; print: string }> {
  const accounts = `SELECT account FROM players WHERE name IN (${set})`;
  const lines = (x: string): string[] => x.split("\n").filter((l) => l !== "");
  const q = (c: string): string => `\`${c}\``;
  const offerCols = [
    "id",
    "map",
    "ownerGuid",
    "price",
    "count",
    "sellDate",
    "itemID",
    "seller_player",
    "sale_key",
  ];
  const offerWhere = `ownerGuid IN (${accounts})`;
  const offers = lines(
    await sql(
      `SELECT CONCAT('(',${offerCols.map(lit).join(",',',")},')') FROM demonis_game.hdvs_items WHERE ${offerWhere} ORDER BY id`,
    ),
  );
  const offerIds = (
    await sql(
      `SELECT IFNULL(GROUP_CONCAT(id),'0') FROM demonis_game.hdvs_items WHERE ${offerWhere}`,
    )
  ).trim();
  const saleCols = [
    "sale_key",
    "seller_player",
    "seller_account",
    "buyer_player",
    "buyer_account",
    "item_template",
    "item_name",
    "quantity",
    "proceeds",
    "sold_at",
    "buyer_after",
    "bank_after",
    "original_item",
    "recipient_item",
    "recipient_quantity",
    "item_type",
    "market_kind",
    "item_stats",
  ];
  const saleWhere = `(seller_account IN (${accounts}) OR buyer_account IN (${accounts}))`;
  const sales = lines(
    await sql(
      `SELECT CONCAT('(',${saleCols.map(lit).join(",',',")},')') FROM demonis_game.demonis_hdv_sales WHERE ${saleWhere} ORDER BY sale_key`,
    ),
  );
  const saleKeys = (
    await sql(
      `SELECT IFNULL(GROUP_CONCAT(QUOTE(sale_key)),"''") FROM demonis_game.demonis_hdv_sales WHERE ${saleWhere}`,
    )
  ).trim();
  const tplWhere = `id IN (${templates.length === 0 ? "0" : templates.join(",")})`;
  const tpl = lines(
    await sql(
      `SELECT CONCAT('UPDATE demonis_game.item_template SET sold=',sold,',avgPrice=',avgPrice,' WHERE id=',id,';') FROM demonis_game.item_template WHERE ${tplWhere} ORDER BY id`,
    ),
  );
  const restore = [
    `DELETE FROM demonis_game.hdvs_items WHERE ${offerWhere} AND id NOT IN (${offerIds});`,
    ...(offers.length === 0
      ? []
      : [
          `REPLACE INTO demonis_game.hdvs_items (${offerCols.map(q).join(",")}) VALUES ${offers.join(",")};`,
        ]),
    `DELETE FROM demonis_game.demonis_hdv_sales WHERE ${saleWhere} AND sale_key NOT IN (${saleKeys});`,
    ...(sales.length === 0
      ? []
      : [
          `REPLACE INTO demonis_game.demonis_hdv_sales (${saleCols.map(q).join(",")}) VALUES ${sales.join(",")};`,
        ]),
    ...tpl,
  ];
  const print = await sql(
    `SELECT CONCAT((SELECT COUNT(*) FROM demonis_game.hdvs_items WHERE ${offerWhere}),':',(SELECT COUNT(*) FROM demonis_game.demonis_hdv_sales WHERE ${saleWhere}),':',(SELECT IFNULL(MD5(GROUP_CONCAT(CONCAT_WS(',',id,sold,avgPrice) ORDER BY id)),'') FROM demonis_game.item_template WHERE ${tplWhere}))`,
  );
  return { restore, print };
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
  mountIds: readonly [number, number],
  hdvTemplates: readonly number[],
): Promise<string> {
  const cols = [
    ...COLUMNS,
    "spells",
    "deadInformation",
    "jobs",
    "inventory_shortcuts",
    "savepos",
    "zaaps",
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
    `SELECT COUNT(*) FROM \`world.entity.objects\` WHERE id > ${maxObjectId} AND ${NOT_HDV}`,
  );
  const newMounts = await sql(
    `SELECT COUNT(*) FROM \`world.entity.mounts\` WHERE (id < ${mountIds[0]} OR id > ${mountIds[1]}) AND owner IN (SELECT id FROM players WHERE name IN (${set}))`,
  );
  return JSON.stringify([
    rows,
    quests,
    extra,
    await bankRows(set),
    (await socialRows(set)).print,
    [(await systemRows()).print, newMounts],
    (await ownObjectRows(set)).print,
    (await hdvRows(set, hdvTemplates)).print,
    (await wholeTableRows()).print,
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
  return fingerprintOf(
    set,
    quests,
    snap.maxObjectId,
    snap.mountIds,
    snap.hdvTemplates ?? [],
  );
}

/** `true` si el mundo actual difiere de la foto. */
export async function worldChanged(snap: WorldSnapshot): Promise<boolean> {
  return (await currentFingerprint(snap)) !== snap.fingerprint;
}

const FINGERPRINT_PARTS = [
  "players",
  "quests",
  "objects",
  "banks",
  "social",
  "systems",
  "ownObjects",
  "hdv",
  "frigostGladia",
];

/** Partes de la huella que difieren de la foto (para el mensaje de error). */
export async function changedParts(snap: WorldSnapshot): Promise<string[]> {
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
    // Se agrupan las sentencias en llamadas de hasta unos 90 KB (el argumento de `-e` tiene tope).
    let batch: string[] = [];
    let size = 0;
    for (const statement of snap.restoreSql) {
      if (size + statement.length > 90_000 && batch.length > 0) {
        await sql(batch.join("\n"));
        batch = [];
        size = 0;
      }
      batch.push(statement);
      size += statement.length + 1;
    }
    if (batch.length > 0) await sql(batch.join("\n"));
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

/**
 * Sprint 49: aplica `statements` con el game parado y lo vuelve a arrancar (subir el nivel y el
 * capital de un gremio de test, que el game carga al arrancar y reescribe al guardar). Devuelve lo que
 * leyó `read` antes de escribir, para dejarlo luego como estaba con otra llamada.
 */
export async function withGameStopped(
  statements: readonly string[],
  read?: string,
): Promise<string> {
  const before = read === undefined ? "" : await sql(read);
  const uptimeBefore = await sql("SELECT uptime FROM servers WHERE id=2");
  const stopped = await run("docker", ["stop", "-t", "60", GAME_CONTAINER]);
  if (stopped.code !== 0) {
    throw new Error(`docker stop ${GAME_CONTAINER} falló: ${stopped.output}`);
  }
  if (statements.length > 0) await sql(statements.join("\n"));
  await startGame(uptimeBefore);
  return before;
}

/**
 * Sprint 62: deja sin dueño las casas de las cuentas de `names` y las pone en venta a su precio base
 * (`houses.saleBase`). El servidor no vende una segunda casa a la misma cuenta
 * (`HouseManager.alreadyHaveHouse`, `Im132`) y Dcuno conserva la 641 de las pruebas del sprint 49. Se
 * aplica con el game parado, que carga las casas al arrancar; una foto hecha antes las devuelve a su
 * dueño con `restoreWorld`. Devuelve los ids liberados (vacío si no había ninguna y no se tocó nada).
 */
export async function freeHouses(names: readonly string[]): Promise<number[]> {
  const set = names.map((n) => `'${n.replace(/'/g, "''")}'`).join(",");
  const owned = await sql(
    `SELECT h.id FROM demonis_game.houses h WHERE h.owner_id IN (SELECT account FROM players WHERE name IN (${set})) ORDER BY h.id`,
  );
  const ids = owned
    .split("\n")
    .filter((l) => l !== "")
    .map(Number);
  if (ids.length === 0) return [];
  await withGameStopped([
    `UPDATE demonis_game.houses h JOIN houses s ON s.id=h.id SET h.owner_id=0, h.sale=CAST(s.saleBase AS SIGNED), h.guild_id=0, h.guild_rights=0, h.access=0, h.\`key\`='-' WHERE h.id IN (${ids.join(",")});`,
  ]);
  return ids;
}

/**
 * Sprint 62: borra los combates de la liga de los dos últimos días entre los personajes de `names`
 * (`pippop_league_fights`). La liga limita a 3 al día los combates de la misma pareja y a 5 las
 * defensas de un fantasma (`docs/pvp-fantasma.md`), y `LeagueService.refreshDay` solo relee la tabla
 * al arrancar o al cambiar de día: se aplica con el game parado. Devuelve las filas borradas (0 si no
 * había y no se tocó nada).
 */
export async function clearLeagueFights(
  names: readonly string[],
): Promise<number> {
  const set = names.map((n) => `'${n.replace(/'/g, "''")}'`).join(",");
  const idList = (
    await sql(
      `SELECT IFNULL(GROUP_CONCAT(id),'0') FROM players WHERE name IN (${set})`,
    )
  ).trim();
  const where = `attacker_id IN (${idList}) AND defender_id IN (${idList}) AND started_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 2 DAY)`;
  const count = Number(
    await sql(
      `SELECT COUNT(*) FROM demonis_game.pippop_league_fights WHERE ${where}`,
    ),
  );
  if (count === 0) return 0;
  await withGameStopped([
    `DELETE FROM demonis_game.pippop_league_fights WHERE ${where};`,
  ]);
  return count;
}
