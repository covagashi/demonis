# Demonis 1.14.8 frente a la 1.8.102

Comparación hecha el 3-nov-2026. El zip `Demonis-Client-Serveur-Studio-1.14.8-2026-10-23.zip`
(30 GB, 489.677 ficheros) está en `~/Descargas/demonis-1.14.8/` de la Ally. El código, el SQL
y la documentación están extraídos en `~/Descargas/demonis-1.14.8/extract/Demonis/`, sin el
Studio, el cliente Flash ni los instaladores. Desde el 3-nov-2026 `Demonis/` del repo es la
1.14.8 completa, con permiso del usuario; la 1.8.102 está en `~/Descargas/Demonis-1.8.102-backup/`.
Las citas `fichero.java:línea` del cliente se recolocaron con el diff entre ambas versiones;
las del servidor Kotlin siguen apuntando a la 1.8.102, como dicen sus comentarios.

El registro de cambios completo está en `extract/Demonis/CHANGEMENTS-2026-10-23.md`. Casi
todo es del cliente Flash y de Demonis Studio, que Pippop no usa.

## Tamaño del cambio

| Parte | Cambio |
|---|---|
| game, Java | 49 ficheros, unas 1.830 líneas añadidas y 80 quitadas |
| login, Java | 3 ficheros |
| SQL del game | 9 tablas nuevas (`demonis_tower_*`); de las estáticas solo cambia `maps` (850 mapas corregidos y 440 nuevos de la Torre y las dimensiones), además de HDV y objetos de juego (medido el 11-nov-2026 en el S08) |
| Datos sueltos | `navigation/continuous-retro.tsv` (5.037 mapas), `tower/`, `dimensions/` |

## Qué conviene traer a Pippop

**Arreglos de errores.** Ninguno está en el servidor Kotlin.

- **Login, reconexión del game.** `Server.attachClient` y `detachClient` impiden que una
  segunda conexión del game pise a la primera, y el cierre ya no deja el servidor a 0 si
  la sesión era otra. Ficheros `ExchangeHandler`, `PacketHandler` y `Server` del login.
- **Game, cierre del cliente de intercambio.** `ioConnector.dispose(false)` evita el
  bloqueo cuando el cierre lo pide el propio hilo de MINA, y el bucle de reconexión se
  detiene al apagar.
- **Zonas de efecto en los bordes.** `PathFinding.isValidCoordinate` usa las celdas reales
  del mapa en lugar de una envolvente teórica que recortaba celdas válidas.
- **Coordenadas de mapa** como entero y no como byte (zonas modernas por encima de 127).
- **Títulos** como entero y no como byte (`Player._title`, `PlayerData`).
- **Botín de recaudadores** con decimales: un porcentaje menor del 1 % ya no se vuelve 0
  (`CollectorDropPolicy`).
- **Bloqueo de instancia** (`GameInstanceLock`): impide dos game a la vez sobre la misma base.

**Navegación y mundo continuo (fases F3 y F4).** Upstream hizo una versión de lo que
planean los sprints 38 a 40:

- `RetroMapNeighborhood`: elige hasta 8 vecinos de la rejilla 3×3 siguiendo salidas reales
  y caminos alcanzables, nunca solo por coordenadas.
- `ContinuousMapPrefetch`: paquetes `YMP|NEAR` y `YMN` con los datos estáticos de esos
  vecinos. Nunca envía entidades ni posiciones.
- `continuous-retro.tsv`: catálogo de 5.037 mapas exteriores aptos, con huella SHA-256 de
  su `mapData`. Es una medida previa útil para el sprint 38.
- `BorderCrossing`: cruzar el borde por el punto donde se hace clic, no solo por la celda
  de salida fija, reutilizando la acción nativa de cambio de mapa.
- `AutopilotPath` y el cambio de `WorldNavigation`: inundación una vez por componente
  conexa; las rutas largas ya no agotan el límite de 5 s.

**Contenido de Frigost.** Mapas corregidos (medido el 11-nov-2026: entre los dumps solo cambia
`maps`; los PNJ, misiones, celdas con acción y grupos fijos son iguales). El contenido se sustituye en F8, pero hasta entonces arregla errores reales.
Los dumps de `Demonis/00-kit/db-1.43.7` ya son los de la 1.14.8: una base nueva del Docker
los importa sin cambios en el esquema de las tablas existentes (solo se añaden las
`demonis_tower_*`), y el game Kotlin arranca con ellos.

**`GDD`.** La 1.14.8 deja de enviar las capacidades del mapa tras cargarlo porque el Flash
las contestaba con `GD` y entraba en un bucle de recarga. El servidor Kotlin lo sigue
enviando y nuestro cliente lo usa, así que no se toca.

## Qué no se trae

- **Torre de los Viajeros** (`feature/tower`, tablas `demonis_tower_*`): modo nuevo de
  salas con récords y recompensas. Queda como idea por valorar.
- **Dimensiones** (`feature/dimensions`): portales a Osavora y compañía, con terreno de
  Dofus 3.
- **Seguimiento de héroes al cruzar bordes** (`EdgeGrant` de `AutopilotManager`): el modo
  Héroes sale en el sprint 36.
- **Catálogo de títulos cosméticos** (`feature/cosmetics`).
- Arreglos del cliente Flash, del renderer y de Demonis Studio.
- Datos que cambian solo por uso: HDV automático, estrellas de grupos, cuentas de Gladiatrool.

El trabajo está en el sprint S08 (`../server/sprints/S08-upstream-1-14-8.md`).
