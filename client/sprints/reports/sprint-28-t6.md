# Sprint 28, T6: ventana Clase secundaria

Ejecutor: `s28_t6` (Sonnet 5.5). Estado: HECHO (capturas generadas en Linux, pendientes de aprobación del usuario).

## Qué se hizo

- `packages/ui/src/panels/dual-class/`: `DualClassWindow` (880×640), CSS de módulo con tokens e índice. Presentacional: recibe
  `demonis.dualClass`, la lista de clases (`DualClassInfo`), `spellsOf(classId)` (hechizos con su icono ya resuelto), `fighting` y
  `onIntent`. Estados: cargando (esqueleto, sin `YDC`), normal, deshabilitado (combate: botones inactivos con tooltip «No disponible
  en combate»; `allowed` vacío: aviso «La doble clase está desactivada en este servidor»), pendiente (botón en `loading`) y error
  (banda `--c-danger` con el texto de `dualClass.error`). Elegir y quitar abren `Dialog` de confirmación antes de mandar
  `dualClassChoose` / `dualClassRemove`. Filas con «Principal», «Actual», guion o candado (clase fuera de `allowed`). Paginador de 3
  hechizos (`1-3 / 22`), descripción del hechizo en tooltip.
- Host `apps/desktop/src/renderer/panels/DualClassHost.tsx` (`useWindowOpen("dual-class")`, manda `dualClassQuery` al abrir) y
  `dualClassView.ts` (datos de clases y hechizos): históricas desde `lang.classes.G[id]` (`sn`, `sd`, `d`, `s`; retrato
  `demonis/classes/<slug>.webp`) y modernas desde `MODERN_CLASSES` y `spells.json` (`classes.<id>.role` como especialidad,
  `classes.<id>.spells`); hechizos con `spellInfo`; iconos con `SpellIcon` (atlas) o `SpellFileIcon` (suelto).
- Menú «+»: `PlusWindowId` gana `"dual-class"` y la fila «Doble clase» queda habilitada (se retira `hud.plus.dualClassSoon`).
- Textos `panels.dualClass.*` en `packages/ui/src/i18n/es.json`. Montaje en `main.tsx` (`<DualClassHost/>` tras `AchievementsHost`).
- Tests `packages/ui/test/panels/DualClassWindow.test.tsx`: `DualClassWindow shows lock for not allowed class`,
  `DualClassWindow confirms before remove`, `DualClassWindow paginates spells by three`, más elegir con confirmación, combate y lista
  vacía, y cargando/pendiente/error. `PlusMenu.test.tsx` actualizado (Doble clase abre `dual-class`).
- Capturas `apps/desktop/e2e/visual/sprint28-dual-class.spec.ts`: `sprint28-dual-class.png` (pestaña Hechizos de Zobal) y
  `sprint28-dual-class-presentation.png`. `sprint27-plus-menu` se regeneró: Doble clase ya no está deshabilitada, el tooltip de la
  captura pasa a «Comandos» (el spec se ajustó).

## Comandos

```
pnpm exec vitest run packages/ui/test/panels/DualClassWindow.test.tsx packages/ui/test/hud/PlusMenu.test.tsx   # 9 passed
cd apps/desktop && pnpm exec electron-vite build
xvfb-run -a pnpm exec playwright test --project=ui sprint28-dual-class --update-snapshots   # 2 passed
xvfb-run -a pnpm exec playwright test --project=ui sprint28-dual-class sprint27-plus-menu   # pasa sin --update-snapshots
pnpm check   # en verde
```

## Diferencias aceptadas frente a `classes-secondaires.png`

- La captura muestra a la vez retrato y lista de hechizos; esa maqueta no cabe en 640 de alto, así que «Presentación» (retrato,
  especialidad, descripción) y «Hechizos» (3 filas y paginador) son pestañas que se alternan.
- El botón «Elegir como secundaria» va en la cabecera del panel derecho, a la derecha del nombre, para no apretar el paginador.
- Nombres de las clases modernas en español provisional (`MODERN_CLASSES`: Tymador, Selotrop...) y no en francés como la captura;
  la especialidad de las modernas sí sale en francés del loader («Masques - boucliers»), como pedía T4.
- Pestañas Históricas/Modernas: la activa en madera oscura (como la captura); retrato recortado con `object-fit: cover`.
- Hechizos con `Rango 1 · Nv. <minLevel>` del primer rango.
- Los tooltips de hechizo no son enfocables por teclado (regla a11y de Biome en elementos no interactivos).
