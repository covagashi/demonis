# Sprint 47: paridad completa con el Flash

**Estado:** HECHO (9 a 10-nov-2026; lo pendiente pasa a los sprints 48 a 53, ver «Reparto»). **Depende de:** nada.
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

Hecho después (9 y 10-nov-2026): H12, H19, H21, H22, H25, H26, H35, H36, H38, H41, H44, H47,
H53, H56, H59, H60, H61, H62, H64 a H72 y parte de H50; H45 no aplica (el servidor no manda esas
respuestas). Detalle en `../docs/backlog.md`.

## Reparto de lo pendiente (10-nov-2026)

El sprint 47 se cierra con lo hecho. Lo que queda pasa a sprints con un tema cada uno, para que
quepan en una sesión:

| Sprint | Huecos |
|---|---|
| [48](sprint-48-comercio-oficios.md) Comercio y oficios | H23, H28, H39, H48, H58 |
| [49](sprint-49-gremio-casas-monturas.md) Gremio, casas y monturas | H37, H40, H49 y lo que queda de H61 y H67 |
| [50](sprint-50-combate.md) Combate | H42, H43, captura de H19, parte de combate de H51 |
| [51](sprint-51-hud-chat.md) HUD y chat | H27, H31, H32, H33, H34, H46, resto de H50, H57 |
| [52](sprint-52-mundo-contenido.md) Mundo y contenido | H17, H29, H30, resto de H51, H63 |
| [53](sprint-53-cierre-paridad.md) Cierre de la paridad | T9 y T10 de este sprint, H52 y las pruebas reales pendientes |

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
