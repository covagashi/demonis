# Sprint 49: gremio, casas y monturas

**Estado:** HECHO (10-nov-2026; informe en `reports/sprint-49.md`). Redactado el 10-nov-2026. Fase W11. **Depende de:** nada (sale del sprint 47,
tareas T3 y T7).
**Ejecutor:** OPUS para la defensa de recaudadores (T2), que cruza gremio y combate; SONNET para el
resto.

## Objetivo

Terminar la ventana del gremio tal como la tiene el Flash (cercados, casas, recaudadores con
defensa y la ficha del miembro con rango y XP) y cerrar lo que queda de casas y monturas.

## Reglas

Las del sprint 47 (`sprint-47-paridad-completa.md`, «Reglas») y las del sprint 48. `AS2/` abrevia
`client/.pipeline-cache/loader_as/scripts/__Packages/dofus/`.

## Lectura

- `../docs/backlog.md`, filas H37, H40, H49, H61 y H67.
- `../docs/parity/review.md`, filas de `panels/guild`, `panels/house`, `panels/mount` y `panels/park`.
- Servidor: `../../server/game/src/game/handler/GuildPackets.kt`, `HousePackets.kt`,
  `../../server/game/src/entity/Collector.kt` (`parseAttaque`, `parseDefense`),
  `../../server/game/src/entity/mount/Mount.kt`.
- Cliente: `packages/ui/src/panels/guild/GuildPanel.tsx`, `packages/game-core/src/reducers/guild.ts`,
  `packages/ui/src/panels/house/`, `packages/ui/src/panels/mount/`.

## Tareas

- **T1. Cercados y casas del gremio (H37).** Pestañas «Cercados» y «Casas» (`gIF`, `gIH`, ya con
  parser y reducer), con teletransporte `gf<id>` y `gh<casa>|<instancia>`. Ventana de derechos de
  la casa para el gremio (`hG`, AS2: `graphics/gapi/ui/GuildHouseRights.as`). AS2:
  `graphics/gapi/controls/GuildMountParkViewer.as`, `GuildHousesViewer.as`.
- **T2. Recaudadores: defensa, retirada y aviso (H37).** Botones «Defender» (`gTJ`) y «Retirar»
  (`gF`) en la pestaña Recaudadores, con el derecho que pida el Java. Aviso de ataque (`gA`, `gT`)
  en el chat y en la pestaña, con la cuenta atrás. Lista de atacantes y defensores (ya en el
  reducer, `collectorFights`). AS2: `graphics/gapi/controls/TaxCollectorsViewer.as` y su carpeta.
  Prueba real: colocar un recaudador con `dctest1` y atacarlo con otra cuenta (el sprint 40 deja
  atacar recaudadores, pregunta 1 firmada el 5-nov).
- **T3. Ficha del miembro (H37).** Rango en un desplegable y porcentaje de XP editable en la
  ficha, además de los derechos (`gP`). Hoy `setMemberProfile` reenvía el rango y la XP sin
  cambiarlos (`GuildPanel.tsx`). AS2: `graphics/gapi/ui/GuildMemberInfos.as`.
- **T4. Cabos de las mejoras (H61).** Al pulsar un hechizo del recaudador se abre su ficha, como
  `SpellInfos` en el Flash. Captura real en `fixtures/golden/guild/` de `gBp` y `gb` con puntos
  (truco en `../docs/TESTING.md`: subir `capital` en la tabla de gremios, reiniciar el game y
  devolverla al acabar). Decidir y anotar si el «+» sin puntos se esconde (Flash) o se queda gris.
- **T5. Montura (H40 y resto de H67).** Árbol genealógico desde la lupa del visor (AS2:
  `graphics/gapi/ui/MountAncestorsViewer.as`), pods de la montura en el intercambio (`Ew`) y
  quitar objetos del cercado (`Ro`). Nivel y sexo en los certificados del cercado.
- **T6. Dueño sobre la puerta (H49).** Etiqueta del dueño al pasar sobre la puerta de una casa.

## Comprobaciones

- `pnpm check` en verde; goldens de `gf`, `gh`, `hG`, `gTJ`, `gF`, `gA`, `Ew`, `Ro`.
- Bot: teletransporte a la casa y al cercado del gremio; ataque y defensa de un recaudador con
  tres cuentas.
- `pnpm test:ui` con las pestañas nuevas.
- H37, H40, H49 y lo que queda de H61 y H67 marcados `RESUELTO`.

## Preguntas abiertas

1. El «+» de las mejoras sin puntos: esconderlo como el Flash o dejarlo gris con el motivo. Impacto
   bajo: provisional, gris (es la regla del resto del panel); se anota en `../docs/decisions.md`.
