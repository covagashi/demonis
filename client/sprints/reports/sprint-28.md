HECHO

# Sprint 28: Demonis, clases modernas, doble clase, Prestigio y equipamientos rápidos

Estado: **HECHO** (24-oct-2026), pendiente solo de que el usuario apruebe las capturas `sprint28-*` y de las
comparaciones con el cliente Flash (T1 paso 5 y T5 pasos 3 y 4: no hay cliente Flash en la Ally). Hechas T1 a T9 y la
revisión final (`s28_final`, Opus 5.5) con su ronda 1, que cubrió además la revisión por tarea de T4 y T5. Sin CI de
GitHub (commits con `[skip ci]`); verificado en local.

**Dependencias.** 27 en `HECHO`.

| Tarea | Ejecutor | Commits | Estado |
|---|---|---|---|
| T1 capturas de doble clase, Prestigio y conjuntos | `s28_t1` (Sonnet 5.5) | `eddbbbdd` (merge `3f132ab3`) | HECHO salvo paso 5 (Flash) |
| T2 doble clase y Prestigio en el núcleo (test primero) | `s28_t2` (Sonnet 5.5) | `cfc97cf5` (merge `f81a44dc`) | HECHO |
| T3 equipamientos rápidos en el núcleo (test primero) | `s28_t3` (Sonnet 5.5) | `7164e14e` (merge `9683896d`) | HECHO |
| T4 catálogo de hechizos modernos desde `loader.swf` | `s28_t4` (Opus 5.5) | `a4839900` (merge `75bcd66e`) | HECHO |
| T5 sprites de clases modernas y entidades | `s28_t5` (Opus 5.5) | `6e3e5475` (merge `a4866806`) | HECHO salvo comparación con el Flash |
| T6 ventana Clase secundaria | `s28_t6` (Sonnet 5.5) | `6e6c1e52` (merge `c78eea24`) | HECHO |
| T7 ventana Prestigio y barras de XP | `s28_t7` (Sonnet 5.5) | `d9f49398` (merge `14611645`) | HECHO |
| T8 tira de conjuntos en el inventario | `s28_t8` (Sonnet 5.5) | `dc08b4ea` (merge `22d7beda`) | HECHO |
| T9 e2e contra Demonis | `s28_t9` (Sonnet 5.5) | `268c3828` (merge `d20ee283`) | HECHO |
| Revisión final y ronda 1 | `s28_final` (Opus 5.5) | `7dbe8893` (merge `be2ab814`) | HECHO |

Detalle en `sprint-28-t1.md` a `sprint-28-t9.md` y `sprint-28-final.md`.

## Lo que dice el servidor real (T1)

- `YDC|8|0|1,2,…,27`: la lista solo excluye la clase principal. `YDC` llega siempre el último, también tras un error.
  Los `cs` mezclan francés y español («Double classe active», «Doble clase : ya hay una clase secundaria definida.»).
- `ZPR|S` y `ZPR|C` coinciden con el sprint; `ZPR|C` llega también al entrar, con la clave cosmética vacía.
- `xC<n>|<icono>|<nombre>`; `Os` añade siempre la piedra de alma (`0,17`, guid 0) y el parser la descarta. Los textos
  de conjuntos llegan en español («Tu equipo rápido '…' ha sido equipado», «Nombra primero este conjunto.»).
- El paso 2 se hizo con dctest1 (`LEVEL 200`), porque dctest7 no es GM. `worldSnapshot.ts` restaura ahora también las
  columnas de Prestigio.

## T4 y T5

- Los hechizos modernos son métodos AS2 de `dofus.utils.DofusTranslator` en `loader.swf` (documentado en
  `tools/pipeline/README.md`); se extraen con un intérprete AVM1 acotado (`tools/pipeline/src/avm1/interp.ts`). Los ids
  del catálogo son `legacy_spell_id` (21001 a 27043), los que llegan en `SL`, no `demonis_spell_id`. Nombres y
  descripciones propios en francés (no hay español en el loader); efectos estándar en español desde el lang.
- Los 25 sprites modernos y las 9 criaturas ya salían del pipeline del 08; los 5 gfx restantes de la tabla (portal y
  runas) son clips de hechizo. Arreglado el `GM` de monstruo con la marca `DM1857=PASSIVE_BOMB` de la bomba, que hacía
  descartar el actor (test en rojo antes).

## Verificación final (en `main`, tras `be2ab814`)

```
$ pnpm check
 Test Files  361 passed (361)
      Tests  3037 passed (3037)

$ pnpm pipeline demonis-modern-spells --rc <RC>
demonis-modern-spells: 7 clases, 154 hechizos, 308 iconos
(dos pasadas, mismo md5 82dd292806976a6b7558f3352541c7f5)

$ DC_RC=<RC> npx vitest run --project pipeline-rc tools/pipeline/test/rc/demonis-modern-spells.rc.test.ts
 3 passed

$ pnpm test:e2e sprint28                  (T9)
 ✓ sprint28 demonis character  (43 s)
 Tests  1 passed (1)

$ cd apps/desktop && xvfb-run -a pnpm exec playwright test --project=ui sprint28   (revisión final)
 9 passed
```

`pnpm test:pipeline -- demonis-modern-spells` no filtra (lanza todo `pipeline-rc`): el test se ejecuta pasando la ruta.

## Capturas (pendientes de aprobación, solo Linux)

- `sprint28-modern-preview`: 14 combinaciones clase y sexo más 7 teñidas.
- `sprint28-modern-bomb` y su ampliación.
- `sprint28-dual-class` (Hechizos de Zobal) y `-presentation`.
- `sprint28-prestige`, `-rank3` (escenario derivado con rango 3) y `sprint28-banner-prestige-xp`.
- `sprint28-quicksets` y `sprint28-quickset-dialog`.
- Regenerada `sprint27-plus-menu` (la fila «Doble clase» ya está habilitada).

La revisión final comparó el proyecto `ui` entero en `87138e5b` y en `HEAD`: el sprint no rompió ninguna captura ajena.

## Revisión final

Un hallazgo arreglado: el grimorio decidía por la clase principal qué hechizos suben solos; con doble clase el servidor
lo decide hechizo a hechizo (`Player.java:2006`). Ahora un hechizo del catálogo moderno es automático (test
`decides automatic upgrades per spell with a dual class`, en rojo antes). Cuatro mejoras opcionales en
`docs/backlog.md`.

## Desviaciones

- Rutas: etapas en `tools/pipeline/src/data/`; parsers de conjuntos en `packets/item.ts`.
- `spells.json` lleva además `classes.name`, `classes.role` (especialidad), `ranks.criticalEffects` y `ranks.row`.
- Nombres de las clases modernas en el español provisional de `MODERN_CLASSES`; especialidad en francés del loader.
- Ventana Clase secundaria: Presentación y Hechizos en pestañas; «Elegir como secundaria» en la cabecera del panel.
- Ventana Prestigio a la derecha de Características (a la izquierda no cabe); rango 0 como «Prestigio 0».
- Tira de conjuntos en una segunda fila del Inventario (no cabe bajo la silueta); iconos reales de
  `icons/emblems/customset/<n>.svg`.
- Intenciones de doble clase y conjuntos con rechazos locales extra (`busy`, `occupied`, `notFound`, `unavailable`).

## Preguntas abiertas (en `docs/decisions.md`)

| # | Decisión |
|---|---|
| 1 | Iconos de conjuntos: `RC/clips/emblems/customset/<n>.swf`, ya en `assets-out/icons/emblems/customset/` |
| 2 | Catálogo moderno documentado en `tools/pipeline/README.md`; ids `legacy_spell_id` |
| 3 | Especialidad de las modernas desde `Banner.demonisRole1543` (francés) |

## Pendiente

- Aprobación del usuario de las capturas `sprint28-*` y de la regenerada `sprint27-plus-menu`.
- Con el cliente Flash: grabar las ventanas «Classe secondaire» y Prestigio (T1 paso 5), la vista previa de las 7
  clases y la bomba (T5), y comparar con SSIM; confirmar que el Flash también enseña grises las clases 22 a 27 con los
  colores originales.
