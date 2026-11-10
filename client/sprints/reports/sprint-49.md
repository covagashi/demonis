# Informe del sprint 49: gremio, casas y monturas

**Estado:** HECHO (10-nov-2026). Ejecutor: Opus 5.5 (orquestador e implementación de las seis tareas, sin
subagentes: todas tocan la ventana del gremio, el estado de casas y monturas y el i18n).

## Qué se hizo

Capturas reales con el bot contra el Docker (`tools/bot/scripts/record-sprint49.ts`, pasos `boosts`, `house`, `farm` y
`collector`). El script sube el gremio 2 a nivel 10 y 20 puntos con el game parado, graba, restaura el mundo y devuelve
la fila del gremio: `fixtures/golden/guild/{boosts-points,house,farm,collector-defense}.jsonl` y
`fixtures/golden/mount/pods.jsonl`.

- **T1. Cercados y casas del gremio (H37).** Pestañas «Cercados» (`gIF`, con las monturas que crían troceadas en `herd`)
  y «Casas» (`gIH`), pedidas al abrirlas, con «Ir» (`gf<mapa>`, `gh<casa>`; la casa solo con el derecho de
  teletransporte, como el Flash). `gUT`/`gUF` (`guild.openTab`) abren el gremio en esa pestaña (`social.guildTab`).
  Casa de gremio (`HouseGuildRights`, `GuildHouseRights.as`): pide `hG`, comparte o deja de compartir (`hG+`, `hG-`) y
  manda la suma de derechos (`hG<n>`); se abre con un botón de casa dentro de la casa propia (decisión 49-5).
  Prueba real: Dcuno entra en la 641, `hG641`, `hG+` da `hG641;Jajajaja;…;0`, `hG426`, `gIH+641;Dctest1;6,-18;0;426`;
  `gh641` sin poción da `Im1137` y con la 8883 lleva al interior. Compra del cercado 4216 para el gremio (`RD`, `Rb`,
  `Rp`), `gIF1|4216;3;3`, `gf4216` sin poción `Im1159` y con la 9035 al cercado.
- **T2. Recaudadores (H37).** `GuildCollectorsPane`: nombre del lang `names`, zona, estado, quién lo puso, cuenta atrás
  de la colocación (`timer` y el reloj de la sesión), defensores con plazas y atacantes, «Defender»/«Dejar la defensa»
  (`gTJ`/`gTV`, solo en espera de combate; apuntarse a otro deja el anterior) y «Retirar» (`gF`, con confirmación y el
  derecho «Poner un recaudador»). `gA` (`guild.collectorAlert`) y `gT` tipado van al chat del gremio con los textos del
  lang (`TAX_ATTACKED` y compañía); el de ataque es un enlace que abre la pestaña (`openGuildTab`).
  **Servidor arreglado** (decisión 49-2, `docs/server-issues.md`): `gTJ`/`gTV` nunca encontraban el recaudador (id a
  base 36 releído en decimal) y `gITP-` llevaba el id de quien lo recibe. Prueba real: Dcuno coloca (`gTSo,5|10298|…`),
  Dcdos ataca (`GA909-10000`), llegan `gITM` en estado 1, `gITp`, `gITP` y `gAAo,5|.|-1|2`; `gTJ` da `gITP+`, `gTV` da
  `gITP--10000|12`, Dcuno vuelve a apuntarse y entra en la pelea (`GJK2`); Dcdos abandona, gana el recaudador y Dcuno lo
  retira (`gTRo,5|…`).
- **T3. Ficha del miembro (H37).** `GuildMemberSheet`: rango en desplegable, % de XP (0 a 90) y derechos sobre un
  borrador, «Guardar» manda un solo `gP` y «Cancelar» lo deshace; dar el rango de líder pide confirmación
  (`DO_U_GIVERIGHTS`). Las reglas de quién toca qué son las del Java.
- **T4. Mejoras (H61).** El nombre de cada hechizo del recaudador abre `SpellSheetWindow` (niveles 1 a 5, coste,
  alcance, críticos y efectos). El «+» sin puntos sigue gris con el motivo (decisión 49-1). Captura real de `gBk`, `gBp`
  y `gb452` con puntos (20 a 10, 9 y 4).
- **T5. Montura (H40, H67).** Árbol genealógico (`MountAncestorsWindow`, 14 antepasados más la montura, decisión 49-7)
  desde la lupa del retrato. `Ro` (`removeParkObject`): el clic en un objeto de crianza del cercado del gremio abre
  «Retirar»; `GDO+<celda>;0;0` quita el objeto. Certificados del cercado con raza, sexo y nivel tras pedir su `Rd`
  (decisión 49-6). Prueba real: `OU<guid>||169` pone la 7590 (`GDO+169;7590;1;100;100`), `Ro169` la devuelve a la bolsa
  y llega `GDO+169;0;0`; `ER15` da `Ew0;524`.
- **T6. Dueño sobre la puerta (H49).** `HouseDoorLayer`: al pasar el ratón por una puerta (`H.d[mapa].c<celda>`) fuera
  de pelea se pinta `HouseTag` con el dueño, el gremio o «En venta».

## Comprobaciones

```
pnpm exec tsx tools/bot/scripts/record-sprint49.ts
  5 capturas grabadas (boosts-points 9 líneas, house 67, farm 65, mount/pods 6, collector-defense 133)
pnpm check
  Test Files 471 passed (471), Tests 3972 passed (3972)
pnpm test:golden
  11 passed
pnpm parity
  432 filas; 283 ok, 45 sinGolden, 0 falta, 104 excluido, 0 desconocido
pnpm --filter @dc/web exec playwright test --project=ui sprint49
  6 passed (capturas nuevas revisadas una a una)
pnpm test:ui
  catálogo: 93 passed; Playwright: 133 passed, 6 failed (ver «Arreglado de paso»); tras arreglarlas, esas 8 specs en verde
```

Tests nuevos: `packages/protocol/test/packets/sprint49.test.ts`, `packages/game-core/test/state/sprint49.test.ts`,
`packages/ui/test/panels/Sprint49.test.tsx` y la spec `apps/web/e2e/visual/sprint49-guild.spec.ts`. Instantáneas
regeneradas tras mirar el diff: `bot-enter` y `bot-enter.golden` (campos nuevos `guildTab`, `houseGuild` y `ownedHouses`).
Fuera de `exclusions.json`: `gA`, `gF`, `gT`, `gU`, `gf`, `gh`, `hG`, `Ew` y `Ro`.

## Capturas

`apps/web/e2e/visual/sprint49-guild.spec.ts` (réplica sin servidor): cercados abiertos por `gUF`, casas por `gUT`,
recaudadores desde el enlace del aviso de ataque (cuenta atrás enmascarada), ficha del miembro, ficha de hechizo del
recaudador y árbol genealógico.

## Arreglado de paso

- `test:ui`: `sprint24-mount` (lleva ya el botón «Árbol genealógico»), las cuatro de `sprint30-options` (pie con
  «Cambiar de personaje» y «Desconectar» del sprint 47, `64d869fe`, sin regenerar) y `sprint27-plus-menu` (siete entradas
  desde «Peleas», `8d52e88c`; la spec esperaba seis). Capturas regeneradas tras revisarlas. En el pie de Opciones la nota
  «Los cambios se aplican al momento» quedaba en cinco líneas; arreglado después del cierre (10-nov): va junto al título
  de la sección y las cuatro capturas de `sprint30-options` están regeneradas.
- `record-sprint49.ts`: la primera pasada no devolvió la fila del gremio (mariadb escapa el tabulador); se devolvió a mano
  con el game parado y el script usa ya `#` como separador.

## Desviaciones

- El Flash manda `gTJ<id>|<defensor>` y `gh<casa>|<instancia>`; el servidor no los lee así y el cliente manda solo el
  id (decisiones 49-2 y 49-3).
- «Retirar» está en la pestaña (lo pide el sprint) y no en el menú del recaudador del mapa, que es donde lo pone el
  Flash (decisión 49-4).
- La casa de gremio se abre con un botón propio porque Demonis no manda `hI` (decisión 49-5).
- `gU` no tiene captura: lo mandan las pociones de casa y de cercado de gremio al usarlas desde el inventario.
- Sin captura del mundo de la etiqueta de la puerta (H49) ni de la casa de gremio: el escenario de réplica está en
  Incarnam, sin casas; los cubren los tests de `game-core` (`selectHouseAtDoor`, `selectIndoorHouse`) y de la interfaz.

## Pendiente

Nada. Los dos fallos del servidor que quedaban (`gITp+` sin atacantes y sin `gAS` al abandonar el atacante) se
arreglaron después del cierre (10-nov, `docs/server-issues.md`); `collector-defense` y `boosts-points` están regrabados.
