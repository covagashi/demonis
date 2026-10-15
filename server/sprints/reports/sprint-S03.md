# Informe sprint S03: nulabilidad, retirar los `!!`

Estado: **PARCIAL** (15-oct-2026). Ejecutor: Claude (sesión única).

Verificado en el servidor real con el commit `5967641` (imágenes reconstruidas):

```
tools/smoke/run_all_demonis.sh   # pass=19 skip=1 fail=0 (igual que antes del S03)
e2e sprint03-login + sprint04-enter   # 6 de 9, los mismos que tras S02; los 3 que fallan son
                                      # la ráfaga GD+GI del cliente (fuera de alcance)
```

Logs: ninguna `NullPointerException` ni `UninitializedPropertyAccessException` en game ni en login.
Los cinco errores de manejador son los paquetes `E`/`ER...` malformados a propósito del smoke de
intercambio (`StringIndexOutOfBounds` y `NumberFormatException`, como en el Java).

Sigue `PARCIAL` porque el objetivo orientativo (game por debajo de 6.000) no se alcanza: lo
que queda pide revisión manual por fichero.

## Resultado

| Módulo | Antes (tras S02) | Ahora |
| --- | --- | --- |
| game | 12.990 | 8.085 |
| login | 162 | 159 |

Objetivo orientativo de la spec: game por debajo de 6.000. No alcanzado.

## Qué se hizo, en orden

| Commit | Paso | `!!` quitados | Por qué no cambia el comportamiento |
| --- | --- | --- | --- |
| `eaf98af` | detekt con resolución de tipos, regla `UnnecessaryNotNullOperator` | 1.981 | El valor ya era no nulo para el compilador (tipo o smart cast): el `!!` no podía saltar |
| `cf4e9d7` | guardas `val F = this.F ?: return` en funciones `Unit` | unos 790 | Se insertan justo antes de la primera sentencia que desreferencia F, solo con declaraciones puras delante; el `catch` por paquete absorbía la NPE sin efectos |
| `cf4e9d7` | 72 accesores de `StaticsDatabase`/`DynamicsDatabase`/`SitesDatabase` a `lateinit` | 721 | Se asignan una vez en `initializeData()` y nunca se comparan con null |
| `d53514f` | una lectura `val F = this.F!!` por bloque | 739 | La NPE salta en el mismo punto y se propaga igual |
| `6cf2d91` | lo mismo por ámbitos y dentro de lambdas | 428 | Nunca bajo un ámbito con una local homónima; en lambdas solo `this.F!!`, así el campo se lee al ejecutarse |
| `73f4cda` | `World.Couple` tipado por sus argumentos y otra pasada de detekt | 223 | El constructor siempre asignaba los dos campos |
| `5967641` | `var` a `val` donde nunca se reasigna (unas 3.000) | 2 | El compilador rechaza cualquier reasignación |

Herramientas en `tools/audit/`: `bang-kinds.py` (clasificador de la T1) y `s03/` (los
transformadores `guard*.py`, `unbang.py` y el script `bang.init.gradle` que lanza detekt con
tipos sin `CommandAdmin.kt`, que revienta el analizador).

```
./gradlew -I tools/audit/s03/bang.init.gradle :game:detektMain   # informe en game/build/detekt-bangs.txt
python3 tools/audit/s03/unbang.py game/build/detekt-bangs.txt
python3 tools/audit/bang-kinds.py
```

## Comprobaciones hechas sobre las transformaciones

- Cada paso compila y pasa `./gradlew build detekt` (21 tests). La línea base de detekt se
  regeneró una vez con el mismo número de incidencias (1.705): solo cambiaron sus firmas.
- Lambdas diferidas de GameClient (`addNext`, `schedule`, `submit`...): mismas lecturas del campo
  antes y después.
- Campos copiados a una local (`curMap`, `fight`, `account`, `player`...): ninguna función
  transformada llama, después de la copia, a un método de la clase que reasigne el campo
  (revisado a mano en `Player.meetWife` y en las ramas de `GameClient.parseAccountPacket`).
- Errores del transformador que cazó el compilador y se corrigieron antes de commitear:
  cuerpos de `if` sin llaves, `if` usado como expresión, `+=` sobre el campo, inserción pisada
  por una sustitución en la misma posición, local homónima en el mismo bloque.

## Qué queda

`bang-kinds.py` sobre el código (sin cadenas ni comentarios):

| Tipo | `!!` | Qué hacer |
| --- | --- | --- |
| llamada | 3.694 | Unas 1.300 son búsquedas en plantillas (`getMap`, `getSort`, `getStatsByLevel`, `getObjTemplate`...): se quedan por paridad. El resto (`getPlayer`, `getCell`, `getCase`) caso a caso |
| propiedad de otro objeto | 1.484 | `fighter.cell!!`, `fighter.fight!!`: estado que cambia (movimiento, fin de combate); copiarlo a una local puede leer un valor viejo. Caso a caso |
| local o parámetro | 1.349 | Primeros usos en ramas distintas; poco rendimiento mecánico |
| propiedad de la clase | 1.284 | Bloques con un solo uso, funciones que reasignan el campo o con homónimos |

Lo que queda pide criterio por fichero (`Fight.kt` 801, `GameClient.kt` 834, `Constant.kt` 581
casi todo plantillas). La spec preveía ese trabajo por paquete con smokes de combate.

## Pendiente para cerrar

1. Seguir por paquetes a mano: `fight/`, `client/`, `common/`, con smokes de combate.
