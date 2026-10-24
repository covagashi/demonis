# Sprint 28, T4: catálogo de hechizos modernos desde `loader.swf`

Estado: HECHO (ejecutor OPUS).

## Qué se hizo

- **Estructura del loader localizada y documentada** en `tools/pipeline/README.md` («Catálogo
  moderno en loader.swf»). Los hechizos de las clases 21 a 27 no son datos sino métodos AS2 de
  `dofus.utils.DofusTranslator` (`DoInitAction` 20828, 1 113 métodos): `getSpellText(id)` llama a
  `demonisModernSpellText1210(id)`, que reparte por clase en `demonisModernSpellClass<21..27>R64`
  y de ahí en `demonisModernSpell<id>R64()` (308 métodos, ids `<clase>001..<clase>044`). Cada uno
  arma sus filas con `demonisModernSpellLevel1210` (formato `lang.spells.S[id].l<n>`) y acaba en
  `demonisModernSpellBuild1210(id, nombre, descripción, iconoRespaldo, filas)`, que añade efectos
  y zonas y devuelve `{ n, d, i, l1..lk }`. `demonisModernGrimoireIsActive113` marca los 22 por
  clase del grimorio (154). Icono: `getDemonisModernSpellAsset131`; texto de efecto:
  `getEffectText`. Las cadenas `demonisModernSpell<clase><nnn>R64` no son exportaciones de
  símbolos (el mapa de exportaciones tiene 0), son nombres de métodos.
- **Intérprete AVM1 acotado** `tools/pipeline/src/avm1/interp.ts`: el evaluador del 06 solo
  ejecuta línea recta y estos métodos tienen ramas, bucles y llamadas entre sí. Recoge los
  `DefineFunction2` del bloque de la clase y ejecuta uno con `this` = esos métodos más un enlace
  nativo (`getValueFromSOXtra`). Lo no modelado lanza error; nada se inventa.
- **Etapa `demonis-modern-spells`** en `tools/pipeline/src/data/demonis-modern-spells.ts`
  (el sprint decía `src/stages/`, que no existe; va con las demás etapas de datos), registrada en
  `src/cli.ts`. Lee `loader.swf` y `lang/es/effects.json` (plantillas estándar), escribe
  `assets-out/demonis/modern/spells.json` con `stableStringify` y convierte a WebP
  (`encodeWebp`, `WEBP_ARTWORK`) todos los PNG de `RC/demonis/images/sorts/<assetKey>/`.
- **Exportador de la BD** `tools/bot/scripts/export-modern-spell-ids.ts` (mismo `docker exec` que
  `db-apply.ts`) y fixture versionada `tools/pipeline/test/fixtures/modern-spell-ids.json`
  (154 filas: `demonisSpellId`, `classId`, `name`, `legacySpellId`, `position`). Se añadió el
  `legacy_spell_id` del puente (ver «Desviaciones»).
- **Test rc** `tools/pipeline/test/rc/demonis-modern-spells.rc.test.ts` con los tres checks;
  `describe.skipIf` sin `loader.swf` o sin `lang/es/effects.json`, como los tests de assets reales.
- **`spellInfo`** en `packages/game-core/src/spells/spellInfo.ts` y test
  `packages/game-core/test/spells/spellInfo.test.ts` (`spellInfo falls back to modern catalog` y
  otro que pasa el catálogo por grados, detalle y nombres de pelea).
- **Grimorio y barra usan `spellInfo`**: `selectSpellBook` (orden de las clases modernas desde el
  catálogo, nombre e icono), `selectSpellDetail` (descripción y efectos), `spellGrade` (la fila de
  grado cae al `row` del catálogo, así que PA, alcance y nivel mínimo de los modernos funcionan en
  el grimorio y en `checkSpellCast`), `fightNames.spellName` (registro de pelea), la barra de
  `ActiveHud` (nombre e icono suelto) y `langLookup.spellName`. El renderer carga el catálogo en
  `loadLang` (`session/lang.ts`, `loadModernSpells`) cuando pide la familia `spells` y lo cuelga del
  lang con `withModernSpells`, como hace con `itemstats-extra`. Iconos sueltos en el grimorio con
  `SpellFileIcon` (`panels/spellIcons.tsx`).

## API de `spellInfo`

```ts
spellInfo(id: number, lang: LangData, modern: ModernSpellCatalog | null): SpellInfo
// SpellInfo = { id, name, description, icon: SpellIcon | null, levels: SpellLevelInfo[],
//               source: "lang" | "modern" | "unknown", classId: number | null }
// SpellIcon = { kind: "atlas", iconId } | { kind: "file", path }   (path relativo a assets-out/)
// SpellLevelInfo = { level, minLevel, ap, rangeMin, rangeMax, effects: string[], criticalEffects: string[] }
// id ausente en ambos: { name: "Hechizo <id>", icon: null, levels: [], source: "unknown" }
withModernSpells(lang, catalog): LangData      // cuelga el catálogo del lang
modernCatalogOf(lang): ModernSpellCatalog | null
parseModernSpellCatalog(raw): ModernSpellCatalog | null
spellLevelRow(id, level, lang, modern?)        // fila l<n> del lang o del catálogo (interno de game-core)
modernClassSpells(classId, modern)             // ids de la clase en orden del grimorio (interno)
```

## Forma real de `spells.json`

```json
{
  "schema": 1,
  "classes": {
    "21": { "assetKey": "roublard", "name": "Roublard", "role": "Bombes - placement",
            "spells": [21001, 21003, 21005, "... 22 ids"] }
  },
  "spells": {
    "21011": {
      "classId": 21, "order": 5, "name": "Pulsar",
      "description": "Occasionne des dommages Feu aux ennemis dans une croix de taille 1 ...",
      "icon": "demonis/modern/icons/roublard/pulsar.webp",
      "ranks": [
        { "rank": 1, "minLevel": 10, "ap": 3, "rangeMin": 0, "rangeMax": 4,
          "effects": ["Daños: 17 a 19 (fuego)", "Hace retroceder de 2 casilla(s)",
                      "Zone : croix de taille 1. N’affecte pas le lanceur."],
          "criticalEffects": ["Daños: 20 a 22 (fuego)", "..."],
          "row": ["... fila l1 del loader, formato lang.spells.S[id].l<n> ..."] }
      ]
    }
  }
}
```

Roles de las 7 clases: Bombes - placement (21), Masques - boucliers (22), Tourelles - soutien (23),
Portails - mobilite (24), Elements - combinaisons (25), Rage - proie (26), Lance - zones (27).
Rangos: 119 hechizos con 3 y 35 con 2. 703 textos de efecto distintos.

Campos del sprint: todos existen en el loader; ninguno se omite. Añadidos: `classes.<id>.name` y
`role`, `ranks[].criticalEffects` y `ranks[].row` (la fila cruda, para que `spellGrade` y las
reglas de lanzamiento funcionen con los modernos).

## Comandos y salida

```
$ pnpm pipeline demonis-modern-spells --rc Demonis/03-retro/resources/app/retroclient
demonis-modern-spells: 7 clases, 154 hechizos, 308 iconos
(dos pasadas: md5 de spells.json 82dd292806976a6b7558f3352541c7f5 en ambas)

$ DOCKER_HOST=unix:///run/user/1000/podman/podman.sock npx tsx tools/bot/scripts/export-modern-spell-ids.ts
export-modern-spell-ids: 154 hechizos en .../tools/pipeline/test/fixtures/modern-spell-ids.json

$ DC_RC=<RC> npx vitest run --project pipeline-rc tools/pipeline/test/rc/demonis-modern-spells.rc.test.ts --reporter=verbose
 ✓ demonis modern spells > covers the 154 spell ids of the database 290ms
 ✓ demonis modern spells > every modern class has 22 spells 3ms
 ✓ demonis modern spells > names match the database 0ms
 Tests  3 passed (3)
(sin DC_RC en el worktree, sin Demonis/03-retro: Tests 3 skipped)

$ pnpm check
 Test Files  350 passed (350)
      Tests  2909 passed (2909)
(biome, check-tokens, tsc, dependency-cruiser y knip en verde; knip solo avisa)
```

Los 154 nombres del loader coinciden exactamente con `spell_name` de la BD.

## Desviaciones del contrato

1. **Clave de `spells` = id del cliente, no `demonis_spell_id`.** La BD guarda dos ids: el
   `demonis_spell_id` (13386 a 24219, el que persiste `players.spells`) y el `legacy_spell_id` de
   `demonis_modern_spell_legacy_bridge` (21001 a 27043). El servidor aprende y manda en `SL` el
   segundo (`Player.java:1527-1570` traduce al cargar; `parseSpellList`, `:2258-2266`, emite
   `SpellGrade.getSpellID()`), y el loader está indexado por ese mismo id. El catálogo usa el id del
   cliente; el test «covers the 154 spell ids of the database» compara con el `legacySpellId` de
   la fixture y comprueba que los 154 `demonisSpellId` son distintos. Por eso la fixture lleva los
   dos ids (unión con el puente en la consulta).
2. **Ruta de la etapa**: `src/data/demonis-modern-spells.ts` en vez de `src/stages/`.
3. **Idioma**: nombres, descripciones y efectos propios de Demonis (ids 32xxx y 34xxx) están solo
   en francés en el loader; los efectos estándar salen del lang en español. El sprint decía que
   `Brincadeira`, `Catalepsie`... están «en español»: son los nombres franceses del juego.
4. **`+13 a 0%`**: algunos efectos llevan `p2 = 0` y la plantilla estándar lo pinta («+13 a 0% de
   los daños incurables sufridos»). Es lo que haría el Flash: `Effect.initialize` deja el 0 y
   `PatternDecoder` solo corta `~2` con `undefined`. Se deja tal cual.
5. Iconos: se convierten los 308 PNG de las 7 carpetas (no solo los 154 del grimorio); el k del
   mensaje es 308.

## Preguntas abiertas

1. **Iconos 1..30 de los conjuntos**: encontrados. No son exportaciones del loader:
   `dofus.Constants.CUSTOM_SET_ICONS = CLIPS_PATH + "emblems/customset/"`,
   `CUSTOM_SET_ICONS_COUNT = 30`, y `RapidStuff.iconFile` = `CUSTOM_SET_ICONS + icono + ".swf"`.
   Los ficheros son `RC/clips/emblems/customset/0..30.swf` y `shapes-icons` ya los tiene en
   `assets-out/icons/emblems/customset/<n>.svg`. Anotado en `docs/decisions.md` (fila 28/1).
2. **Estructura del catálogo**: documentada (README del pipeline y esta nota). Fila 28/2 actualizada.
3. **Texto «Especialidad»**: está en `dofus.graphics.gapi.ui.Banner.demonisRole1543(clase)`
   (`DoInitAction` 20760), con «Masques - boucliers» para el Zobal como en la captura. Va en
   `spells.json` como `classes.<id>.role`. `modernClasses.ts` no se ha tocado (lo amplía T5); T6
   puede leer el rol del catálogo. Además `getClassText` trae para cada clase `ln`, `sn`, `d` y
   `sd` en francés (no se exportan; `name` sale de `ln`).

## Notas

- La tabla `demonis_modern_spell_definition` existía en la MariaDB del Docker; no hizo falta
  buscarla en los SQL.
- `pnpm test:pipeline -- demonis-modern-spells` lanza todo el proyecto `pipeline-rc` (el filtro no
  llega a vitest); lo corté a los dos minutos. En ese rato el test de censo reescribió
  `assets-out/_build/census.json` y `census-summary.txt` del `assets-out` real (salida
  determinista, JSON completo y válido). Para el test de T4 se usa la ruta del fichero, como arriba.
- El enlace `client/assets-out` del worktree se borró antes del commit.
