HECHO

# Sprint 30: audio, ajustes, atajos de teclado configurables e i18n

Estado: **HECHO** (28-oct-2026). Hechas T1 a T10 (T6 en dos pasadas, T6a y T6b) y la revisión final (`s30_final`,
Opus 5.5) con una sola ronda. Las capturas `sprint30-*` y las regeneradas las revisaron el orquestador y los
ejecutores y cuentan como aprobadas por delegación del usuario (24-oct-2026). Sin CI de GitHub (commits con
`[skip ci]`); verificado en local. Orquestador: Fable 5.1 y, tras el límite de sesión del 27-oct, Opus 5.5.

**Dependencias.** 07, 12, 13, 15, 16, 19, 24 y 26 en `HECHO`.

| Tarea | Ejecutor | Commit (merge) | Estado |
|---|---|---|---|
| T1 índice de audio y funciones puras de sonido | `s30_t1` (Sonnet 5.5) | `9c0e1d68` (`62e80462`) | HECHO |
| T2 `AudioManager` con dos buses | `s30_t2` (Sonnet 5.5) | `20264b7e` (`83ed774e`) | HECHO |
| T3 almacén de ajustes y hooks | `s30_t3` (Sonnet 5.5) | `6bace447` (`9be662f0`) | HECHO |
| T4 registro, teclas y despachador de atajos (test primero) | `s30_t4` (Sonnet 5.5) | `b9214ad3` (`746d5117`) | HECHO |
| T5 motor i18n, francés y comprobador | `s30_t5` (Sonnet 5.5) | `26cdcefd` (`8a9bccc9`) | HECHO |
| T6a ajustes conectados a sus consumidores | `s30_t6a` (Sonnet 5.5) | `047b68d7` (`ee04b74d`) | HECHO |
| T6b atajos conectados a sus consumidores | `s30_t6b` (Sonnet 5.5) | `2f64254e` (`3bfbb394`) | HECHO |
| T7 ventana «Opciones» | `s30_t7` (Sonnet 5.5) | `24af1c7d` (`d0d3a0b6`) | HECHO |
| T8 ciclo día/noche (test primero) | `s30_t8` (Opus 5.5) | `f8b80ca6` (`b5e2f2d0`) | HECHO |
| T9 pestaña Atajos y traducciones | `s30_t9` (Sonnet 5.5) | `96294d10` (`15b96285`) | HECHO |
| T10 e2e de la app | `s30_t10` (Sonnet 5.5) | `c6477244` (en `main`) | HECHO |
| Revisión final, ronda 1 | `s30_final` (Opus 5.5) | `34d2674f` (en `main`) | HECHO, sin ronda 2 |

La revisión por tarea de T7 a T9 que pedía el sprint no se hizo aparte: la cubrió la revisión final. T7 y T6a se
cortaron por el límite de sesión y se retomaron desde su trabajo guardado. Detalle en `sprint-30-t1.md` a
`sprint-30-t10.md` (con `t6a` y `t6b`), `sprint-30-t5-freq.md` y `sprint-30-final.md`.

## Decisiones del orquestador

- La maqueta aprobada v13 manda en lo visual: secciones General, Gráficos, Sonido, Chat, Combate y Atajos; el idioma
  es un desplegable en General. Capturas `sprint30-options-{general,sound,combat,shortcuts}` en lugar de `-audio` y
  `-language`.
- Teclas de la maqueta: `openOptions` = `O`; acciones nuevas `openJobs` (`J`) y `replyLastWhisper` (`R`); `passTurn`
  `F1` con alternativo `Espacio`. Ajuste nuevo `chat.opacity` (20 a 100, defecto 70).
- `settings` guarda `SettingsV1` entero con `rememberedAccount` tolerado; `settings.chat` y `settings.fight` de los
  sprints 16 y 18 se migran al cargar.

## Lo que dice el cliente original (T8)

`NightManager.setState` toma la hora de `BT` (UTC+1 en Demonis) y aplica, sin transición, la transformación de color
del tramo de la tabla `T.tz` del lang `timezones` (11 tramos; noche de 01:00 a 07:00, lo más oscuro de 03:00 a
05:00), solo con la opción activa y en mapas exteriores. Regla copiada en `docs/daynight.md`. Música de combate (pregunta
1): una al azar de la subárea al empezar la pelea; sin implementar, en `docs/backlog.md`.

## Revisión final

Nueve hallazgos arreglados con test: `Enter` aceptaba diálogos destructivos (`Dialog.acceptOnEnter`, apagado con
`tone="danger"`); el `Enter` de forjamagia dejó de fusionar (`mergeRune` vuelve a `Enter` en `fm`); el `Espacio` de
`passTurn` no respetaba la asignación; «Opciones» recibía `audio = null`; el idioma no recargaba `LangData` ni el de los
héroes (`session/langSwitch.ts`); la música en bucle dejaba una petición abierta que colgaba capturas; el ciclo
día/noche mandaba `BD` al cambiar de héroe; `world-host` pulsaba el `Ctrl+G` retirado; y 8 historias `hud--chat--*`
eran líneas base anteriores al sprint 23 y a la opacidad de la maqueta.

## Verificación final (en `main`, tras `34d2674f`)

```
$ pnpm check
fr: 2030/2030 claves
check-i18n: ok
 Test Files  423 passed (423)
      Tests  3490 passed (3490)

$ pnpm test:ui -- sprint30                          (revisión final, con el servidor)
catálogo 93 passed; Electron 11 passed (5 casos e2e y 6 capturas sprint30-*)

$ cd apps/desktop && xvfb-run -a pnpm exec playwright test --project=ui     (orquestador, todo junto)
  1 failed, 6 skipped, 129 passed (15.8m)
$ ... playwright test --project=ui hud.spec.ts                               (dos veces)
  7 passed / 7 passed

$ node sprints/_decisiones.cjs . --check
docs/decisions.md al día
```

El único fallo del proyecto completo fue `hud: empty chat` con la imagen a 1280×763 (ventana sin redimensionar con la
máquina cargada); pasa dos veces seguidas por separado. Los 6 saltados son las comparaciones con el Flash del
sprint 29.

## Capturas (solo Linux, aprobadas por delegación del usuario)

- Nuevas: `sprint30-options-general`, `-sound`, `-combat` y `-shortcuts`; `sprint30-night-outdoor` y `-indoor`;
  historias del catálogo `Slider`, `Checkbox/Switch`, `Select/Inline`, `Tabs/Vertical` y la pestaña de atajos.
- Regeneradas en la revisión final: 8 `hud--chat--*` del catálogo, 6 de `heroes-ii`, `sprint21-inventory` y
  `sprint28-quicksets` (evolución aprobada).

## Desviaciones

- Rutas del índice de audio con el nombre real del fichero (`fx/fx_466.mp3`); `missing` lista ids.
- `setDaylight` recibe una transformación de color, no un número; se recalcula cada minuto.
- `fr.json` completo; `lang-overrides/es.json` con 60 claves, casi todas pulido (en `lang.json` casi no quedan textos en
  francés y los goldens solo traen 29 claves `Im` distintas).
- Opciones ocultas sin consumidor: `display.transparentPlayers`, `combat.fightAnimations`, `combat.hideLevelPopup` y
  `chat.censorship`. 16 acciones del registro sin consumidor (lista en `sprint-30-t6b.md` y en `docs/backlog.md`).
- No se registran `MOVABLEBAR*`, `ALLOWSCALE` ni `CONSOLESIZE`: el cliente no tiene esas piezas.

## Preguntas abiertas (en `docs/decisions.md`)

Filas 1 a 7 de la tabla del sprint, todas de impacto bajo y aplicadas (la 6, `Enter` en diálogos destructivos, y la 7,
opacidad del chat, son de la revisión final).

## Pendiente

- Oír en una ventana real de Electron con altavoces la música en bucle (cabecera `Range` del protocolo `dca`) y los
  efectos: los tests usan un Web Audio falso y el e2e solo lee `stats()`.
- Capturas de Windows y macOS cuando se trabaje en esas plataformas.
- Opcional de la revisión final: una de seis ejecuciones de `sprint30-night-outdoor` salió sin teñir y no se reprodujo.
