# Sprint NN: título corto

| Campo | Valor |
|---|---|
| Ejecutor principal | SONNET / SONNET / OPUS (una línea de motivo) |
| Revisión | Ninguna (mecánico con checks) / SONNET por tarea / OPUS final |
| Depende de | Sprints con informe `HECHO` |
| Carril | A / B / serie |
| Acerca al modo Héroes | Sí/No, y cómo en una frase |

## Objetivo

Un párrafo: qué existe al terminar que no existía antes, y cómo se comprueba.

## Contexto mínimo

Lo justo para que quien implementa no tenga que leer nada más que su lista de lectura:
formatos exactos, constantes, decisiones ya tomadas. Si un dato sale del Java de Demonis,
va con `archivo:línea`.

## Entregables

| Ruta | Qué es |
|---|---|
| `packages/.../x.ts` | ... |

## Tareas

### T1: título (EJECUTOR, motivo en una línea)

- **Lectura:** como mucho 5 referencias (fichero y sección), unos 15k tokens en total.
- **Pasos:** numerados, concretos y verificables.
- **Checks nombrados:** `nombre del test` o comando con la salida esperada.
- **Test primero:** sí/no (sí si interpreta una regla, toca aritmética o corrige un bug).

### T2: ...

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|

## Criterios de aceptación

Comandos exactos y lo que deben mostrar.

```bash
pnpm check
pnpm test:e2e -- sprintNN
```

## Fuera de alcance

Lo que parece parte del sprint pero no lo es (y en qué sprint va).

## Trampas conocidas

Errores que ya sabemos que aparecen y cómo evitarlos.

## Preguntas abiertas

| # | Pregunta | Impacto (alto/bajo) | Opción provisional |
|---|---|---|---|
