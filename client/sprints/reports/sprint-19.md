HECHO

# Sprint 19: Héroes I

Estado: **HECHO** (22-oct-2026). Hechas T1 a T9, la integración del panel en la app (`s19_merge`) y la
revisión final (`s19_final`, Opus 5.5) con una ronda y dos hallazgos corregidos. Los cuatro criterios de
aceptación pasan.

**Dependencias.** 15 y 16 en `HECHO`; 03, 04 y 12 en `PARCIAL` solo por la comparación con el cliente Flash.
El usuario autorizó el 21-oct-2026 empezar los sprints en esas condiciones.

| Tarea | Ejecutor | Commits | Estado |
|---|---|---|---|
| T1 contrato del módulo Héroes | `s19_t1` (Opus 5.5) | `main`, `ba4b078` | HECHO |
| T2 `HeroesManager` | `s19_t2` (Sonnet 5.5) | worktree, `83680b7` (merge `a6a490d`) | HECHO |
| T3 eventos y datos de tarjeta | `s19_t3` (Sonnet 5.5) | worktree, `a9c4cba` (merge `2eacb31`) | HECHO |
| T4 persistencia y atajos | `s19_t4` (Sonnet 5.5) | worktree, `9a9645f` (merge `1f88aed`) | HECHO |
| T5 secretos, lanzador y e2e de tres cuentas | `s19_t5` (Sonnet 5.5) | worktree, `fb4d8d8` (merge `b3ccfb4`) | HECHO |
| T6 atajos, foco y audio | `s19_t6` (Sonnet 5.5) | worktree, `01c2f72` (merge `374412f`) | HECHO |
| T7 `HeroesHost` y cambio de héroe | `s19_t7` (Opus 5.5) | worktree, `69a3524` (merge `08a0c64`) | HECHO |
| T8 panel, pestaña Equipo y tarjetas | `s19_t8` (Opus 5.5) | worktree, `de02cf1` (merge `3458181`) | HECHO |
| T9 Atajos, diálogo de cuenta y equipos guardados | `s19_t9` (Sonnet 5.5) | worktree, `cab1d2a` (merge `48cf125`) | HECHO |
| Montaje del panel en la app | `s19_merge` (Opus 5.5) | `main`, `7676eb1` | HECHO |
| Revisión final | `s19_final` (Opus 5.5) | `main`, `178fff2` | HECHO |

T7 a T9 no tuvieron revisor por tarea aparte: el orquestador miró sus capturas, y `s19_final` revisó la
integración con los e2e en vivo.

## T1: contrato

`packages/game-core/src/heroes/types.ts`, esqueletos y `docs/heroes.md` con el diagrama de llamadas, los
invariantes I1 a I7, las firmas por tarea y las desviaciones D1 a D9. Ampliaciones de C4 y C8 en
`docs/CONTRACTS.md`. Intención `heroesEnable` → `YHQE1` (`GameClient.java:406` en la 1.8.102; el sprint
citaba `:392`, de la versión anterior). No hay golden de `YHQE1` porque el oráculo grabó el Flash sin
modo Héroes: lo cubren `emit-cases.ts`, el test de la intención y el e2e de T5, que demuestra que el
servidor lo acepta.

## T2: `HeroesManager` (test primero)

En rojo, contra el esqueleto: `Tests 55 failed (55)`, todos con `Error: not implemented` en
`createHeroesManager src/heroes/manager.ts:11:9`. En verde: 55 de 55, con los 22 nombres exactos y un test
por condición de descarte de `receive`. Las reglas se comprobaron frente a la tabla del sprint y frente a
`session-manager.cjs`.

## T3: eventos y tarjeta (test primero)

En rojo: 9 de 9 con `not implemented`. En verde: 9 de 9. El escenario `ui-pregame.jsonl` da exactamente
`character` (id 38, Dcuno, clase 8, nivel 1) y `world` (mapa 10298). `Ow` ya estaba implementado, así
que no hizo falta un parser nuevo. El nombre de la clase se lee de `G[id].sn`, como el banner, y no de
`.n`.

## T4: persistencia y atajos (test primero)

En rojo: `24 failed (24)`. En verde: 24 de 24. `settings are not keyed by session` recorre las
`STORE_KEYS` de C2 y espía `heroesStore`. Con una sola sesión disponible, `cycle` la vuelve a
seleccionar, igual que `comfort-settings.cjs:13`.

## T5: secretos, lanzador y e2e

`secrets.ts` ya cumplía el contexto desde el sprint 03; solo se renombraron o añadieron sus dos tests.
Para que un `opener` que resuelve tarde no cierre una conexión más nueva de la misma fila, se amplió el
contrato a `closer(id, epoch)` (D9).

Registro de aperturas al login del e2e (reloj del arnés):

```
aperturas t=[1, 753, 1505] ms   separaciones [752, 752]
YHT|<uuid>|read -> YHT|<uuid>|{   [16, 1, 1] ms
revisión final: t=[2, 753, 1504] (751 ms); YHT [33, 2, 4] ms
```

El caso negativo (`dctest3` con contraseña errónea) termina en `AlEf` con `connection-error`. No hay
segundo intento contra el login, y `h1` y `h2` siguen en el mundo.

## T6: atajos, foco y audio

`routeAudio`, `audioGate` (sin `AudioManager` hasta el sprint 30), `useHeroShortcuts` en fase de captura
y `focusWorld` sin eventos de ratón. Mientras la pestaña Atajos graba una combinación, los atajos se
suspenden (lo añadió `s19_merge`, con un test que falla si se quita la suspensión).

## T7: `HeroesHost`

`main.tsx` sigue creando `h1` en `idle`. El controlador la adopta con `attachPrimary()`, y el login se
sigue haciendo a mano por las pantallas del sprint 15. Con el modo Héroes apagado, la app solo gana
`Alt+H`, el botón «Héroes», `data-active-session="h1"` y el `tabindex` del canvas.

El host no llama a `showSession` directamente: pone la sesión activa en el registro y `WorldHost`, que es
la única vista, hace un `showSession` por cada cambio (`docs/heroes.md` §9).

Cifra del cambio de héroe: `showSession` tarda de 0,6 a 7,6 ms y la escena está lista en 4 a 35 ms, en
varias pasadas. El contador de `Transport.send` por sesión no cambia en ninguno de los cambios.

## T8 y T9: panel

Componentes en `packages/ui/src/heroes/`. Se añadieron al sistema de diseño `Collapsible`, la variante
`slim` de `Gauge` y `Select`, cada uno con su historia y su captura de catálogo.

Capturas en `apps/desktop/e2e/visual/heroes.spec.ts-snapshots/`:
- `heroes-panel-team`, `heroes-card-states` y `heroes-panel-disabled`;
- `heroes-shortcuts`, `heroes-account-dialog` y `heroes-compositions`.

Diferencias aceptadas frente a `Demonis/docs/screenshots/mode-heros.png`:
- una columna de 440 en lugar de dos (pregunta 3);
- el retrato es el icono de clase (pregunta 4);
- el subtítulo muestra servidor y clase por su nombre;
- la línea de estado usa los textos del gestor;
- el botón cerrar es el redondo de la ventana v9;
- los iconos de PV, energía, pods, kamas y chincheta son SVG propios.

## Montaje en la app (`s19_merge`)

- `HeroesPanelView.tsx` conecta el panel con el gestor, el lanzador, `heroesStore` y `dc.secrets`.
- `restoreRows.ts` recrea cada fila guardada en su propio hueco.
- `heroSecrets.ts`: la contraseña sin «Recordar» vive solo en memoria y sirve para una conexión.
- El botón «Héroes» va el primero en `MenuButtons`.
- El panel va en `hudWindows`, no en `hud-right`: ese hueco está recortado y el panel ocupa 440×800
  sobre el mundo y el banner.
- Capturas regeneradas solo por el botón nuevo, en una zona de 42×44 en (774, 628): `hud-world`,
  `hud-empty-bar`, `hud-empty-chat`, `fight-hud-placement`, `fight-hud-turn-mine` y
  `fight-hud-turn-other`.
- `hud-actor-menu` cambia además porque «Desafiar» sale habilitado desde el sprint 18. Antes pasaba
  por la tolerancia del 1 %.

## Revisión final

1. **Un `heroes.*` inválido se acababa sobrescribiendo.** Ocurría con el modo activo, al sincronizar el
   roster (`persistence.ts:540`). Ahora una clave que falló al cargar no se escribe en toda la sesión.
   Test `heroesStore: keeps an invalid file after load`, en rojo antes del arreglo.
2. **«Conectar este equipo» ignoraba el personaje de la composición.** Ahora
   `connectTeam(profileKeys, expectedCharacters?)` lo pasa, como `team-compositions.cjs::activate`.
   Test `launcher: connectTeam passes the composition character over the saved slot`, en rojo antes.

Los 71 checks nombrados existen y pasan. Algunos se forman con `describe` más `it`, y el e2e de tres
cuentas se llama `sprint19: three accounts enter the world with YHQE1`. El test de secretos está en
`apps/desktop/test/main/secrets.test.ts`.

## Comandos y salida

```
pnpm check                                          # 234 ficheros, 1598 tests, exit 0
pnpm exec vitest run --project e2e sprint19         # 2 passed
pnpm exec playwright test --project=ui sprint19     # 1 passed
pnpm exec playwright test --project=ui heroes       # 6 passed
pnpm exec playwright test --project=ui hud          # 4 passed (+3 de fightHud)
node sprints/_decisiones.cjs . --check              # docs/decisions.md al día
```

Tras la revisión final, la primera pasada del e2e de tres cuentas falló a los 1,9 s, justo después de otra
tanda con las mismas cuentas (el login aún no las había soltado: problema conocido, ya visto en los
sprints 15 y 18). La repetición dio 2 passed. `docker inspect demonis-game` marca `OOMKilled=true` con
exit 143 y la hora del `docker compose stop`, y las pruebas posteriores pasan. Parece un falso positivo
de podman al parar.

## Desviaciones del contrato

D1 a D9 en `docs/heroes.md` §7. Las principales:
- `HeroRow.lastError` y `HeroCard.phase` para la tarjeta;
- `closer(id, epoch)`;
- `heroesStore` con tres claves (C2 no tiene una cuarta);
- `connectTeam` con personajes opcionales;
- `useHeroCards(ids)` además de `useHeroCard`;
- `settings.heroes.enabled` para recordar el modo entre arranques.

## Dudas abiertas

Provisionales de impacto bajo, en la tabla del sprint y en `docs/decisions.md` (19.5 a 19.8):
- 19.5: el modo se recuerda en `settings.heroes`;
- 19.6: la contraseña sin «Recordar» sirve para una conexión;
- 19.7: la principal queda fuera de «Conectar el equipo»;
- 19.8: el `opener` resuelve al entrar en el mundo o al esperar al usuario.

Para que lo vea el usuario: el icono del botón «Héroes» (tres figuras) es diseño propio, sin maqueta.

## Pendiente

- No hay e2e del flujo real de `AccountDialog` con `safeStorage` en Electron: el e2e añade `dctest2` con
  `window.__dcHeroes`. Lo cubren los tests de `heroSecrets` y de los componentes.
- Capturas de Windows y macOS: se generan cuando se trabaje en esas plataformas (regla 10).
- Mejoras opcionales de la revisión, que no abren ronda:
  - `parseComposition` recorta los nombres de más de 60 caracteres, mientras que el original los
    rechaza;
  - `cleanControls` rechaza un objeto sin `slots`, mientras que el original toma los valores por
    defecto;
  - «Conectar este equipo» incluye la principal.
