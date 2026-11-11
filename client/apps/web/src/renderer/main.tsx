import "@dc/ui/tokens.css";
import "@dc/ui/base.css";
import "./app.css";

import {
  type CreateSessionOptions,
  createActorLang,
  createSession,
  type LangData,
  type Session,
  systemClock,
} from "@dc/game-core";
import { getSettings, useSetting } from "@dc/ui";
import {
  type ReactElement,
  StrictMode,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { createRoot } from "react-dom/client";
import { startAudio } from "./audio/startAudio";
import { DonationNotice } from "./donations/DonationNotice";
import { ActiveFightHud } from "./fight/ActiveFightHud";
import { FightOptionsButton } from "./fight/FightOptionsButton";
import { FightPanels } from "./fight/FightPanels";
import { TurnIllustrationHost } from "./fight/TurnIllustrationHost";
import { createHeroesController } from "./heroes/controller";
import { focusWorld } from "./heroes/focus";
import {
  HeroesHost,
  HeroesPanelSlot,
  HeroesTurnQueueSlot,
} from "./heroes/HeroesHost";
import { HeroesPanelView } from "./heroes/HeroesPanelView";
import { installHeroesDemo } from "./heroes/heroesDemo";
import { createHeroSecrets } from "./heroes/heroSecrets";
import {
  ActiveBanner,
  ActiveBuffBar,
  ActiveHudLeft,
  ActiveMovableBar,
} from "./hud/ActiveHud";
import { LevelUpHost } from "./hud/LevelUpHost";
import { LeagueNotices } from "./league/LeagueNotices";
import { createBridgeTransport } from "./net/bridgeTransport";
import { countSends } from "./net/countingTransport";
import { createProtocolStats } from "./net/protocolStats";
import { AchievementsHost } from "./panels/AchievementsHost";
import { CharacterPanels } from "./panels/CharacterPanels";
import { CinematicHost } from "./panels/CinematicHost";
import { CrafterBookHost } from "./panels/CrafterBookHost";
import { CraftHost } from "./panels/CraftHost";
import { DialogHost } from "./panels/DialogHost";
import { DocumentHost } from "./panels/DocumentHost";
import { DualClassHost } from "./panels/DualClassHost";
import { EncyclopediaHost } from "./panels/EncyclopediaHost";
import { FightsHost } from "./panels/FightsHost";
import { FmHost } from "./panels/FmHost";
import { FriendsHost } from "./panels/FriendsHost";
import { GameBeginHost } from "./panels/GameBeginHost";
import { GladiatroolHost } from "./panels/GladiatroolHost";
import { GmToolsHost } from "./panels/GmToolsHost";
import { GuildHost } from "./panels/GuildHost";
import { HdvHost } from "./panels/HdvHost";
import { HouseHost } from "./panels/HouseHost";
import { InventoryPanels } from "./panels/InventoryPanels";
import { ItemSheetHost } from "./panels/ItemSheetHost";
import { LeagueHost } from "./panels/LeagueHost";
import { MarriageHost } from "./panels/MarriageHost";
import { MerchantHost } from "./panels/MerchantHost";
import { MountCertificateHost } from "./panels/MountCertificateHost";
import { MountHost } from "./panels/MountHost";
import { OptionsHost } from "./panels/OptionsHost";
import { ParkHost } from "./panels/ParkHost";
import { PointsShopHost } from "./panels/PointsShopHost";
import { PrestigeHost } from "./panels/PrestigeHost";
import { QuestsHost } from "./panels/QuestsHost";
import { SecureCraftHost } from "./panels/SecureCraftHost";
import { ShopHost } from "./panels/ShopHost";
import { StorageHost } from "./panels/StorageHost";
import { SupportHost } from "./panels/SupportHost";
import { TradeHost } from "./panels/TradeHost";
import { WorldMapHost } from "./panels/WorldMapHost";
import { ZaapHost } from "./panels/ZaapHost";
import { PartyHost } from "./party/PartyHost";
import {
  bootReplaySession,
  parseBootQuery,
  sessionClock,
  worldNow,
} from "./session/boot";
import { attachFmDrivers } from "./session/fmDrivers";
import { loadItemPrices } from "./session/itemPrices";
import {
  ACTOR_LANG_FAMILIES,
  CHARACTER_LANG_FAMILIES,
  DIALOG_LANG_FAMILIES,
  FIGHT_LANG_FAMILIES,
  GUILD_LANG_FAMILIES,
  HOUSE_LANG_FAMILIES,
  HUD_LANG_FAMILIES,
  INVENTORY_LANG_FAMILIES,
  loadLang,
  PREGAME_LANG_FAMILIES,
  QUEST_LANG_FAMILIES,
  WORLD_MAP_LANG_FAMILIES,
} from "./session/lang";
import { createLangSwitcher } from "./session/langSwitch";
import { createSessionRegistry } from "./session/registry";
import { attachTutorialDrivers } from "./session/tutorialDrivers";
import { sessionTimerClock } from "./session/workerClock";
import { AppShell } from "./shell/AppShell";
import { attachContextMenuGuard, hasOpenGame } from "./shell/browserGuards";
import type { ShellServices } from "./shell/ShellContext";
import { createShellServices } from "./shell/services";
import { bootSettings, useSettingsRuntime } from "./shell/settingsRuntime";
import { UpdateNotice } from "./shell/UpdateNotice";
import { createGameWatch } from "./telemetry/gameWatch";
import { ActiveWorld } from "./world/ActiveWorld";
import { PerfBadge } from "./world/PerfBadge";
import { TutorialHost } from "./world/TutorialHost";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("missing #root element");
}
const root = rootElement;

const version = window.dc?.version ?? "desconocida";
const boot = parseBootQuery(window.location.search);
const registry = createSessionRegistry();
const assetsBaseUrl = window.dc?.assetsBaseUrl ?? "/assets/";

async function start(): Promise<void> {
  // Ajustes (sprint 30): almacén cargado y atajos montados antes de pintar.
  const settingsStore = await bootSettings(window.dc);
  // El lang (actores, servidores y clases) antes de abrir la sesión, en el idioma guardado. Al
  // cambiar `general.language` se recarga y se reparte a las sesiones sin reiniciar (`langSwitch`).
  const langFamilies = [
    ...ACTOR_LANG_FAMILIES,
    ...PREGAME_LANG_FAMILIES,
    ...HUD_LANG_FAMILIES,
    ...CHARACTER_LANG_FAMILIES,
    ...DIALOG_LANG_FAMILIES,
    ...FIGHT_LANG_FAMILIES,
    ...INVENTORY_LANG_FAMILIES,
    ...GUILD_LANG_FAMILIES,
    ...HOUSE_LANG_FAMILIES,
    ...QUEST_LANG_FAMILIES,
    ...WORLD_MAP_LANG_FAMILIES,
  ];
  const bootLanguage = getSettings().general.language;
  const langSwitcher = createLangSwitcher({
    language: bootLanguage,
    lang: await loadLang(assetsBaseUrl, bootLanguage, langFamilies),
    load: (language) => loadLang(assetsBaseUrl, language, langFamilies),
    sessions: () =>
      registry
        .ids()
        .map((id) => registry.get(id))
        .filter((s): s is Session => s !== undefined),
  });
  const lang = langSwitcher.current();
  // `prix` del servidor para la tienda de PNJ (sprint 22, pregunta 5); sin él, la tienda usa el lang.
  const itemPrices = await loadItemPrices(assetsBaseUrl);
  // Contador de `send` por sesión (sprint 19, T7): el cambio de héroe no manda nada.
  const counting = countSends(createBridgeTransport());
  // Contadores de protocolo del modo de pruebas (sprint 32, T6): `window.__dcProtocol`.
  const protocolStats = boot.test === true ? createProtocolStats() : null;
  if (protocolStats !== null) window.__dcProtocol = protocolStats;
  const transport =
    protocolStats === null
      ? counting.transport
      : protocolStats.tap(counting.transport);
  // Telemetría de la partida (sprint 41): solo con `window.dc.telemetry` (el navegador).
  const telemetry = window.dc?.telemetry;
  const gameWatch =
    telemetry === undefined ? null : createGameWatch(telemetry, systemClock);
  const observed = (
    id: string,
  ): Pick<CreateSessionOptions, "observePacket"> => {
    const observers = [
      protocolStats?.observePacket(id),
      gameWatch?.observePacket(id),
    ].filter((o) => o !== undefined);
    if (observers.length === 0) return {};
    return {
      observePacket: (packet, line) => {
        for (const o of observers) o(packet, line);
      },
    };
  };
  const watched = (session: Session): Session =>
    gameWatch === null ? session : gameWatch.watch(session);

  // Sprint 38 (T4): los temporizadores de las sesiones van en un worker, para que una pestaña o
  // una ventana en segundo plano no retrase los `GKK` ni los reintentos.
  const timers = sessionTimerClock();

  // Modo réplica: la sesión va sola al mundo con las elecciones del escenario. Si no, una sesión
  // `h1` en `idle` que abre la pantalla de login (sprint 15); el sprint 19 añade `h2` a `h8` a
  // través de `HeroesHost` (el lanzador las crea al conectar).
  const replaySession = bootReplaySession(boot, transport, lang);
  registry.add(
    replaySession ??
      watched(
        createSession({
          id: "h1",
          transport,
          lang,
          clock: timers,
          ...observed("h1"),
        }),
      ),
  );

  // Serie de forjamagia (sprint 26): un conductor por sesión, con el reloj de la sesión.
  attachFmDrivers(registry, sessionClock(boot));
  // Minijuegos del PNJ de pago (sprint 52): guion tras el `TC` y su reloj, con el de las sesiones.
  attachTutorialDrivers(registry, timers, {
    assetsBaseUrl,
    language: () => getSettings().general.language,
  });

  // Héroes (sprint 19, `docs/heroes.md` §9): no en modo réplica (su sesión no es `h1`).
  // Credenciales: `window.dc.secrets` y la memoria (contraseñas sin recordar y las del e2e).
  const heroSecrets = createHeroSecrets(window.dc?.secrets);
  const heroes =
    replaySession === null
      ? createHeroesController({
          registry,
          createSession: (id) =>
            watched(
              createSession({
                id,
                transport,
                lang: langSwitcher.current(),
                clock: timers,
                ...observed(id),
              }),
            ),
          secrets: heroSecrets.source,
          clock: timers,
          language: () => getSettings().general.language,
          focusWorld: () => {
            focusWorld();
          },
        })
      : null;

  // Sprint 39 (T1 y T4): el clic derecho es del juego y, en el navegador, cerrar o recargar la
  // pestaña con una partida abierta pide confirmación.
  attachContextMenuGuard();
  window.dc?.window.guardLeave?.(() => hasOpenGame(registry));

  const bootServices = createShellServices({
    version,
    lang,
    assetsBaseUrl,
    store: window.dc?.store,
    kofiUrl: window.dc?.kofiUrl,
    build: window.dc?.build,
    register: window.dc?.register,
  });

  // Audio real (sprint 30, T6a): ajustes del almacén, sesiones, Héroes y el mundo activo.
  void startAudio({
    assetsBaseUrl,
    registry,
    heroes: heroes === null ? null : heroes.manager,
    test: boot.test === true,
    // Pruebas y capturas (reloj fijo): sin streaming de música, que no dejaría llegar a
    // `networkidle`; el gestor sigue llevando la música que toca (`stats()`).
    streamMusic: boot.test !== true && (boot.clock ?? null) === null,
  });

  // Capturas del panel Héroes (sprint 19, T8): solo en modo de pruebas.
  if (boot.test === true) installHeroesDemo(assetsBaseUrl);

  const showPerf = import.meta.env.DEV || boot.perf;
  // Un único reloj de sesión para el mundo, el banner y la pelea (misma identidad).
  const sessionNow = worldNow(boot);
  // Se vuelve a construir en cada render de `Root`: así un cambio de idioma repinta todo el árbol
  // (los elementos nuevos evitan que React se salte los hijos) sin desmontar nada.
  const buildShell = (
    lang: LangData,
    services: ShellServices,
  ): ReactElement => (
    <AppShell
      source={registry}
      services={services}
      hudLeft={
        <>
          <ActiveHudLeft lang={lang} assetsBaseUrl={assetsBaseUrl} />
          <ActiveMovableBar
            lang={lang}
            now={sessionNow}
            assetsBaseUrl={assetsBaseUrl}
          />
          <PartyHost assetsBaseUrl={assetsBaseUrl} />
        </>
      }
      hudRight={<ActiveBuffBar lang={lang} assetsBaseUrl={assetsBaseUrl} />}
      hudBottom={
        <ActiveBanner
          lang={lang}
          now={sessionNow}
          assetsBaseUrl={assetsBaseUrl}
        />
      }
      hudFight={
        <>
          <ActiveFightHud
            lang={lang}
            assetsBaseUrl={assetsBaseUrl}
            now={sessionNow}
            options={<FightOptionsButton />}
          />
          <TurnIllustrationHost lang={lang} assetsBaseUrl={assetsBaseUrl} />
          <TutorialHost now={sessionNow} />
          {heroes === null ? null : (
            <HeroesTurnQueueSlot assetsBaseUrl={assetsBaseUrl} />
          )}
        </>
      }
      hudWindows={
        <>
          <FightPanels lang={lang} assetsBaseUrl={assetsBaseUrl} />
          <CharacterPanels lang={lang} assetsBaseUrl={assetsBaseUrl} />
          <InventoryPanels
            lang={lang}
            assetsBaseUrl={assetsBaseUrl}
            now={sessionNow}
          />
          <DialogHost lang={lang} assetsBaseUrl={assetsBaseUrl} />
          <ShopHost
            lang={lang}
            assetsBaseUrl={assetsBaseUrl}
            prices={itemPrices}
          />
          <HdvHost lang={lang} assetsBaseUrl={assetsBaseUrl} now={sessionNow} />
          <TradeHost lang={lang} assetsBaseUrl={assetsBaseUrl} />
          <SecureCraftHost lang={lang} assetsBaseUrl={assetsBaseUrl} />
          <HouseHost lang={lang} />
          <FriendsHost lang={lang} assetsBaseUrl={assetsBaseUrl} />
          <GuildHost
            lang={lang}
            assetsBaseUrl={assetsBaseUrl}
            now={sessionNow}
          />
          <DocumentHost assetsBaseUrl={assetsBaseUrl} />
          <FightsHost lang={lang} />
          <LevelUpHost />
          <MerchantHost lang={lang} assetsBaseUrl={assetsBaseUrl} />
          <MarriageHost lang={lang} />
          <GmToolsHost lang={lang} assetsBaseUrl={assetsBaseUrl} />
          <CinematicHost lang={lang} assetsBaseUrl={assetsBaseUrl} />
          <GameBeginHost lang={lang} />
          <MountCertificateHost lang={lang} />
          <StorageHost lang={lang} assetsBaseUrl={assetsBaseUrl} />
          <ZaapHost lang={lang} />
          <WorldMapHost lang={lang} assetsBaseUrl={assetsBaseUrl} />
          <MountHost lang={lang} />
          <ParkHost lang={lang} />
          <CraftHost lang={lang} assetsBaseUrl={assetsBaseUrl} />
          <CrafterBookHost lang={lang} />
          <ItemSheetHost lang={lang} assetsBaseUrl={assetsBaseUrl} />
          <FmHost lang={lang} assetsBaseUrl={assetsBaseUrl} />
          <EncyclopediaHost lang={lang} assetsBaseUrl={assetsBaseUrl} />
          <AchievementsHost assetsBaseUrl={assetsBaseUrl} />
          <DualClassHost lang={lang} assetsBaseUrl={assetsBaseUrl} />
          <PrestigeHost />
          <PointsShopHost lang={lang} assetsBaseUrl={assetsBaseUrl} />
          <SupportHost />
          <LeagueHost lang={lang} now={sessionNow} />
          <OptionsHost />
          <QuestsHost lang={lang} assetsBaseUrl={assetsBaseUrl} />
          <GladiatroolHost
            lang={lang}
            assetsBaseUrl={assetsBaseUrl}
            now={sessionNow}
          />
          {heroes === null ? null : <HeroesPanelSlot />}
        </>
      }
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
      notices={
        <>
          <DonationNotice />
          <LeagueNotices />
          <UpdateNotice updates={window.dc?.updates} />
        </>
      }
    />
  );
  const buildApp = (lang: LangData, services: ShellServices): ReactElement =>
    heroes === null ? (
      buildShell(lang, services)
    ) : (
      <HeroesHost
        controller={heroes}
        lang={lang}
        now={sessionNow}
        {...(window.dc?.store === undefined
          ? {}
          : { store: window.dc.store, settings: window.dc.store })}
        secrets={heroSecrets}
        {...(window.dc?.window === undefined
          ? {}
          : { windowApi: window.dc.window })}
        renderPanel={(api) => (
          <HeroesPanelView
            api={api}
            lang={lang}
            assetsBaseUrl={assetsBaseUrl}
          />
        )}
        {...(boot.test === true
          ? { testHooks: { sendCounts: counting.counts } }
          : {})}
      >
        {buildShell(lang, services)}
      </HeroesHost>
    );
  function Root(): ReactElement {
    useSettingsRuntime(settingsStore);
    const language = useSetting("general.language");
    useEffect(() => {
      void langSwitcher.switchTo(language);
    }, [language]);
    const current = useSyncExternalStore(
      langSwitcher.subscribe,
      langSwitcher.current,
    );
    const services = useMemo(
      (): ShellServices =>
        current === lang
          ? bootServices
          : {
              ...bootServices,
              lang: current,
              actorLang: createActorLang(current),
            },
      [current],
    );
    return buildApp(current, services);
  }
  // Sprint 41: los errores de React (con su pila de componentes) también se informan.
  const renderError =
    (kind: string) =>
    (error: unknown, info: { componentStack?: string | undefined }): void => {
      if (kind !== "caught") console.error(error);
      telemetry?.report({
        kind: "ui.renderError",
        msg:
          error instanceof Error
            ? `${error.name}: ${error.message}`
            : String(error),
        ...(error instanceof Error && error.stack !== undefined
          ? { stack: error.stack }
          : {}),
        data: {
          react: kind,
          componentStack: info.componentStack?.slice(0, 1500),
        },
      });
    };
  createRoot(root, {
    onUncaughtError: renderError("uncaught"),
    onCaughtError: renderError("caught"),
    onRecoverableError: renderError("recoverable"),
  }).render(
    <StrictMode>
      <Root />
    </StrictMode>,
  );
}

void start();
