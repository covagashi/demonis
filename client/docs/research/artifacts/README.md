# Artefactos de la investigación (9 y 10 de octubre de 2026)

Copia de los scripts y salidas que generaron los informes de `docs/research/`. Antes estaban
en un directorio temporal de la sesión, que puede desaparecer.

- `py/`: scripts Python sin dependencias (`swflib.py` = parser SWF y desensamblador AVM1,
  `avm1eval.py`, `langall.py`, `gfxclassify.py`, `spellclassify.py`...) y `render.cjs` (resvg).
  Se ejecutan con `uv run python -I docs/research/artifacts/py/<script>.py ...`.
- `out/`: salidas de referencia (censos, clasificaciones, recuentos) que los tests de paridad
  del pipeline comparan.

No se copiaron los volcados del código del `loader.swf` (son código de Ankama y se regeneran
con FFDec en el sprint 05, T1 paso 5).
