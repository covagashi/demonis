HECHO (con la comparación con el Flash pendiente)

# Sprint 28, T5: sprites de clases modernas y entidades

Ejecutor: Opus 5.5 (`s28_t5`). Worktree propio; `assets-out` enlazado al real de la máquina
(`client/assets-out`) solo para las capturas.

## Paso 1: SWF modernos en el pipeline del 08

La tabla del sprint nombra 30 gfx. **25 son `clips/sprites/<gfx>.swf`** (14 cuerpos y 11 entidades) y
**5 no son sprites**: el portal del Eliotrope (33092) y las runas del Huppermage (33405 a 33408) solo
existen como `clips/spells/<gfx>.swf` (el Java los llama `*_PLACEHOLDER` y `HUPPERMAGE_RUNE_*`). Sus
salidas `spells/33092` y `spells/33405..33408` ya existen (etapa de hechizos del 09). No hay
`clips/sprites/` para ellos en el retrocliente ni en `Demonis/`.

Comprobación (scripts sueltos en `/tmp`, no versionados) sobre los 25 sprites y las 9 criaturas de
`clips/sprites/demonis-creatures/` (1537, 1538, 1747, 1748, 1886, 3087, 3372, 3941, 7251):

```text
sha1 del SWF == sourceSha1 de meta.json.gz: distintos 0 de 34
schema 2 en los 34; staticR/staticL/staticF/staticB/staticS en los 34
modo: 33 en piezas, 34754 (máscara del Zobal) horneado por bakedFallback (40 piezas que arakne no exporta)
sprites-warnings.json: errors 0; en estos ficheros
  arakneEmpty 309, emptyPiece 171, hideTargetMissing 114, missingTarget 15, filterIgnored 8,
  ignoredExport 2, oversizedTexture 2, labelMissing 1, bakedFallback 1
```

Ninguno está excluido del censo y todos tienen su carpeta en `assets-out/sprites/<gfx>/` o
`assets-out/creatures/<gfx>/`: **no hubo que regenerar ni tocar la etapa del 08**. Los avisos
`arakneEmpty` son piezas que la CLI de arakne no exporta por separado y quedan vacías en modo piezas
(los cuerpos de clase exigen piezas por las zonas de color):

| Fichero | Piezas | Tipo de carácter |
|---|---|---|
| 31405, 31407 (Roublard) | 32 y 31 | `DefineText` (textos del autor, sin uso en las animaciones vistas) |
| 31663, 31664 (Steamer) | 3 y 3 | `DefineMorphShape` |
| 33179, 33180 (Eliotrope) | 110 y 110 | `DefineMorphShape` |
| 33221, 33633 (Forgelance) | 10 y 10 | `DefineMorphShape` |

En las vistas previas (`static`) no falta nada visible. Si alguna animación de hechizo del Eliotrope
pierde un efecto por esas formas morph se verá al comparar con el Flash (pendiente abajo). Tampoco
se ve pérdida por los 2 `oversizedTexture` del Huppermage (`p839` y `p804`, 6228 px a escala 2).

## Paso 2: `modernClasses.ts`

`packages/game-core/src/data/modernClasses.ts` amplía `ModernClass` (se conservan `original`, `name` y
`description` del sprint 15) con:

```ts
assetKey: string;                         // asset_key del registro
gfx: { male: number; female: number };    // ModernClassVisualRegistry.java:11-49
visualFallbackClass: number;              // visual_fallback_class_id: 4, 11, 3, 5, 1, 6, 8
entities: Readonly<Record<string, number>>;
export function resolvePlayerGfx(classId: number, sex: number, fallback: number): number;
export const SPELL_CLIP_ENTITIES: ReadonlySet<number>; // 33092, 33405..33408
export const ROUBLARD_WALL_CELL_SKIN = "Haaaaaaaaa3005;";
```

Entidades: Roublard `roublabot`, `bombWater`, `bombFire`, `bombAir`, `bombEarth`; Zobal
`grimacingMask`; Steamer `tactirelle`, `gardienne`, `harponneuse`; Eliotrope `portal`; Huppermage
`runeWater`, `runeFire`, `runeAir`, `runeEarth`; Ouginak `roquet`; Forgelance `spear` (37139, la copia
Demonis, no la fuente 7139). `resolvePlayerGfx` sigue a `resolvePlayerGfxId` (`:54-72`): mujer solo si
`sex === 1`, `fallback` si la clase no es moderna. `classLook.ts` deja su tabla `MODERN_GFX` y usa
`resolvePlayerGfx` y `MODERN_CLASSES` (una sola fuente). Se exportan desde `@dc/game-core`.

Test `packages/game-core/test/data/modernClasses.test.ts`: `resolvePlayerGfx matches server table`
(14 casos con la tabla copiada a mano del Java, que también comprueban `classGfx`), respaldo y sexo
distinto de 1, y registro (`assetKey`, respaldo visual, 16 entidades, 5 clips de hechizo).

```text
pnpm exec vitest run --project game-core packages/game-core/test/data packages/game-core/test/classLook.test.ts
  Test Files  2 passed (2)   Tests  19 passed (19)
```

## Fallo encontrado y arreglado: la bomba no entraba en la pelea

Al montar la bomba en réplica no aparecía. El servidor manda la bomba con
`GA;181;<lanzador>;<GM>;DM1857=PASSIVE_BOMB` (`feature/modernclass/combat/RoublardBombManager.java:126-127`)
y la marca cae en el campo 23 del GM de monstruo, donde el parser espera la vida máxima opcional: el
`GA` salía como `unknown` (`GM.lpMax[23]: se esperaba un entero`). El Flash copia ese campo sin
validar (`dofus/aks/extend/GameIn.as:199`). Arreglo en `packages/protocol/src/packets/actor.ts`
(`monsterLpMax`): una marca `DM<n>=…` da `lpMax: null`; cualquier otro texto no numérico sigue siendo
error. Test primero:

```text
× actor packets > parses GM fighter monster with the Roublard bomb marker after the team
  Error: se esperaba actor.list, llegó malformed
(tras el arreglo) Tests  18 passed (18)
```

## Paso 3: no hecho

No hay cliente Flash en esta máquina: no se grabaron capturas con el oráculo ni existe
`fixtures/visual/flash/modern/`.

## Paso 4: capturas

```text
cd client/apps/desktop && pnpm exec electron-vite build
xvfb-run -a pnpm exec playwright test --project=ui sprint28-modern --update-snapshots   # 2 passed
xvfb-run -a pnpm exec playwright test --project=ui sprint28-modern                      # 2 passed (44.5s)
```

- `apps/desktop/e2e/visual/sprint28-modern-preview.spec.ts`: réplica interactiva de
  `ui-pregame-create-error.jsonl` hasta «Crea tu personaje»; por clase y sexo se pulsa el medallón y
  el sexo y se captura el muñeco (`mountActorPreview` con `creationLook`, es decir, `resolvePlayerGfx`).
  14 capturas `sprint28-modern-preview-<id>-<clase>-<m|f>-ui-linux.png` con los colores originales
  (aspa) y 7 más `…-f-tinted` con tres colores de la paleta (#a83a2a, #9db88a, #2f6db0) para ver las
  zonas.
- `apps/desktop/e2e/visual/sprint28-modern-bomb.spec.ts`: `fight-pvm.jsonl` cortado en `GTS38` más el
  `GA;181` real de la bomba de fuego (plantilla 21001, gfx 31562, celda 196 junto a la Larva) y el
  `GA;999` con el nuevo `GTL`; capturas `sprint28-modern-bomb-ui-linux.png` (mundo) y
  `sprint28-modern-bomb-zoom-ui-linux.png` (240×200 px alrededor de la bomba). El escenario se arma en
  el test; no hay fixture nueva.

Rejilla de las 21 vistas previas (fila 1 hombre, fila 2 mujer, fila 3 mujer teñida; columnas
Roublard, Zobal, Steamer, Eliotrope, Huppermage, Ouginak, Forgelance):
`sprints/reports/sprint-28/t5-modern-preview.webp`. Bomba: `sprints/reports/sprint-28/t5-modern-bomb.webp`.

Comparación a ojo con `Demonis/docs/screenshots/classes-modernes.png` (solo enseña el Roublard
hombre con colores originales): coincide la figura (traje negro, piel anaranjada, ribetes dorados,
calavera en el cinturón, pañuelo atado arriba). Las otras 6 clases salen **grises** con los colores
originales. No es un fallo del render: sus SWF pintan las zonas en gris y las tiñen con
`GAC.applyColor(demonisColor, n)` (127 de los 171 scripts de 31437), y el Flash no tiñe con color `-1`
(`ank/battlefield/GlobalSpriteHandler.as:51-74`); la creación del Flash arranca con
`{color1:-1,color2:-1,color3:-1}` (`dofus/graphics/gapi/ui/CreateCharacter.as:337`). El Roublard sale
en color porque su SWF dibuja la ropa ya coloreada (`GAC.applyColor(S|C|A, n)`). Con colores, las
zonas de las 7 clases tiñen bien (fila 3). La bomba se coloca en su celda con el círculo de equipo y
sin silueta de reserva.

## Verificación

```text
pnpm check   (client/)
  Test Files  350 passed (350)   Tests  2924 passed (2924)
```

## Pendiente

- **Comparación SSIM con el Flash** (pasos 3 y 4 de T5): grabar en el cliente Flash la creación de
  las 7 clases en los dos sexos y un combate con un Roublard que lance una bomba (`dctest8` creado
  como Roublard con `AA` y borrado con `AD`), guardar en `fixtures/visual/flash/modern/` y comparar con
  el umbral SSIM del sprint 10. Hasta entonces, las capturas propias esperan la aprobación del usuario.
- Confirmar en esa grabación que el Flash también enseña grises las clases 22 a 27 con el aspa; si
  no, hay una paleta por defecto que no está en el loader decompilado y habría que buscarla.
- Revisar con el Flash las animaciones del Eliotrope, Steamer y Forgelance que usen las formas morph
  que arakne no exporta (`arakneEmpty`, tabla del paso 1).
