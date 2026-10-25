# Sprint 29, T7: informe de compañeros fuera y dentro de combate

Fecha: 24 y 25-oct-2026. Ejecutor: `s29_t7` (Opus). Rama del worktree: `worktree-agent-ad891730fd5345085` (avanzada antes con
`git merge --ff-only main` hasta `df29cc1a`, el merge de T1). Estado: HECHO, incluida la parte de combate (no hizo falta `BLOQUEADO`).

## Qué se hizo

- `packages/game-core/src/frigost/companions.ts`: tabla `COMPANION_SIGNS` (Inferno 84, Styx 85, Mandrin 86, Will Killson 87, con
  plantillas sellada y activa y sus 6 hechizos, comprobada con `02-game/frigost-quests/catalog.json`), `companionSigns(inventory)`,
  `selectActiveCompanion(inventory)`, `companionSignOf`, `isCompanionSpell`, `companionSpellIconPath` y la intención
  `toggleCompanion { guid }`. Reglas locales de `FrigostQuestRuntime.java:220-222`: fase mundo, fuera de combate (`fight`), sin
  intercambio ni artesanía (`busy`), nivel 30 a 200 (`level`), signo de compañero en la mochila con cantidad 1 (`invalid`, `notFound`);
  después llama a `useItemIntent` con cantidad 1 (`OU<guid>|||1`).
- Intención registrada en `intents/types.ts`, `intents/index.ts` y exportada en `game-core/src/index.ts` (bloques marcados «Sprint 29 (T7)»).
- `spells/spellInfo.ts`: los hechizos 27242 a 27265 no tienen `i.up` en `lang.spells` ni cuadro en `spellicons/up`; ahora devuelven
  icono de fichero `demonis/images/sorts/compagnons/<id>.webp` (existe en `assets-out`). Sin esto la barra de hechizos del compañero
  salía sin iconos.
- `packages/ui/src/hud/CompanionBadge/*`: insignia de 32×32 con el icono del signo (activo; si no hay activo, el primero, apagado en
  gris), globo con el nombre y «Activo» (o «Sin compañero activo»), clic que abre hacia arriba un menú con los signos («Desactivar» en el
  activo, «Cambiar» o «Activar» en los sellados). Si el cambio no se puede hacer (en combate, nivel fuera de 30 a 200, intercambio) las
  filas salen deshabilitadas con el motivo. Sin signos no se pinta. Montada en el `Banner` con la prop opcional `companion`
  (hueco `.companionSlot`, a la derecha del nombre) y cableada en `apps/desktop/src/renderer/hud/ActiveHud.tsx`.
- Icono elegido: el del propio signo, `assets-out/items/24-64.webp` (atlas de objetos tipo 24, gfx = plantilla 172944 a 172951), resuelto
  con `useItemIconResolver`. Se ve en las capturas: un porta-signo con una calavera.
- Textos en `packages/ui/src/i18n/es.json` (`hud.companion*`).
- Escenario de combate grabado con `tools/bot/scripts/record-sprint29-companion.ts` y reproducido en
  `packages/game-core/test/scenarios/companion.test.ts`.
- Captura por réplica: `apps/desktop/e2e/visual/sprint29-companion.spec.ts` con `fixtures/scenarios/sprint29-companion-hud.jsonl`
  (las 97 primeras líneas reales del escenario de combate: la entrada al mundo de Dcuno con el signo activo).

## Lo que se vio en el combate

Grabación real (`SPAWN 31,2,2`, mapa 10298, Dcuno nivel 30 con el signo activo de Inferno):

- Activación fuera de combate: `ITEM 172944 1` y `useItem` del signo sellado; el inventario pasa a tener el 172945. El servidor Kotlin
  contesta en español («Compañero seleccionado : Inferno. Se unirá a los combates…», `FrigostQuestRuntime.kt:192`), no en francés
  como el Java.
- Tras `GS` el compañero entra solo: `GA;181;38;+226;1;0;-2;Inferno;13;1523^100;…` y `GA;999;38;GTL|38|-2|-1` (id -2, justo detrás
  del dueño en el orden de turnos).
- En su turno, antes de `GTS-2`: `SC`, `AB-2|Inferno|30|13|0|1523|0|0|0|`, `GM|+226;…`, `AI-2`, `Ow`, `As` (stats del compañero,
  629 PV), `SL27242~1~1;…;27247~1~6`, `Aa-2`, `SL` repetido y `XC0,3|`. Es la serie de `Fight.java:2025-2055` completa.
- La sesión del bot (núcleo del sprint 17) queda con `controlledId = -2`, `controlledInfo.name = "Inferno"`, `selectIsMyTurn = true`
  y los 6 hechizos del compañero en los huecos 1 a 6; `passTurn` manda `Gt` y llega `GTF-2`.
- Al acabar su turno vuelve el dueño: `SC`, `AB38|Dcuno|…`, `AI38`, `SL` propio, `Aa38`, `XC0,1|-2;`. Después juega el monstruo y en el
  siguiente turno de Dcuno el MJ manda `ENDFIGHT 1` (`GE`, `GC1`, vuelta al mapa).
- Escenario: 205 líneas (181 `in`). Envíos comparados del cliente: `YAC`, `YAM|-2`, `Gp298`, `GR1`, `Gt` (dueño), `Gt` (compañero), `GC1`.

Conclusión: el servidor sí da el control al dueño y el 17 lo cubre tal cual; T7 no necesitó tocar `fight/`.

## Restauración

`worldSnapshot` ya cubre `players`, objetos y, desde T1, `demonis_frigost_quest_state` y `demonis_frigost_receipt` (el cambio de
signo escribe un recibo `companion-sign-<guid>`). No hizo falta ampliarlo. El script compara una huella SQL antes y después:

```
ANTES / DESPUÉS
state    8  feb0c19c9c33ffb2832bbabf6e4ed480
receipt  9  03d6616b5f0b53fb954cbd0cd9c9c3f4
player   10  19709  2992  10298  314  b409d5c1cd54c26dc60b64efc8f6ed2b   (nivel, xp, kamas, mapa, celda, MD5 de objets)
huella SQL idéntica
```

`restoreWorld` paró y arrancó el game una vez (20 s). Los contenedores siguen arriba.

## Comandos

```
cd client && pnpm install
DOCKER_HOST=unix:///run/user/1000/podman/podman.sock pnpm exec tsx tools/bot/scripts/record-sprint29-companion.ts --snap-file=/tmp/s29t7.snap.json
  -> TURNO del compañero -2 (Inferno), hechizos 27242..27247; GRABADO scenarios/sprint29-companion-fight.jsonl 205 (181 in)
pnpm exec vitest run packages/game-core/test/frigost packages/game-core/test/scenarios/companion.test.ts packages/ui/test/hud/CompanionBadge.test.tsx
  -> 5 + 1 + 3 pasan
pnpm check
  -> Test Files 367 passed, Tests 3111 passed; biome sin errores (29 avisos, todos previos)
cd apps/desktop && pnpm exec electron-vite build && xvfb-run -a pnpm exec playwright test --project=ui sprint29-companion --update-snapshots
  -> 1 passed; capturas sprint29-companion-tooltip-ui-linux.png y sprint29-companion-menu-ui-linux.png (miradas)
xvfb-run -a pnpm exec playwright test --project=ui hud sprint27-plus-menu sprint28-prestige sprint29
  -> 7 passed, 6 failed (ver abajo)
```

Tests nombrados: `selectActiveCompanion finds active sign`, `toggleCompanion refuses in fight` (`test/frigost/companions.test.ts`),
`CompanionBadge hidden without signs` (`packages/ui/test/hud/CompanionBadge.test.tsx`) y `companion turn is controlled by the session`
(`test/scenarios/companion.test.ts`): pasan.

## Capturas

- `sprint29-companion-tooltip`: banner con la insignia a la derecha de «Dcuno», borde naranja, globo «Inferno / Activo».
- `sprint29-companion-menu`: menú hacia arriba con una fila «Inferno ... Desactivar» (el personaje real solo tiene el signo activo).
- Capturas existentes del banner: fallan `hud.spec.ts` (`hud-world`, `hud-empty-bar`, `hud-actor-menu`) y `fightHud.spec.ts` (3), con
  un 2 a 3 % de píxeles distintos en los filtros del chat, los mensajes del chat y los iconos de los botones de menú. La zona de la
  insignia no cambia: esos escenarios no tienen signos y la insignia no se pinta. Es una deriva previa, ajena a T7, así que no se
  regeneraron. Pendiente para quien lleve la revisión visual (T11 o la final).

## Desviaciones y decisiones (impacto bajo)

- La insignia sigue visible en combate (el compañero activo sigue siendo información útil), pero su menú sale deshabilitado con «No se
  puede cambiar en combate». El texto del sprint no dice qué hacer en pelea.
- Con signos pero sin activo, la insignia se pinta apagada con «Sin compañero activo» en lugar de ocultarse (el sprint solo pide ocultarla
  sin signos).
- `companionSigns` ignora signos fuera de la mochila o con cantidad distinta de 1, como el servidor.
- `fixtures/scenarios/sprint29-companion-hud.jsonl` es un recorte del escenario real, no una grabación aparte.
- No se grabó golden propio del `OU` del signo: no hay paquete nuevo (`OU`, `OAKO`, `OR`, `cs` ya tienen los suyos).
- Al matar Electron huérfanos con `pkill -f client/node_modules/.pnpm/electron` el patrón no llevaba la ruta del worktree; pudo
  alcanzar Electron de otras tareas en ese momento. Después solo se comprobó por la ruta de este worktree (ninguno).
