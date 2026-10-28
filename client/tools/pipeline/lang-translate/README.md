# lang-translate: traducir al español el contenido que viene en francés

El lang español del pack 1.8.102 no trae el contenido propio de Demonis (hechizos, efectos, misiones,
mapas, objetos, diálogos, textos nuevos). `data-lang` lo copia del francés (`fillMissing`,
`src/data/lang.ts`) y esta herramienta lo traduce por lotes. Sprint 32, T8.

## Flujo

```bash
pnpm pipeline lang-translate extract   # lotes en batches/ e index.json (necesita el pack: DC_RC o --rc)
# ... se traducen los lotes (campo "es" de cada cadena) ...
pnpm pipeline lang-translate merge     # lotes + lang-es-manual.json -> ../lang-es-overrides.json
pnpm pipeline lang-translate check     # cobertura N/M, glosario y marcas; --strict falla si falta algo
pnpm pipeline lang-translate glossary  # regenera glossary.json desde el lang original (necesita el pack)
pnpm pipeline data-lang                # aplica lang-es-overrides.json al lang español
```

`extract` es repetible: conserva el `es` de las cadenas que ya estaban traducidas y borra los lotes que
sobran. T8 se cierra cuando `lang-translate check --strict` pasa (todas las claves con traducción).
Sin `--strict`, `pnpm check` solo informa de la cobertura.

## Ficheros

| Fichero | Qué es |
|---|---|
| `batches/<familia>-<n>.json` | Lotes de unas 400 cadenas únicas: `{ "id", "glossary", "items": [{ "k", "fr", "es": null }] }` |
| `index.json` | Para cada familia, ruta de clave del lang -> `k` de la cadena (una cadena puede estar en varias claves) |
| `glossary.json` | Nombres propios que no se traducen o tienen nombre oficial en español (`fr` -> `es`) |
| `../lang-es-overrides.json` | Resultado de `merge`: familia -> ruta de clave -> texto en español (no se edita a mano) |
| `../lang-es-manual.json` | Traducciones a mano, mismo formato; mandan sobre las de los lotes |

Qué se extrae: solo texto de juego (nombres, descripciones, diálogos, objetivos de misión, plantillas de
efectos, textos de interfaz). Códigos, fórmulas, condiciones y listas de palabras no se tocan. Lo que no hay
que traducir (cadenas vacías, solo números o signos, direcciones web, nombres del glosario que son todo el
texto) no entra en los lotes. `crafts` e `itemstats` solo traen números y códigos: no tienen lotes.

## Reglas para quien traduce

1. Rellena `"es"` de cada elemento con la traducción de `"fr"`. No cambies `k`, `fr` ni el orden; no borres elementos.
2. Español de España neutro y correcto, con tildes y eñes, signos de apertura (¿ ¡) y comillas «así».
   Sin guiones largos ni emojis. Tono del juego: directo, un poco humorístico donde el francés lo es.
3. Respeta tal cual, en el mismo número y a ser posible en el mismo orden: `%1`, `%2`; `#1`, `#2`;
   `{nombre}`; etiquetas HTML (`<b>`, `</b>`, `<br/>`, `<font ...>`); saltos de línea (`\n`); `[NO_TRAD]`.
4. En las plantillas de efectos, el código tras `{~` se queda (`{~ps}`, `{~1~2 à }`) pero el texto
   que lleva dentro se traduce (`{~1~2 a }`).
5. Los espacios del principio y del final se conservan exactamente.
6. No traduzcas los nombres del glosario: el campo `"glossary"` de cada lote lista los que aparecen
   en sus textos, con la forma española obligatoria (`fr` -> `es`). Si `fr` y `es` son iguales, se deja tal cual.
7. Nombres propios de personajes, monstruos, PNJ y lugares que no estén en el glosario: se dejan en francés
   si son inventados (Frostiz, Kimbo) y se traducen solo si son descriptivos y se conoce el nombre oficial
   español de Dofus. En la duda, se dejan.
8. Coherencia: la misma palabra del juego (hechizo, PA, PM, kamas, Dofus, zaap, mazmorra) se traduce siempre igual.
   Los términos ya traducidos en `assets-out/lang/es` son la referencia.
9. Un texto que ya está en español o es un nombre propio se copia igual en `"es"` (no se deja `null`).

`merge` rechaza (y lista) las traducciones que pierdan o cambien las marcas de la regla 3 o los espacios
de la regla 5, y `check` falla si un nombre del glosario del texto francés falta en el español.
