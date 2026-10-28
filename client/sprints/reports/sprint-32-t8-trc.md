# Sprint 32, T8: traducción de los lotes trc

Informe del grupo `trc` de la herramienta `lang-translate` (T8). Solo se ha rellenado el campo `es` de cada item.

## Ficheros traducidos

Todos en `client/tools/pipeline/lang-translate/batches/`:

| Fichero | Cadenas |
|---|---|
| `quests-1.json` | 390 |
| `quests-2.json` | 390 |
| `quests-3.json` | 390 |
| `quests-4.json` | 387 |
| `lang-1.json` | 223 |
| `monsters-1.json` | 184 |
| `npc-1.json` | 198 |
| **Total** | **2162** |

No se han modificado `k`, `fr`, el orden ni la estructura de los ficheros (JSON con 2 espacios de sangría y salto de línea final).

## Comprobaciones

- Ningún `es` queda en `null`: las 2162 cadenas tienen traducción.
- Marcadores: para cada item se extrae de `fr` y de `es` la lista de `%n`, `#n`, `{…}`, `<…>` y los saltos de línea, y se compara. Las 2162 cadenas coinciden. Los códigos entre corchetes de posición (`[-63,-72]`), los `.fouiller` y los nombres de los comandos del juego se han conservado tal cual.
- Espacios: se comprueba que los espacios del principio y del final de `es` son los de `fr`. Ninguna cadena falla.
- Glosario: se comprueba que cada nombre del `glossary` de un lote que aparece en un texto francés aparece con su forma española en el `es` de ese mismo item. Esta comprobación encontró 14 incumplimientos (`Brâkmar` frente a `Brakmar`, `Féca` frente a `Feca`, `Xélor` frente a `Xelor`, `Craqueleur` frente a `Crujidor` y `Kaskargo` frente a `Kasrakol`), ya corregidos. Tras la corrección no queda ninguno.
- No se ha ejecutado `lang-translate merge` ni `pnpm check`, como indicaba el encargo.

## Diez ejemplos tomados al azar

Muestra extraída con una semilla fija sobre el conjunto de 2162 cadenas.

1. `quests-4`, k `00000b20e4`: «Remettre 10 Cuir de Wolvero» → «Entregar 10 Piel de Wolvero»
2. `quests-1`, k `85ee69a84e`: «Les Ninsoumis» → «Los Ninsumisos»
3. `quests-4`, k `6fa29cc359`: «Rejoindre le raccord extérieur 5 [-63,-72] (Demonis)» → «Llegar a la conexión exterior 5 [-63,-72] (Demonis)»
4. `lang-1`, k `1d77431d55`: «Marquer tous les signalements de la catégorie» → «Marcar todas las denuncias de la categoría»
5. `quests-1`, k `88b2d05425`: «Star ski et Dutch» → «Star ski y Dutch»
6. `quests-1`, k `d9eea2d124`: «Le cinquième élément» → «El quinto elemento»
7. `lang-1`, k `1eede0cb94`: «Passif» → «Pasivo»
8. `npc-1`, k `d3b09cc0b8`: «Professeur Xa\n[Cavernes du Kolosso]» → «Profesor Xa\n[Cavernas del Kolosso]»
9. `quests-4`, k `04a8483d0b`: «Prendre la chachatte empaillée : .fouiller aux abords du Marquis [-80,-44]» → «Coger la chachatte disecada: .fouiller en los alrededores del Marquís [-80,-44]»
10. `quests-3`, k `ef6200364c`: «Demander à Jozébo comment ouvrir la grille» → «Preguntar a Jozébo cómo abrir la reja»

## Notas para el orquestador

- Los textos de Demonis que vienen en francés (los «Adaptation Demonis», «Demonis :» y las coordenadas `.fouiller`) se han traducido conservando la misma información, con «Adaptación Demonis» como prefijo.
- Los nombres inventados de monstruos y PNJ que no están en el glosario se han dejado en francés (por ejemplo Gobosteur, Frimar o Hoon), según la regla 7 del README. Los descriptivos (Goblin, Guerrero, Ondina, Nimbo) se han traducido.
- Los nombres de plantas y objetos que tienen traducción clara (Semilla de Guisante, Lirio Ander) se han traducido; los que son nombres propios de Dofus se han dejado tal cual.
