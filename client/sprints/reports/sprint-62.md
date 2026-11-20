# Informe del sprint 62: cierre de la fase W12

**Estado:** HECHO (20-nov-2026). Limpieza del repositorio, documentos de la fase al día y verificación
completa del cliente con la rama al día. Al correr la verificación salieron a la luz nueve e2e del bot
que fallaban por el estado de la base del Docker desde el 4-nov (T5, añadida): se arreglan en los tests
sin tocar los datos y la tanda completa de e2e queda en verde.

## T1: ruido del repositorio

Los resultados de Gladiatrool que escribe `GladiaOutcomes` al aplicar un combate
(`server/game/gladiatrool/outcomes/<fecha>/applied/*.json`) estaban versionados desde el S05c y cada
pasada contra el Docker dejaba decenas de ficheros nuevos sin seguir. Se ignoran en `server/.gitignore`
(queda el `.gitkeep`) y los 45 versionados salen del índice sin borrarse del disco. Los `._*` de macOS se
ignoran en la raíz.

## T2: documentos de la fase

- `docs/hoja-de-ruta.md`: la fila W12 abarca del 54 al 62 (del 56 al 61, fps, carga, texturas y memoria).
- `sprints/README.md`: las filas del 54 y del 55 dicen solo lo que falta de verdad (Safari a mano en un
  Mac; pasada a mano en iPhone y Android).
- `docs/backlog.md`: la sección «Revisión de la interfaz (9-nov-2026)» queda RESUELTO tras comprobar
  punto por punto que cada cosa se hizo en los sprints 48 a 53; `prestigeRefresh` se queda sin pantalla a
  propósito (el servidor manda `ZPR|S` solo).

## T3 y T5: verificación completa y e2e con la base sucia

`pnpm check` dio 7 fallos la primera vez, todos esperas de 5 s agotadas en tests de la interfaz mientras
los e2e corrían a la vez (carga media 17 en 16 núcleos); los siete pasan sueltos (67 de 67). La tanda de
e2e dio 10 ficheros en rojo; uno (`sprint17-fight`, duelo) era la carga y pasa suelto. Los otros nueve
fallaban igual con la máquina tranquila y eran estado de la base del Docker, ya anotado en
`docs/backlog.md` («Sprint 36: e2e que ya fallaban por TCP») desde el 4-nov:

| E2e | Causa | Arreglo (en los tests, sin tocar datos) |
|---|---|---|
| `sprint19` y los cuatro `sprint20` | `dctest1` tiene un segundo personaje (`Tinstastaand`, que no se toca) y el lanzador de Héroes deja la cuenta en `charPick` si no se le dice cuál | `primaryCharacter()` (`sprint20-support.ts`) pasa el id de Dcuno como `expectedCharacters` de `connectTeam`, lo que haría el cliente con el personaje guardado en el hueco; `playerIdByName` en `worldSnapshot.ts` |
| `sprint21-character` (2) | Dcuno está en nivel 200 (el `LEVEL 200` del `sprint28`) y `LEVEL 100` solo sube (`CommandAdmin.kt`, `if (perso.getLevel() < count)`) | Espera nivel 100 o más |
| `sprint23-social` | Dcuno conserva el gremio «Jajajaja» de pruebas anteriores y `CREATEGUILD` contesta «ya tiene un gremio» | `dissolveStaleGuild`: lo deshace por el protocolo antes del flujo; la foto, hecha antes, lo devuelve con sus miembros al final (comprobado en la base) |
| `sprint24-world` | No era el zaapi: Dcuno conserva la casa 641 de las pruebas del sprint 49 y el servidor no vende una segunda (`HouseManager.alreadyHaveHouse`, `Im132`). Además `ITEM` apila en una pila existente de harina (`OQ`) en vez de crear otra | `freeHouses` libera la 641 con el game parado (la foto la devuelve, comprobado); `give` acepta pilas ampliadas y las cuentas del taller son relativas |
| `sprint44-ghost` | La liga no empareja más de 3 veces al día a la misma pareja ni deja más de 5 defensas al fantasma, y Dcdos y Dctres ya habían peleado tres veces hoy en las pasadas anteriores | `clearLeagueFights` borra los combates de los dos últimos días entre los dos con el game parado (`LeagueService.refreshDay` solo relee la tabla al arrancar o al cambiar de día), en un `beforeAll` |
| `sprint19` (solo en la tanda seguida) | El espaciado antiflood de las aperturas al login salió en 749 ms en vez de 750: el estado `connecting` se apunta al abrir el socket, unos ms después del temporizador del lanzador | Margen de 10 ms en la comprobación |
| `sprint21-character` (solo en la tanda seguida) | El flujo entero del personaje pasó de los 60 s por defecto con el game lento (los reinicios del game tardaron de 28 a 240 s en las tandas) | Plazo propio de 180 s, como los demás e2e largos |
| `sprint11-map`, `sprint13-actors` (solo en la tanda seguida) | El game cierra la conexión sin código nada más abrirla cuando la cuenta del fichero anterior aún no se ha soltado | `enterWorld` reintenta una vez a los 2 s también en ese caso (antes solo con `AlEd`) |

Los cambios de expectativas los autoriza la T5 del sprint (regla «no arreglar un test cambiando lo que
espera, salvo que el sprint lo diga» de `AGENTS.md`). Tres causas quedan en el servidor y no se tocan:
`LEVEL` no baja niveles, el límite de una casa por cuenta y los límites diarios de la liga son reglas del
juego, no fallos.

## Comprobaciones

```text
pnpm check                                    516 ficheros, 4402 tests; los 7 que vencieron con la máquina
                                              a carga 17 pasan sueltos (67 de 67)
pnpm test:e2e (26 ficheros seguidos)          26 de 26 ficheros, 60 de 60 tests (35,9 min) en la tercera
                                              tanda; la primera dio 10 ficheros en rojo (T5) y la segunda 2
                                              (sprint19 por 1 ms y sprint21 por el plazo); cada e2e
                                              arreglado pasa también suelto
pnpm test:ui -- --trace off                   121 de Ladle y 188 de 188 (22,0 min); sin capturas cambiadas
browsers.mjs --browsers chromium,firefox      en verde (Chromium 153 con WebGL2 por Vulkan; Firefox 155
                                              sin WebGL sin ventana, como en el 57)
git status tras las tandas                    limpio salvo los cambios del sprint (sin outcomes nuevos)
```

Los `.gitignore` de la T1 se comprobaron con las tandas de e2e: el game escribió resultados nuevos de
Gladiatrool y `git status` no los enseña.

## Pendiente

- Safari a mano en un Mac (54) y pasada a mano en iPhone y Android (55): dispositivos reales.
- VPS y pago real (43 y 42): enero de 2027.
- La primera `pnpm check` con otra tanda pesada a la vez vence por los 5 s de los tests de la interfaz:
  medir con la máquina tranquila (ya anotado en los sprints 56 y 61).
