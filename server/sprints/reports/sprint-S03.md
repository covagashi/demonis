# Informe sprint S03: nulabilidad, retirar los `!!`

Estado: **HECHO** (15-oct-2026). Ejecutor: Claude (sesión única).

Se cumplen los criterios de aceptación de la spec: presupuesto final por debajo del de partida en
los dos módulos, auditorías de S02 a cero, build y detekt en verde, smokes con `fail=0` y los e2e
exigidos. El objetivo orientativo de bajar de 6.000 en game no se alcanza; lo que queda se
justifica por categoría más abajo, como prevé la spec.

Verificado en el servidor real con el commit `96c5724` (imágenes reconstruidas):

```
tools/smoke/run_all_demonis.sh        # pass=19 skip=1 fail=0 (igual que antes del S03)
e2e sprint03-login + sprint04-enter   # 6 de 9, los mismos que tras S02; los 3 que fallan son
                                      # la ráfaga GD+GI del cliente (fuera de alcance)
```

Logs: ninguna `NullPointerException`, `UninitializedPropertyAccessException` ni `ClassCastException`
en game ni en login. Los cinco errores de manejador son los paquetes `E`/`ER...` malformados a
propósito del smoke de intercambio (`StringIndexOutOfBounds` y `NumberFormatException`, como en el Java).

## Resultado

| Módulo | Antes (tras S02) | Ahora |
| --- | --- | --- |
| game | 12.990 | 8.029 |
| login | 162 | 159 |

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
| `96c5724` | 52 parámetros `T?` a `T` cuando todas las llamadas pasan no nulos, y detekt | 56 | El compilador confirma cada llamada; se excluyen funciones override/open y las que comprueban null. Única diferencia posible: si un cast sin comprobar colara un null, la NPE saltaría al entrar en la función y no en su primer uso |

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

## Lo que queda y por qué

`python3 tools/audit/bang-kinds.py` (solo código, sin cadenas ni comentarios):

| Tipo | `!!` | Por qué se queda |
| --- | --- | --- |
| llamada | 3.694 | Unas 1.300 son búsquedas en plantillas (`getMap` 363, `getSort` 326, `getStatsByLevel` 300, `getObjTemplate` 129, `getExpLevel`, `getMonstre`...): paridad de NPE con el Java, regla de la spec. El resto son getters de estado (`getPlayer` 392, `getCell` 368, `getCase` 228, `getCurCell` 152) cuyo valor puede ser null de verdad |
| propiedad de otro objeto | 1.482 | `fighter.cell`, `fighter.fight`, `client.player`: estado que cambia (movimiento, fin de combate, desconexión). Copiarlo a una local podría leer un valor viejo |
| local o parámetro | 1.295 | Primer uso en cada rama; el compilador ya los trata como no nulos tras ese primer `!!` |
| propiedad de la clase | 1.282 | Un solo uso por bloque, funciones que reasignan el campo o que tienen homónimos |

Quitar más exige cambiar qué pasa cuando el valor es null (`?: return` en vez de NPE), y eso ya
no es una conversión equivalente sino una decisión de juego por sitio. Queda para cuando S05 parta
`GameClient`, `Fight` y `Player` en servicios, que es cuando cada manejador se reescribe con su
propio contrato de errores.

## Pendiente

Nada para este sprint. Para S05: decidir manejador a manejador qué hacer con los null reales que
hoy son NPE, sobre la tabla anterior.
