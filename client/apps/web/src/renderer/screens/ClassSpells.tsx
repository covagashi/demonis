/**
 * Hechizos de la clase en la creación (sprint 53, H77; `SpellViewerOnCreate.as:295-315`, abierto
 * desde `CreateCharacter.as:596`): una rejilla de iconos (`ClassSpellsGrid`, en la columna de las
 * clases) y, al pasar el ratón, enfocar o pulsar un icono, la ficha compacta del nivel 1 con nombre,
 * coste, alcance y efectos como aviso flotante (sprint 63, T2: ya no va dentro de la tarjeta de la
 * clase, donde empujaba el resto). Los hechizos de las clases 1 a 12 salen del lang
 * (`classes.G[id].s`); los de las clases modernas, del catálogo de Demonis colgado del lang
 * (`demonis/modern/spells.json`, `modernClassSpells`), sin paquete. `useClassSpells` guarda la elección.
 */

import {
  type LangData,
  modernCatalogOf,
  modernClassSpells,
  type SpellDetail,
  selectSpellDetail,
} from "@dc/game-core";
import { SpellSheetBody, Tooltip, t } from "@dc/ui";
import { type ReactElement, useCallback, useMemo, useState } from "react";

import { spellBarInfo } from "../hud/langLookup";
import {
  SpellFileIcon,
  SpellIcon,
  useSpellIconAtlas,
} from "../panels/spellIcons";
import styles from "./ClassSpells.module.css";

interface ClassSpell {
  id: number;
  name: string;
  /** Icono suelto (hechizos modernos). */
  file: string | null;
  /** Cuadro del atlas `spellicons/up-64` (hechizos clásicos). */
  atlasIconId: number | null;
}

/** Ids de los hechizos de la clase: `lang.classes.G[id].s` o, si es moderna, el catálogo de Demonis. */
function classSpellIds(lang: LangData, classId: number): number[] {
  const modern = modernClassSpells(classId, modernCatalogOf(lang));
  if (modern.length > 0) return [...modern];
  const g = (lang as { classes?: { G?: Record<string, { s?: unknown }> } })
    .classes?.G?.[String(classId)];
  return Array.isArray(g?.s)
    ? g.s.filter((n): n is number => typeof n === "number")
    : [];
}

/** Hechizos de la clase con su nombre e icono; los que el lang no conoce se omiten. */
export function classSpellsOf(
  lang: LangData,
  classId: number,
  assetsBaseUrl: string,
): ClassSpell[] {
  const spells: ClassSpell[] = [];
  for (const id of classSpellIds(lang, classId)) {
    const info = spellBarInfo(lang, id, assetsBaseUrl);
    if (info === undefined || info.name === "") continue;
    spells.push({
      id,
      name: info.name,
      file: info.icon,
      atlasIconId: info.atlasIconId,
    });
  }
  return spells;
}

export interface ClassSpellsState {
  spells: readonly ClassSpell[];
  chosen: ClassSpell | null;
  pick(spellId: number): void;
  lang: LangData;
  atlas: ReturnType<typeof useSpellIconAtlas>;
}

/** Hechizos de la clase y el elegido; la elección se olvida al cambiar de clase. */
export function useClassSpells(
  lang: LangData,
  classId: number,
  assetsBaseUrl: string,
): ClassSpellsState {
  const atlas = useSpellIconAtlas(assetsBaseUrl);
  const spells = useMemo(
    () => classSpellsOf(lang, classId, assetsBaseUrl),
    [lang, classId, assetsBaseUrl],
  );
  const [picked, setPicked] = useState<{ classId: number; id: number } | null>(
    null,
  );
  const chosen =
    (picked?.classId === classId
      ? spells.find((s) => s.id === picked.id)
      : undefined) ??
    spells[0] ??
    null;
  const pick = useCallback(
    (id: number) => setPicked({ classId, id }),
    [classId],
  );
  return { spells, chosen, pick, lang, atlas };
}

function iconOf(
  spell: ClassSpell,
  atlas: ClassSpellsState["atlas"],
  size: number,
): ReactElement | null {
  if (spell.file !== null)
    return <SpellFileIcon src={spell.file} size={size} />;
  if (spell.atlasIconId !== null) {
    return <SpellIcon atlas={atlas} iconId={spell.atlasIconId} size={size} />;
  }
  return null;
}

/** Rejilla de iconos de los hechizos de la clase. */
export function ClassSpellsGrid({
  state,
}: {
  state: ClassSpellsState;
}): ReactElement | null {
  const { spells, chosen, pick, atlas } = state;
  if (spells.length === 0) return null;
  return (
    <section className={styles.root} data-testid="create-spells">
      <h3 className={styles.title}>
        {t("create.spells", { n: spells.length })}
      </h3>
      <div className={styles.grid}>
        {spells.map((spell) => (
          <Tooltip
            key={spell.id}
            side="bottom"
            content={<ClassSpellSheet state={state} spell={spell} />}
          >
            <button
              type="button"
              className={styles.spell}
              data-spell={spell.id}
              aria-label={spell.name}
              aria-pressed={spell.id === chosen?.id}
              onClick={() => pick(spell.id)}
            >
              {iconOf(spell, atlas, 26) ?? (
                <span aria-hidden="true">{spell.name.slice(0, 1)}</span>
              )}
            </button>
          </Tooltip>
        ))}
      </div>
    </section>
  );
}

/** Ficha compacta (nivel 1) de un hechizo, para el aviso flotante de la rejilla. */
function ClassSpellSheet({
  state,
  spell,
}: {
  state: ClassSpellsState;
  spell: ClassSpell;
}): ReactElement {
  const { lang, atlas } = state;
  const detailOf = useCallback(
    (spellId: number, level: number): SpellDetail | null =>
      selectSpellDetail(lang, spellId, level),
    [lang],
  );
  return (
    <SpellSheetBody
      key={spell.id}
      spellId={spell.id}
      name={spell.name}
      level={1}
      maxLevel={1}
      detailOf={detailOf}
      icon={iconOf(spell, atlas, 48)}
      compact
    />
  );
}
