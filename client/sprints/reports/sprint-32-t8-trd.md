# Sprint 32, T8: traducción de lotes trd

## Ficheros traducidos

| Fichero | Cadenas |
|---|---|
| `client/tools/pipeline/lang-translate/batches/items-1.json` | 388 |
| `client/tools/pipeline/lang-translate/batches/spells-1.json` | 391 |
| `client/tools/pipeline/lang-translate/batches/spells-2.json` | 391 |
| Total | 1170 |

Solo se ha rellenado el campo `es`. No se han tocado `k`, `fr`, el orden ni el glosario. No se ha ejecutado `lang-translate merge` ni `pnpm check`.

## Comprobación de marcadores

Un script compara, para cada cadena, la lista ordenada de marcas de `fr` y de `es`: `%n`, `#n`, `{...}`, `<...>`, `[NO_TRAD]`, saltos de línea y retornos de carro. Resultado final: 0 discrepancias en los tres ficheros. Además se ha comprobado que ningún `es` queda en `null`, que los espacios del principio y del final coinciden con los de `fr` y que cada fichero termina con salto de línea. Estos lotes no contienen plantillas de efectos `{~...}`.

Incidencias encontradas:

- `spells-2.json`, glosario: la entrada `Coupe` tiene `es` igual a la cadena `"null"`, no a un nombre. Se ha traducido el texto según el contexto (`Coupe-souffle` a «Corta-aliento», `Coupe Circulaire` a «Corte circular», `Coupe-chou` a «Degollador»). Conviene corregir esa entrada del glosario antes de `merge`.
- `spells-2.json`, cadena 295 (`Neutre et érosion40%2tours...`): el original trae el marcador `%2` pegado a «40». Se conserva `40%2` en la traducción para que `merge` no rechace la cadena. Si era un error del original, el texto debería corregirse en `fr`.
- `items-1.json`, cadena 0: el francés contiene la secuencia `l'\rigine` (barra invertida y «r» en lugar de «origine»). En español se escribe «origen».
- Las cadenas `Sort de Frigost NNNN` (nombres de marcador de hechizos) se han traducido como `Hechizo de Frigost NNNN`.

## Diez ejemplos al azar

1. `Coupe-chou` a `Degollador` (spells-2, k 89e5f99192)
2. `Sort de Frigost 4240` a `Hechizo de Frigost 4240` (spells-1, k 5d464d8d15)
3. `Neutre et poussée2cases dans un cercle2 ; pas d’échange avec le double ni de relance automatique.` a `Neutro y empuje de 2 casillas en un círculo 2; sin intercambio con el doble ni relanzamiento automático.` (spells-2, k 481272ab2f)
4. `Braguette de Nileza` a `Bragueta de Nileza` (items-1, k 015a206a6e)
5. `Sort de Frigost 4218` a `Hechizo de Frigost 4218` (spells-1, k 97e9c80bf3)
6. `Alliance de Marmotte` a `Alianza de Marmota` (items-1, k 9593040054)
7. `Occasionne des dommages Eau et augmente la Puissance des alliés au contact de la cible. Compagnon Styx : ...` a `Causa daño de Agua y aumenta la Potencia de los aliados en contacto con el objetivo. Compañero Styx: ...` (spells-2, k 8eccf6acdb)
8. `Ninvulnérable` a `Ninvulnérable` (spells-2, k 6da63583cb; nombre propio sin traducir)
9. `Sort de Frigost 4054` a `Hechizo de Frigost 4054` (spells-1, k e09a889ece)
10. `Sort de Frigost 4273` a `Hechizo de Frigost 4273` (spells-1, k f3dc2f59dd)
