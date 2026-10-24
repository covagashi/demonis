# Sprint 26, T8: e2e del taller moderno de forjamagia

Estado: HECHO. Ejecutor: Sonnet 5.5 (s26_t8). Fecha: 24-oct-2026.

## Entregable

`tools/bot/e2e/sprint26-fm.e2e.ts`, test `sprint26 modern fm`, contra el Docker de `server/` con `dctest1`/Dcuno (MJ y jugador).

Flujo (solo van a mano `LJOB`, `XPJOB`, `ITEM` y `TP` de la consola admin):

1. Preparación: oficio 62 nivel 10 (`XPJOB 62 1911`), `ITEM 8124` (cinturón), una Rune Cha (1525) llevada al banco del banquero 100 del mapa 1674 con `talkTo`, `answer` y `planTransfer`/`createBatchRunner` (sprint 22), y después `ITEM 1525 3` en la bolsa.
2. `tp` al mapa 10881 celda 298, `useObject{cell:313, skillId:164}` → `ECK3` → `fmRead` → `phase:"ready"` con el cinturón en `equipment` y `runes` = Cha `{inventory:3, bank:1}`.
3. `fmSelectObject` y `fmSelectRune`; `fmAttempt` → `confirmed` (`seq` = `ready.seq + 1`), quedan `{inventory:2, bank:1}`.
4. `fmSeriesStart` con `attachFmSeriesDriver(a.session, a.clock)` real: 3 intentos más, `series.done = 3`, `stopReason:"exhausted"`, y la runa desaparece de `runes` (el servidor deja de listarla al agotarse).
5. En el registro de paquetes: los 4 `YFM|C` salen con `seq` `ready.seq+1 … +4` consecutivos; 4 respuestas `confirmed`, ningún `refused`, `outcome` en {SC, SN, EC} y `source` = `inventory, inventory, inventory, bank`.
6. `fmClose`: `YFM|X|<s>` sale antes que `EV`; llega `EV` y `fm` y `exchange` quedan en `null`.
7. `closeTeam` (`resetCharacter`), `restoreWorld` y `worldChanged(snap) === false`.

## Comandos y salida

```
cd server && docker compose up -d        # game listo en un minuto (logs con «Server is ready»)
cd client && pnpm test:e2e sprint26
  sprint26: latencia confirmed (ms) [61,55,50,51]; outcomes SC,SN,SC,SC
  restoreWorld: Dcuno cambió; paro demonis-game
  restoreWorld: restaurado en 17.3 s
  ✓ sprint26 > sprint26 modern fm  48387ms
  Test Files  1 passed (1)   Tests  1 passed (1)
pnpm check                               # exit 0; 336 ficheros, 2777 tests
docker compose stop                      # contenedores parados
```

Primer intento: falló una sola aserción de mi propio test (esperaba `{inventory:0, bank:0}` para la runa agotada y el servidor ya no la lista; `runes` queda vacío). Corregida. El cliente (T4 y T5) se comportó bien en todo.

## Tiempos medidos (pregunta abierta 4)

Tiempo entre enviar `YFM|C` y recibir su `confirmed` (reloj del registro del bot, en localhost): **61, 55, 50 y 51 ms** (el último, con la runa del banco, 51 ms). Es unas 100 veces menos que el reenvío de 5 s y unas 300 veces menos que el plazo de 15 s. El test exige que el máximo sea menor de 5 s, así que ningún intento de la serie provocó un reenvío. En remoto se suma la latencia de red, pero el cálculo del servidor es de decenas de milisegundos: los plazos de 5 s (`FM_RESEND_MS`) y 15 s (`FM_TIMEOUT_MS`) son holgados y se pueden dejar como están. La serie entera de 4 intentos dura unos 160 ms.

El test completo tarda unos 48 s, de los que unos 17 s son `restoreWorld`, que para y arranca el game.

## Observaciones y desviaciones

- La sesión moderna sobrevive al cierre del taller (T1): el test lee `seq` del `ready` y no supone 0. No se probó cerrar y reabrir dentro del e2e (la sesión de Dcuno es nueva en cada corrida porque `restoreWorld` reinicia el game).
- `runes` ya no contiene la entrada de la runa cuando se agota en bolsa y banco; los consumidores (T6) no deben suponer una fila con cantidad 0. No es un fallo del servidor ni del cliente.
- El e2e lanza `fmRead` a mano tras `ECK3` (la UI lo hará al ver `phase:"opening"`, como indica el informe de T4 y T5).
- No se tocó `server/` ni `docs/server-issues.md`: el e2e no destapó ningún fallo del servidor ni del cliente.
- Dcuno ya llevaba otro cinturón (512235); `equipment` trae los dos y el test selecciona el 8124 dado por `ITEM`.
- Entorno: `assets-out` enlazado sin versionar al checkout principal.
