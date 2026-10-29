# Capturas de referencia del cliente Flash (sprint 12, T8)

Guion para el usuario. Las capturas son la referencia visual del renderer del mundo: cinco mapas
del cliente Flash de Demonis, recortados al área del mapa y normalizados a 1484x864 (el doble de
742x432). Cuando estén en `fixtures/visual/flash/maps/`, la comparación es una sola orden (sección
4). Sin ellas, T8 queda `BLOQUEADO`.

## 1. Qué hace falta

| Mapa | Celda para `TP` | Qué tiene | Notas |
|---|---|---|---|
| 10000 | 400 | Fondo 341 | Mapa de prueba del sprint 11 |
| 6 | 300 | Fondo 71, suelos con rotación (celda 19) | |
| 4 | 300 | Cueva sin fondo, 220 celdas inactivas, recursos (151, 164) | Los recursos pueden estar talados: anótalo |
| 7411 | 311 | Zaap con espejo (celda 297), fondo 71 | No pases el ratón por el zaap |
| 8954 | 300 | Sin fondo | |

Cinco ficheros: `fixtures/visual/flash/maps/10000.png`, `6.png`, `4.png`, `7411.png` y `8954.png`.
Si una celda de la tabla no es caminable, `TP <mapa> -1` elige una libre al azar.

## 2. Preparación

1. Servidor Demonis arrancado (`cd ..\Demonis && docker compose up -d`) y cuentas de test creadas
   (`pnpm db:test-accounts`; ver `tools/oracle-proxy/CAPTURAS.md`, sección 0). No hace falta el
   proxy grabador: el Flash puede ir directo al servidor.
2. Cliente Flash: `..\Demonis\03-retro\Dofus.exe`. Entra con `dctest1` (personaje `Dcuno`, MJ).
3. Pantalla con el **escalado de Windows al 100 %** si se puede, y la ventana del cliente sin
   maximizar ni estirar: lo ideal es que el escenario del Flash se vea a su tamaño (742x556; el mapa
   ocupa los 742x432 de arriba). Si no se puede, vale cualquier tamaño: el recorte de la sección 3
   lo normaliza.
4. Opciones del cliente: sin rejilla, sin nombres de personajes fijos (si existe la opción) y con
   la calidad gráfica alta.

## 3. Cada captura

1. Abre la consola de administración del cliente y escribe `TP <mapa> <celda>` (el servidor la
   recibe como `BATP`).
2. Espera 5 segundos a que el mapa termine de dibujarse. Aparta el ratón del área del mapa.
3. Captura la ventana (`Alt+ImprPant` y pegar en Paint, o la herramienta Recortes) y guárdala en
   PNG, sin compresión con pérdida.
4. Recorta el área del mapa (el rectángulo de arriba, sin la barra inferior de la interfaz) y
   escálalo a 1484x864. Con ImageMagick, si el escenario se ve a su tamaño y la captura empieza en
   su esquina superior izquierda:

   ```bash
   magick captura-10000.png -crop 742x432+0+0 +repage -resize 1484x864! fixtures/visual/flash/maps/10000.png
   ```

   Si el escenario se ve a otro tamaño o con margen, mide en la captura la esquina superior
   izquierda (`X`,`Y`) y el ancho y alto del área del mapa (`W`x`H`) y usa
   `-crop WxH+X+Y`. El área del mapa mide siempre 742x432 en unidades del Flash: `W/H` debe salir
   1,7176; si no, el recorte está mal.
5. Anota en una línea por mapa qué hay que no dibuja el cliente nuevo (sección 5): tu personaje y su
   celda, otros personajes, monstruos o PNJ, recursos talados, cualquier texto sobre el mapa.

Para no tener que recortar a mano se puede hacer la captura de cada mapa con la misma posición de
ventana y pasar las cinco por el mismo `magick`.

## 4. Comparación

```bash
pnpm --filter @dc/world-review compare
```

Dibuja los cinco mapas con `@dc/world` y la biblioteca de tiles real (WebGL, sin animación, lienzo
de 1484x864, el mismo encuadre que el Flash), los compara con `pixelmatch` (`threshold` 0.15) y
escribe por mapa el porcentaje de píxeles distintos. Criterio inicial del sprint: como mucho un 4 %.
Las imágenes de diferencias quedan en `assets-out/_build/review/sprint-12/t8/<id>-diff.png` y el
resumen en `compare.json` de la misma carpeta. Código de salida 0 si todo pasa, 1 si algún mapa
falla y 2 si faltan capturas.

## 5. Diferencias esperadas

El cliente nuevo no dibuja todavía actores (sprint 13), ni animaciones (las capturas del arnés van
con `animate: false`, frame 1), ni el estado de los recursos si no se le pasa `GDF`. Lo que haya en
la captura del Flash por esos motivos se enmascara en `fixtures/visual/known-diffs.json`:

```json
{
  "schema": 1,
  "threshold": 0.15,
  "maxDiffRatio": 0.04,
  "maps": {
    "10000": {
      "masks": [
        { "rect": [610, 380, 70, 120], "reason": "Dcuno en la celda 400 (actores: sprint 13)" }
      ]
    }
  }
}
```

`rect` es `[x, y, ancho, alto]` en px de la captura normalizada. Un mapa que siga por encima del 4 %
tras revisar las diferencias a mano solo pasa con `maxDiffRatio` y `reason` en su entrada; cada caso
se anota en el informe del sprint 12.

## 6. Pelea (sprint 18, T4 paso 8)

Duelo `Dcuno` (`dctest1`) contra `Dcdos` (`dctest2`) en el mapa 10000, con el cliente Flash a 100 % de zoom y
la ventana del mismo tamaño que en §2. Dcdos desafía a Dcuno y Dcuno acepta; en la colocación, Dcuno en la celda
312 y Dcdos en la 311 (si el reparto de equipos lo impide, las celdas libres más cercanas de cada equipo, y se
anota). Capturas, en `fixtures/visual/flash/fight/` con el sufijo de plataforma:

| Fichero | Momento |
|---|---|
| `fight-placement.png` | Colocación, los dos en su celda, sin pulsar «Listo» |
| `fight-move-reach.png` | Turno de Dcuno, ratón sobre una celda a 3 PM: alcance verde y camino |
| `fight-spell-preview.png` | Turno de Dcuno, Presión (o el primer hechizo de daño de la barra) elegido, ratón sobre Dcdos |
| `fight-creatures.png` | Mismo momento que `fight-move-reach.png` con el modo Criaturas activado |

Estas capturas no se comparan por píxeles: ni `pixelmatch` ni SSIM, y no hay umbral de diferencia. La comparación
con el Flash es la revisión funcional de T3 del sprint 33 (`docs/parity/review.md`, «Comparación con el Flash»), que
cubre `fight-placement`, `fight-turn` y `fight-result` de las pantallas de §7. El aspecto lo deciden las maquetas
(`docs/maquetas/`), no el Flash. `fixtures/visual/known-diffs.json` sigue sirviendo solo a la comparación de mapas de §4.

## 7. Pantallas (sprint 32, T3)

Referencia del Flash para la revisión de paridad por pantalla (`docs/parity/review.md`). Es una referencia
**funcional**: dice qué información enseña cada pantalla, qué acciones permite y qué estados tiene, no cómo se ve.
Nada de esta sección se mide con `pixelmatch` ni con SSIM. La lista completa, con la
captura propia de cada pantalla, está en `fixtures/visual/parity/pairs.json`: cada entrada con `flashPending` espera un
fichero en esa ruta (`fixtures/visual/flash/panels/<id>.png`). Las 8 que ya tienen referencia (`hdv`, `fm`,
`encyclopedia`, `achievements`, `dual-class`, `heroes`, `create-character`, `frigost`) salen de
`Demonis/docs/screenshots/` y no hace falta repetirlas.

1. Preparación como en §2, con `dctest1` (`Dcuno`, MJ) y la ventana del mismo tamaño. Una captura por pantalla, de la
   ventana entera (no hace falta recortar: la comparación es a ojo, lado a lado, y es funcional (sprint 33)).
2. Cómo llegar a cada una:

| `id` | Cómo abrirla en el Flash |
|---|---|
| `login`, `servers`, `characters`, `nickname`, `queue` | Pantallas previas al juego (el apodo solo con una cuenta nueva; la cola, si aparece, se captura sin más) |
| `hud`, `chat` | Ya en el mapa 10000 (`TP 10000 400`), sin ventanas abiertas; el chat con una línea de cada canal |
| `dialogs` | Cualquier confirmación (por ejemplo, destruir un objeto) y la ventana de cantidad al tirar varios |
| `characteristics`, `spells`, `jobs`, `inventory`, `quick-sets`, `quests`, `options`, `friends`, `guild`, `world-map` | Botones del menú del banner (o sus teclas) |
| `party` | Invitar a `Dcdos` (`dctest2`) al grupo |
| `dialog`, `shop`, `storage` | Hablar con un PNJ, abrir una tienda de PNJ y el banco |
| `trade` | Intercambio con `Dcdos` con un objeto ofrecido |
| `craft`, `house`, `mount`, `park`, `zaap` | Un taller, una casa, la montura (tecla D), un cercado y un zaap |
| `prestige`, `gladiatrool` | Ventanas de Demonis: ficha, botón Prestigio, y el PNJ de Gladiatrool |
| `fight-placement`, `fight-turn`, `fight-result` | Duelo de §6: colocación, turno propio y ventana de resultado |

3. Guarda cada una como `fixtures/visual/flash/panels/<id>.png` (la ruta de `flashPending`; el Flash solo corre en Windows, así que no lleva sufijo de plataforma). Con ellas, T1 del sprint 33 rehace los pares de `fixtures/visual/parity/` con el mismo `magick` (720 px de alto, Flash a la
   izquierda) y anota las diferencias en `review.md`.
