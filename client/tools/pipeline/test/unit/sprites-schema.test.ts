import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  ACCESSORY_EXAMPLE,
  BAKED_EXAMPLE,
  PARTS_EXAMPLE,
} from "../../src/sprites/examples";
import {
  ACCESSORY_META_SCHEMA_PATH,
  SPRITE_META_SCHEMA_PATH,
  validateAccessoryMeta,
  validateSpriteMeta,
} from "../../src/sprites/schema";
import {
  ACCESSORY_TYPE_KEYS,
  type KeySpec,
  SPECIAL_REASONS,
  TYPE_KEYS,
} from "../../src/sprites/types";

interface JsonSchema {
  required?: string[];
  properties?: Record<string, unknown>;
  $ref?: string;
  oneOf?: JsonSchema[];
  enum?: unknown[];
  $defs?: Record<string, JsonSchema>;
}

const spriteSchema = JSON.parse(
  readFileSync(SPRITE_META_SCHEMA_PATH, "utf8"),
) as JsonSchema;
const accessorySchema = JSON.parse(
  readFileSync(ACCESSORY_META_SCHEMA_PATH, "utf8"),
) as JsonSchema;

/** Claves de una definición, siguiendo un `$ref` local hacia `$defs`. */
function keysOfDef(root: JsonSchema, def: JsonSchema): KeySpec {
  let required = def.required ?? [];
  let props = Object.keys(def.properties ?? {});
  if (def.$ref) {
    const name = def.$ref.replace("#/$defs/", "");
    const base = root.$defs?.[name];
    if (!base) throw new Error(`$ref sin destino: ${def.$ref}`);
    const b = keysOfDef(root, base);
    required = [...b.required, ...required];
    props = [...b.required, ...b.optional, ...props];
  }
  const req = new Set(required);
  return {
    required: [...req].sort(),
    optional: [...new Set(props)].filter((k) => !req.has(k)).sort(),
  };
}

function defByName(root: JsonSchema, name: string): JsonSchema {
  if (name === "root") return root;
  const atoms = ["lastAnimAtom", "randomAtom", "opaqueAtom"];
  if (atoms.includes(name)) {
    const def = root.$defs?.condAtom?.oneOf?.[atoms.indexOf(name)];
    if (!def) throw new Error(`falta condAtom.oneOf[${atoms.indexOf(name)}]`);
    return def;
  }
  const def = root.$defs?.[name];
  if (!def) throw new Error(`falta $defs/${name}`);
  return def;
}

const sorted = (s: KeySpec): KeySpec => ({
  required: [...s.required].sort(),
  optional: [...s.optional].sort(),
});

/** Copia JSON (lo que se escribe y se lee de disco). */
const roundTrip = <T>(x: T): unknown => JSON.parse(JSON.stringify(x));

describe("sprites schema", () => {
  it("schema accepts the documented example", () => {
    for (const ex of [PARTS_EXAMPLE, BAKED_EXAMPLE]) {
      const r = validateSpriteMeta(roundTrip(ex));
      expect(r.ok ? [] : r.errors).toEqual([]);
    }
    const a = validateAccessoryMeta(roundTrip(ACCESSORY_EXAMPLE));
    expect(a.ok ? [] : a.errors).toEqual([]);
  });

  it("types match schema", () => {
    for (const [name, spec] of Object.entries(TYPE_KEYS)) {
      const got = keysOfDef(spriteSchema, defByName(spriteSchema, name));
      expect({ name, ...got }).toEqual({ name, ...sorted(spec) });
    }
    for (const [name, spec] of Object.entries(ACCESSORY_TYPE_KEYS)) {
      const got = keysOfDef(accessorySchema, defByName(accessorySchema, name));
      expect({ name, ...got }).toEqual({ name, ...sorted(spec) });
    }
    expect(spriteSchema.$defs?.specialReason?.enum).toEqual([
      ...SPECIAL_REASONS,
    ]);
  });

  it("schema rejects metas that break the contract", () => {
    const bad = (mutate: (m: Record<string, unknown>) => void): boolean => {
      const m = roundTrip(PARTS_EXAMPLE) as Record<string, unknown>;
      mutate(m);
      return validateSpriteMeta(m).ok;
    };
    const anim = (m: Record<string, unknown>, name: string) => {
      const a = (m.anims as Record<string, Record<string, unknown[]>>)[name];
      if (!a) throw new Error(`falta anims.${name}`);
      return a;
    };
    const event = (m: Record<string, unknown>, name: string, i: number) => {
      const ev = anim(m, name).events?.[i] as Record<string, unknown>;
      if (!ev) throw new Error(`falta anims.${name}.events[${i}]`);
      return ev;
    };
    const parts = (m: Record<string, unknown>) =>
      m.parts as Record<string, Record<string, unknown>>;

    expect(bad(() => {})).toBe(true);
    expect(
      bad((m) => {
        m.extra = 1;
      }),
    ).toBe(false);
    expect(
      bad((m) => {
        m.playFps = 40;
      }),
    ).toBe(false);
    expect(
      bad((m) => {
        m.special = true;
      }),
    ).toBe(false);
    // zona de la clave distinta de la del campo
    expect(
      bad((m) => {
        const p = parts(m)["79z2"];
        if (p) p.zone = 3;
      }),
    ).toBe(false);
    // pista más corta que frames
    expect(
      bad((m) => {
        anim(m, "staticR").track?.pop();
      }),
    ).toBe(false);
    // goto fuera de los frames publicados
    expect(
      bad((m) => {
        event(m, "staticR", 1).frame = 7;
      }),
    ).toBe(false);
    // nombre de animación con mayúsculas en un evento anim
    expect(
      bad((m) => {
        event(m, "anim0R", 3).name = "Static";
      }),
    ).toBe(false);
    // modo horneado con piezas
    const baked = roundTrip(BAKED_EXAMPLE) as Record<string, unknown>;
    baked.parts = { "3": { tex: "p3" } };
    expect(validateSpriteMeta(baked).ok).toBe(false);
    // dirs que anuncia una animación inexistente
    expect(
      bad((m) => {
        m.dirs = { static: "SR" };
      }),
    ).toBe(false);
  });
});
