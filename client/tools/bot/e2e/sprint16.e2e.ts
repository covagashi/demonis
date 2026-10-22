/**
 * E2E del sprint 16, T1: graba los goldens del chat contra Demonis REAL en docker
 * (`fixtures/golden/chat/*.jsonl` y `fixtures/golden/info/*.jsonl`). PENDIENTE-SERVIDOR: necesita
 * el servidor levantado (`cd ../server && docker compose up -d`) y `pnpm bot setup` hecho una vez.
 * Proyecto Vitest `e2e` (`pnpm exec vitest run --project e2e sprint16`); `pnpm check` no lo
 * ejecuta. Sin `DC_RECORD_GOLDEN=1` solo comprueba lo que llega; con él escribe los goldens (líneas
 * `in` y `out` de `dctest1` = `h1` y `dctest2` = `h2`, formato C9 anonimizado).
 *
 * T6 añade el bloque `sprint16 chat between two characters`: el mensaje general sin objeto y
 * el privado con un objeto enlazado (en general el servidor descarta los datos de objeto,
 * `docs/server-issues.md`, `GameClient.java:2289`) y el privado sin objeto con `T` y `F`.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  anonymizeRecord,
  DEFAULT_PARSE_CONTEXT,
  parseServer,
  serializeRecord,
} from "@dc/protocol";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { admin } from "../src/flows/admin";
import { enterWorld } from "../src/flows/enterWorld";
import { resetCharacter } from "../src/flows/resetCharacter";
import { type BotHarness, createBotHarness } from "../src/harness";
import type { LogEntry } from "../src/recordingTransport";
import { type BotSession, createBotSession } from "../src/session";
import { waitForLine } from "../src/waitFor";

const GOLDEN = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "fixtures",
  "golden",
);
const RECORD = process.env.DC_RECORD_GOLDEN === "1";

type LineEntry = Extract<LogEntry, { kind: "line" }>;

let harness: BotHarness;
let gm: BotSession;
let other: BotSession;
let gmName = "";
let otherName = "";

/** Líneas de `sessions` desde `since`, sin las de la consola de admin (`BA`/`BAT`). */
function lines(sessions: readonly BotSession[], since: number): LineEntry[] {
  const ids = new Set(sessions.map((s) => s.id));
  return harness.log.entries.filter(
    (e): e is LineEntry =>
      e.seq >= since &&
      e.kind === "line" &&
      ids.has(e.sessionId) &&
      !(e.dir === "out" && e.line.startsWith("BA")) &&
      !(e.dir === "in" && e.line.startsWith("BAT")),
  );
}

/** Escribe `<carpeta>/<nombre>.jsonl` con las líneas de `sessions` desde `since` (más `extra`). */
function writeGolden(
  file: string,
  sessions: readonly BotSession[],
  since: number,
  extra: readonly LineEntry[] = [],
): void {
  if (!RECORD) return;
  const sel = [...extra, ...lines(sessions, since)];
  const t0 = sel[0]?.t ?? 0;
  const text = sel
    .map((e) =>
      serializeRecord(
        anonymizeRecord(
          {
            t: Math.max(0, Math.round(e.t - t0)),
            dir: e.dir,
            s: e.sessionId,
            ch: e.role ?? "game",
            line: e.line,
          },
          ["dctest"],
        ),
      ),
    )
    .join("\n");
  const path = join(GOLDEN, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${text}\n`);
}

/** Espera por el reloj de la sesión (el antiflood del servidor en `*` es de 500 ms). */
function pause(ms: number): Promise<void> {
  return new Promise<void>((resolve) => gm.clock.setTimeout(resolve, ms));
}

/** `TP` con la consola y espera a estar cargado en la celda. */
async function tpAndLoad(
  bs: BotSession,
  mapId: number,
  cellId: number,
  who = "",
): Promise<void> {
  await admin(bs, `TP ${mapId} ${cellId}${who === "" ? "" : ` ${who}`}`, {
    quietMs: 300,
  });
}

const isChat =
  (kind: "chat.message" | "chat.error", extra?: object) =>
  (p: { kind: string }) =>
    p.kind === kind &&
    (extra === undefined ||
      Object.entries(extra).every(
        ([k, v]) => (p as unknown as Record<string, unknown>)[k] === v,
      ));

beforeAll(async () => {
  harness = createBotHarness();
  gm = createBotSession(harness, "h1");
  other = createBotSession(harness, "h2");
  await enterWorld(gm, { account: "dctest1", character: "Dcuno" });
  await enterWorld(other, { account: "dctest2", character: "Dcdos" });
  gmName = gm.state.character?.name ?? "Dcuno";
  otherName = other.state.character?.name ?? "Dcdos";
  const otherId = other.state.character?.id ?? -1;
  await tpAndLoad(gm, 10000, 400);
  await tpAndLoad(gm, 10000, 414, otherName);
  await other.waitForState(
    (s) => s.map?.id === 10000 && s.map.loaded && s.actors.has(otherId),
    { timeoutMs: 10_000 },
  );
  await gm.waitForState((s) => s.actors.has(otherId), { timeoutMs: 5_000 });
}, 90_000);

afterAll(async () => {
  try {
    await resetCharacter(other, { admin: gm });
    await resetCharacter(gm, { admin: gm });
  } finally {
    await harness.close();
  }
}, 60_000);

describe("sprint16 chat goldens", () => {
  it("sprint16: channels are announced on entry and toggled with cC", async () => {
    const entry = harness.log.entries.find(
      (e): e is LineEntry =>
        e.kind === "line" &&
        e.sessionId === gm.id &&
        e.dir === "in" &&
        /^cC\+/.test(e.line),
    );
    expect(entry).toBeDefined();
    expect(gm.state.chat.channels).toContain("*");
    const mark = harness.log.mark();
    expect(gm.do({ type: "setChannel", letter: "%", on: false }).ok).toBe(true);
    expect(gm.state.chat.channels).not.toContain("%");
    expect(gm.do({ type: "setChannel", letter: "%", on: true }).ok).toBe(true);
    await pause(300);
    expect(
      lines([gm], mark)
        .filter((e) => e.dir === "out")
        .map((e) => e.line),
    ).toEqual(["cC-%", "cC+%"]);
    writeGolden("chat/channels.jsonl", [gm], mark, entry ? [entry] : []);
  });

  it("sprint16: general message reaches the map", async () => {
    const mark = harness.log.mark();
    expect(gm.do({ type: "say", channel: "*", text: "hola mundo" }).ok).toBe(
      true,
    );
    const heard = await other.waitForPacket(isChat("chat.message"), {
      since: mark,
      timeoutMs: 5_000,
    });
    expect(heard).toMatchObject({
      channel: "",
      senderName: gmName,
      text: "hola mundo",
    });
    await gm.waitForState((s) =>
      s.chat.lines.some(
        (l) => l.senderName === gmName && l.channel === "*" && l.at > 0,
      ),
    );
    await pause(300);
    writeGolden("chat/general.jsonl", [gm, other], mark);
  });

  it("sprint16: emote and think travel in the general channel", async () => {
    await pause(600);
    const emote = harness.log.mark();
    expect(gm.do({ type: "say", channel: "*", text: "*baila*" }).ok).toBe(true);
    await other.waitForPacket(isChat("chat.message", { text: "*baila*" }), {
      since: emote,
      timeoutMs: 5_000,
    });
    await pause(300);
    writeGolden("chat/emote.jsonl", [gm, other], emote);
    expect(other.state.chat.lines.at(-1)?.kind).toBe("emote");

    await pause(600);
    const think = harness.log.mark();
    expect(
      gm.do({ type: "say", channel: "*", text: "!THINK!qué calor" }).ok,
    ).toBe(true);
    await other.waitForPacket(
      isChat("chat.message", { text: "!THINK!qué calor" }),
      { since: think, timeoutMs: 5_000 },
    );
    await pause(300);
    writeGolden("chat/think.jsonl", [gm, other], think);
    expect(other.state.chat.lines.at(-1)?.kind).toBe("think");
  });

  it("sprint16: whisper in both directions uses F and T", async () => {
    const mark = harness.log.mark();
    expect(gm.do({ type: "say", channel: otherName, text: "psst" }).ok).toBe(
      true,
    );
    const received = await other.waitForPacket(
      isChat("chat.message", { channel: "F" }),
      { since: mark, timeoutMs: 5_000 },
    );
    expect(received).toMatchObject({ senderName: gmName, text: "psst" });
    const echoed = await gm.waitForPacket(
      isChat("chat.message", { channel: "T" }),
      { since: mark, timeoutMs: 5_000 },
    );
    expect(echoed).toMatchObject({ senderName: otherName, text: "psst" });
    expect(
      other.do({ type: "say", channel: gmName, text: "vale, te oigo" }).ok,
    ).toBe(true);
    await gm.waitForPacket(isChat("chat.message", { channel: "F" }), {
      since: mark,
      timeoutMs: 5_000,
    });
    await other.waitForPacket(isChat("chat.message", { channel: "T" }), {
      since: mark,
      timeoutMs: 5_000,
    });
    await pause(300);
    writeGolden("chat/whisper.jsonl", [gm, other], mark);
    expect(gm.state.chat.lines.map((l) => l.kind)).toEqual(
      expect.arrayContaining(["whisperTo", "whisperFrom"]),
    );
  });

  it("sprint16: whisper to an unknown name answers cMEf", async () => {
    const mark = harness.log.mark();
    expect(
      gm.do({ type: "say", channel: "Nadieaqui", text: "¿hay alguien?" }).ok,
    ).toBe(true);
    const error = await gm.waitForPacket("chat.error", {
      since: mark,
      timeoutMs: 5_000,
    });
    expect(error).toEqual({
      kind: "chat.error",
      code: "f",
      name: "Nadieaqui",
    });
    await pause(300);
    writeGolden("chat/whisper-offline.jsonl", [gm], mark);
  });

  it("sprint16: linked item travels as degree index plus items data", async () => {
    await pause(600);
    const item = {
      templateId: 2411,
      name: "Espada del Rey",
      effects: "76#b#0#0#0d0+11",
    };
    const say = (channel: string) =>
      gm.do({
        type: "say",
        channel,
        text: "vendo [Espada del Rey]",
        items: [item],
      });
    // En general el servidor descarta los datos de objetos (`GameClient.java:2289`,
    // docs/server-issues.md): llega `°0` sin nada que lo resuelva.
    const general = harness.log.mark();
    expect(say("*").ok).toBe(true);
    const heard = await other.waitForPacket(isChat("chat.message"), {
      since: general,
      timeoutMs: 5_000,
    });
    expect(heard).toMatchObject({ text: "vendo °0", itemsData: "" });
    await pause(300);
    writeGolden("chat/items-general.jsonl", [gm, other], general);

    // El privado sí los reenvía (`GameClient.java:2490-2526`: el mensaje lleva `|datos`).
    const whisper = harness.log.mark();
    expect(say(otherName).ok).toBe(true);
    const received = await other.waitForPacket(
      isChat("chat.message", { channel: "F" }),
      { since: whisper, timeoutMs: 5_000 },
    );
    expect(received).toMatchObject({
      text: "vendo °0",
      itemsData: "2411!76#b#0#0#0d0+11",
    });
    await gm.waitForPacket(isChat("chat.message", { channel: "T" }), {
      since: whisper,
      timeoutMs: 5_000,
    });
    await pause(300);
    writeGolden("chat/items.jsonl", [gm, other], whisper);
  });

  it("sprint16: a dot command in general is answered with BN", async () => {
    await pause(600);
    const mark = harness.log.mark();
    expect(gm.do({ type: "say", channel: "*", text: ".edge" }).ok).toBe(true);
    await gm.waitForPacket("basic.noop", { since: mark, timeoutMs: 5_000 });
    await pause(500);
    const seen = lines([gm], mark)
      .filter((e) => e.dir === "in")
      .map((e) => e.line);
    console.log(`.edge respuestas: ${JSON.stringify(seen)}`);
    // El comando no se difunde como mensaje al resto del mapa.
    expect(
      lines([other], mark).filter((e) => e.line.startsWith("cMK")),
    ).toEqual([]);
    writeGolden("chat/command.jsonl", [gm], mark);
    const serverText = seen.find((l) => l.startsWith("cs"));
    if (serverText !== undefined) {
      writeGolden("info/cs.jsonl", [gm], mark);
      expect(parseServer(serverText, DEFAULT_PARSE_CONTEXT).kind).toBe(
        "chat.server",
      );
    } else {
      console.log("no se provocó ningún `cs` con `.edge`");
    }
  });

  it("sprint16: second Incarnam message gets Im0115 with the seconds", async () => {
    const mark = other.mark();
    expect(other.do({ type: "say", channel: "^", text: "buenas" }).ok).toBe(
      true,
    );
    expect(other.do({ type: "say", channel: "^", text: "otra vez" }).ok).toBe(
      true,
    );
    const info = await other.waitForPacket("info.message", {
      since: mark,
      timeoutMs: 5_000,
    });
    expect(info).toMatchObject({
      kind: "info.message",
      entries: [{ type: 0, id: 115, params: [expect.stringMatching(/^\d+$/)] }],
    });
    await pause(300);
    writeGolden("info/im.jsonl", [other], mark);
  });

  it("sprint16: goldens have no malformed packet", () => {
    const bad = lines([gm, other], 0).flatMap((e) => {
      if (e.dir !== "in") return [];
      const p = parseServer(e.line, DEFAULT_PARSE_CONTEXT);
      return p.kind === "malformed" ? [`${p.error}: ${e.line}`] : [];
    });
    expect(bad).toEqual([]);
  });
});

describe("sprint16 chat between two characters", () => {
  it("sprint16: general message reaches the other and a linked item travels by whisper", async () => {
    await pause(700);
    // Un pan de Amakna en el inventario de quien habla (`ITEM <plantilla> <cantidad> <nombre>`).
    // El reducer aún no guarda el inventario (sprint 21): se lee del paquete `OAKO` (objeto nuevo,
    // plantilla en hexadecimal) o `OQ` (el servidor lo apila con el que ya había).
    const BREAD = 468;
    const added = harness.log.mark();
    await admin(gm, `ITEM ${BREAD} 1 ${gmName}`, { quietMs: 300 });
    const inventoryLine = await waitForLine(harness.log, gm.id, /^(OAKO|OQ)/, {
      since: added,
      timeoutMs: 5_000,
    });
    let effects = "";
    if (inventoryLine.startsWith("OAKO")) {
      const [, template, , , fx] = inventoryLine.slice(4).split("~");
      expect(Number.parseInt(template ?? "", 16)).toBe(BREAD);
      effects = (fx ?? "").replace(/;$/, "");
    }

    // General sin objeto: lo oye el otro del mapa.
    const general = harness.log.mark();
    expect(gm.do({ type: "say", channel: "*", text: "hola a todos" }).ok).toBe(
      true,
    );
    const heard = await other.waitForPacket(
      isChat("chat.message", { senderName: gmName }),
      { since: general, timeoutMs: 5_000 },
    );
    expect(heard).toMatchObject({
      channel: "",
      senderName: gmName,
      text: "hola a todos",
    });

    // Por privado, con el pan enlazado: llega el índice `°0` y los datos con el id de plantilla.
    await pause(700);
    const whisper = harness.log.mark();
    const sent = gm.do({
      type: "say",
      channel: otherName,
      text: "hola [Pan]",
      items: [
        {
          templateId: BREAD,
          name: "Pan",
          ...(effects === "" ? {} : { effects }),
        },
      ],
    });
    expect(sent.ok).toBe(true);
    const received = (await other.waitForPacket(
      isChat("chat.message", { channel: "F", senderName: gmName }),
      { since: whisper, timeoutMs: 5_000 },
    )) as { text: string; itemsData: string; senderName: string };
    expect(received.senderName).toBe(gmName);
    expect(received.text).toBe("hola °0");
    expect(received.itemsData.startsWith(`${BREAD}!`)).toBe(true);
    // El estado del receptor ya trae el objeto resuelto en la línea.
    const line = other.state.chat.lines.at(-1);
    expect(line?.kind).toBe("whisperFrom");
    expect(line?.itemsData?.startsWith(`${BREAD}!`)).toBe(true);
  });

  it("sprint16: whisper without item uses T on the sender and F on the receiver", async () => {
    await pause(700);
    const mark = harness.log.mark();
    expect(
      gm.do({ type: "say", channel: otherName, text: "sin objeto" }).ok,
    ).toBe(true);
    const received = await other.waitForPacket(
      isChat("chat.message", { channel: "F" }),
      { since: mark, timeoutMs: 5_000 },
    );
    expect(received).toMatchObject({
      senderName: gmName,
      text: "sin objeto",
      itemsData: "",
    });
    const echoed = await gm.waitForPacket(
      isChat("chat.message", { channel: "T" }),
      { since: mark, timeoutMs: 5_000 },
    );
    expect(echoed).toMatchObject({
      senderName: otherName,
      text: "sin objeto",
    });
    expect(gm.state.chat.lines.at(-1)?.kind).toBe("whisperTo");
    expect(other.state.chat.lines.at(-1)?.kind).toBe("whisperFrom");
  });
});
