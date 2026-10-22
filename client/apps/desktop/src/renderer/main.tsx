import "@dc/ui/tokens.css";
import "@dc/ui/base.css";
import "./app.css";

import { createSession, systemClock } from "@dc/game-core";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ActiveFightHud } from "./fight/ActiveFightHud";
import { FightOptionsButton } from "./fight/FightOptionsButton";
import { FightPanels } from "./fight/FightPanels";
import { installHeroesDemo } from "./heroes/heroesDemo";
import { ActiveBanner, ActiveHudLeft } from "./hud/ActiveHud";
import { hydrateChatSettings } from "./hud/chatSettings";
import { hydrateFightSettings } from "./hud/fightSettings";
import { createElectronTransport } from "./net/electronTransport";
import { bootReplaySession, parseBootQuery, worldNow } from "./session/boot";
import {
  ACTOR_LANG_FAMILIES,
  FIGHT_LANG_FAMILIES,
  HUD_LANG_FAMILIES,
  loadLang,
  PREGAME_LANG_FAMILIES,
} from "./session/lang";
import { createSessionRegistry } from "./session/registry";
import { AppShell } from "./shell/AppShell";
import { createShellServices } from "./shell/services";
import { ActiveWorld } from "./world/ActiveWorld";
import { PerfBadge } from "./world/PerfBadge";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("missing #root element");
}
const root = rootElement;

const version = window.dc?.version ?? "desconocida";
const boot = parseBootQuery(window.location.search);
const registry = createSessionRegistry();
const assetsBaseUrl = window.dc?.assetsBaseUrl ?? "dca://assets/";

async function start(): Promise<void> {
  // El lang (actores, servidores y clases) antes de abrir la sesión.
  const lang = await loadLang(assetsBaseUrl, undefined, [
    ...ACTOR_LANG_FAMILIES,
    ...PREGAME_LANG_FAMILIES,
    ...HUD_LANG_FAMILIES,
    ...FIGHT_LANG_FAMILIES,
  ]);
  const transport = createElectronTransport();

  // Modo réplica: la sesión va sola al mundo con las elecciones del escenario. Si no, una sesión
  // `h1` en `idle` que abre la pantalla de login (sprint 15); el sprint 19 añade `h2` a `h8`.
  const replaySession = bootReplaySession(boot, transport, lang);
  registry.add(
    replaySession ??
      createSession({ id: "h1", transport, lang, clock: systemClock }),
  );

  const services = createShellServices({
    version,
    lang,
    assetsBaseUrl,
    store: window.dc?.store,
  });

  void hydrateChatSettings(window.dc?.store);
  void hydrateFightSettings(window.dc?.store);

  // Capturas del panel Héroes (sprint 19, T8): solo en modo de pruebas.
  if (boot.test === true) installHeroesDemo(assetsBaseUrl);

  const showPerf = import.meta.env.DEV || boot.perf;
  // Un único reloj de sesión para el mundo, el banner y la pelea (misma identidad).
  const sessionNow = worldNow(boot);
  createRoot(root).render(
    <StrictMode>
      <AppShell
        source={registry}
        services={services}
        hudLeft={<ActiveHudLeft lang={lang} />}
        hudBottom={<ActiveBanner lang={lang} now={sessionNow} />}
        hudFight={
          <ActiveFightHud
            lang={lang}
            assetsBaseUrl={assetsBaseUrl}
            now={sessionNow}
            options={<FightOptionsButton />}
          />
        }
        hudWindows={<FightPanels lang={lang} />}
        world={
          <ActiveWorld
            assetsBaseUrl={assetsBaseUrl}
            lang={lang}
            showPerf={showPerf}
            now={sessionNow}
            animate={(boot.clock ?? null) === null}
            testHooks={boot.test === true}
          />
        }
        perf={showPerf ? <PerfBadge stats={null} /> : undefined}
      />
    </StrictMode>,
  );
}

void start();
