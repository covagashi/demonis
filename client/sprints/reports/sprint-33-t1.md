# Sprint 33, T1: pares Flash/propia y `pairs.json`

Fecha: 29-oct-2026. Ejecutor: `s33_t1` (Sonnet). Estado: HECHO.

## Qué se hizo

- `tools/bot/scripts/parity/pairs.ts`: script `pnpm parity-pairs`. Para cada pantalla de `fixtures/visual/parity/pairs.json` con
  fichero en `fixtures/visual/flash/panels/<id>.png` rellena `flash`, quita `flashPending`, rellena `live` y compone el par
  (`magick`, las dos imágenes a 720 px de alto, `+append`, JPEG calidad 82) en `fixtures/visual/parity/<id>.jpg`. La propia es
  `fixtures/visual/parity/live/<id>.png` (T2) si existe; si no, la primera de `ours` que exista en disco.
- Idempotente: volver a lanzarlo da el mismo `pairs.json` byte a byte. Conserva los campos que no conoce.
- Extras añadidas a `pairs.json` (solo si existe su captura del Flash): `guild-invite`, `guild-rights`, `gladiatrool-partie`,
  `mount-certificate`, `park-mount` (reutilizan las capturas propias de `guild`, `gladiatrool`, `mount` y `park`, con un campo
  `note` que lo dice) y `conquest` (sin pantalla propia, `ours` vacío, sin par).
- `dual-class`: la referencia pasa a `fixtures/visual/flash/panels/dual-class.png` y su par se rehízo.
- Los otros 7 pares del sprint 32 (`hdv`, `fm`, `encyclopedia`, `achievements`, `heroes`, `create-character`, `frigost`) y
  `queue` no se tocan (no tienen fichero en `panels/`); `git status` solo marca `dual-class.jpg` como modificado.
- `package.json`: script `parity-pairs`. `knip.jsonc`: `magick` en `ignoreBinaries`.
- Test: `tools/bot/test/parityPairs.test.ts` (4 tests).

## Test primero (salida en rojo)

Con el test escrito y sin `pairs.ts`:

```
 FAIL  |bot| test/parityPairs.test.ts [ tools/bot/test/parityPairs.test.ts ]
Error: Cannot find module '../scripts/parity/pairs' imported from '.../tools/bot/test/parityPairs.test.ts'
```

Con la implementación: 4 tests en verde (`parity pairs: reading and writing pairs.json loses no entry or field`,
`parity pairs: every flash file exists and every pair is regenerated`, uso de la captura en vivo e idempotencia, y salida 0
sin captura propia).

## Comandos ejecutados

```
pnpm exec vitest run tools/bot/test/parityPairs.test.ts   4 passed
pnpm parity-pairs     parity-pairs: 37 pares; 8 sin tocar; 2 sin captura propia
                      aviso: nickname ...; aviso: conquest ... (código 0)
pnpm parity-pairs     (segunda vez) misma salida, pairs.json sin cambios
git merge main        Ya está actualizado
pnpm check            verde: 460 ficheros, 3718 tests
```

## Desviaciones y decisiones

- **37 pares, no 32**: 32 pantallas de `pairs.json` con Flash en `panels/` (sin `queue`) menos `nickname` (sin captura propia, H52)
  más `dual-class` y cinco extras con propia reutilizada. El «32 pares» del sprint no contaba las extras; `pairs.json` queda con
  47 pantallas y 39 con `flash` en `panels/`.
- **Sin captura propia no es error**: `nickname` y `conquest` se avisan y el script sale con 0 (el check pide «sin errores»);
  su `pair` queda en `null`.
- **Extras con la propia de otra pantalla** (decisión conservadora): el par sirve para ver el aspecto del Flash junto a la
  pantalla más cercana nuestra; la `note` lo deja claro. Cuando T2 haga capturas en vivo con el id de la extra, se usarán.
- `flashClasses` de las extras salvo `conquest` (`Conquest`) quedan vacías: `panels-map.json` no las identifica con seguridad.
- Los pares son JPEG de unos 200 a 340 KB; `fixtures/visual/parity` pasa a 11 MB.
- `docs/visual-capture.md` §6 y §7 no se tocan (son de T5).

## Dudas

Ninguna abierta.

## Para las tareas siguientes

- T2: dejar `fixtures/visual/parity/live/<id>.png` (1280x800) y, tras el merge, relanzar `pnpm parity-pairs`. No tocar `pairs.json`.
- Interfaz de `pairs.json`: `screens[]` con `{ id, flashClasses, ours[], flash, flashPending, pair, live, note? }`; `live` es
  `null` si no hay captura en vivo. Exporta `updatePairs`, `readPairs`, `writePairs` y `EXTRA_SCREENS` desde
  `tools/bot/scripts/parity/pairs.ts`.
- T3 y siguientes (revisión por pantalla): los pares están en `fixtures/visual/parity/<id>.jpg`.
