/**
 * Ventana «Opciones» (sprint 30, T7; maqueta v13 `30-opciones.webp`). Navegación a la izquierda
 * por secciones (General, Gráficos, Sonido, Chat, Combate, Atajos) y filas de pergamino a la
 * derecha. Cada cambio se aplica al momento con `setSetting`; el pie restablece la sección activa.
 *
 * Estados: normal; fichero de ajustes corrupto (franja en General); sin salida de audio (nota en
 * Sonido y «Probar sonido» deshabilitado); opción oculta (`hidden` en la fila, ninguna en v1) y
 * deshabilitada en pelea (`lockedInFight` con `inFight`, ninguna en v1).
 */

import type { HeroesControls, LayoutMap, SettingsSection } from "@dc/game-core";
import { type ReactElement, type ReactNode, useEffect, useState } from "react";

import { Button } from "../../components/Button";
import { Checkbox } from "../../components/Checkbox";
import { Dialog } from "../../components/Dialog";
import { Tabs } from "../../components/Tabs";
import { Window } from "../../components/Window";
import { parseDeviceSetting } from "../../device";
import { type I18nKey, setLanguage, t, useLanguage } from "../../i18n";
import { applyGraphicsTier } from "../../settings/graphicsQuality";
import { HIDDEN_SETTINGS } from "../../settings/uiSchema";
import { resetSettings, useSettingsStatus } from "../../settings/useSettings";
import { OptionsShortcutsTab } from "./OptionsShortcutsTab";
import styles from "./OptionsWindow.module.css";
import { NumberRow, SelectRow, SliderRow, SwitchRow } from "./rows";

/** Lo único que la ventana necesita del `AudioManager` (`null` si no hay salida de audio). */
export interface OptionsAudio {
  playUi(nameOrId: string | number): unknown;
}

export interface OptionsWindowProps {
  onClose: () => void;
  /** `AudioManager` de la app; `null` o ausente = «No hay salida de audio». */
  audio?: OptionsAudio | null;
  /** En pelea se deshabilitan las filas con `lockedInFight` (ninguna en v1). */
  inFight?: boolean;
  /** `heroes.controls` vigentes para la sección de solo lectura de Atajos. */
  heroesControls?: HeroesControls;
  /** Abre el panel Héroes desde «Editar en el panel Héroes». */
  onEditHeroes?: () => void;
  /**
   * Pantalla completa del navegador (sprint 39, T3); ausente = sin la fila (la página no puede
   * pedirla). No es un ajuste: el navegador la quita al recargar.
   */
  fullscreen?: OptionsFullscreen;
  /**
   * Menú de juego (sprint 47, H15; `MainMenu` y `AskMainMenu` del Flash): «Cambiar de personaje»
   * (`HS`) y «Desconectar». Ausente = sin los botones (pantallas previas al juego).
   */
  gameMenu?: OptionsGameMenu;
}

export interface OptionsGameMenu {
  /** En pelea el servidor no deja cambiar de personaje: el botón sale deshabilitado. */
  readonly canSwitch: boolean;
  switchCharacter(): void;
  disconnect(): void;
}

export interface OptionsFullscreen {
  readonly active: boolean;
  toggle(): void;
}

type SectionId =
  | "general"
  | "graphics"
  | "sound"
  | "chat"
  | "combat"
  | "shortcuts";

interface SectionDef {
  id: SectionId;
  settings: SettingsSection;
  label: I18nKey;
}

const SECTIONS: readonly SectionDef[] = [
  { id: "general", settings: "general", label: "options.tab.general" },
  { id: "graphics", settings: "display", label: "options.tab.graphics" },
  { id: "sound", settings: "audio", label: "options.tab.sound" },
  { id: "chat", settings: "chat", label: "options.tab.chat" },
  { id: "combat", settings: "combat", label: "options.tab.combat" },
  { id: "shortcuts", settings: "shortcuts", label: "options.tab.shortcuts" },
];

interface RowDef {
  id: string;
  /** La opción no se pinta. */
  hidden?: boolean;
  /** Se deshabilita mientras el personaje está en pelea. */
  lockedInFight?: boolean;
  render: (disabled: boolean) => ReactElement;
}

const UI_SCALES: readonly number[] = [0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];

type SelfCast = "Alt" | "Control" | "Shift";

function generalRows(): RowDef[] {
  return [
    {
      id: "language",
      render: (disabled) => (
        <SelectRow
          path="general.language"
          label="options.row.general.language"
          options={[
            { value: "es", label: t("options.language.es") },
            { value: "fr", label: t("options.language.fr") },
          ]}
          toValue={(v) => v}
          fromValue={(v) => v}
          onChange={setLanguage}
          disabled={disabled}
        />
      ),
    },
    {
      id: "confirmDropItem",
      render: (d) => (
        <SwitchRow
          path="general.confirmDropItem"
          label="options.row.general.confirmDropItem"
          disabled={d}
        />
      ),
    },
    {
      id: "confirmUnknownRecipe",
      render: (d) => (
        <SwitchRow
          path="general.confirmUnknownRecipe"
          label="options.row.general.confirmUnknownRecipe"
          disabled={d}
        />
      ),
    },
    {
      id: "ignoreFastClicks",
      render: (d) => (
        <SwitchRow
          path="general.ignoreFastClicks"
          label="options.row.general.ignoreFastClicks"
          disabled={d}
        />
      ),
    },
  ];
}

/** Fila sin consumidor en el cliente (`HIDDEN_SETTINGS`, T6a): no se pinta. */
function isHidden(path: string): boolean {
  return (HIDDEN_SETTINGS as readonly string[]).includes(path);
}

const QUALITIES = ["auto", "low", "medium", "high", "custom"] as const;
const RENDER_SCALES = [0.5, 0.75, 1] as const;
const TEXTURE_MEMORY = [128, 256, 512] as const;

function graphicsRows(fullscreen: OptionsFullscreen | undefined): RowDef[] {
  return [
    ...(fullscreen === undefined
      ? []
      : [
          {
            id: "fullscreen",
            render: (d: boolean) => (
              <div className={styles.row}>
                <Checkbox
                  size="switch"
                  label={t("options.row.display.fullscreen")}
                  checked={fullscreen.active}
                  onCheckedChange={() => fullscreen.toggle()}
                  disabled={d}
                />
              </div>
            ),
          },
        ]),
    {
      // Sprint 38 (T2): elegir un nivel pone sus valores; tocar uno suelto lo deja en «Personalizado».
      id: "quality",
      render: (d) => (
        <SelectRow
          path="display.quality"
          label="options.row.display.quality"
          options={QUALITIES.map((q) => ({
            value: q,
            label: t(`options.quality.${q}`),
          }))}
          toValue={(v) => v}
          fromValue={(v) => v}
          onChange={(v) => {
            if (v === "low" || v === "medium" || v === "high") {
              applyGraphicsTier(v);
            }
          }}
          disabled={d}
        />
      ),
    },
    {
      id: "uiScale",
      render: (d) => (
        <SelectRow
          path="display.uiScale"
          label="options.row.display.uiScale"
          options={[
            { value: "auto", label: t("options.uiScale.auto") },
            ...UI_SCALES.map((n) => ({
              value: String(n),
              label: `${Math.round(n * 100)} %`,
            })),
          ]}
          toValue={(v) => String(v)}
          fromValue={(v) => (v === "auto" ? "auto" : Number(v))}
          disabled={d}
        />
      ),
    },
    {
      // Sprint 55 (T6): modo de dispositivo; «Automático» lo detecta, el resto lo fuerza.
      id: "device",
      render: (d) => (
        <SelectRow
          path="display.device"
          label="options.row.display.device"
          options={[
            { value: "auto", label: t("options.device.auto") },
            { value: "desktop", label: t("options.device.desktop") },
            { value: "tablet", label: t("options.device.tablet") },
            { value: "phone", label: t("options.device.phone") },
          ]}
          toValue={(v) => String(v)}
          fromValue={(v) => parseDeviceSetting(v) ?? "auto"}
          disabled={d}
        />
      ),
    },
    {
      id: "fpsCap",
      render: (d) => (
        <SelectRow
          path="display.fpsCap"
          label="options.row.display.fpsCap"
          options={[
            { value: "30", label: "30" },
            { value: "60", label: "60" },
            { value: "0", label: t("options.fpsCap.unlimited") },
          ]}
          toValue={(v) => String(v)}
          fromValue={(v) => Number(v) as 30 | 60 | 0}
          disabled={d}
        />
      ),
    },
    {
      id: "renderScale",
      render: (d) => (
        <SelectRow
          path="display.renderScale"
          label="options.row.display.renderScale"
          options={RENDER_SCALES.map((n) => ({
            value: String(n),
            label: `${Math.round(n * 100)} %`,
          }))}
          toValue={(v) => String(v)}
          fromValue={(v) => Number(v) as 0.5 | 0.75 | 1}
          disabled={d}
        />
      ),
    },
    {
      id: "textureMemory",
      render: (d) => (
        <SelectRow
          path="display.textureMemory"
          label="options.row.display.textureMemory"
          options={TEXTURE_MEMORY.map((mb) => ({
            value: String(mb),
            label: `${mb} MB`,
          }))}
          toValue={(v) => String(v)}
          fromValue={(v) => Number(v) as 128 | 256 | 512}
          disabled={d}
        />
      ),
    },
    ...(
      [
        ["decorAnimations", "options.row.display.decorAnimations"],
        ["showGrid", "options.row.display.showGrid"],
        ["showCoords", "options.row.display.showCoords"],
        ["transparentPlayers", "options.row.display.transparentPlayers"],
        ["showAllMonsters", "options.row.display.showAllMonsters"],
        ["dayNight", "options.row.display.dayNight"],
        ["buffBar", "options.row.display.buffBar"],
        ["movableBar", "options.row.display.movableBar"],
        ["spellWheel", "options.row.display.spellWheel"],
        ["contextHints", "options.row.display.contextHints"],
        ["keyLabels", "options.row.display.keyLabels"],
      ] as const
    ).map(
      ([key, label]): RowDef => ({
        id: key,
        hidden: isHidden(`display.${key}`),
        render: (d) => (
          <SwitchRow path={`display.${key}`} label={label} disabled={d} />
        ),
      }),
    ),
    {
      // Sprint 51 (H31): huecos de la barra móvil (`OPTION_MOVABLEBARSIZE`, de 0 a 16).
      id: "movableBarSize",
      render: (d) => (
        <NumberRow
          path="display.movableBarSize"
          label="options.row.display.movableBarSize"
          min={0}
          max={16}
          disabled={d}
        />
      ),
    },
  ];
}

function soundRows(): RowDef[] {
  return [
    ...(
      [
        ["master", "options.row.audio.master"],
        ["music", "options.row.audio.music"],
        ["sfx", "options.row.audio.sfx"],
        ["ambient", "options.row.audio.ambient"],
        ["ui", "options.row.audio.ui"],
      ] as const
    ).map(
      ([key, label]): RowDef => ({
        id: key,
        render: (d) => (
          <SliderRow path={`audio.${key}`} label={label} disabled={d} />
        ),
      }),
    ),
    ...(
      [
        ["muteMusic", "options.row.audio.muteMusic"],
        ["muteSounds", "options.row.audio.muteSounds"],
        ["muteWhenUnfocused", "options.row.audio.muteWhenUnfocused"],
      ] as const
    ).map(
      ([key, label]): RowDef => ({
        id: key,
        render: (d) => (
          <SwitchRow path={`audio.${key}`} label={label} disabled={d} />
        ),
      }),
    ),
  ];
}

function chatRows(): RowDef[] {
  return [
    {
      id: "timestamps",
      render: (d) => (
        <SwitchRow
          path="chat.timestamps"
          label="options.row.chat.timestamps"
          disabled={d}
        />
      ),
    },
    {
      // Sprint 51 (H57): bocadillos sobre quien habla en el canal del mapa (maqueta v13).
      id: "bubbles",
      render: (d) => (
        <SwitchRow
          path="chat.bubbles"
          label="options.row.chat.bubbles"
          disabled={d}
        />
      ),
    },
    {
      id: "censorship",
      hidden: isHidden("chat.censorship"),
      render: (d) => (
        <SwitchRow
          path="chat.censorship"
          label="options.row.chat.censorship"
          disabled={d}
        />
      ),
    },
    {
      id: "opacity",
      render: (d) => (
        <SliderRow
          path="chat.opacity"
          label="options.row.chat.opacity"
          min={20}
          max={100}
          disabled={d}
        />
      ),
    },
  ];
}

function combatRows(): RowDef[] {
  const switches = [
    ["spellEffects", "options.row.combat.spellEffects"],
    ["fightAnimations", "options.row.combat.fightAnimations"],
    ["hideFightResult", "options.row.combat.hideFightResult"],
    ["lightEndFight", "options.row.combat.lightEndFight"],
    ["colorfulTactic", "options.row.combat.colorfulTactic"],
    ["hideLevelPopup", "options.row.combat.hideLevelPopup"],
    ["showMoveRange", "options.row.combat.showMoveRange"],
    ["highlightTargets", "options.row.combat.highlightTargets"],
    ["turnStartSound", "options.row.combat.turnStartSound"],
    ["chatFightInfo", "options.row.combat.chatFightInfo"],
    ["turnIllustration", "options.row.combat.turnIllustration"],
  ] as const;
  const switchRow = ([key, label]: (typeof switches)[number]): RowDef => ({
    id: key,
    hidden: isHidden(`combat.${key}`),
    render: (d) => (
      <SwitchRow path={`combat.${key}`} label={label} disabled={d} />
    ),
  });
  return [
    switchRow(switches[0]),
    {
      id: "creaturesMode",
      render: (d) => (
        <NumberRow
          path="combat.creaturesMode"
          label="options.row.combat.creaturesMode"
          min={0}
          max={64}
          disabled={d}
        />
      ),
    },
    ...switches.slice(1).map(switchRow),
    {
      id: "selfCastKey",
      render: (d) => (
        <SelectRow
          path="combat.selfCastKey"
          label="options.row.combat.selfCastKey"
          options={[
            { value: "Alt", label: t("options.selfCast.Alt") },
            { value: "Control", label: t("options.selfCast.Control") },
            { value: "Shift", label: t("options.selfCast.Shift") },
          ]}
          toValue={(v) => v}
          fromValue={(v) => v as SelfCast}
          disabled={d}
        />
      ),
    },
  ];
}

function renderRows(rows: readonly RowDef[], inFight: boolean): ReactNode {
  return rows
    .filter((row) => row.hidden !== true)
    .map((row) => (
      <div key={row.id} data-row={row.id}>
        {row.render(inFight && row.lockedInFight === true)}
      </div>
    ));
}

/** `navigator.keyboard.getLayoutMap()` (Chromium) para el nombre de las teclas físicas. */
function useLayoutMap(): LayoutMap | undefined {
  const [map, setMap] = useState<LayoutMap | undefined>(undefined);
  useEffect(() => {
    const keyboard = (
      navigator as Navigator & {
        keyboard?: { getLayoutMap?: () => Promise<LayoutMap> };
      }
    ).keyboard;
    let live = true;
    keyboard?.getLayoutMap?.().then(
      (got) => {
        if (live) setMap(got);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);
  return map;
}

export function OptionsWindow({
  onClose,
  audio = null,
  inFight = false,
  heroesControls,
  onEditHeroes,
  fullscreen,
  gameMenu,
}: OptionsWindowProps): ReactElement {
  // Al elegir otro idioma la propia ventana se repinta (la raíz de la app también lo hace).
  useLanguage();
  const [active, setActive] = useState<SectionId>("general");
  const [askDisconnect, setAskDisconnect] = useState(false);
  const status = useSettingsStatus();
  const layoutMap = useLayoutMap();
  const current = SECTIONS.find((s) => s.id === active) ?? SECTIONS[0];

  const section = (def: SectionDef): ReactElement => {
    let body: ReactNode;
    switch (def.id) {
      case "general":
        body = (
          <>
            {status.corrupt && (
              <p className={styles.banner} role="alert">
                {t("options.corrupt")}
              </p>
            )}
            {renderRows(generalRows(), inFight)}
          </>
        );
        break;
      case "graphics":
        body = renderRows(graphicsRows(fullscreen), inFight);
        break;
      case "sound":
        body = (
          <>
            {renderRows(soundRows(), inFight)}
            <div className={styles.testRow}>
              <Button
                variant="secondary"
                disabled={audio === null}
                onClick={() => {
                  audio?.playUi("CLICK");
                }}
              >
                {t("options.testSound")}
              </Button>
              {audio === null && (
                <p className={styles.note} role="status">
                  {t("options.noAudio")}
                </p>
              )}
            </div>
          </>
        );
        break;
      case "chat":
        body = renderRows(chatRows(), inFight);
        break;
      case "combat":
        body = renderRows(combatRows(), inFight);
        break;
      case "shortcuts":
        body = (
          <OptionsShortcutsTab
            layoutMap={layoutMap}
            heroesControls={heroesControls}
            onEditHeroes={onEditHeroes}
          />
        );
        break;
    }
    return (
      <div className={styles.section}>
        <div className={styles.headingRow}>
          <h3 className={styles.heading}>{t(def.label)}</h3>
          <small className={styles.footnote}>{t("options.footnote")}</small>
        </div>
        <div className={styles.rows}>{body}</div>
      </div>
    );
  };

  return (
    <Window
      id="options"
      title={t("options.title")}
      onClose={onClose}
      width={720}
      height={560}
      footer={
        <div className={styles.footer}>
          <Button
            variant="secondary"
            onClick={() => resetSettings(current?.settings)}
          >
            {t(
              current?.id === "shortcuts"
                ? "options.reset.shortcuts"
                : "options.reset",
            )}
          </Button>
          <span className={styles.spacer} />
          {gameMenu !== undefined && (
            <>
              <Button
                variant="secondary"
                disabled={!gameMenu.canSwitch}
                onClick={() => gameMenu.switchCharacter()}
              >
                {t("options.switchCharacter")}
              </Button>
              <Button variant="danger" onClick={() => setAskDisconnect(true)}>
                {t("options.disconnect")}
              </Button>
              <Dialog
                open={askDisconnect}
                title={t("options.disconnectTitle")}
                description={t("options.disconnectDescription")}
                confirmLabel={t("options.disconnect")}
                tone="danger"
                onConfirm={() => {
                  setAskDisconnect(false);
                  gameMenu.disconnect();
                }}
                onCancel={() => setAskDisconnect(false)}
              />
            </>
          )}
          <Button variant="primary" onClick={onClose}>
            {t("options.close")}
          </Button>
        </div>
      }
    >
      <Tabs
        className={styles.tabs}
        orientation="vertical"
        value={active}
        onValueChange={(next) => setActive(next as SectionId)}
        items={SECTIONS.map((def) => ({
          value: def.id,
          label: t(def.label),
          content: section(def),
        }))}
      />
    </Window>
  );
}
