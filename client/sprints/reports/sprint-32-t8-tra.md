# Sprint 32, T8: traducción del lote tra

Informe del worktree `s32-tra` (rama `s32-tra`), grupo `tra`.

## Ficheros traducidos

- `tools/pipeline/lang-translate/batches/dialog-1.json`

Solo se ha rellenado el campo `es`. No se han tocado `id`, `glossary`, `k`, `fr` ni el orden, y el formato del fichero es el original (una línea por cadena, sangría de 2 espacios y salto de línea final).

## Cadenas

- Total de cadenas del lote: 399.
- Cadenas traducidas: 399. Ninguna `es` queda en `null`.
- Ninguna cadena se ha dejado igual que el francés: todas son texto de juego en español.

## Comprobaciones

Se ha ejecutado un script de comprobación sobre el fichero final:

1. Marcadores: para cada cadena se extraen en orden `%n`, `#n`, `{...}`, `<...>`, `[NO_TRAD]` y los saltos de línea del `fr` y del `es`, y se comparan. Resultado: 0 discrepancias.
2. Espacios: se compara el espacio inicial y final de `fr` y `es`. Resultado: 0 discrepancias.
3. Glosario: cada nombre del glosario que aparece en un `fr` debe aparecer en su forma española en el `es` correspondiente. Resultado: 0 fallos. Durante la revisión se corrigieron tres casos: «Féca» pasó a «Feca» en una cadena y «Marqués» a «Marquís» en dos.
4. Vacíos: ninguna `es` vacía ni igual a cadena vacía.

No se ha ejecutado `lang-translate merge` ni `pnpm check`, como indica el encargo.

## Criterios aplicados

- Comandos del juego como `.fouiller` se dejan tal cual, porque el juego los muestra como código.
- Nombres propios sin forma oficial en el glosario (Kolosso, Givrefoux, Royalmouth, Frigost, Kimbo y otros) se dejan como en francés.
- Frases de onomatopeya o de personaje (Mer il et foux, Il est frais mon pichon, Mal a dit) se dejan en francés.
- Los textos de tipo «adaptación Demonis» se conservan con su sentido íntegro, incluidas las coordenadas entre corchetes.
- Tratamiento de cortesía: tú, con algún plural de vosotros cuando el original tiene un grupo.

## Diez ejemplos (francés y español)

Elegidos al azar entre las cadenas de hasta 220 caracteres.

1. FR: " Pour les derniers rescapés, mes réponses suivent ton journal personnel ; les retours, remises et victoires ne sont pas partagés avec un autre compte."
   ES: " Para los últimos supervivientes, mis respuestas siguen tu diario personal; las entregas, remesas y victorias no se comparten con otra cuenta."
2. FR: "Accepter : La mort vous va si bien"
   ES: "Aceptar: La muerte te sienta tan bien"
3. FR: "Rapporter 50 Cendres élémentaires à Darwin Chester"
   ES: "Entregar 50 Cenizas elementales a Darwin Chester"
4. FR: "Accepter : Pousse mousse"
   ES: "Aceptar: Brote de musgo"
5. FR: "Rapporter 40 Graine de Basalte à Cassiopée Hisane"
   ES: "Entregar 40 Semillas de Basalto a Cassiopée Hisane"
6. FR: "Rapporter 2 Perce-Neige à Bisale Vinlenta"
   ES: "Entregar 2 Perce-Neige a Bisale Vinlenta"
7. FR: "Rapporter 5 Rose Delima à Bisale Vinlenta"
   ES: "Entregar 5 Rosa Delima a Bisale Vinlenta"
8. FR: "Rapporter 1 Collier pour chienchien à Isidor Fèvre"
   ES: "Entregar 1 Collar para perrito a Isidor Fèvre"
9. FR: "Rapporter 3 Sac pour Forgeur d'Épées à Brokkeitri"
   ES: "Entregar 3 Saco para Forjador de Espadas a Brokkeitri"
10. FR: "Rapporter 1 Épée Tunkou à Brokkeitri"
    ES: "Entregar 1 Espada Tunkou a Brokkeitri"

## Notas

- El fichero no se ha fusionado: el orquestador debe ejecutar `lang-translate merge` y `lang-translate check --strict`.
- Los comandos `.fouiller` y las coordenadas se conservan sin cambios. Las frases marcadas como adaptación Demonis mantienen su sentido original.
- Quedan a criterio del orquestador las cadenas de diálogo más largas, por si conviene una revisión humana del estilo.
