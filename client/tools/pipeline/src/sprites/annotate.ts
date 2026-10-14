/** T3: anotaciones de pieza a partir de las acciones AS (README §5). */
import type { SpriteDef, SwfFile } from "../swf/types";
import { runScriptCached } from "./reach";
import type { Effect, V } from "./script";
import type {
  AccessorySlot,
  Annotations,
  FlatTimeline,
  PartAnnotation,
  Placement,
  SpecialReason,
  SpriteWarning,
  Zone,
} from "./types";

/** Clave de instancia de una colocación: `${d}#${inst}`. */
export function instanceKey(p: { d: string; inst: number }): string {
  return `${p.d}#${p.inst}`;
}

function spriteOf(swf: SwfFile, id: number): SpriteDef | undefined {
  if (id === 0) return swf.root;
  const ch = swf.characters.get(id);
  return ch?.kind === "sprite" ? ch.sprite : undefined;
}

interface NodeScript {
  effects: Effect[];
  reasons: Set<SpecialReason>;
}

/** Efectos (unión de todos los caminos) de los scripts del frame `f` de un sprite. */
function scriptEffects(
  swf: SwfFile,
  id: number,
  f: number,
  labels: ReadonlyMap<string, number>,
): NodeScript {
  const sprite = spriteOf(swf, id);
  const effects: Effect[] = [];
  const reasons = new Set<SpecialReason>();
  const seen = new Set<string>();
  for (const body of sprite?.frameActions.get(f) ?? []) {
    const r = runScriptCached(body, false, labels);
    for (const x of r.reasons) reasons.add(x);
    for (const p of r.paths) {
      for (const e of p.effects) {
        const k = `${e.k}:${e.off}`;
        if (seen.has(k)) continue;
        seen.add(k);
        effects.push(e);
      }
    }
  }
  return { effects, reasons };
}

const parentOf = (d: string): string => {
  const i = d.lastIndexOf(".");
  return i < 0 ? "" : d.slice(0, i);
};
const depthCount = (d: string): number => d.split(".").length;

const noLabels: ReadonlyMap<string, number> = new Map();

function literalZone(v: V): Zone | undefined {
  return v.t === "num" && (v.v === 1 || v.v === 2 || v.v === 3)
    ? (v.v as Zone)
    : undefined;
}

function truthy(v: V): boolean {
  if (v.t === "bool") return v.v;
  if (v.t === "num") return v.v !== 0;
  return false;
}

/** `file` = ruta relativa a RC, para los avisos. */
export function annotateTimeline(
  swf: SwfFile,
  flat: FlatTimeline,
  file: string,
): Annotations {
  const byInstance = new Map<string, PartAnnotation>();
  const specialReasons = new Set<SpecialReason>();
  const warnings: SpriteWarning[] = [];
  const warned = new Set<string>();
  const warn = (code: SpriteWarning["code"], detail: string): void => {
    const k = `${code}|${detail}`;
    if (warned.has(k)) return;
    warned.add(k);
    warnings.push({ code, file, detail });
  };
  const ann = (p: Placement): PartAnnotation => {
    const k = instanceKey(p);
    let a = byInstance.get(k);
    if (!a) {
      a = {};
      byInstance.set(k, a);
    }
    return a;
  };

  const nodeScripts = new Map<number, NodeScript>();
  const labelsOfTimeline = new Map<string, number>();
  for (const [f, l] of flat.labels)
    if (!labelsOfTimeline.has(l)) labelsOfTimeline.set(l, f);

  for (let f = 0; f < flat.frames.length; f++) {
    const frame = flat.frames[f] as Placement[];
    // (placement, efectos, ámbito) de este frame
    const scopes: { owner: Placement | null; effects: Effect[] }[] = [];
    const tl = scriptEffects(swf, flat.timelineId, f, labelsOfTimeline);
    for (const r of tl.reasons) specialReasons.add(r);
    if (tl.effects.length > 0)
      scopes.push({ owner: null, effects: tl.effects });
    for (const p of frame) {
      if (p.kind !== "node" || p.button) continue;
      let ns = nodeScripts.get(p.charId);
      if (!ns) {
        ns = scriptEffects(swf, p.charId, 0, noLabels);
        nodeScripts.set(p.charId, ns);
      }
      for (const r of ns.reasons) specialReasons.add(r);
      if (ns.effects.length > 0) scopes.push({ owner: p, effects: ns.effects });
    }

    /** Colocaciones a las que apunta `t` (relativo al propietario del script). */
    const resolve = (owner: Placement | null, t: V): Placement[] => {
      if (t.t === "this") return owner ? [owner] : [];
      const prefix = owner ? `${owner.d}.` : "";
      const named = (
        pool: Placement[],
        parent: string,
        name: string,
      ): Placement[] =>
        pool.filter((q) => parentOf(q.d) === parent && q.name === name);
      if (t.t === "var") {
        return named(frame, owner ? owner.d : "", t.name);
      }
      if (t.t === "mem" && t.o.t === "this") {
        return named(frame, owner ? owner.d : "", t.m);
      }
      if (t.t === "mem" && t.o.t === "parent") {
        return named(frame, owner ? parentOf(owner.d) : "", t.m);
      }
      void prefix;
      return [];
    };

    const zoneAssign: { target: Placement; zone: Zone; mount: boolean }[] = [];
    for (const { owner, effects } of scopes) {
      for (const e of effects) {
        switch (e.k) {
          case "applyColor": {
            const zone = literalZone(e.zone);
            if (zone === undefined) {
              specialReasons.add("zoneVariable");
              break;
            }
            const targets = resolve(owner, e.target);
            if (targets.length === 0) {
              warn(
                "missingTarget",
                `applyColor(${describe(e.target)}): instancia inexistente`,
              );
              break;
            }
            for (const t of targets)
              zoneAssign.push({ target: t, zone, mount: truthy(e.isMount) });
            break;
          }
          case "applyAccessory": {
            const targets = resolve(owner, e.target);
            const t = targets[0];
            if (!t) {
              warn("missingTarget", `applyAccessory(${describe(e.target)})`);
              break;
            }
            if (
              e.slot.t !== "num" ||
              e.slot.v < 0 ||
              e.slot.v > 4 ||
              e.side.t !== "str"
            ) {
              warn(
                "missingTarget",
                "applyAccessory con ranura o lado no literal",
              );
              break;
            }
            const hole: NonNullable<PartAnnotation["hole"]> = {
              accessorySlot: e.slot.v as AccessorySlot,
              side: e.side.v,
            };
            if (e.hide.t !== "undef" && e.hide.t !== "null") {
              const hits =
                e.hide.t === "mem" && e.hide.o.t === "parent"
                  ? frame.filter(
                      (q) =>
                        parentOf(q.d) === parentOf(t.d) &&
                        q.name === (e.hide as { m: string }).m,
                    )
                  : [];
              const target = hits.find(
                (q) =>
                  q.kind === "sub" &&
                  (spriteOf(swf, q.charId)?.frames.length ?? 0) >= 2,
              );
              if (target) {
                hole.hide = target.name as string;
                ann(target).hideTarget = true;
              } else {
                warn(
                  "hideTargetMissing",
                  `applyAccessory(${describe(e.hide)}) en ${t.d}`,
                );
              }
            }
            if (truthy(e.fix)) hole.fix = true;
            const a = ann(t);
            if (!a.hole) a.hole = hole;
            // contenido propio del hueco (el accesorio va en la profundidad 10)
            const kids = frame.filter((q) => q.d.startsWith(`${t.d}.`));
            if (
              kids.some(
                (q) => Number(q.d.slice(t.d.length + 1).split(".")[0]) < 10,
              )
            ) {
              warn(
                "holeContent",
                `hueco ${t.d} (sprite ${t.charId}) con contenido propio`,
              );
            }
            break;
          }
          case "register": {
            const targets = resolve(owner, e.target);
            if (targets.length === 0) {
              warn("missingTarget", `${e.what}(${describe(e.target)})`);
              break;
            }
            for (const t of targets) ann(t).anchor = e.what;
            break;
          }
          case "ignored": {
            if (e.name.startsWith("cColors."))
              warn("ignoredCall", `${e.name}: cColors no existe en el cliente`);
            else warn("headBodyColorIgnored", e.name);
            break;
          }
          default:
            break;
        }
      }
    }

    // la zona del antepasado gana: se procesa de menor a mayor profundidad de ruta
    zoneAssign.sort((a, b) => depthCount(a.target.d) - depthCount(b.target.d));
    for (const z of zoneAssign) {
      for (const q of frame) {
        if (q !== z.target && !q.d.startsWith(`${z.target.d}.`)) continue;
        const a = ann(q);
        if (a.zone === undefined) {
          a.zone = z.zone;
          a.zoneSource = z.mount ? "mount" : "self";
        }
      }
    }
  }
  return { byInstance, specialReasons, warnings };
}

function describe(v: V): string {
  switch (v.t) {
    case "var":
      return v.name;
    case "str":
      return JSON.stringify(v.v);
    case "num":
      return String(v.v);
    case "mem":
      return `${describe(v.o)}.${v.m}`;
    case "this":
      return "this";
    case "parent":
      return "_parent";
    default:
      return v.t;
  }
}
