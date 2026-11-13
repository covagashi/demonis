/**
 * Taller de artesanía de la sesión activa (sprint 24, T8). Se abre solo con `ECK3`
 * (`state.world.craft` distinto de null) y se cierra con el `EV` del servidor; «Cerrar», la «x» y
 * Esc mandan `leaveExchange`.
 */

import {
  itemSuperTypeOf,
  type LangData,
  type SessionState,
  selectBankCraftIngredients,
  selectBankCraftView,
  selectCraftView,
  selectFmView,
} from "@dc/game-core";
import {
  BankCraftWindow,
  CraftWindow,
  DecraftWindow,
  useActiveSessionDo,
} from "@dc/ui";
import { type ReactElement, useEffect, useState } from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { closeFmWorkshop, useFmClosing } from "./fmClosing";
import { useItemIconResolver } from "./itemIcons";
import { JobMedallion } from "./jobIcons";

function rec(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/** Nombre del objeto interactivo de la habilidad (`SK[id].io` -> `IO.d[io].n`). */
function objectNameOf(lang: LangData, skillId: number): string | null {
  const skill = rec(rec(rec(lang.skills)?.SK)?.[String(skillId)]);
  const io = skill?.io;
  if (typeof io !== "number") return null;
  const name = rec(rec(rec(lang.interactiveobjects)?.IO)?.d)?.[String(io)];
  const n = rec(name)?.n;
  return typeof n === "string" ? n : null;
}

function jobGfxOf(lang: LangData, jobId: number | null): number | null {
  if (jobId === null) return null;
  const g = rec(rec(rec(lang.jobs)?.J)?.[String(jobId)])?.g;
  return typeof g === "number" && g > 0 ? g : null;
}

function CraftHostBody({
  lang,
  assetsBaseUrl,
  state,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const iconFor = useItemIconResolver(lang, assetsBaseUrl);
  const closing = useFmClosing();
  // Fabricación con bolsa y banco (sprint 48, H58): al abrir un taller que la admite se pide
  // `YCF|S` (como el Flash de Demonis) y, si el servidor la da, es la vista por defecto.
  const bank = state?.phase === "world" ? state.world.craft?.bank : undefined;
  const craftKey =
    state?.phase === "world" && state.world.craft !== null
      ? `${state.sessionId}:${state.world.craft.skillId}`
      : null;
  const [classic, setClassic] = useState<string | null>(null);
  const needsRead = bank != null && bank.available === null && !bank.pending;
  useEffect(() => {
    if (needsRead && craftKey !== null) void send({ type: "bankCraftRead" });
  }, [needsRead, craftKey, send]);
  if (state === null || state.phase !== "world") return null;
  // Taller de forjamagia de Demonis (sprint 26, T7): mientras exista `FmState`, la fase decide qué
  // ventana se ve. El nativo solo con `native`, con el botón «Taller moderno» en su pie, y su cierre
  // pasa por `fmClose` (`YFM|X` y `EV`), igual que el de la moderna.
  const fm = state.demonis.fm;
  if (fm !== null && (fm.phase !== "native" || closing === state.sessionId)) {
    return null;
  }
  const view = selectCraftView(state, lang);
  if (view === null) return null;
  const gfx = jobGfxOf(lang, view.jobId);
  const medallion =
    gfx === null ? null : <JobMedallion baseUrl={assetsBaseUrl} gfx={gfx} />;
  const bankView = selectBankCraftView(state, lang);
  const leave = () => void send({ type: "leaveExchange" });
  // Triturador (skill 181, sprint 48 H48): ventana propia como el `Decraft.as` del Flash.
  if (view.skillId === 181) {
    return (
      <DecraftWindow
        key={state.sessionId}
        view={view}
        inventory={state.inventory.items}
        lang={lang}
        iconFor={iconFor}
        medallion={medallion}
        superTypeOf={(id) => itemSuperTypeOf(lang, id)}
        onIntent={send}
        onClose={leave}
      />
    );
  }
  if (bankView?.available === true && classic !== craftKey) {
    return (
      <BankCraftWindow
        key={state.sessionId}
        view={bankView}
        title={objectNameOf(lang, view.skillId) ?? view.skillName ?? ""}
        ingredientsOf={(template, count, signed) =>
          selectBankCraftIngredients(state, lang, template, count, signed)
        }
        iconFor={iconFor}
        medallion={medallion}
        onMake={(order) => void send({ type: "bankCraftMake", ...order })}
        onClassic={() => setClassic(craftKey)}
        onClose={leave}
      />
    );
  }
  const modern =
    fm === null
      ? null
      : { enabled: selectFmView(state, lang)?.canModern ?? false };
  return (
    <CraftWindow
      key={state.sessionId}
      view={view}
      inventory={state.inventory.items}
      lang={lang}
      objectName={objectNameOf(lang, view.skillId)}
      iconFor={iconFor}
      medallion={medallion}
      onBankMode={
        bankView?.available === true ? () => setClassic(null) : undefined
      }
      onIntent={send}
      modern={modern}
      onModern={() => void send({ type: "fmToModern" })}
      onClose={() =>
        fm === null
          ? void send({ type: "leaveExchange" })
          : closeFmWorkshop(state.sessionId, send)
      }
    />
  );
}

export const CraftHost = withDeferredSession(CraftHostBody);
