/**
 * Reducers de oficios (sprint 21 T5): `JS`, `JX`, `JO`, `JN`. Fuentes en `02-game/src`:
 * `common/SocketManager.java:1774-1778,1864-1895`, `job/JobStat.java:115-170`.
 *
 * `clientIndex` es la posición en el primer `JS` (`client/Player.java:4965-4967`: índice en el
 * mapa de oficios del servidor). Un `JS` posterior de un oficio ya conocido actualiza sus
 * habilidades sin reordenar; uno de un oficio nuevo se añade al final. `JX`, `JO` y `JN` de un
 * oficio que `JS` no ha presentado se ignoran: el servidor siempre manda `JS` primero.
 */

import type { PacketOf } from "@dc/protocol";

import type { JobEntry, SessionState } from "../state/types";

const NEW_JOB: Omit<JobEntry, "jobId" | "clientIndex" | "skills"> = {
  level: 1,
  xp: { min: 0, cur: 0, next: 0 },
  options: { cheap: false, freeOnFail: false, noResource: false },
  publicSlots: 0,
};

function withJobs(
  state: SessionState,
  list: readonly JobEntry[],
): SessionState {
  return { ...state, jobs: { list } };
}

function patchJob(
  state: SessionState,
  match: (job: JobEntry) => boolean,
  patch: (job: JobEntry) => JobEntry,
): SessionState {
  const index = state.jobs.list.findIndex(match);
  if (index < 0) return state;
  const list = state.jobs.list.slice();
  list[index] = patch(state.jobs.list[index] as JobEntry);
  return withJobs(state, list);
}

export function reduceJobSkills(
  state: SessionState,
  packet: PacketOf<"job.skills">,
): SessionState {
  const list = state.jobs.list.slice();
  for (const incoming of packet.jobs) {
    const skills = incoming.skills.map((s) => ({ ...s }));
    const index = list.findIndex((j) => j.jobId === incoming.jobId);
    if (index >= 0) {
      list[index] = { ...(list[index] as JobEntry), skills };
    } else {
      list.push({
        ...NEW_JOB,
        jobId: incoming.jobId,
        clientIndex: list.length,
        skills,
      });
    }
  }
  return withJobs(state, list);
}

export function reduceJobXp(
  state: SessionState,
  packet: PacketOf<"job.xp">,
): SessionState {
  let next = state;
  for (const incoming of packet.jobs) {
    next = patchJob(
      next,
      (j) => j.jobId === incoming.jobId,
      (j) => ({
        ...j,
        level: incoming.level,
        xp: { min: incoming.xpMin, cur: incoming.xp, next: incoming.xpNext },
      }),
    );
  }
  return next;
}

export function reduceJobOptions(
  state: SessionState,
  packet: PacketOf<"job.options">,
): SessionState {
  return patchJob(
    state,
    (j) => j.clientIndex === packet.clientIndex,
    (j) => ({
      ...j,
      options: {
        cheap: packet.cheap,
        freeOnFail: packet.freeOnFail,
        noResource: packet.noResource,
      },
      publicSlots: packet.publicSlots,
    }),
  );
}

export function reduceJobLevel(
  state: SessionState,
  packet: PacketOf<"job.level">,
): SessionState {
  return patchJob(
    state,
    (j) => j.jobId === packet.jobId,
    (j) => ({ ...j, level: packet.level }),
  );
}
