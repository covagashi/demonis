# Sprint 62: cierre de la fase W12

**Estado:** HECHO (20-nov-2026; informe en `reports/sprint-62.md`). **Depende de:** los sprints 54 a 61. **Ejecutor:** orquestador
Fable, en directo, abierto por heurística («continua») al no quedar sprint planificado.

## Por qué

Los sprints 54 a 61 cerraron la interfaz flotante, el móvil y el rendimiento del cliente web. Lo que
sigue abierto en la hoja de ruta (VPS del 43 y pago real del 42) espera a enero de 2027, y lo que queda
en los sprints 54 y 55 son pasadas a mano en dispositivos reales que no se pueden hacer desde la Ally.
Antes de dejar el cliente parado conviene una verificación completa con la rama al día, poner los
documentos de la fase al día y limpiar el ruido del repositorio que dejaron las pruebas contra el Docker.

## Tareas

- **T1.** Ruido del repositorio: los resultados de Gladiatrool que el game escribe al aplicar un combate
  (`server/game/gladiatrool/outcomes/<fecha>/applied/*.json`) estaban versionados desde el S05c y cada
  pasada contra el Docker dejaba decenas de ficheros nuevos sin seguir. Se ignoran (queda el `.gitkeep`)
  y se quitan del índice los 45 que había. Los `._*` de macOS se ignoran junto al `.DS_Store`.
- **T2.** Documentos de la fase: la fila W12 de `docs/hoja-de-ruta.md` abarca del 54 al 61; las filas
  del 54 y del 55 en `README.md` dicen solo lo que falta de verdad (dispositivos reales); la sección
  «Revisión de la interfaz (9-nov-2026)» de `docs/backlog.md` se marca resuelta tras comprobar que cada
  punto se hizo en los sprints 48 a 53.
- **T3.** Verificación completa con la máquina en uso por otra sesión (Godot): `pnpm check`,
  `pnpm test:ui -- --trace off`, los e2e del bot contra el Docker (`pnpm bot setup && pnpm test:e2e`) y
  `browsers.mjs` con Chromium y Firefox. Lo que falle por la carga se repite con la máquina tranquila.
- **T4.** Cierre: informe en `reports/sprint-62.md`, filas de `README.md` y de `../docs/decisions.md`,
  commit y push.
- **T5** (añadida el 20-nov-2026 al correr la T3). E2e del bot que fallaban por el estado de la base del
  Docker, anotados en `docs/backlog.md` («Sprint 36») desde el 4-nov: `dctest1` tiene un segundo
  personaje que no se toca (`Tinstastaand`), así que los equipos del lanzador de Héroes pasan el id de
  Dcuno como `expectedCharacters` (`sprint19`, los cuatro `sprint20`); `LEVEL` del servidor solo sube
  (`CommandAdmin.kt`), así que `sprint21` espera nivel 100 o más; `sprint23` deshace por el protocolo
  el gremio previo de Dcuno antes del flujo (la foto lo devuelve al final); y `give` de `sprint24`
  acepta que el servidor amplíe una pila existente (`OQ`) en lugar de crear otra; `sprint44` borra antes
  los combates del día entre Dcdos y Dctres (la liga no empareja más de 3 veces al día a la misma pareja)
  y Dcuno libera la casa 641 para que `sprint24` pueda comprar la 68. En la tanda seguida, además:
  `enterWorld` reintenta cuando el game cierra sin código nada más abrir, `sprint19` admite 10 ms de
  margen en el espaciado antiflood y `sprint21` tiene plazo propio de 180 s. Este sprint autoriza
  esos cambios de expectativas (regla «no arreglar un test cambiando lo que espera, salvo que el
  sprint lo diga» de `AGENTS.md`).

## Comprobaciones

- `pnpm check` en verde.
- `pnpm test:ui -- --trace off` en verde (capturas sin cambios).
- `pnpm test:e2e` contra el Docker en verde (los 26 ficheros, sueltos o seguidos; T5).
- `browsers.mjs --browsers chromium,firefox` en verde.
- `git status` limpio tras una pasada contra el Docker.
