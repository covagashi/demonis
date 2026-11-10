import type { FamilyEntry } from "../entry";
import { at, color, fail, flag, int, rest, splitExact } from "../fields";

/**
 * Familia `job` (sprint 21 T5): oficios (`JS`, `JX`, `JO`, `JN`). Fuentes relativas a `02-game/src/`.
 * Demonis da a todo personaje los 33 oficios al cargarlo, en el orden de `JS`; ese orden es el
 * `clientIndex` que usa `JO` en los dos sentidos (`client/Player.java:4965-4967`).
 */

/**
 * Habilidad de un oficio (`job/JobStat.java:136-152`).
 * Recolección: `<skill>~<min>~<max>~0~<tiempo ms>`. Receta (craft): `<skill>~<casillas>~0~0~<prob>`,
 * donde `min` son las casillas del taller. El paquete no marca el tipo: se deduce de que una
 * recolección siempre tiene `max >= 1` (`job/JobConstant.java`, `getPosActionsToJob`).
 */
export interface JobSkill {
  skillId: number;
  min: number;
  max: number;
  /** Solo recolección, en milisegundos. */
  time?: number;
  /** Solo receta, en porcentaje. */
  chance?: number;
  craft: boolean;
}

export interface JobSkillsEntry {
  jobId: number;
  skills: JobSkill[];
}

/** `JS|<oficio>;<skill>~...,<skill>~...|<oficio>;...`: uno o varios oficios. */
export interface JobSkillsPacket {
  kind: "job.skills";
  jobs: JobSkillsEntry[];
}

export interface JobXpEntry {
  jobId: number;
  level: number;
  /** XP mínima del nivel actual, XP actual y XP del nivel siguiente. */
  xpMin: number;
  xp: number;
  xpNext: number;
}

/** `JX|<oficio>;<nivel>;<xpMin>;<xp>;<xpSiguiente>;|...` */
export interface JobXpPacket {
  kind: "job.xp";
  jobs: JobXpEntry[];
}

/** `JO<indiceCliente>|<bits>|<casillasPublicas>`; bits 1 barato, 2 gratis si falla, 4 sin recursos. */
export interface JobOptionsPacket {
  kind: "job.options";
  clientIndex: number;
  cheap: boolean;
  freeOnFail: boolean;
  noResource: boolean;
  publicSlots: number;
}

/** `JN<oficio>|<nivel>`: el oficio sube de nivel. */
export interface JobLevelPacket {
  kind: "job.level";
  jobId: number;
  level: number;
}

/**
 * `Ec` (sprint 24 T3): resultado de `EK` en el taller. `EcK;<plantilla>` hecho, `EcEI` receta no
 * válida, `EcEF` fallo (inalcanzable salvo en el reforjado, `job/JobAction.java:433`).
 */
export type JobCraftResultPacket = {
  kind: "job.craftResult";
} & (
  | {
      ok: true;
      templateId: number;
      /**
       * Solo en el taller con cliente (sprint 48, H23): `EcK;<plantilla>;T<cliente>;<efectos>` al
       * artesano (`target`) y `EcK;<plantilla>;B<artesano>;<efectos>` al cliente (`by`)
       * (`job/JobAction.java:763-764`). En el resto la propiedad no existe.
       */
      peer?: { role: "target" | "by"; name: string };
    }
  | { ok: false; reason: "invalid" | "failed" }
);

/**
 * Serie de `EMR<n>` (sprint 24 T1): `EA0` al empezar; `Ea1` al acabar, `Ea2` si la interrumpe
 * `EMr` y `Ea4` si se rompe por otra causa (`job/JobCraft.java:47-63`).
 */
export type JobCraftRepeatPacket = {
  kind: "job.craftRepeat";
} & (
  | { event: "start" }
  | { event: "end"; result: "done" | "interrupted" | "broken" }
);

/** `IQ<idJugador>|<cantidad>`: cantidad recolectada (`common/SocketManager.java:1768-1772`). */
export interface InfoQuantityPacket {
  kind: "info.quantity";
  actorId: number;
  quantity: number;
}

/**
 * `IO<idJugador>|+<plantilla>` éxito, `IO<id>|-` receta no válida, `IO<id>|-<plantilla>` fallo
 * (`common/SocketManager.java:1947-1952`).
 */
export interface InfoObjectSignPacket {
  kind: "info.objectSign";
  actorId: number;
  success: boolean;
  templateId: number | null;
}

/**
 * `YHQ|<mapa>|<celda>|<idAcción>`: fin de la recolección (`job/JobAction.java:299`). Comparte
 * prefijo con `heroes.questTicket`; `packets/heroes.ts` lo reparte por la forma.
 */
export interface JobHarvestEndPacket {
  kind: "job.harvestEnd";
  mapId: number;
  cell: number;
  actionId: number;
}

/**
 * `EW+<idActor>|<skill>;<skill>...` / `EW-<idActor>`: oficios públicos del mapa. Un actor que
 * puede trabajar con su herramienta equipada y tiene objetos del mapa que sirven a sus
 * habilidades aparece con la lista de `skill` (`client/Player.java:7387-7421`,
 * `refreshCraftSecure`, `+id|` con lista vacía si no hay ninguna; `common/SocketManager.java:
 * 2592-2596`, `SEND_EW_METIER_PUBLIC`). `EW-` lo manda `setPublicMode` (`Player.java:5861`) al
 * ocultarlo.
 */
export interface JobPublicCraftsPacket {
  kind: "job.publicCrafts";
  actorId: number;
  visible: boolean;
  skills: number[];
}

/**
 * `EW+` / `EW-` sin id (sprint 48, H39): estado del modo público propio, respuesta a `EW+`/`EW-`
 * (`game/GameClient.java:5925-5957`, `setPublicMode`; AS2 `aks/Exchange.as` `onCraftPublicMode`).
 */
export interface JobPublicModePacket {
  kind: "job.publicMode";
  enabled: boolean;
}

/**
 * Fila del libro de artesanos (sprint 48, H39): `EJ+<oficio>;<id>;<nombre>;<nivel>;<mapa>;
 * <enTaller>;<clase>;<sexo>;<c1>,<c2>,<c3>;<accesorios>;<bits>,<casillas>` (`game/GameClient.java:
 * 5887-5923`, `bookOfArtisant`). `EJ-<oficio>;<id>` la quita (AS2 `onCrafterListChanged`; Demonis no
 * lo manda). Colores en hex o `-1`; accesorios tal cual (`getGMStuffString`).
 */
export type JobCrafterPacket = {
  kind: "job.crafter";
  jobId: number;
  playerId: number;
} & (
  | { op: "remove" }
  | {
      op: "add";
      name: string;
      level: number;
      mapId: number;
      inWorkshop: boolean;
      breed: number;
      sex: number;
      colors: [number, number, number];
      accessories: string;
      notFree: boolean;
      freeIfFailed: boolean;
      resourcesNeeded: boolean;
      /** Casillas mínimas tal cual (`JO`); el Flash enseña 2 si vale 0 o 1 (`JobOptions.as`). */
      publicSlots: number;
    }
);

/** `Ej+<oficio>` / `Ej-<oficio>`: el oficio entra en el libro de artesanos o sale (`GameClient.java:5925-5957`). */
export interface JobCrafterReferencePacket {
  kind: "job.crafterReference";
  added: boolean;
  jobId: number;
}

export type JobPacket =
  | JobPublicCraftsPacket
  | JobPublicModePacket
  | JobCrafterPacket
  | JobCrafterReferencePacket
  | JobSkillsPacket
  | JobXpPacket
  | JobOptionsPacket
  | JobLevelPacket
  | JobCraftResultPacket
  | JobCraftRepeatPacket
  | InfoQuantityPacket
  | InfoObjectSignPacket
  | JobHarvestEndPacket;

function parseSkill(text: string): JobSkill {
  const f = text.split("~");
  if (f.length !== 5) {
    fail(`JS.skill: se esperaban 5 campos, llegaron ${f.length}`);
  }
  const skillId = int(f[0], "JS.skill.id");
  const min = int(f[1], "JS.skill.min");
  const max = int(f[2], "JS.skill.max");
  const zero = int(f[3], "JS.skill.zero");
  const last = int(f[4], "JS.skill.last");
  return max === 0 && zero === 0
    ? { skillId, min, max, chance: last, craft: true }
    : { skillId, min, max, time: last, craft: false };
}

// job/JobStat.java:136-152, common/SocketManager.java:1888-1895
function parseSkills(line: string): JobSkillsPacket {
  const body = rest(line, "JS");
  const jobs: JobSkillsEntry[] = [];
  if (body !== "") {
    if (!body.startsWith("|")) fail("JS: falta el separador inicial");
    for (const part of body.slice(1).split("|")) {
      const [jobId, skills] = splitExact(part, ";", 2, "JS.job");
      jobs.push({
        jobId: int(jobId, "JS.job.id"),
        skills: skills === "" ? [] : skills.split(",").map(parseSkill),
      });
    }
  }
  return { kind: "job.skills", jobs };
}

// job/JobStat.java:115-117, common/SocketManager.java:1864-1871
function parseXp(line: string): JobXpPacket {
  const body = rest(line, "JX");
  const jobs: JobXpEntry[] = [];
  if (body !== "") {
    if (!body.startsWith("|")) fail("JX: falta el separador inicial");
    for (const part of body.slice(1).split("|")) {
      const f = splitExact(part, ";", 6, "JX.job");
      if (f[5] !== "") fail("JX.job: falta el ';' final");
      jobs.push({
        jobId: int(f[0], "JX.id"),
        level: int(f[1], "JX.level"),
        xpMin: int(f[2], "JX.xpMin"),
        xp: int(f[3], "JX.xp"),
        xpNext: int(f[4], "JX.xpNext"),
      });
    }
  }
  return { kind: "job.xp", jobs };
}

// job/JobStat.java:154-170, common/SocketManager.java:1873-1886
function parseOptions(line: string): JobOptionsPacket {
  const [index, bits, slots] = splitExact(rest(line, "JO"), "|", 3, "JO");
  const b = int(bits, "JO.bits");
  return {
    kind: "job.options",
    clientIndex: int(index, "JO.index"),
    cheap: (b & 1) === 1,
    freeOnFail: (b & 2) === 2,
    noResource: (b & 4) === 4,
    publicSlots: int(slots, "JO.slots"),
  };
}

// common/SocketManager.java:1774-1778
function parseLevel(line: string): JobLevelPacket {
  const parts = splitExact(rest(line, "JN"), "|", 2, "JN");
  return {
    kind: "job.level",
    jobId: int(at(parts, 0, "JN"), "JN.job"),
    level: int(at(parts, 1, "JN"), "JN.level"),
  };
}

// job/JobAction.java:337-747 (`EcK;<plantilla>`, `EcEI`, `EcEF`)
function parseCraftResult(line: string): JobCraftResultPacket {
  const body = rest(line, "Ec");
  if (body === "EI") {
    return { kind: "job.craftResult", ok: false, reason: "invalid" };
  }
  if (body === "EF") {
    return { kind: "job.craftResult", ok: false, reason: "failed" };
  }
  if (!body.startsWith("K;")) fail(`Ec: respuesta desconocida ${body}`);
  // Taller con cliente: `K;<plantilla>;T<nombre>;<efectos>` o `;B<nombre>;` (job/JobAction.java:763-764).
  const [template, who, ...extra] = body.slice(2).split(";");
  const templateId = int(template, "Ec.templateId");
  if (who === undefined)
    return { kind: "job.craftResult", ok: true, templateId };
  if (extra.length !== 1)
    fail("EcK: se esperaba <plantilla>;<T|B><nombre>;<efectos>");
  const role = who.charAt(0);
  if (role !== "T" && role !== "B") fail(`EcK: rol desconocido ${role}`);
  return {
    kind: "job.craftResult",
    ok: true,
    templateId,
    peer: { role: role === "T" ? "target" : "by", name: who.slice(1) },
  };
}

// job/JobCraft.java:47-63
function parseCraftStart(line: string): JobCraftRepeatPacket {
  if (rest(line, "EA") !== "0") fail("EA: se esperaba EA0");
  return { kind: "job.craftRepeat", event: "start" };
}

// job/JobCraft.java:47-63
function parseCraftEnd(line: string): JobCraftRepeatPacket {
  const code = rest(line, "Ea");
  const result =
    code === "1"
      ? "done"
      : code === "2"
        ? "interrupted"
        : code === "4"
          ? "broken"
          : fail(`Ea: codigo desconocido ${code}`);
  return { kind: "job.craftRepeat", event: "end", result };
}

// common/SocketManager.java:1768-1772
function parseQuantity(line: string): InfoQuantityPacket {
  const [id, qty] = splitExact(rest(line, "IQ"), "|", 2, "IQ");
  return {
    kind: "info.quantity",
    actorId: int(id, "IQ.actor"),
    quantity: int(qty, "IQ.quantity"),
  };
}

// common/SocketManager.java:1947-1952
function parseObjectSign(line: string): InfoObjectSignPacket {
  const [id, sign] = splitExact(rest(line, "IO"), "|", 2, "IO");
  if (sign.length < 1 || (sign[0] !== "+" && sign[0] !== "-")) {
    fail(`IO: signo invalido ${JSON.stringify(sign)}`);
  }
  const template = sign.slice(1);
  return {
    kind: "info.objectSign",
    actorId: int(id, "IO.actor"),
    success: sign[0] === "+",
    templateId: template === "" ? null : int(template, "IO.templateId"),
  };
}

// client/Player.java:7387-7421; common/SocketManager.java:2592-2596
function parsePublicCrafts(
  line: string,
): JobPublicCraftsPacket | JobPublicModePacket {
  const body = rest(line, "EW");
  const sign = body.charAt(0);
  if (sign !== "+" && sign !== "-")
    fail("EW: se esperaba + o - tras el prefijo");
  // `EW+`/`EW-` solos: modo público propio (game/GameClient.java:5940,5953).
  if (body.length === 1)
    return { kind: "job.publicMode", enabled: sign === "+" };
  const [idText, list, ...extra] = body.slice(1).split("|");
  if (extra.length > 0) fail("EW: demasiados campos");
  const actorId = int(idText, "EW.actorId");
  const skills: number[] = [];
  if (sign === "+" && list !== undefined && list !== "") {
    // `setPublicMode` junta `JobConstant.actionMetier` de cada oficio, con huecos vacíos (`;;163;`).
    for (const skill of list.split(";")) {
      if (skill !== "") skills.push(int(skill, "EW.skill"));
    }
  }
  return { kind: "job.publicCrafts", actorId, visible: sign === "+", skills };
}

// game/GameClient.java:5887-5923 (bookOfArtisant); AS2 aks/Exchange.as onCrafterListChanged
function parseCrafter(line: string): JobCrafterPacket {
  const body = rest(line, "EJ");
  const sign = body.charAt(0);
  if (sign !== "+" && sign !== "-") fail("EJ: se esperaba + o -");
  const f = body.slice(1).split(";");
  const jobId = int(f[0], "EJ.jobId");
  const playerId = int(f[1], "EJ.playerId");
  if (sign === "-")
    return { kind: "job.crafter", jobId, playerId, op: "remove" };
  if (f.length !== 11)
    fail(`EJ+: se esperaban 11 campos, llegaron ${f.length}`);
  const [c1, c2, c3] = splitExact(f[8] ?? "", ",", 3, "EJ.colors");
  const [bits, slots] = splitExact(f[10] ?? "", ",", 2, "EJ.options");
  const b = int(bits, "EJ.bits");
  return {
    kind: "job.crafter",
    jobId,
    playerId,
    op: "add",
    name: f[2] ?? "",
    level: int(f[3], "EJ.level"),
    mapId: int(f[4], "EJ.mapId"),
    inWorkshop: flag(f[5], "EJ.inWorkshop"),
    breed: int(f[6], "EJ.breed"),
    sex: int(f[7], "EJ.sex"),
    colors: [color(c1, "EJ.c1"), color(c2, "EJ.c2"), color(c3, "EJ.c3")],
    accessories: f[9] ?? "",
    notFree: (b & 1) === 1,
    freeIfFailed: (b & 2) === 2,
    resourcesNeeded: (b & 4) === 4,
    publicSlots: int(slots, "EJ.slots"),
  };
}

// game/GameClient.java:5925-5957 (setPublicMode)
function parseCrafterReference(line: string): JobCrafterReferencePacket {
  const body = rest(line, "Ej");
  const sign = body.charAt(0);
  if (sign !== "+" && sign !== "-") fail("Ej: se esperaba + o -");
  return {
    kind: "job.crafterReference",
    added: sign === "+",
    jobId: int(body.slice(1), "Ej.jobId"),
  };
}

/** Entradas de la familia (`JS`, `JX`, `JO`, `JN`, `Ec`, `EA`, `Ea`, `IQ`, `IO`). */
export const JOB_ENTRIES: readonly FamilyEntry<JobPacket>[] = [
  {
    prefix: "EW",
    kind: "job.publicCrafts",
    also: ["job.publicMode"],
    source:
      "client/Player.java:7387-7421; common/SocketManager.java:2592-2596; game/GameClient.java:5925-5957",
    parse: parsePublicCrafts,
  },
  {
    prefix: "EJ",
    kind: "job.crafter",
    source: "game/GameClient.java:5887-5923",
    parse: parseCrafter,
  },
  {
    prefix: "Ej",
    kind: "job.crafterReference",
    source: "game/GameClient.java:5925-5957",
    parse: parseCrafterReference,
  },
  {
    prefix: "JS",
    kind: "job.skills",
    source: "common/SocketManager.java:1888-1895",
    parse: parseSkills,
  },
  {
    prefix: "JX",
    kind: "job.xp",
    source: "common/SocketManager.java:1864-1871",
    parse: parseXp,
  },
  {
    prefix: "JO",
    kind: "job.options",
    source: "common/SocketManager.java:1873-1886",
    parse: parseOptions,
  },
  {
    prefix: "JN",
    kind: "job.level",
    source: "common/SocketManager.java:1774-1778",
    parse: parseLevel,
  },
  {
    prefix: "Ec",
    kind: "job.craftResult",
    source: "job/JobAction.java:337-747",
    parse: parseCraftResult,
  },
  {
    prefix: "EA",
    kind: "job.craftRepeat",
    source: "job/JobCraft.java:51",
    parse: parseCraftStart,
  },
  {
    prefix: "Ea",
    kind: "job.craftRepeat",
    source: "job/JobCraft.java:47,63",
    parse: parseCraftEnd,
  },
  {
    prefix: "IQ",
    kind: "info.quantity",
    source: "common/SocketManager.java:1768-1772; job/JobAction.java:282",
    parse: parseQuantity,
  },
  {
    prefix: "IO",
    kind: "info.objectSign",
    source: "common/SocketManager.java:1947-1952",
    parse: parseObjectSign,
  },
];
