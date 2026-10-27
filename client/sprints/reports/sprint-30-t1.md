# Sprint 30, T1: índice de audio y funciones puras de sonido

Fecha: 27-oct-2026. Ejecutor: `s30_t1` (Sonnet). Estado: HECHO.

## Qué se hizo

- Etapa del pipeline (`tools/pipeline/src/shapes/audio.ts`): `buildAudioIndex` emite ahora la forma de C6 del sprint 30 (`version: 1`,
  `effects`, `effectNames`, `musics` con `volume`, `musicNames`, `ambiances` con `noises/backgrounds/minDelaySec/maxDelaySec`,
  `ambianceNames`, `missing`). Nueva etapa `pnpm pipeline audio-index` (`stageAudioIndex`, registrada en `cli.ts`): construye
  `audio/index.json` desde `assets-out/lang/es/audio.json` y el listado real de `audio/fx` y `audio/music`, sin reconvertir ningún MP3.
  `shapes-audio` reutiliza el mismo constructor.
- `assets-out/audio/index.json` regenerado con `audio-index` (solo ese fichero): 762 efectos, 42 músicas, 20 ambientes, `missing` = [758, 759, 760, 766].
- `packages/game-core/src/audio/{types,sounds,music,ambient}.ts`: `AudioIndex`, `ResolvedSound`, `AudioMapState`, `AmbientNoise`,
  `resolveSound`, `selectMusic`, `selectAmbiance`, `nextAmbientNoise`; exportados desde `packages/game-core/src/index.ts`.
- Docs: `docs/CONTRACTS.md` gana «Ampliaciones (sprint 30)» en C6 (forma del JSON) y en C4 (firmas), y una fila en el registro.
- Tests: `packages/game-core/test/audio/{audio,index}.test.ts`, `tools/pipeline/test/unit/audio-index.test.ts`; el rc `shapes-audio.rc.test.ts`
  se adaptó a la forma nueva.

## Comandos ejecutados

- `pnpm pipeline audio-index` (dos veces más, mismo `md5sum` del fichero: `201683dd9ed6dbb584f16b5ba9a4849c`): `audio-index: 762 efectos, 42 músicas, 4 sin fichero`.
- Comparación con el índice anterior: los 763 efectos y 42 músicas coincidían en fichero, volumen y bucle (salvo el prefijo `audio/`), 0 diferencias.
- `pnpm exec vitest run --project '*pipeline-rc*' shapes-audio`: 3 tests en verde.
- `pnpm check`: salida 0, 392 ficheros y 3306 tests en verde (biome, tokens, tsc, depcruise, knip y vitest).

## Desviaciones y decisiones

- **Rutas sin prefijo `audio/`** y con el nombre real del fichero (`fx/fx_466.mp3`, `music/loc_amakna.mp3`), como pide T2 (`dca://assets/audio/<file>`).
  El sprint escribe `fx/<id>.mp3`, pero los ficheros reales son `fx_<id>.mp3` (y hay nombres propios `Otomai_*`, `speakingItems_*`).
- **`missing` lista ids de efecto** (antes nombres de export). Incluye 766: `GAME_EVENT` apunta a `f: "EVENT"` y existe un `EVENT.mp3`, pero no es un sonido
  de juego; el sprint exige que `resolveSound("GAME_EVENT")` sea `null`, así que la etapa lo trata como sin fichero. Los otros tres (758 a 760) son
  `speakingItems_1..3`: el SWF los exporta en minúsculas (`speakingitems_1.mp3`) y no coinciden con el lang.
- No se lanzó `shapes-audio` (reconvierte todo desde los SWF y borra `fx/` y `music/`); se usó `audio-index` por la decisión del orquestador.
- El campo `f` del lang puede venir con o sin `.mp3`; el listado indexa ambos.
- `selectAmbiance` devuelve `{ id, ...ambiente }`; `resolveSound` y `selectMusic` devuelven `null` también para ids no enteros.
- `nextAmbientNoise` devuelve `null` si el ambiente no tiene ruidos (el sprint no lo prevé).
- El test `audio index matches C6 shape` usa `describe.skipIf` si falta `assets-out/audio/index.json`.

## Dudas

- Ninguna bloqueante. `audioStats.unknown` queda para T2 (basta con el `null` de `resolveSound`).
