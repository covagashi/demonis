# tools/pipeline

Conversión offline de los recursos del retrocliente (`RC`) a `assets-out/`. Se lanza con
`pnpm pipeline <etapa> [--rc <ruta>]`; la lista de etapas sale con `pnpm pipeline` sin argumentos.
Cada subcarpeta de `src/` tiene sus etapas (`data/`, `shapes/`, `sprites/`, `spells/`, ...) y los
README de `src/spells/` y `src/sprites/` explican esas dos familias.

Las etapas que alimentan la web: `pnpm pipeline all` produce `assets-out/` y `pnpm pipeline web-publish`
(`src/web/publish-web.ts`) lo convierte en `client/assets-web/` para el despliegue (`docs/assets-web.md`,
`docs/release.md`). `pnpm pipeline asset-indexes` escribe los índices pequeños (en `all`).

## Catálogo moderno en loader.swf (sprint 28, T4)

Etapa `demonis-modern-spells` (`src/data/demonis-modern-spells.ts`). Necesita `lang/es/effects.json`
de `data-lang` y escribe:

- `assets-out/demonis/modern/spells.json`
- `assets-out/demonis/modern/icons/<assetKey>/<slug>.webp` (todos los PNG de
  `RC/demonis/images/sorts/<assetKey>/`, 308 en total)

Imprime `demonis-modern-spells: 7 clases, 154 hechizos, <k> iconos`.

### Dónde están los datos

Los hechizos de las clases 21 a 27 no son datos de un SWF de idioma: son **métodos AS2** de
`dofus.utils.DofusTranslator`, en su `DoInitAction` de `loader.swf` (sprite 20828 en el loader del
pack 1.8.102, 1 MB de código y 1113 métodos en el prototipo). Las cadenas
`demonisModernSpell<clase><nnn>R64` que se ven en el SWF no son exportaciones de símbolos sino
nombres de métodos.

| Método | Qué hace |
|---|---|
| `getSpellText(id)` | Punto de entrada del Flash: prueba `demonisModernSpellText1210(id)` y, si da `undefined`, `lang.spells.S[id]` |
| `demonisModernSpellText1210(id)` | `floor(id / 1000)` elige `demonisModernSpellClass<21..27>R64(id)`, que a su vez llama a `demonisModernSpell<id>R64()` |
| `demonisModernSpell<id>R64()` | 308 métodos, ids `<clase>001` a `<clase>044`. Arma cada fila de nivel con `demonisModernSpellLevel1210(...)` y termina en `demonisModernSpellBuild1210(id, nombre, descripción, iconoRespaldo, filas)` |
| `demonisModernSpellLevel1210(nAP, nPoMin, nPoMax, nCrit, bLine, bLOS, bEmpty, bPoModif, nMaxTurn, nMaxTarget, nCD, nLevel, nClassID, sZone)` | Devuelve una fila con el formato de `lang.spells.S[id].l<n>` (21 elementos; índice 11 = clase, 18 = nivel mínimo) con los efectos vacíos |
| `demonisModernSpellBuild1210(...)` | Rellena los efectos normales y críticos de cada fila (`demonisModernSpellEffects1216(id, nivel, crítico)`, que reparte en `demonisModernSpellEffects178_<id>`), sus zonas y el filtro del grimorio, y devuelve `{ n, d, i, l1..lk }` |
| `demonisModernEffect1216(id, p1, p2, p3, turnos)` | Un efecto: `[id, p1, p2, p3, turnos, 0, "", p4]` (para 32990 a 32995, `p1` va en la posición del `p4`) |
| `getEffectText(id)` | Plantilla del efecto: `demonisRoublardGrimoireEffectText184(id)`, los 32990 a 32995, `lang.effects.E[id]` y por último `demonisModernEffectText1216(id)` (efectos propios de Demonis, 32xxx y 34xxx, en francés) |
| `demonisModernGrimoireIsActive113(id)` | `true` para los 22 hechizos por clase que muestra el grimorio (154 en total) |
| `getClassText(clase)` | Para 21 a 27 rellena `{ ln, sn, d, sd, s, b10..b15 }`; `s` son los 44 ids de la clase |
| `getDemonisModernSpellAsset131(id)` | Ruta del icono: `demonis/images/sorts/<assetKey>/<slug>.png` |
| `getDemonisModernClassLogo131(clase)` | `demonis/images/personnage/logos/logo-<assetKey>.png` |

El texto «Especialidad» del cartel de clase está en otra clase, `dofus.graphics.gapi.ui.Banner`
(`DoInitAction` 20760): `demonisRole1543(clase)` devuelve, por ejemplo, `Masques - boucliers` (22).

### Cómo se lee

El evaluador del sprint 06 (`avm1/eval.ts`) solo ejecuta código en línea recta. Estos métodos tienen
ramas, bucles y llamadas entre ellos, así que se ejecutan con `avm1/interp.ts`: recoge los
`DefineFunction2` del bloque de la clase y ejecuta uno con `this` = esos métodos más un enlace
nativo `getValueFromSOXtra` (`E` = `lang/es/effects.json`, `S` y `G` vacíos para que nada salga del
lang). Cualquier instrucción, variable o llamada no modelada lanza un error; la etapa lo anota y
sale con código 1, nunca inventa valores.

### Ids

Las claves son los ids que el servidor manda al cliente en `SL` y en combate (21001 a 27044, el
`legacy_spell_id` de `demonis_login.demonis_modern_spell_legacy_bridge`), no el
`demonis_spell_id` de `demonis_modern_spell_definition` (13386 a 24219), que solo usa la BD
(`client/Player.java:1481-1503`, `parseSpells` en `:1527-1570`). La correspondencia está en la
fixture `test/fixtures/modern-spell-ids.json`, que genera `tools/bot/scripts/export-modern-spell-ids.ts`
y comprueba `test/rc/demonis-modern-spells.rc.test.ts`.

### Forma de `spells.json`

```jsonc
{
  "schema": 1,
  "classes": {
    "21": {
      "assetKey": "roublard",            // de getDemonisModernClassLogo131
      "name": "Roublard",                // getClassText(21).ln
      "role": "Bombes - placement",      // Banner.demonisRole1543(21)
      "spells": [21001, 21003, ...]      // getClassText(21).s filtrado por demonisModernGrimoireIsActive113
    }
  },
  "spells": {
    "21001": {
      "classId": 21,
      "order": 0,                        // posición en classes[..].spells
      "name": "Explobombe",
      "description": "Pose une Bombe ...",
      "icon": "demonis/modern/icons/roublard/explobombe.webp",  // relativo a assets-out/
      "ranks": [
        {
          "rank": 1, "minLevel": 1, "ap": 2, "rangeMin": 1, "rangeMax": 6,
          "effects": ["Daños: 13 a 15 (fuego)", "Bonus Combo : ..."],
          "criticalEffects": ["..."],
          "row": [/* fila l1 tal cual, formato lang.spells.S[id].l<n> */]
        }
      ]
    }
  }
}
```

Los textos de efecto se rellenan con las reglas de `ank/utils/PatternDecoder.as` y los parámetros de
`dofus.datacenter.Effect` (`p4` = posición 7 del efecto). Nombres, descripciones y efectos propios
de Demonis están en francés en el loader; los efectos estándar salen del lang en español.

## Decorados de los mapas modernos (sprint 29, T13)

Etapa `demonis-modern-terrain` (`src/shapes/demonis-modern-terrain.ts`, worker
`demonis-modern-terrain-worker.ts`). No depende del censo. Necesita PHP con arakne (`vendor`) y
lee `RC/loader.swf` y `RC/clips/gfx/modern-packs/` (solo lectura).

```
pnpm pipeline demonis-modern-terrain [--only 20605,20620 | --only '206*'] [--limit N] [--jobs N]
```

### Bancos `.dmp` (`src/shapes/dmp.ts`)

Los sirve al Flash `resources/app/modern-resource-store.cjs` (proceso principal de Electron del retrocliente original, `Demonis/03-retro`) bajo
`clips/gfx/modern-native/<id>/...`. Sin cifrado:

| Parte | Formato |
|---|---|
| `INDEX.json` | `{ format: "demonis-modern-resource-banks-1", maps: { "<id>": { sha256, bytes, files } } }` (1.685 bancos, 6,8 GB) |
| Cabecera | `"DMR1"`, longitud `n` (u32 LE, de 2 a 8 MiB), JSON `{ format: 1, map, files: [[nombre, desplazamiento, empaquetado, bytes, comprimido, sha256]] }` |
| Datos | desde `8 + n`; `comprimido = 1` es deflate sin cabecera (`inflateRaw`); tamaño y sha256 por recurso |
| Nombres | `g/<n>.swf`, `o/<n>.swf`, `ground.swf`, `objects.swf`, `foreground.swf` |

### Qué mapas (`src/shapes/modern-loader.ts`)

Los 152 de `_global.DemonisModernTerrain.maps` del loader (datos en línea recta, evaluados con un
intérprete mínimo): `graphics`, `floors` y `suns`, con los soles sustituidos por el bloque de
`DemonisModernContext1887` y, si lo trae, por `DemonisFrigostRecette131026`. Los otros 1.533 bancos
no los usa el Flash. De cada mapa se rasterizan solo los SWF que nombra `graphics` y su
`foreground.swf`.

### Salida

- `assets-out/demonis/modern-terrain/index.json`: `{ schema: 1, maps: { "<id>": { foreground, ground, object } } }`,
  rehecho con todo lo publicado (también lo de ejecuciones anteriores con `--only`).
- `assets-out/demonis/modern-terrain/<id>/tiles/tiles.json` y `tiles/atlas/{ground,object}-<n>.{json,webp}`:
  mismo formato que `tiles/` (`static`, un frame, páginas de 2.048 llenadas de una en una; el
  objeto `0` es el primer plano) y `backgrounds/index.json` vacío.
- `assets-out/demonis/modern-terrain/<id>/map.json`: `{ schema, mapId, graphics, floors, suns, foreground, missing }`.
- `_build/demonis-modern-terrain-summary.txt` y `<caché>/demonis-modern-terrain/sources.json`
  (`loader.swf` por sha1 y cada banco por el sha256 de `INDEX.json`).

Raster: frame 1 de la línea de tiempo raíz de cada SWF con arakne (`exportTimeline`), el mismo
camino que las formas estáticas del sprint 07 (`fixHairlines`, `padToGrid`, resvg a escala 2,
recorte). La caché es por sha256 del SWF (`<caché>/demonis-modern-terrain/<etiqueta>/`): un SWF
compartido entre mapas se rasteriza una vez. El worker saca del banco cada tanda de SWF a
`<caché>/demonis-modern-terrain/tmp/` y la borra al terminar (los 9.181 SWF distintos pesan unos
4 GB). La caché no cabe en un `/tmp` en RAM: en la Ally se usó `/var/tmp/s29_t13-cache`.

Pasada completa (152 mapas): `UV_THREADPOOL_SIZE=16 pnpm pipeline demonis-modern-terrain --jobs 12`.
Sin `UV_THREADPOOL_SIZE` sharp codifica como mucho 4 páginas WebP a la vez y la pasada tarda más de
una hora; los mapas se construyen de 6 en 6 (`MAP_LANES`).

## Minijuegos y cinemáticas (sprint 52)

Dos etapas sueltas, fuera de `all`:

- `pnpm pipeline tutorials` (`src/data/tutorials.ts`): los 114 guiones de `RC/data/tutorials/*.swf` (SWF de datos que
  asignan `mapID`, `rootBlocID`, `rootExitBlocID`, `canCancel` y `actions` sobre `this`) a
  `assets-out/data/tutorials.json`, con los bloques de acción, espera y condición de `dofus/datacenter/Tutorial.as`. Los
  textos `!LOCALIZEDSTRING<n>!` se quedan: los resuelve el cliente con el lang `scripts`. Imprime
  `tutorials: 114 guiones, 0 errores`.
- `pnpm pipeline cinematics` (`src/data/cinematics.ts`): las cinemáticas que manda el servidor (3 y 4, el teleférico) de
  `RC/clips/cinematics/<n>.swf` a `assets-out/cinematics/<n>.mp4` e `index.json`. ffdec (`vendor/ffdec`) saca los
  fotogramas en PNG y ffmpeg los codifica en H.264 a 20 fps (la velocidad de `loader.swf`). Necesita `ffmpeg` en el PATH.
  Imprime `cinematics: 2 vídeos, 0 errores`.

Los iconos de los lugares del mapa del mundo (`clips/maps/hints.swf`, un export por gfx) los saca `shapes-icons` a
`assets-out/icons/hints/<gfx>.svg`.
