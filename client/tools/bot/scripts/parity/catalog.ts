/**
 * Catálogo de referencia del protocolo (sprint 32, T1, paso 2).
 *
 * Extrae los prefijos de las tablas Markdown de `docs/research/01-protocolo.md` (P §4 cliente ->
 * servidor, P §5 servidor -> cliente) y de `docs/research/02-funciones-demonis.md` (D §1, columna
 * «Prefijo», con su «Sentido»). Es una función pura sobre el texto de los dos documentos: la
 * lectura de ficheros y la escritura de `docs/parity/*-packets.json` están en `protocol.ts`.
 *
 * Dirección: `dir` va desde el punto de vista del cliente, igual que los goldens (`in` = línea que
 * manda el servidor, `out` = línea que manda el cliente). El catálogo `server-packets.json` son las
 * filas `in`; `client-packets.json`, las `out`.
 *
 * Forma de un prefijo: es la parte literal con la que empieza la línea. De cada casilla se quitan
 * los parámetros (`<...>`, `[...]`), los comodines (`*`, `...`), los separadores (`|`, `;`) y los
 * signos `+`/`-` finales. Los casos que no salen bien con esas reglas están en `CELL_OVERRIDES`
 * (revisados a mano, listados en el informe del sprint).
 */

export type Dir = "in" | "out";

export interface CatalogRow {
  readonly prefix: string;
  readonly dir: Dir;
  readonly family: string;
  /** `fichero.java:línea` principal (vacío si la fila no lo cita). */
  readonly java: string;
  /** Formato o función, tal cual lo describe el documento. */
  readonly note: string;
}

export interface Catalog {
  readonly server: readonly CatalogRow[];
  readonly client: readonly CatalogRow[];
}

/** Secciones de cada documento que se leen. Los números de sección son los de P y D. */
interface Section {
  doc: "P" | "D";
  /** Encabezado `## n.` donde empieza. */
  from: RegExp;
  /** Encabezado `## n.` donde termina (excluido). */
  to: RegExp;
  /** Dirección fija; `null` si la tabla trae su columna «Sentido». */
  dir: Dir | null;
}

const SECTIONS: readonly Section[] = [
  { doc: "P", from: /^## 4\./, to: /^## 5\./, dir: "out" },
  { doc: "P", from: /^## 5\./, to: /^## 6\./, dir: "in" },
  { doc: "D", from: /^## 1\./, to: /^## 2\./, dir: null },
];

/**
 * Casillas que las reglas generales no resuelven. Clave: el texto de la primera columna sin
 * espacios sobrantes. Valor: los prefijos que contiene de verdad (lista vacía = la fila no es un
 * paquete por sí misma y se descarta). Las claves se buscan tras la sección: una casilla igual en
 * `out` e `in` se aplica a las dos.
 */
const CELL_OVERRIDES: Readonly<Record<string, readonly string[]>> = {
  // 4.7: la fila `GA` es el despachador; sus acciones están una a una en la tabla 4.7.1.
  "`GA`": [],
  // 4.7: `GK` con `K`/`E` y `GT` sin `case` en el switch del servidor (se ignora).
  "`GT`": [],
  // 4.9 no tiene columna de prefijo; ver `EXTRA_ROWS`.
  // 4.11
  "`XS`/`Xs` + `N\\|C\\|U\\|B`": ["XS", "Xs"],
  "`I...`, `k...`, `z...`, `r...`": ["I", "k", "z", "r"],
  "(mismo con `Z` en lugar de `X`)": [],
  // D §1: comodines que P §4.11 ya enumera prefijo a prefijo.
  "`X?` / `Z?`": [],
  "`w?`": [],
  "`x?`": ["xE", "xS", "xL", "xD"],
  "`XE/XF/XR/Xr`": ["XE", "XF", "XR", "Xr"],
  "`OrA/OrM/OrR`": ["OrA", "OrM", "OrR"],
  "Rareza en objetos": [],
  "`wa` `wc<n>` `wC` `wG<txt>` `wg` `wl` `wL<clase>` `wn` `wmm...`": [
    "wa",
    "wc",
    "wC",
    "wG",
    "wg",
    "wl",
    "wL",
    "wn",
    "wmm",
  ],
  "`XV...` / `Xv...`": ["XV", "Xv"],
  "`XE<id>` / `Xe<id>`": ["XE", "Xe"],
  "`XC` / `Xc`": ["XC", "Xc"],
  "`Xw` / `Xt` / `XT<titulo>`": ["Xw", "Xt", "XT"],
  "`CW<J\\|V>`": ["CW"],
  "`CI<J\\|V>`": ["CI"],
  "`CF<J\\|L\\|S>`": ["CF"],
  // 4.6: tipos de intercambio y modo mercante.
  "`Eq` / `EQ`": ["Eq", "EQ"],
  "`EH`": ["EH"],
  // 4.1: variantes con parámetros en el propio prefijo.
  "`AEi1` / `AEi0`": ["AEi"],
  "`Apc` / `Apk` / `Aps<id>`": ["Apc", "Apk", "Aps"],
  "`AL` / `ALf`": ["AL", "ALf"],
  "`BYA` / `BYI`": ["BYA", "BYI"],
  // 4.8
  "`gI<G\\|M\\|B\\|F\\|H\\|T\\|I>`": ["gI"],
  "`gJR<nombre>` / `gJK<id>` / `gJE<id>`": ["gJR", "gJK", "gJE"],
  "`gB<stat>` / `gb<hechizo>`": ["gB", "gb"],
  "`gT<J\\|V><idRecaudador>[\\|<id>]`": ["gT"],
  "`gE<N\\|I\\|R>...`": ["gE"],
  "`gf<id>` / `gh<casa>\\|<instancia>`": ["gf", "gh"],
  // 4.10
  "`PA` / `PR`": ["PA", "PR"],
  "`PF` / `PG`": ["PF", "PG"],
  "`Rf` / `Rn` / `Rr` / `Rx` / `Rc` / `Ro`": [
    "Rf",
    "Rn",
    "Rr",
    "Rx",
    "Rc",
    "Ro",
  ],
  "`Rb` / `Rs` / `Rv`": ["Rb", "Rs", "Rv"],
  "`SB` / `SD` / `SF`": ["SB", "SD", "SF"],
  "`SM` / `SR`": ["SM", "SR"],
  "`Ox` / `Of` / `Os`": ["Ox", "Of", "Os"],
  "`Om` / `Ol`": ["Om", "Ol"],
  "`OrA` / `OrM` / `OrR`": ["OrA", "OrM", "OrR"],
  // 5.1
  "`GA` (rol)": ["GA"],
  "`GA;0`": [],
  "`GA;950`": [],
  "`eD` / `eUK` / `eUE` / `eL`": ["eD", "eUK", "eUE", "eL"],
  "`YEM` / `YAM`": ["YEM", "YAM"],
  "`Gc+` / `Gc-`": ["Gc"],
  // 5.3
  "`GAS` / `GAF`": ["GAS", "GAF"],
  "`ILF0` / `ILS<ms>`": ["ILF", "ILS"],
  "`Gd`": ["Gd"],
  // 5.4
  "`Ak` / `Ab`": ["Ak", "Ab"],
  "`AB` / `Aa`": ["AB", "Aa"],
  "`Re` / `Rx` / `Rn` / `Rd` / `Rr` / `Rp` / `Rv`": [
    "Re",
    "Rx",
    "Rn",
    "Rd",
    "Rr",
    "Rp",
    "Rv",
  ],
  "`SUK` / `SUE`": ["SUK", "SUE"],
  "`SM` / `SR` / `SF`": ["SM", "SR", "SF"],
  "`OrA` / `OrR`": ["OrA", "OrR"],
  "`OC\\|`": ["OC"],
  // 5.6
  "`ERK` / `ERE`": ["ERK", "ERE"],
  "`EMK` / `EmK`": ["EMK", "EmK"],
  "`EBK` / `EBE` / `ESK` / `ESE`": ["EBK", "EBE", "ESK", "ESE"],
  "`EH*`": ["EH"],
  "`Ea` / `EA` / `Ec` / `Em` / `Ej` / `EJ` / `EW` / `EsK` / `Ew` / `Ee` / `Ef` / `Eq`":
    ["Ea", "EA", "Ec", "Em", "Ej", "EJ", "EW", "EsK", "Ew", "Ee", "Ef", "Eq"],
  "`Ep` / `ErK`": ["Ep", "ErK"],
  "`JS` / `JX` / `JO` / `JN`": ["JS", "JX", "JO", "JN"],
  // 5.7
  "`FL` / `FA` / `FD` / `FS` / `FO`": ["FL", "FA", "FD", "FS", "FO"],
  "`iL` / `iAK` / `iAEA.` / `iD`": ["iL", "iAK", "iAE", "iD"],
  "`gS` / `gC` / `gV` / `gn` / `gI*` / `gJ` / `gK` / `gT` / `gA` / `gU*`": [
    "gS",
    "gC",
    "gV",
    "gn",
    "gI",
    "gJ",
    "gK",
    "gT",
    "gA",
    "gU",
  ],
  "`h...` / `K...`": ["h", "K"],
  "`WV` / `WUE`": ["WV", "WUE"],
  "`Wc` / `Wv`": ["Wc", "Wv"],
  "`Wp` / `Ww`": ["Wp", "Ww"],
  "`CB` / `Cb` / `CW` / `CIJ` / `CIV` / `CP` / `Cp` / `CA` / `CS` / `CD`": [
    "CB",
    "Cb",
    "CW",
    "CIJ",
    "CIV",
    "CP",
    "Cp",
    "CA",
    "CS",
    "CD",
  ],
  "`PR` / `PV` / `PF`": ["PR", "PV", "PF"],
  "`DCK` / `DQ` / `DV`": ["DCK", "DQ", "DV"],
  "`fL` / `fD`": ["fL", "fD"],
  // 5.8
  "`w*`": ["w"],
  "`bOC` / `bV` / `bn`": ["bOC", "bV", "bn"],
  "otros `Y*`": [],
  // D §1
  "`Y…`": [],
};

/**
 * D §1 agrupa en una fila varios prefijos con un solo «Sentido» (`C→S / S→C`). Aquí se fija el
 * sentido real de cada uno (VERIFICADO en P §4.12 y P §5.8). Solo se aplica a filas de D.
 */
const DIR_OVERRIDES: Readonly<Record<string, readonly Dir[]>> = {
  YDQ: ["out"],
  YDS: ["out"],
  YDR: ["out"],
  YDC: ["in"],
  YEQ: ["out"],
  YEM: ["in"],
  YGA: ["out"],
  YGS: ["in"],
};

/**
 * Filas de tablas sin columna de prefijo (P §4.9, «Casas y códigos»): una por paquete, con la
 * fuente que cita la tabla.
 */
const EXTRA_ROWS: readonly CatalogRow[] = [
  ...(
    [
      ["hB", "hB<precio> comprar"],
      ["hG", "hG[+|-|<derechos>] casa de gremio"],
      ["hQ", "hQ<id> salir o expulsar"],
      ["hS", "hS<precio> vender"],
      ["hV", "hV cerrar"],
    ] as const
  ).map(([prefix, note]) => ({
    prefix,
    dir: "out" as const,
    family: "house",
    java: "game/GameClient.java:8288",
    note,
  })),
  {
    prefix: "KV",
    dir: "out",
    family: "house",
    java: "game/GameClient.java:8442",
    note: "KV cerrar teclado",
  },
  {
    prefix: "KK",
    dir: "out",
    family: "house",
    java: "game/GameClient.java:8453",
    note: "KK<tipo>|<codigo> enviar código",
  },
  // Revisión de T3 (sprint 32): S→C que P y D no listan y que el Java manda en juego normal.
  {
    prefix: "YRC",
    dir: "in",
    family: "demonis",
    java: "client/Player.java:2419",
    note: "YRC1|<modo de color>|<activo> escudo rúnico, al entrar",
  },
  {
    prefix: "dCK",
    dir: "in",
    family: "info",
    java: "area/map/entity/InteractiveObject.java:240",
    note: "dCK<id>_<fecha> abrir documento (carteles, libros, pistas de caza)",
  },
  {
    prefix: "TC",
    dir: "in",
    family: "basic",
    java: "other/Action.java:1284",
    note: "TC<id>|<celdas> empezar tutorial o minijuego (respuesta TV)",
  },
  {
    prefix: "TB",
    dir: "in",
    family: "basic",
    java: "common/SocketManager.java:2677-2679",
    note: "TB bienvenida tras crear personaje (client/Player.java:756, other/Action.java:168-171): cinemática 8, AskGameBegin y música 129",
  },
];

/** Familia (kinds de C3) según la primera letra del prefijo; la regla más específica gana. */
const FAMILY_RULES: readonly (readonly [RegExp, string])[] = [
  [/^(Af|Ax|AX|AH|Al|Ad|Ac|AQ|AY|HC|HG|AT[EK]|#)/, "login"],
  [/^(AS|AL|AA|AD|AP|AR|AV|Ag|AG|AT)/, "char"],
  [/^(AE|AB|Ab|Ak|Aa|Ap|Ai|AN|AC|AI|As|Ar)/, "account"],
  [/^A/, "account"],
  [/^(BM|BA|BT|BD|BN|BW|BS|BY|BK|BR|Ba)/, "basic"],
  [/^B/, "basic"],
  [/^(cC|cM|cS|cs)/, "chat"],
  [/^c/, "chat"],
  [/^C/, "conquest"],
  [/^d/, "info"],
  [/^D/, "dialog"],
  [/^e/, "basic"],
  [/^E[HmM]/, "exchange"],
  [/^E[cjJWaA]/, "job"],
  [/^E[rfeq]/, "mount"],
  [/^E/, "exchange"],
  [/^f/, "fight"],
  [/^(F|i[ALDA])/, "friends"],
  [/^g/, "guild"],
  [/^G[ACDFIKM]/, "map"],
  [/^G/, "fight"],
  [/^[hK]/, "house"],
  [/^H/, "heroes"],
  [/^I/, "info"],
  [/^J/, "job"],
  [/^M/, "info"],
  [/^O/, "item"],
  [/^P/, "party"],
  [/^Q/, "quest"],
  [/^R/, "mount"],
  [/^S/, "spell"],
  [/^W/, "zaap"],
  [/^T/, "basic"],
  [/^(Y|X|Z|x|w|b|Ñ|a|r|k|z|\.)/, "demonis"],
  [/^[il]/, "info"],
  [/^[mpqtuvyz]/, "basic"],
  [/^L/, "info"],
  [/^[N]/, "info"],
  [/^U/, "info"],
  [/^V/, "info"],
];

export function familyOf(prefix: string, dir: Dir = "in"): string {
  if (dir === "out" && prefix === "EA") return "exchange";
  if (prefix === "FC") return "fight";
  for (const [re, family] of FAMILY_RULES) {
    if (re.test(prefix)) return family;
  }
  return "info";
}

/** Divide una fila de tabla en casillas respetando `\|` (barra literal dentro de la casilla). */
export function splitRow(line: string): string[] {
  const cells: string[] = [];
  let cur = "";
  for (let i = 0; i < line.length; i++) {
    const ch = line.charAt(i);
    if (ch === "\\" && line.charAt(i + 1) === "|") {
      cur += "\\|";
      i++;
    } else if (ch === "|") {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  // La línea empieza y acaba con `|`: la primera y la última casilla salen vacías.
  if (cells[0] === "") cells.shift();
  if (cells[cells.length - 1] === "") cells.pop();
  return cells;
}

/** Quita parámetros y comodines de un token y devuelve el prefijo literal (puede salir vacío). */
export function normalizeToken(token: string): string {
  let t = token.replaceAll("\\|", "|").trim();
  const cut = t.search(/[<[|;(\s…*]/);
  if (cut >= 0) t = t.slice(0, cut);
  t = t.replace(/\.{2,}$/, "").replace(/[+\-.]+$/, "");
  return t;
}

/**
 * Prefijos que contiene una casilla de prefijo. Una casilla con `/` dentro de un solo par de
 * comillas (`` `ZS / ZC / al` ``) da una fila por cada trozo.
 */
export function prefixesOfCell(cell: string): string[] {
  const override = CELL_OVERRIDES[cell];
  if (override !== undefined) return [...override];
  const found: string[] = [];
  for (const span of cell.matchAll(/`([^`]+)`/g)) {
    const body = span[1] ?? "";
    for (const part of body.split(/\s+\/\s+/)) {
      const prefix = normalizeToken(part);
      if (prefix !== "") found.push(prefix);
    }
  }
  return found;
}

const JAVA_RE = /([A-Za-z0-9_/]+\.java):(\d+(?:-\d+)?)/;

/** Carpeta de los cuatro ficheros que las tablas citan sin ruta. */
const JAVA_DIRS: Readonly<Record<string, string>> = {
  "GameClient.java": "game/",
  "SocketManager.java": "common/",
  "Player.java": "client/",
  "Fight.java": "fight/",
};

/** Primera fuente `Fichero.java:línea` de una casilla; `:N` suelto se refiere a `GameClient.java`. */
export function javaOfCell(cell: string, bare: boolean): string {
  const full = JAVA_RE.exec(cell);
  if (full !== null) {
    const file = full[1] ?? "";
    return `${JAVA_DIRS[file] ?? ""}${file}:${full[2]}`;
  }
  if (bare) {
    const line = /:(\d+(?:-\d+)?)/.exec(cell);
    if (line !== null) return `game/GameClient.java:${line[1]}`;
  }
  return "";
}

function clean(text: string): string {
  return text
    .replaceAll("`", "")
    .replaceAll("\\|", "|")
    .replace(/\s+/g, " ")
    .trim();
}

function sectionLines(text: string, section: Section): string[] {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => section.from.test(l));
  if (start < 0) throw new Error(`catálogo: no hay sección ${section.from}`);
  let end = lines.findIndex((l, i) => i > start && section.to.test(l));
  if (end < 0) end = lines.length;
  return lines.slice(start, end);
}

function columnIndex(header: string[], re: RegExp): number {
  return header.findIndex((c) => re.test(c));
}

function rowsOfSection(
  text: string,
  section: Section,
): { rows: CatalogRow[]; skipped: string[] } {
  const rows: CatalogRow[] = [];
  const skipped: string[] = [];
  const lines = sectionLines(text, section);
  let header: string[] | null = null;
  let bareJava = false;
  for (const line of lines) {
    if (!line.startsWith("|")) {
      header = null;
      continue;
    }
    const cells = splitRow(line);
    if (cells.every((c) => /^:?-+:?$/.test(c))) continue;
    if (header === null) {
      header = cells;
      bareJava = section.doc === "D" || columnIndex(header, /^Java$/) >= 0;
      continue;
    }
    const first = header[0] ?? "";
    const isPrefixTable = /^(Prefijo|Paquete)$/.test(first);
    const isActionTable = /^Accion$/.test(first);
    if (!isPrefixTable && !isActionTable) continue;
    const cell = cells[0] ?? "";
    let prefixes: string[];
    if (isActionTable) {
      // 4.7.1: `001` movimiento -> GA001; `618` / `619` -> GA618, GA619.
      prefixes = [...cell.matchAll(/`(\d{3})`/g)].map((m) => `GA${m[1]}`);
    } else {
      prefixes = prefixesOfCell(cell);
      if (prefixes.length === 0 && CELL_OVERRIDES[cell] === undefined) {
        skipped.push(cell);
      }
    }
    const dirCol = columnIndex(header, /^Sentido$/);
    const javaCol = Math.max(
      header.findIndex((c) => /^(Java|Fuente|Handler|Notas \/ fuente)/.test(c)),
      -1,
    );
    const noteCol = isActionTable ? 1 : columnIndex(header, /^(Formato|Funci)/);
    const javaCell = javaCol >= 0 ? (cells[javaCol] ?? "") : "";
    const java =
      javaOfCell(javaCell, bareJava) ||
      javaOfCell(cells.slice(1).join(" "), bareJava && javaCol < 0);
    const note = clean(noteCol >= 0 ? (cells[noteCol] ?? "") : "");
    let dirs: Dir[];
    if (section.dir !== null) dirs = [section.dir];
    else {
      const s = cells[dirCol] ?? "";
      dirs = s.includes("↔")
        ? ["out", "in"]
        : s.startsWith("C")
          ? ["out"]
          : ["in"];
    }
    for (const prefix of prefixes) {
      if (!/^[A-Za-zÑ0-9]{1,6}$/.test(prefix)) {
        throw new Error(
          `catálogo: prefijo raro ${JSON.stringify(prefix)} en ${cell}`,
        );
      }
      const own = section.dir === null ? DIR_OVERRIDES[prefix] : undefined;
      for (const dir of own ?? dirs) {
        rows.push({ prefix, dir, family: familyOf(prefix, dir), java, note });
      }
    }
  }
  return { rows, skipped };
}

/** Une filas con el mismo (prefijo, dirección): se queda la primera con fuente y nota. */
function mergeRows(rows: readonly CatalogRow[]): CatalogRow[] {
  const byKey = new Map<string, CatalogRow>();
  for (const row of rows) {
    const key = `${row.dir}\u0000${row.prefix}`;
    const prev = byKey.get(key);
    if (prev === undefined) byKey.set(key, row);
    else if (prev.java === "" && row.java !== "")
      byKey.set(key, { ...prev, java: row.java });
  }
  return [...byKey.values()];
}

function byPrefix(a: CatalogRow, b: CatalogRow): number {
  return a.prefix < b.prefix ? -1 : a.prefix > b.prefix ? 1 : 0;
}

export interface CatalogResult extends Catalog {
  /** Casillas de prefijo que no dieron ningún prefijo ni tienen override (para revisar a mano). */
  readonly skipped: readonly string[];
}

/** Catálogos a partir del texto de P y D. */
export function buildCatalog(
  protocolMd: string,
  functionsMd: string,
): CatalogResult {
  const all: CatalogRow[] = [...EXTRA_ROWS];
  const skipped: string[] = [];
  for (const section of SECTIONS) {
    const text = section.doc === "P" ? protocolMd : functionsMd;
    const result = rowsOfSection(text, section);
    all.push(...result.rows);
    skipped.push(...result.skipped);
  }
  const merged = mergeRows(all);
  return {
    server: merged.filter((r) => r.dir === "in").sort(byPrefix),
    client: merged.filter((r) => r.dir === "out").sort(byPrefix),
    skipped,
  };
}
