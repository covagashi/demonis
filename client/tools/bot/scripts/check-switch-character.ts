/**
 * check-switch-character (sprint 47, H15)
 *
 * Contra Demonis REAL (docker): `dctest1` entra al mundo, pide «Cambiar de personaje» (`HS`), y
 * la sesión debe volver sola a la lista de personajes con el ticket (`#S`), sin contraseña, y
 * poder entrar otra vez. Desde `client/`: `pnpm exec tsx tools/bot/scripts/check-switch-character.ts`.
 */

import { enterWorld } from "../src/flows/enterWorld";
import { createBotHarness } from "../src/harness";
import { createBotSession } from "../src/session";

const h = createBotHarness();
const bs = createBotSession(h, "h1");
try {
  await enterWorld(bs, { account: "dctest1", character: "Dcuno" });
  console.log("mundo:", bs.state.character?.name, "mapa", bs.state.map?.id);
  const r = bs.do({ type: "switchCharacter" });
  if (!r.ok) throw new Error(`switchCharacter rechazado: ${r.reason}`);
  const pick = await bs.waitForPhase("charPick", { timeoutMs: 20_000 });
  console.log(
    "lista:",
    pick.account?.characters?.map((c) => c.name).join(", "),
  );
  const id = pick.account?.characters?.find((c) => c.name === "Dcuno")?.id;
  if (id === undefined) throw new Error("Dcuno no está en la lista");
  bs.do({ type: "selectCharacter", characterId: id });
  const back = await bs.waitForPhase("world", { timeoutMs: 20_000 });
  console.log("de vuelta:", back.character?.name, "mapa", back.map?.id);
  console.log("OK switch-character");
} finally {
  bs.do({ type: "disconnect" });
  await h.close();
}
