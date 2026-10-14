/**
 * Del modelo aplanado y anotado a las estructuras de `meta.json` en modo piezas: claves de
 * `parts`, pistas (`track`), eventos y límites (`boundsPx`) (README §4-7).
 */

import { instanceKey } from "./annotate";
import type { TimelineModel } from "./build";
import { composeMatrix, roundMatrix } from "./flatten";
import type { PieceRequest, PieceTexture } from "./pieces";
import type {
  Bounds,
  HolePart,
  Matrix6,
  PartDef,
  PartsTimeline,
  Placement,
  SpriteWarning,
  TimelineEvent,
  TrackPlacement,
} from "./types";

/** Estado acumulado al construir las pistas de un sprite. */
export interface PartsCtx {
  file: string;
  parts: Map<string, PartDef>;
  pieces: Map<string, PieceRequest>;
  warnings: SpriteWarning[];
  /** ids de carácter de las sublíneas de tiempo usadas (para publicarlas) */
  subs: Set<number>;
}

export function newPartsCtx(file: string): PartsCtx {
  return {
    file,
    parts: new Map(),
    pieces: new Map(),
    warnings: [],
    subs: new Set(),
  };
}

function warnOnce(ctx: PartsCtx, w: SpriteWarning): void {
  if (
    !ctx.warnings.some(
      (x) => x.code === w.code && x.detail === w.detail && x.anim === w.anim,
    )
  ) {
    ctx.warnings.push(w);
  }
}

/** `<id>[r<ratio>]` */
const pieceSuffix = (p: Placement): string =>
  `${p.charId}${p.ratio !== undefined ? `r${p.ratio}` : ""}`;

/** Registra (o fusiona) una definición de `parts`. */
function putPart(ctx: PartsCtx, key: string, def: PartDef): void {
  const prev = ctx.parts.get(key);
  if (!prev) {
    ctx.parts.set(key, def);
    return;
  }
  if ("accessorySlot" in prev && "accessorySlot" in def) {
    // el mismo hueco con y sin `hide` (la sub destino no está en todas las animaciones)
    const merged: HolePart = { ...prev };
    if (def.hide !== undefined && merged.hide === undefined)
      merged.hide = def.hide;
    if (def.fix === true) merged.fix = true;
    if (prev.accessorySlot !== def.accessorySlot || prev.side !== def.side) {
      warnOnce(ctx, {
        code: "missingTarget",
        file: ctx.file,
        detail: `hueco ${key} con ranura o lado distintos entre animaciones`,
      });
    }
    ctx.parts.set(key, merged);
  }
}

export interface BuiltTimeline {
  timeline: Omit<PartsTimeline, "boundsPx">;
}

/** `mf`: `m` con la `tx` local del hueco cambiada de signo (README §5). */
function holeMf(p: Placement): Matrix6 {
  const l = p.local;
  return roundMatrix(
    composeMatrix(p.pm, [l[0], l[1], l[2], l[3], -l[4], l[5]]),
  );
}

/** Pista de un modelo (animación o sub) en modo piezas. */
export function buildTrack(
  model: TimelineModel,
  ctx: PartsCtx,
  animName: string,
): TrackPlacement[][] {
  const track: TrackPlacement[][] = [];
  for (const frame of model.flat.frames) {
    const out: TrackPlacement[] = [];
    for (const p of frame) {
      const ann = model.annotations.byInstance.get(instanceKey(p));
      if (p.kind === "sub") {
        ctx.subs.add(p.charId);
        const sp: TrackPlacement = {
          d: p.d,
          sub: String(p.charId),
          i: p.inst,
          m: p.m,
          ...(p.cx ? { cx: p.cx } : {}),
          ...(p.clip !== undefined ? { clip: p.clip } : {}),
          ...(p.blend !== undefined ? { blend: p.blend } : {}),
          ...(ann?.hideTarget && p.name ? { name: p.name } : {}),
          ...(ann?.zone !== undefined
            ? { zone: ann.zone, zoneSource: ann.zoneSource ?? "self" }
            : {}),
        };
        if (p.filters)
          warnOnce(ctx, {
            code: "filterIgnored",
            file: ctx.file,
            anim: animName,
            detail: `sub ${p.charId} en ${p.d}`,
          });
        out.push(sp);
        continue;
      }
      if (p.kind === "node") {
        if (ann?.hole) {
          const key = `h${p.charId}`;
          putPart(ctx, key, { ...ann.hole });
          out.push({
            d: p.d,
            part: key,
            m: p.m,
            ...(p.cx ? { cx: p.cx } : {}),
            ...(p.clip !== undefined ? { clip: p.clip } : {}),
            ...(ann.hole.fix ? { mf: holeMf(p) } : {}),
          });
        } else if (ann?.anchor) {
          const key = `${ann.anchor === "chevauchor" ? "c" : "k"}${p.charId}`;
          putPart(
            ctx,
            key,
            ann.anchor === "chevauchor"
              ? { chevauchor: true }
              : { carried: true },
          );
          out.push({
            d: p.d,
            part: key,
            m: p.m,
            ...(p.cx ? { cx: p.cx } : {}),
            ml: roundMatrix(p.local),
          });
        }
        continue;
      }
      // hoja
      const zone = ann?.zone;
      const mount = ann?.zoneSource === "mount";
      const suffix = pieceSuffix(p);
      const tex = `p${suffix}`;
      const key =
        zone !== undefined ? `${suffix}z${zone}${mount ? "m" : ""}` : suffix;
      if (!ctx.parts.has(key)) {
        ctx.parts.set(
          key,
          zone !== undefined
            ? {
                tex,
                mask: `${tex}m`,
                zone,
                zoneSource: mount ? "mount" : "self",
              }
            : { tex },
        );
      }
      const req = ctx.pieces.get(tex);
      if (!req) {
        ctx.pieces.set(tex, {
          tex,
          charId: p.charId,
          ...(p.ratio !== undefined ? { ratio: p.ratio } : {}),
          mask: zone !== undefined,
        });
      } else if (zone !== undefined) req.mask = true;
      if (p.filters)
        warnOnce(ctx, {
          code: "filterIgnored",
          file: ctx.file,
          anim: animName,
          detail: `pieza ${p.charId} en ${p.d}`,
        });
      out.push({
        d: p.d,
        part: key,
        m: p.m,
        ...(p.cx ? { cx: p.cx } : {}),
        ...(p.clip !== undefined ? { clip: p.clip } : {}),
        ...(p.blend !== undefined ? { blend: p.blend } : {}),
      });
    }
    track.push(out);
  }
  return track;
}

/** Eventos de un análisis sin el campo interno `site`. */
export function publicEvents(
  events: readonly (TimelineEvent & { site?: string })[],
): TimelineEvent[] {
  return events.map((e) => {
    const { site: _site, ...rest } = e;
    return rest as TimelineEvent;
  });
}

// ---------------------------------------------------------------------------
// Límites
// ---------------------------------------------------------------------------

const EMPTY_BOUNDS: Bounds = [0, 0, 0, 0];

function transformBounds(
  m: Matrix6,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
): Bounds {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [x, y] of [
    [x0, y0],
    [x1, y0],
    [x0, y1],
    [x1, y1],
  ] as const) {
    xs.push(m[0] * x + m[2] * y + m[4]);
    ys.push(m[1] * x + m[3] * y + m[5]);
  }
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
}

/**
 * `boundsPx` de una pista: unión de las cajas de las texturas (y de las sublíneas) en el espacio
 * del export. `texOf(tex)` da la textura ya generada; `subBounds(id)` los límites de una sub.
 */
export function trackBounds(
  track: readonly (readonly TrackPlacement[])[],
  parts: ReadonlyMap<string, PartDef>,
  texOf: (tex: string) => PieceTexture | undefined,
  subBounds: (id: string) => Bounds,
): Bounds {
  let x0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  const add = (b: Bounds): void => {
    x0 = Math.min(x0, b[0]);
    x1 = Math.max(x1, b[1]);
    y0 = Math.min(y0, b[2]);
    y1 = Math.max(y1, b[3]);
  };
  for (const frame of track) {
    for (const pl of frame) {
      if (pl.clip !== undefined) continue; // las máscaras no pintan
      if ("sub" in pl) {
        const sb = subBounds(pl.sub);
        if (sb !== EMPTY_BOUNDS)
          add(transformBounds(pl.m, sb[0], sb[1], sb[2], sb[3]));
        continue;
      }
      const def = parts.get(pl.part);
      if (!def || !("tex" in def)) continue;
      const t = texOf(def.tex);
      if (!t || t.empty) continue;
      const w = t.width / 2;
      const h = t.height / 2;
      add(
        transformBounds(
          pl.m,
          -t.origin[0],
          -t.origin[0] + w,
          -t.origin[1],
          -t.origin[1] + h,
        ),
      );
    }
  }
  if (!Number.isFinite(x0)) return EMPTY_BOUNDS;
  const r = (v: number): number => Math.round(v * 100) / 100;
  return [r(x0), r(x1), r(y0), r(y1)];
}
