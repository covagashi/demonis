# Panel en español (sprint S09)

El panel PHP de upstream (`Demonis/04-Management/Web/public`) está en francés. La imagen del
panel lo traduce al construirse, sin tocar `Demonis/`:

1. `Dockerfile` copia el panel y aplica `../patches/*.patch`.
2. `php panel-i18n.php apply /var/www/html es.json` sustituye los textos visibles. Falla el build
   si un texto traducido o una sustitución de `code` ya no aparece (upstream cambió).

| Fichero | Qué es |
|---|---|
| `panel-i18n.php` | Extractor y aplicador. Analiza HTML, PHP y JS (nodos de texto, atributos visibles, cadenas literales) y nunca toca comentarios, identificadores ni subcadenas |
| `es.json` | Tabla: texto francés (clave) a español, con los ficheros donde sale. `es` igual a la clave significa «se queda así» (código, nombres, frases de confirmación). `code`: sustituciones exactas para los plurales hechos con `'s'` |
| `GLOSARIO.md` | Terminología (la del lang `es` del juego) y reglas de estilo |
| `recorrido.mjs` | Comprobación: recorre las 58 páginas con Playwright, busca francés y errores de JS y, con `--acciones`, pulsa Guardar, Copia SQL, Detener Game e Iniciar Game y abre Cuentas |

## Cuando upstream cambie el panel

```sh
# Desde la raíz del monorepo: copia del panel con los parches, como la ve el Dockerfile
REPO=$(pwd)
rm -rf /tmp/panel && cp -r Demonis/04-Management/Web/public /tmp/panel && rm -rf /tmp/panel/assets/videos
(cd /tmp/panel && sed -i 's/\r$//' bootstrap.php demonis-paths.php api.php \
  && for p in "$REPO"/server/panel/patches/*.patch; do patch -p1 --forward < "$p"; done)
# Textos nuevos con «es» vacío (conserva los traducidos); el lang del cliente añade como señal
# las palabras que solo existen en francés
php server/panel/i18n/panel-i18n.php extract /tmp/panel server/panel/i18n/es.json client/assets-web/lang
php server/panel/i18n/panel-i18n.php pending server/panel/i18n/es.json
```

Se traducen las entradas con `es` vacío siguiendo `GLOSARIO.md` y se comprueba:

```sh
cd server && docker compose --profile panel up -d --build panel
node panel/i18n/recorrido.mjs --acciones
```

## Excepciones

- Datos del juego que el panel lee de la base de datos o de `Runtime/` (nombres de monstruos,
  zonas y objetos del bestiario): siguen en francés porque la base de datos lo está (sprint 46).
- Nombres propios sin nombre oficial en el lang `es` (PNJ de Frigost, jefes de Osavora, hechizos
  2.x de las clases modernas), los ejemplos de código del menú de administración, rutas y nombres
  de fichero, y las frases de confirmación en mayúsculas que el PHP compara (`RESTAURER 6`).
- Las respuestas del Java del game («Sauvegarde terminée.») son del sprint 46, T4.
