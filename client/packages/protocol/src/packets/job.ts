import type { FamilyEntry } from "../entry";
import { at, fail, int, rest, splitExact } from "../fields";

/**
 * Familia `job` (sprint 21 T5): oficios (`JS`, `JX`, `JO`, `JN`). Fuentes relativas a `02-game/src/`.
 * Demonis da a todo personaje los 33 oficios al cargarlo, en el orden de `JS`; ese orden es el
 * `clientIndex` que usa `JO` en los dos sentidos (`client/Player.java:4960-4962`).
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

export type JobPacket =
  | JobSkillsPacket
  | JobXpPacket
  | JobOptionsPacket
  | JobLevelPacket;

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

/** Entradas de la familia (`JS`, `JX`, `JO`, `JN`). */
export const JOB_ENTRIES: readonly FamilyEntry<JobPacket>[] = [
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
];
