import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";

import {
  closeApp,
  type ElectronLaunched,
  events,
  launchElectron,
  openFromPage,
  recordEvents,
} from "./harness";

// PENDIENTE-USUARIO: falla mientras fixtures/golden/login/ok.jsonl no exista (capturas del
// sprint 01). Proyecto Playwright `golden` (`pnpm --filter @dc/desktop test:ui:golden`); el
// proyecto `ui` (`pnpm test:ui`) lo excluye.
const fixture = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../fixtures/golden/login/ok.jsonl",
);

test("replay mode serves the fixture", async () => {
  expect(
    existsSync(fixture),
    "falta fixtures/golden/login/ok.jsonl (captura del sprint 01)",
  ).toBe(true);
  const records = readFileSync(fixture, "utf8")
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map(
      (l) =>
        JSON.parse(l) as { dir: string; s: string; ch?: string; line: string },
    );
  const firstIn = records.find(
    (r) => r.dir === "in" && !r.line.startsWith("<"),
  );
  expect(firstIn, "ok.jsonl no tiene lineas `in`").toBeDefined();
  const sessionId = (firstIn as { s: string }).s;

  let launched: ElectronLaunched | undefined;
  try {
    launched = await launchElectron([
      `--replay=${fixture}`,
      "--replay-speed=0",
    ]);
    const { page } = launched;
    await recordEvents(page);
    expect(
      await openFromPage(page, sessionId, {
        host: "127.0.0.1",
        port: 1135,
        role: "login",
      }),
    ).toBe("ok");
    await expect
      .poll(async () => (await events(page)).find((e) => e.kind === "line"))
      .toMatchObject({ line: (firstIn as { line: string }).line });
  } finally {
    await closeApp(launched);
  }
});
