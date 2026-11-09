# Sprint 47: paridad completa con el Flash

**Estado:** EN CURSO (desde el 9-nov-2026). **Depende de:** nada.
**Ejecutor:** OPUS para las ventanas nuevas (gremio, mercante, peleas ajenas); SONNET para el
cableado de intenciones que ya existen y para los P2 con especificación cerrada.

## Objetivo

Que todo sistema del Flash de Demonis funcione en el cliente web. El usuario lo pide así
(9-nov-2026): el servidor es el mismo, convertido a Kotlin, y el cliente tiene que cubrirlo al 100%.
Anula la firma del grupo B del sprint 32 (`../docs/flash-retirement.md`, «Para firmar»): los
huecos diferidos dejan de estar diferidos.

## Por qué hay huecos

El servidor es una conversión mecánica del Java y tiene todos los sistemas. El cliente se
escribió desde cero, pantalla a pantalla, en los sprints 00 a 46. La auditoría del sprint 32
(`../docs/parity/review.md`) encontró 72 huecos; para sacar la `v1.0.0` se arreglaron los P0 y
el resto se aplazó con firma. Quedan los de `../docs/backlog.md`, apartado «Sprint 32: huecos de
paridad», más los de la revisión de la interfaz del 9-nov.

## Reglas

- Cada hueco se cierra con su paquete (parser, emisor, golden y test, regla 9 de `../AGENTS.md`),
  su intención, su pantalla y un test de interfaz.
- Al cerrar uno se marca `RESUELTO (fecha)` en el backlog y su prefijo sale de
  `exclusions.json`.
- Ningún botón queda deshabilitado con «Disponible en el sprint N»: o funciona o se quita
  (solo si el servidor no lo admite, con la cita del Java).

## Hecho (9-nov-2026)

- T1: expulsar en la colocación, «que el grupo me siga» (H62), volver a poner la receta, buscar
  en otras categorías del HDV, fichas y hechizos de cada héroe; quitados los botones muertos «Al
  taller», «Unirse» a un amigo y «Ver ficha» de otro jugador. Gestos y sentarse (H24).
- T2: H15 (cambio de personaje con `HS` y `#S`, y desconectar), H04 (olvidar hechizo).
- T3: H11 (crear gremio con emblema).
- T4: H20 (opciones de pelea), H18 (peleas del mapa: lista, luchadores, espectar, unirse).
- T6: H16 (carteles, libros, pergaminos y pistas; etapa `pnpm pipeline docs`).
- Servidor: dos `switch` con caída de caso mal convertidos (`fL` en PvM y `tpCim`).

Pendiente, en este orden: H19 (dibujar las espadas en su celda), H17, H21, H22, H23, H60, H64,
H25, H26, H12 y los P2. Además, **T10**: auditar el resto de caídas de caso del Java (un `case` con
cuerpo y sin `break` que sigue en el siguiente), porque la búsqueda de ramas vacías solo cubre
una forma del fallo.

## Tareas

- **T1. Cableado de lo que ya existe** (intención hecha, sin botón). `kickFromFight` en la
  colocación, `replayLastCraft` en el taller, `hdvSearch` en el HDV, `allFollow` (H62),
  `describeMount` desde el certificado (H67), `prestigeRefresh`, pestañas «Características» y
  «Hechizos» del panel Héroes, botón «Ir al taller» de las recetas (o quitarlo).
- **T2. Bloqueos del personaje (P1).** H04 olvidar hechizo (`SF`) HECHO, H15 menú de juego (`HS`)
  HECHO, H17 minijuego del PNJ de pago (`TC`, `TV`) PENDIENTE. H17: `TC<id>|7001010000` carga
  `data/tutorials/<id>_7001010000.swf` (ids 100 a 108 en `Demonis/03-retro`), un guion AS2 que
  decide el premio; al acabar el cliente manda `TV<premio 1-3, 0 o 4 sin premio>|<celda>|<dir>`
  (`server/game/src/game/handler/TrollFairPackets.kt`, `other/Action.kt:1320-1338`). Hay que
  extraer los guiones con `tools/pipeline` y reproducirlos; sin `TV` el personaje queda ausente.
- **T3. Gremio.** H11 crear gremio y emblema (`gC`, `gV`), H61 mejoras, H37 casas, cercados y
  recaudadores del gremio.
- **T4. Peleas.** H18 lista de peleas y espectar (`fL`, `fD`), H19 unirse por las espadas
  (`GA903`), H20 opciones de pelea (`fN`, `fP`, `fH`, `fS`), H43 y H70 retos, H42, H71.
- **T5. Comercio.** H21 mercantes y tienda propia (`EP`, `EQ`, `Eq`), H22 botín del recaudador
  (`ECK8`), H23 taller con artesano público, H39 libro de artesanos, H60 trueque con PNJ
  (`ER2`), H58 fabricación con el banco, H59 ficha del artículo.
- **T6. Mundo.** H16 carteles, libros y pistas (`dCK`, `dV`), H25 objetos del suelo (`GDO`),
  H26 accesorios (`Oa`), H27 y H28, H29 cinemáticas, H34 y H57 caritas y bocadillos, H63
  lugares del mapa del mundo.
- **T7. Monturas y objetos.** H64 inventario de la montura (`ER15`), H40, H65 a H68, H38
  objetos vivos, H48 rotura y ficha de objeto.
- **T8. Resto de P2.** H12 regalos, H30 herramientas de MJ, H31 a H33, H35, H36, H41, H44 a
  H47, H49 a H53, H56, H69, H72, y «Ir junto a» de amigos (H50, `FJ`).
- **T9. Verificación.** Repetir la auditoría del sprint 32 contra el Flash; `exclusions.json`
  solo con lo que el servidor no manda.
