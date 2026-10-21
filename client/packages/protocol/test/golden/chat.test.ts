import { describe, expect, it } from "vitest";

import { matchEmitCases } from "./emit-cases";
import { goldenFiles, goldenName } from "./files";
import {
  emitMismatches,
  malformedInLines,
  parseGoldenFile,
  parseInLines,
} from "./harness";

// Sprint 16, T1 paso 2: capturas reales de chat (e2e `sprint16`, `DC_RECORD_GOLDEN=1`) con
// `dctest1` (`h1`) y `dctest2` (`h2`) en el mismo mapa.
const CHAT_FILES = [
  "chat/channels.jsonl",
  "chat/command.jsonl",
  "chat/emote.jsonl",
  "chat/general.jsonl",
  "chat/items-general.jsonl",
  "chat/items.jsonl",
  "chat/think.jsonl",
  "chat/whisper-offline.jsonl",
  "chat/whisper.jsonl",
  "info/cs.jsonl",
  "info/im.jsonl",
] as const;

function load(name: string) {
  const path = Object.keys(goldenFiles).find((p) => goldenName(p) === name);
  return { path, records: parseGoldenFile(goldenFiles[path ?? ""] ?? "") };
}

describe("golden chat and info", () => {
  for (const name of CHAT_FILES) {
    describe(name, () => {
      const { path, records } = load(name);

      it("exists, parses without malformed", () => {
        expect(path).toBeDefined();
        expect(records.length).toBeGreaterThan(0);
        expect(malformedInLines(records)).toEqual([]);
      });

      it("re-emits every out line byte-exact", () => {
        expect(emitMismatches(records)).toEqual([]);
        for (const r of records.filter((x) => x.dir === "out")) {
          expect(matchEmitCases(r.line).length, r.line).toBe(1);
        }
      });
    });
  }

  const kinds = (name: string) => [
    ...new Set(parseInLines(load(name).records).map((x) => x.packet.kind)),
  ];

  it("recognizes the chat kinds each capture is about", () => {
    expect(kinds("chat/general.jsonl")).toEqual(["chat.message"]);
    expect(kinds("chat/whisper-offline.jsonl")).toEqual(["chat.error"]);
    expect(kinds("chat/channels.jsonl")).toEqual(["chat.channels"]);
    expect(kinds("chat/command.jsonl")).toEqual(["chat.server", "basic.noop"]);
    expect(kinds("info/im.jsonl")).toEqual(["info.message"]);
  });

  it("whisper captures carry F and T in both directions", () => {
    const channels = parseInLines(load("chat/whisper.jsonl").records).flatMap(
      (x) => (x.packet.kind === "chat.message" ? [x.packet.channel] : []),
    );
    expect(channels.sort()).toEqual(["F", "F", "T", "T"]);
  });

  it("the whisper keeps the items data, the general channel drops it", () => {
    const items = (name: string) =>
      parseInLines(load(name).records).flatMap((x) =>
        x.packet.kind === "chat.message" ? [x.packet.itemsData] : [],
      );
    expect(items("chat/items.jsonl")).toEqual([
      "2411!76#b#0#0#0d0+11",
      "2411!76#b#0#0#0d0+11",
    ]);
    expect(items("chat/items-general.jsonl")).toEqual(["", ""]);
  });

  it("the Im capture has the antiflood entry with its seconds", () => {
    const packet = parseInLines(load("info/im.jsonl").records)[0]?.packet;
    expect(packet).toEqual({
      kind: "info.message",
      entries: [{ type: 0, id: 115, params: ["31"] }],
    });
  });
});
