/**
 * Apariencia de un actor (sprint 13, T3): `sprints/sprint-13-actores.md`, T3 paso 3, y
 * `ActorLook`/`FollowerLook` en `types.ts`.
 */

import type {
  AccessoriesWire,
  ActorWire,
  ColorsWire,
  GfxEntry,
  MountWire,
} from "@dc/protocol";

import type {
  Actor,
  ActorLang,
  ActorLook,
  FollowerLook,
  LookColors,
  MountLook,
  ResolvedAccessory,
} from "./types";

const NO_COLORS: LookColors = [null, null, null];
const NO_ACCESSORIES: readonly (ResolvedAccessory | null)[] = [
  null,
  null,
  null,
  null,
  null,
];
const NO_FOLLOWERS: readonly FollowerLook[] = [];

type Warn = ((message: string) => void) | undefined;

/** Cache por identidad de `Actor` y después de `ActorLang`. */
function memo<T>(): {
  get(actor: Actor, lang: ActorLang): T | undefined;
  set(actor: Actor, lang: ActorLang, value: T): T;
} {
  const cache = new WeakMap<Actor, WeakMap<ActorLang, T>>();
  return {
    get: (actor, lang) => cache.get(actor)?.get(lang),
    set: (actor, lang, value) => {
      let inner = cache.get(actor);
      if (inner === undefined) {
        inner = new WeakMap();
        cache.set(actor, inner);
      }
      inner.set(lang, value);
      return value;
    },
  };
}

const looks = memo<ActorLook>();
const followers = memo<readonly FollowerLook[]>();

function accessoriesOf(
  wire: AccessoriesWire | undefined,
  lang: ActorLang,
  actorId: number,
  warn: Warn,
): readonly (ResolvedAccessory | null)[] {
  if (wire === undefined || wire.every((a) => a === null)) {
    return NO_ACCESSORIES;
  }
  return wire.map((a) => {
    if (a === null) return null;
    const item = lang.itemLook(a.templateId);
    if (item === null) {
      warn?.(
        `actor ${actorId}: accesorio ${a.templateId} no está en el lang de objetos`,
      );
      return null;
    }
    const type = a.type ?? item.type;
    return {
      templateId: a.templateId,
      symbol: `${type}_${item.gfx}`,
      frame: a.frame,
    };
  });
}

function mountOf(
  wire: MountWire | null,
  owner: { colors: ColorsWire; gfxId: number },
  lang: ActorLang,
  actorId: number,
  warn: Warn,
): MountLook | null {
  if (wire === null) return null;
  const model = lang.mountModel(wire.modelId);
  if (model === null) {
    warn?.(
      `actor ${actorId}: modelo de montura ${wire.modelId} no está en el lang de monturas`,
    );
    return null;
  }
  const custom = wire.customColors;
  const colors: LookColors =
    custom === null
      ? model.colors
      : [
          custom[0] ?? owner.colors[0],
          custom[1] ?? owner.colors[1],
          custom[2] ?? owner.colors[2],
        ];
  return {
    modelId: wire.modelId,
    gfxId: model.gfxId,
    colors,
    riderGfxId: owner.gfxId,
  };
}

function build(wire: ActorWire, lang: ActorLang, warn: Warn): ActorLook {
  const id = wire.id;
  const base = (
    main: GfxEntry,
    noFlip: boolean,
    colors: LookColors,
    accessories: readonly (ResolvedAccessory | null)[],
    mount: MountLook | null,
  ): ActorLook => ({
    gfxId: main.gfxId,
    scaleX: main.scaleX,
    scaleY: main.scaleY,
    colors,
    accessories,
    mount,
    noFlip,
  });

  switch (wire.type) {
    case "player":
    case "fighterPlayer": {
      const main = wire.gfx.main;
      return base(
        main,
        wire.gfx.noFlip,
        wire.colors,
        accessoriesOf(wire.accessories, lang, id, warn),
        mountOf(
          wire.mount,
          { colors: wire.colors, gfxId: main.gfxId },
          lang,
          id,
          warn,
        ),
      );
    }
    case "npc":
    case "merchant":
    case "monster":
    case "creature":
    case "fighterMonster":
      return base(
        wire.gfx.main,
        wire.gfx.noFlip,
        wire.colors,
        accessoriesOf(wire.accessories, lang, id, warn),
        null,
      );
    case "monsterGroup": {
      const leader = wire.members[0];
      if (leader === undefined) {
        return base(
          { gfxId: 0, scaleX: 100, scaleY: 100 },
          wire.noFlip,
          NO_COLORS,
          NO_ACCESSORIES,
          null,
        );
      }
      return base(
        leader.gfx,
        wire.noFlip,
        leader.colors,
        accessoriesOf(leader.accessories, lang, id, warn),
        null,
      );
    }
    case "parkMount":
      return base(
        wire.gfx.main,
        wire.gfx.noFlip,
        lang.mountModel(wire.modelId)?.colors ?? NO_COLORS,
        NO_ACCESSORIES,
        null,
      );
    case "collector":
    case "fighterCollector":
    case "prism":
    case "mutant":
      return base(
        wire.gfx.main,
        wire.gfx.noFlip,
        NO_COLORS,
        NO_ACCESSORIES,
        null,
      );
  }
}

/**
 * `ActorLook` del actor. Memoizado por identidad del `Actor` y del `ActorLang` (mismas entradas,
 * mismo objeto), para que `diffWorld` no emita cambios falsos. Nunca lanza: un accesorio que el
 * lang no conoce deja el hueco en `null` (aviso una vez por id con `warn`).
 */
export function selectActorLook(
  actor: Actor,
  lang: ActorLang,
  warn?: (message: string) => void,
): ActorLook {
  return (
    looks.get(actor, lang) ??
    looks.set(actor, lang, build(actor.wire, lang, warn))
  );
}

function plainLook(entry: GfxEntry, noFlip: boolean): ActorLook {
  return {
    gfxId: entry.gfxId,
    scaleX: entry.scaleX,
    scaleY: entry.scaleY,
    colors: NO_COLORS,
    accessories: NO_ACCESSORIES,
    mount: null,
    noFlip,
  };
}

function buildFollowers(
  actor: Actor,
  lang: ActorLang,
): readonly FollowerLook[] {
  const wire = actor.wire;
  if (wire.type === "monsterGroup") {
    return wire.members.slice(1).map((member, j) => ({
      look: groupMemberLook(actor, member, lang),
      childIndex: j % 8,
      linkedTo: "actor" as const,
      role: "groupMember" as const,
    }));
  }
  if (!("gfx" in wire) || wire.gfx.followers.length === 0) return NO_FOLLOWERS;
  const line = wire.gfx.shape === "line";
  return wire.gfx.followers.map((entry, j) => ({
    look: plainLook(entry, false),
    childIndex: line ? 2 : j,
    linkedTo: line ? ("previous" as const) : ("actor" as const),
    role: "follower" as const,
  }));
}

function groupMemberLook(
  actor: Actor,
  member: {
    gfx: GfxEntry;
    colors: ColorsWire;
    accessories: AccessoriesWire;
  },
  lang: ActorLang,
): ActorLook {
  return {
    gfxId: member.gfx.gfxId,
    scaleX: member.gfx.scaleX,
    scaleY: member.gfx.scaleY,
    colors: member.colors,
    accessories: accessoriesOf(member.accessories, lang, actor.id, undefined),
    mount: null,
    noFlip: actor.wire.type === "monsterGroup" ? actor.wire.noFlip : false,
  };
}

/**
 * Seguidores del campo gfx y miembros extra del grupo, en orden (memoizado igual).
 */
export function selectActorFollowers(
  actor: Actor,
  lang: ActorLang,
): readonly FollowerLook[] {
  return (
    followers.get(actor, lang) ??
    followers.set(actor, lang, buildFollowers(actor, lang))
  );
}
