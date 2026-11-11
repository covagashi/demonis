import { fail, hex, int } from "../fields";

/**
 * Objeto de inventario con la firma exacta del sprint 21 (T2), fijada por el sprint 20 (T1) para
 * que `InventoryState.items` y el intercambio entre héroes la usen ya. `parseItemString` y
 * `parseItemList` (guid, plantilla, cantidad y posición en hex; rareza en decimal; sin el
 * pseudoefecto `f186`) los escribe el sprint 20, T4 (`object/GameObject.java:867-874`).
 */

/** Efecto de un objeto: `<id hex>#<p1>#<p2>#<p3>#<dados>`; lo que falta queda ausente. */
export interface ItemEffect {
  id: number;
  p1?: number;
  p2?: number;
  p3?: number | string;
  dice?: string;
}

/** Rareza: el sexto campo manda; si falta, el efecto `f186`. `tier` 0 a 3. */
export interface ItemRarity {
  raw: number;
  tier: 0 | 1 | 2 | 3;
}

/** Objeto ya interpretado. `position` es `-1` si no está equipado. */
export interface ItemInstance {
  guid: number;
  templateId: number;
  quantity: number;
  position: number;
  effects: ItemEffect[];
  rarity: ItemRarity;
  /** Bloque original, sin el `;` final. */
  raw: string;
}

/** Id del pseudoefecto de rareza `f186` (0xF186 = 61830; no es el efecto 186). */
const RARITY_EFFECT_ID = 0xf186;

function tierOf(raw: number): 0 | 1 | 2 | 3 {
  return raw >= 100 && raw <= 103 ? ((raw - 100) as 0 | 1 | 2 | 3) : 0;
}

function optionalHex(
  text: string | undefined,
  what: string,
): number | undefined {
  return text === undefined || text === "" ? undefined : hex(text, what);
}

/**
 * El Java escribe los textos 970 a 975 de un objeto vivo sin efectos pegados, sin coma entre uno
 * y el siguiente (`object/GameObject.java:1152-1166`, bucle de `Stats.getMap()`: la rama de 970 a 975,
 * como las de 615 y `STATS_TURN`, no pone `isFirst` a falso): `3cb#0#0#13cc#0#0#1`. El Flash lo lee con un `split` y se queda con lo que puede;
 * aquí se separan en sus efectos. Un valor `v` seguido del siguiente `3c[a-f]#0#0#` se reparte con
 * el valor más corto posible. Todo lo que no encaje por completo se deja intacto (y falla después).
 */
const GLUED_LIVING = /(3c[a-f])#0#0#([0-9a-f]+?)(?=3c[a-f]#0#0#|$)/g;

function unglueLivingStats(chunk: string): string[] {
  if (chunk.split("#").length <= 5) return chunk === "" ? [] : [chunk];
  const parts = [...chunk.matchAll(GLUED_LIVING)];
  if (parts.length < 2 || parts.map((m) => m[0]).join("") !== chunk) {
    return [chunk];
  }
  return parts.map((m) => m[0]);
}

/**
 * Lista de efectos `<idHex>#<p1Hex>#<p2Hex>#<p3Hex o texto>[#<dados>]` separados por `,`
 * (`object/GameObject.java:867-874`, `parseStatsString`). Un parámetro vacío queda ausente; un segmento vacío entre comas se ignora. El
 * pseudoefecto `f186` se conserva aquí; `parseItemString` lo quita de `effects` y lo usa como
 * rareza de reserva.
 */
export function parseItemEffects(text: string, what = "effects"): ItemEffect[] {
  if (text === "") return [];
  // Un segmento vacío (`,,`) lo escribe el Java cuando un texto de stat no tiene clave conocida
  // (`GameObject.java:975-1010`, `parseNativeStatsString`): no es un efecto y se ignora.
  const chunks = text
    .split(",")
    .filter((chunk) => chunk !== "")
    .flatMap(unglueLivingStats);
  return chunks.map((chunk, index): ItemEffect => {
    const w = `${what}[${index}]`;
    const parts = chunk.split("#");
    const effect: ItemEffect = { id: hex(parts[0], `${w}.id`) };
    const p1 = optionalHex(parts[1], `${w}.p1`);
    if (p1 !== undefined) effect.p1 = p1;
    const p2 = optionalHex(parts[2], `${w}.p2`);
    if (p2 !== undefined) effect.p2 = p2;
    const p3 = parts[3];
    if (p3 !== undefined && p3 !== "") {
      effect.p3 = /^[0-9a-fA-F]+$/.test(p3) ? hex(p3, `${w}.p3`) : p3;
    }
    if (parts.length > 5) fail(`${w}: demasiados parametros`);
    const dice = parts[4];
    if (dice !== undefined && dice !== "") effect.dice = dice;
    return effect;
  });
}

/**
 * Un objeto `<guidHex>~<plantillaHex>~<cantidadHex>~<posicionHex o vacio>~<efectos>[~<rareza
 * decimal>]`, con o sin el `;` final (`object/GameObject.java:902-909`). Los campos tras la
 * rareza (metadatos `RUI1:` de los escudos de runas) se ignoran. Sin sexto campo, la rareza sale
 * del pseudoefecto `f186`.
 */
export function parseItemString(text: string): ItemInstance {
  const raw = text.endsWith(";") ? text.slice(0, -1) : text;
  const parts = raw.split("~");
  if (parts.length < 5) {
    fail(`item: se esperaban 5 campos como minimo, llegaron ${parts.length}`);
  }
  return buildItem(
    {
      guid: hex(parts[0], "item.guid"),
      templateId: hex(parts[1], "item.templateId"),
      quantity: hex(parts[2], "item.quantity"),
      position: (parts[3] ?? "") === "" ? -1 : hex(parts[3], "item.position"),
      effects: parts[4] ?? "",
      rarity: (parts[5] ?? "") === "" ? null : int(parts[5], "item.rarity"),
    },
    raw,
  );
}

/** Objeto ya partido en campos numericos (el `ItemWire` de `ASK`). */
export interface ItemFields {
  guid: number;
  templateId: number;
  quantity: number;
  position: number;
  /** Efectos sin interpretar. */
  effects: string;
  rarity: number | null;
}

function buildItem(f: ItemFields, raw: string): ItemInstance {
  const all = parseItemEffects(f.effects, "item.effects");
  const effects = all.filter((e) => e.id !== RARITY_EFFECT_ID);
  const rarityRaw =
    f.rarity ?? all.find((e) => e.id === RARITY_EFFECT_ID)?.p1 ?? 0;
  return {
    guid: f.guid,
    templateId: f.templateId,
    quantity: f.quantity,
    position: f.position,
    effects,
    rarity: { raw: rarityRaw, tier: tierOf(rarityRaw) },
    raw,
  };
}

/** `ItemInstance` a partir del `ItemWire` que ya parsea `ASK` (reconstruye `raw`). */
export function itemFromFields(f: ItemFields): ItemInstance {
  const pos = f.position === -1 ? "" : f.position.toString(16);
  const raw = `${f.guid.toString(16)}~${f.templateId.toString(16)}~${f.quantity.toString(16)}~${pos}~${f.effects}${f.rarity === null ? "" : `~${f.rarity}`}`;
  return buildItem(f, raw);
}

/**
 * Efectos de una línea u oferta del HDV (`EHl`, `EHm`, `EL`, `EmK+`): lista de efectos sin el
 * pseudoefecto `f186`, que se separa y se devuelve como rareza (`HdvLine.java:146-150`,
 * `f186#<100 + tier hex>#0#0#0d0+0`). Sin `f186` la rareza es 0 (tier 0).
 */
export function parseEffectsWithRarity(
  text: string,
  what = "effects",
): { effects: ItemEffect[]; rarity: ItemRarity } {
  const all = parseItemEffects(text, what);
  const rarityRaw = all.find((e) => e.id === RARITY_EFFECT_ID)?.p1 ?? 0;
  return {
    effects: all.filter((e) => e.id !== RARITY_EFFECT_ID),
    rarity: { raw: rarityRaw, tier: tierOf(rarityRaw) },
  };
}

/** Lista de objetos concatenados, cada uno terminado en `;` (campo 10 de `ASK`). */
export function parseItemList(text: string): ItemInstance[] {
  if (text === "") return [];
  if (!text.endsWith(";")) fail("items: la lista no acaba en ;");
  return text
    .slice(0, -1)
    .split(";")
    .map((item) => parseItemString(item));
}
