/**
 * Horneado de los efectos de línea de tiempo, paramétricos y sin AS (sprint 09 T2).
 *
 * Reutiliza la maquinaria del sprint 08: aplanado, alcanzabilidad de frames, simulación de
 * cabezas lectoras (`playback.ts`) y renderizado de ticks con arakne (`spell-tick.php`). Cada
 * símbolo (la raíz del SWF y los exports `shoot`, `move`, `duplicate`, `effect`, `effet`) se graba
 * como la reproducción del escenario por defecto: tiradas `random` a 0 y condiciones opacas
 * falsas. El `removeMovieClip` que borra el efecto corta la grabación.
 */
import fs from "node:fs";
import path from "node:path";
import {
  type AnimModel,
  buildAnim,
  buildSub,
  subIds,
  type TimelineModel,
} from "../sprites/build";
import { type PieceTexture, textureFromSvg } from "../sprites/pieces";
import {
  type SimResult,
  type SimTimeline,
  simTimelineOf,
  simulate,
} from "../sprites/playback";
import { clipActionReasons } from "../sprites/reach";
import {
  absPath,
  renderTicks,
  SPELL_TICK_PHP,
  type TickJob,
} from "../sprites/tick-render";
import type {
  BakedEvent,
  SpecialReason,
  TimelineEvent,
} from "../sprites/types";
import type { SwfFile } from "../swf/types";
import { ensureDir } from "../util/fs";
import { sha1 } from "../util/hash";
import { stableStringify } from "../util/json";
import { anchorOffsetIn } from "./anchor";
import { spellsCacheTag } from "./cache";
import { listSpellSymbols, type SpellSymbolDef } from "./symbols";
import {
  type BakedFrame,
  type Bounds,
  isAlias,
  SPELL_MAX_TICKS,
  type SpellAlias,
  type SpellEvent,
  type SpellSymbol,
  type SpellWarning,
} from "./types";

export interface SpellBakeInput {
  swfPath: string;
  sha1: string;
  rel: string;
  swf: SwfFile;
  cacheDir: string;
  /** clip que el AS mueve a `cellFrom`/`cellTo` (efecto ancla puro) */
  anchorHolders?: number[];
}

export interface SpellBakeResult {
  symbols: Map<string, SpellSymbol | SpellAlias>;
  /** `f<k>` -> textura (compartidas por todos los símbolos) */
  textures: Map<string, PieceTexture>;
  warnings: SpellWarning[];
  errors: string[];
  reasons: Set<SpecialReason>;
  /** hay `random` fijado a 0 en la reproducción */
  randomized: boolean;
  /** el ancla no se puede expresar: el efecto debe pasar a la lista de procedurales */
  anchorBad?: string;
  ticks: number;
}

interface CachedBake {
  frameTex: string[][];
  textures: Record<
    string,
    {
      hash: string;
      w: number;
      h: number;
      ox: number;
      oy: number;
      empty: boolean;
    }
  >;
  warnings: SpellWarning[];
  errors: string[];
}

function boundsOf(
  frames: readonly BakedFrame[],
  tex: ReadonlyMap<string, PieceTexture>,
): Bounds {
  let x0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (const f of frames) {
    const t = tex.get(f.tex);
    if (!t || t.empty) continue;
    x0 = Math.min(x0, -f.origin[0]);
    x1 = Math.max(x1, -f.origin[0] + t.width / 2);
    y0 = Math.min(y0, -f.origin[1]);
    y1 = Math.max(y1, -f.origin[1] + t.height / 2);
  }
  if (!Number.isFinite(x0)) return [0, 0, 0, 0];
  const r = (v: number): number => Math.round(v * 100) / 100;
  return [r(x0), r(x1), r(y0), r(y1)];
}

function publicEvent(e: BakedEvent): SpellEvent | null {
  switch (e.type) {
    case "sound":
      return { f: e.f, type: "sound", id: e.id };
    case "end":
      return { f: e.f, type: "end" };
    case "remove":
      return e.scope === "clip"
        ? { f: e.f, type: "remove", scope: "clip" }
        : { f: e.f, type: "remove" };
    default:
      return null;
  }
}

function usesRandom(events: readonly TimelineEvent[]): boolean {
  return events.some(
    (e) =>
      (e.type === "goto" && e.span !== undefined) ||
      (e.cond?.some((a) => a.k === "random") ?? false),
  );
}

/** Mismo contenido (sin comparar el nombre): para repartir alias. */
function sameSymbol(a: SpellSymbol, b: SpellSymbol): boolean {
  return stableStringify(a) === stableStringify(b);
}

export async function bakeSpell(
  input: SpellBakeInput,
): Promise<SpellBakeResult> {
  const { swf, rel } = input;
  const warnings: SpellWarning[] = [];
  const errors: string[] = [];
  const reasons = new Set<SpecialReason>();
  let randomized = false;

  const defs = listSpellSymbols(swf, rel, warnings);
  // símbolos con la misma línea de tiempo y la misma envoltura son el mismo trabajo
  const models = new Map<string, { def: SpellSymbolDef; model: AnimModel }>();
  const sameAs = new Map<string, string>();
  const byKey = new Map<string, string>();
  const subs = new Map<number, TimelineModel>();
  const pending: number[] = [];
  const collect = (m: TimelineModel): void => {
    for (const r of m.analysis.specialReasons) reasons.add(r);
    for (const w of m.analysis.warnings) {
      if (w.code === "labelMissing" || w.code === "gotoOutOfRange") {
        warnings.push({ code: w.code, file: rel, detail: w.detail });
      }
    }
    if (usesRandom(m.analysis.events)) randomized = true;
  };
  for (const def of defs) {
    const model = buildAnim(swf, rel, def.anim, null, { spell: true });
    const key = `${model.flat.timelineId}|${model.root.m.join(",")}`;
    const first = byKey.get(key);
    if (first !== undefined) {
      sameAs.set(def.name, first);
      continue;
    }
    byKey.set(key, def.name);
    models.set(def.name, { def, model });
    collect(model);
    for (const id of subIds(model.flat)) pending.push(id);
  }
  while (pending.length > 0) {
    const id = pending.pop() as number;
    if (subs.has(id)) continue;
    const s = buildSub(swf, rel, id, { spell: true });
    subs.set(id, s);
    collect(s);
    for (const sid of subIds(s.flat)) pending.push(sid);
  }
  for (const r of clipActionReasons(swf)) reasons.add(r);

  // ancla: dónde queda el origen del clip que el AS mueve a la celda, símbolo a símbolo
  const offsets = new Map<string, [number, number]>();
  let anchorBad: string | undefined;
  if (input.anchorHolders && input.anchorHolders.length > 0) {
    for (const [name, { model }] of models) {
      const o = anchorOffsetIn(swf, model, input.anchorHolders[0] as number);
      if (o.kind === "ok") offsets.set(name, o.offset);
      else if (o.kind === "bad") anchorBad ??= `${name}: ${o.why}`;
    }
    if (offsets.size === 0 && anchorBad === undefined) {
      anchorBad = "ningún símbolo contiene el clip ancla";
    }
  }

  const subSims = new Map<number, SimTimeline>();
  for (const [id, m] of subs) subSims.set(id, simTimelineOf(m));
  const order = [...models.keys()];
  const sims: SimResult[] = order.map((name) => {
    const { model } = models.get(name) as { model: AnimModel };
    return simulate(simTimelineOf(model), subSims, SPELL_MAX_TICKS, {
      spell: true,
    });
  });
  order.forEach((name, j) => {
    const sim = sims[j] as SimResult;
    if (sim.capped) {
      warnings.push({
        code: "bakeCap",
        file: rel,
        symbol: name,
        detail: `la reproducción no repite ni se borra en ${sim.ticks.length} ticks`,
      });
    }
    if (sim.ticks.some((t) => t.events.some((e) => e.type === "anim"))) {
      warnings.push({
        code: "ignoredCall",
        file: rel,
        symbol: name,
        detail: "GAC.applyAnim: sin efecto en un hechizo",
      });
    }
    if (
      sim.ticks.some((t) =>
        t.events.some((e) => e.type === "remove" && e.scope === "clip"),
      )
    ) {
      // modelado: el clip borrado desaparece; se avisa para la revisión visual
      warnings.push({
        code: "clipRemoved",
        file: rel,
        symbol: name,
        detail:
          "removeMovieClip sobre un clip anidado: se oculta desde ese tick",
      });
    }
  });

  const jobs: TickJob[] = order.map((name, j) => {
    const { def, model } = models.get(name) as {
      def: SpellSymbolDef;
      model: AnimModel;
    };
    const wrap = model.wrapPath;
    return {
      name: def.charId === 0 ? null : def.anim,
      ...(model.exportId ? { id: model.exportId } : {}),
      ticks: (sims[j] as SimResult).ticks.map((t) => {
        const s: Record<string, number> = {};
        s[wrap] = t.f;
        for (const [k, f] of t.subs) s[absPath(wrap, k)] = f;
        return t.hidden.length > 0
          ? { s, h: t.hidden.map((k) => absPath(wrap, k)) }
          : { s };
      }),
    };
  });

  // render y texturas (con caché)
  const tag = spellsCacheTag();
  const root = path.join(input.cacheDir, "spells-baked", tag);
  const texDir = path.join(root, input.sha1);
  const cacheKey = sha1(stableStringify({ jobs }));
  const cacheFile = path.join(
    root,
    `${input.sha1}-${cacheKey.slice(0, 12)}.json`,
  );
  const textures = new Map<string, PieceTexture & { hash: string }>();
  let frameTex: string[][] = order.map((_, j) =>
    new Array((sims[j] as SimResult).ticks.length).fill(""),
  );
  let cached = false;
  if (fs.existsSync(cacheFile)) {
    const c = JSON.parse(fs.readFileSync(cacheFile, "utf8")) as CachedBake;
    let ok = true;
    const loaded = new Map<string, PieceTexture & { hash: string }>();
    for (const [name, t] of Object.entries(c.textures)) {
      const p = path.join(texDir, `${t.hash}.png`);
      if (!fs.existsSync(p)) {
        ok = false;
        break;
      }
      loaded.set(name, {
        name,
        png: fs.readFileSync(p),
        width: t.w,
        height: t.h,
        origin: [t.ox, t.oy],
        hash: t.hash,
        ...(t.empty ? { empty: true as const } : {}),
      });
    }
    if (ok) {
      for (const [k, v] of loaded) textures.set(k, v);
      frameTex = c.frameTex;
      warnings.push(...c.warnings);
      errors.push(...c.errors);
      cached = true;
    }
  }
  if (!cached) {
    const renderWarnings: SpellWarning[] = [];
    const renderErrors: string[] = [];
    const svgToTex = new Map<string, string>();
    const texByKey = new Map<string, string>();
    if (jobs.some((j) => j.ticks.length > 0)) {
      for await (const r of renderTicks(input.swfPath, jobs, SPELL_TICK_PHP)) {
        const name = order[r.job] as string;
        if (r.warning !== undefined) {
          const detail = r.warning.replace(/\s+/g, " ").slice(0, 120);
          if (
            !renderWarnings.some(
              (w) => w.symbol === name && w.detail === detail,
            )
          ) {
            renderWarnings.push({
              code: "filterIgnored",
              file: rel,
              symbol: name,
              detail,
            });
          }
        }
        if (r.error === "sin línea de tiempo") {
          const detail =
            "arakne no construye el sprite del símbolo; frames vacíos";
          if (
            !renderWarnings.some(
              (w) => w.symbol === name && w.detail === detail,
            )
          ) {
            renderWarnings.push({
              code: "arakneEmpty",
              file: rel,
              symbol: name,
              detail,
            });
          }
        } else if (r.error !== undefined || r.svg === undefined) {
          renderErrors.push(`${rel} ${name} tick ${r.tick}: ${r.error}`);
        }
        const svg = r.svg;
        const sh = svg === undefined ? "empty" : sha1(svg);
        let tname = svgToTex.get(sh);
        if (tname === undefined) {
          const t = await textureFromSvg(svg);
          const hash = sha1(t.png);
          const tkey = `${hash}|${t.origin[0]}|${t.origin[1]}`;
          tname = texByKey.get(tkey);
          if (tname === undefined) {
            tname = `f${textures.size}`;
            texByKey.set(tkey, tname);
            textures.set(tname, { name: tname, ...t, hash });
          }
          svgToTex.set(sh, tname);
        }
        (frameTex[r.job] as string[])[r.tick] = tname;
      }
    }
    warnings.push(...renderWarnings);
    errors.push(...renderErrors);
    ensureDir(texDir);
    const c: CachedBake = {
      frameTex,
      textures: {},
      warnings: renderWarnings,
      errors: renderErrors,
    };
    for (const [name, t] of textures) {
      const p = path.join(texDir, `${t.hash}.png`);
      if (!fs.existsSync(p)) fs.writeFileSync(p, t.png);
      c.textures[name] = {
        hash: t.hash,
        w: t.width,
        h: t.height,
        ox: t.origin[0],
        oy: t.origin[1],
        empty: t.empty === true,
      };
    }
    fs.writeFileSync(cacheFile, stableStringify(c));
  }

  // símbolos publicados
  const out = new Map<string, SpellSymbol | SpellAlias>();
  let ticks = 0;
  order.forEach((name, j) => {
    const sim = sims[j] as SimResult;
    const names = frameTex[j] as string[];
    ticks += names.length;
    const frames: BakedFrame[] = names.map((n) => {
      const t = textures.get(n);
      return { tex: n, origin: t ? t.origin : [0, 0] };
    });
    const events: SpellEvent[] = [];
    for (const t of sim.ticks) {
      for (const e of t.events) {
        const pe = publicEvent(e);
        if (pe) events.push(pe);
      }
    }
    // Los ticks iniciales en los que la línea de tiempo del símbolo aún no coloca nada y que no
    // avisan de nada (la raíz de un SWF suele empezar con un frame vacío antes de colocar el
    // efecto) se descartan: así los tiempos coinciden con los frames del clip que se coloca
    // (`1009.swf`: sonidos en 84 y 120, `end` en 207). Lo que dibuja vacío por dentro se conserva.
    const tl = (models.get(name) as { model: AnimModel }).model.flat.frames;
    let lead = 0;
    while (
      lead < frames.length - 1 &&
      (tl[(sim.ticks[lead] as { f: number }).f]?.length ?? 0) === 0 &&
      !events.some((e) => e.f === lead)
    ) {
      lead += 1;
    }
    if (sim.loopFrom !== null && sim.loopFrom < lead) lead = 0;
    const kept = frames.slice(lead);
    const shifted = events.map((e) => ({
      ...e,
      f: e.f - lead,
    })) as SpellEvent[];
    if (kept.every((f) => textures.get(f.tex)?.empty === true)) {
      warnings.push({
        code: "emptySymbol",
        file: rel,
        symbol: name,
        detail: "todos los ticks salen vacíos",
      });
    }
    const sym: SpellSymbol = {
      frames: kept.length,
      loopFrom: sim.loopFrom === null ? null : sim.loopFrom - lead,
      leadIn: lead,
      boundsPx: boundsOf(kept, textures),
      events: shifted,
      bakedFrames: kept,
      ...(offsets.has(name)
        ? { anchorOffset: offsets.get(name) as [number, number] }
        : {}),
    };
    out.set(name, sym);
  });
  // alias: export con la misma línea de tiempo que otro, o contenido idéntico (nunca encadenados)
  const finalOut = new Map<string, SpellSymbol | SpellAlias>();
  const canonical: [string, SpellSymbol][] = [];
  const target = (name: string): string => {
    const t = finalOut.get(name) as SpellSymbol | SpellAlias;
    return isAlias(t) ? t.alias : name;
  };
  for (const def of defs) {
    const direct = sameAs.get(def.name);
    if (direct !== undefined) {
      finalOut.set(def.name, { alias: target(direct) });
      continue;
    }
    const sym = out.get(def.name) as SpellSymbol;
    const twin = canonical.find(([, s]) => sameSymbol(s, sym));
    if (twin) finalOut.set(def.name, { alias: twin[0] });
    else {
      canonical.push([def.name, sym]);
      finalOut.set(def.name, sym);
    }
  }
  return {
    symbols: finalOut,
    textures,
    warnings,
    errors,
    reasons,
    randomized,
    ...(anchorBad !== undefined ? { anchorBad } : {}),
    ticks,
  };
}
