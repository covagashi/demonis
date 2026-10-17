#!/usr/bin/env python3
"""T1 del sprint S02: diff de literales Java (1.8.60) frente a Kotlin.

Para cada par de ficheros extrae los literales de cadena y carácter de los dos
lados y se queda con los que solo aparecen en el Java. Cada uno se clasifica:

- traducción: hay un literal solo-Kotlin con la misma forma salvo las letras
  (texto visible traducido al español). No es contrato.
- regex: el literal Java es una regex de `split`/`replaceAll` cuyo equivalente
  literal existe en el Kotlin. Lo comprueba `traps.py` (T2).
- contrato: cumple la regla de contrato de la spec y no tiene equivalente.
  Es sospechoso hasta que tenga veredicto en `literal-verdicts.tsv`.
- texto: el resto (texto libre, logs). Informativo.

Uso: python3 tools/audit/literal-diff.py --report sprints/reports/s02-literales.md
Sale con código 1 si queda algún sospechoso sin veredicto.
"""

from __future__ import annotations

import argparse
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import audit_common as ac  # noqa: E402

VERDICTS = Path(__file__).resolve().parent / "literal-verdicts.tsv"
VALID_VERDICTS = {"corregido", "equivalente", "intencionado", "no-contrato"}

SEPARATORS = set("|;~#ù")
SQL = re.compile(r"\b(SELECT|UPDATE|INSERT|DELETE|FROM|WHERE|REPLACE INTO|VALUES|SET)\b")
PACKET = re.compile(r"^[A-Z][A-Za-z]{1,2}([A-Z+\-|;~#0-9]|$)")
KEYLIKE = re.compile(r"^[A-Za-z0-9_.\-/]+$")
REGEX_META = re.compile(r"\\([|.$^*+?()\[\]{}\\])")


def is_contract(v: str) -> bool:
    if not v.strip():
        return False
    if any(c in SEPARATORS for c in v):
        return True
    # sin letras: números, separadores como ',' o ':', formatos
    if not any(c.isalpha() for c in v):
        return True
    if SQL.search(v):
        return True
    if PACKET.match(v) and " " not in v[:4]:
        return True
    # claves de configuración, columnas, rutas de datos: sin espacios y con
    # algo que no sea una palabra suelta en minúsculas de texto
    if KEYLIKE.match(v) and len(v) >= 2 and (any(c in v for c in "._/-") or v.isupper()):
        return True
    return False


def skeleton(v: str) -> str:
    """Forma del literal sin letras: dos textos que solo difieren en palabras
    (traducción) dan el mismo esqueleto."""
    s = re.sub(r"[^\W\d_]+", "a", v)
    s = re.sub(r"a(\s*a)+", "a", s)
    return s.strip()


def unregex(v: str) -> str:
    return REGEX_META.sub(r"\1", v)


def diff_pair(jsrc: str, ksrc: str):
    jl = ac.lex(jsrc, kotlin=False).literals
    kl = ac.lex(ksrc, kotlin=True).literals
    jc = Counter(lit.value for lit in jl)
    kc = Counter(lit.value for lit in kl)
    only_j = jc - kc
    only_k = kc - jc
    jlines = defaultdict(list)
    for lit in jl:
        jlines[lit.value].append(lit.line)
    return only_j, only_k, jlines, len(jl), len(kl)


def classify(v: str, only_k: Counter, k_skeletons: set[str], kc_all: set[str]) -> str:
    if v != unregex(v) and unregex(v) in kc_all:
        return "regex"
    if is_contract(v):
        if any(c.isalpha() for c in v) and skeleton(v) in k_skeletons and " " in v.strip():
            return "traducción"
        return "contrato"
    if skeleton(v) in k_skeletons:
        return "traducción"
    return "texto"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--report", type=Path, required=True)
    args = ap.parse_args()

    verdicts = ac.load_verdicts(VERDICTS)
    used = set()
    rows = []  # (mod, rel, value, lines, clase, veredicto, nota)
    totals = Counter()
    for mod, rel, j, k in ac.pairs():
        jsrc = j.read_text(encoding="utf-8", errors="replace")
        ksrc = ac.kotlin_source(mod, rel, k)
        only_j, only_k, jlines, nj, nk = diff_pair(jsrc, ksrc)
        totals["literales_java"] += nj
        totals["literales_kotlin"] += nk
        if not only_j:
            continue
        kall = set(lit.value for lit in ac.lex(ksrc, kotlin=True).literals)
        ksk = {skeleton(v) for v in only_k}
        for v, cnt in sorted(only_j.items()):
            cls = classify(v, only_k, ksk, kall)
            totals[cls] += cnt
            key = (mod, rel, v)
            verdict, note = verdicts.get(key, ("", ""))
            if verdict:
                used.add(key)
            rows.append((mod, rel, v, jlines[v][:5], cls, verdict, note))

    bad = [r for r in rows if r[5] and r[5] not in VALID_VERDICTS]
    pending = [r for r in rows if r[4] == "contrato" and not r[5]]
    stale = sorted(set(verdicts) - used)

    out = []
    out.append("# S02 T1: literales Java (1.8.102 desde el S07) que no están en el Kotlin\n")
    out.append("Generado por `tools/audit/literal-diff.py`; veredictos en "
               "`tools/audit/literal-verdicts.tsv`. Referencia Java: commit "
               f"`{ac.JAVA_REF}` (1.8.102 desde el S07).\n")
    out.append("| Medida | Valor |\n| --- | --- |")
    out.append(f"| Pares de ficheros | {len(ac.pairs())} |")
    for k in ("literales_java", "literales_kotlin", "traducción", "regex", "texto", "contrato"):
        out.append(f"| {k.replace('_', ' ')} (solo Java)" if k not in ("literales_java", "literales_kotlin")
                   else f"| {k.replace('_', ' ')}", )
        out[-1] += f" | {totals[k]} |"
    out.append(f"| Sospechosos (contrato) sin veredicto | {len(pending)} |")
    out.append(f"| Veredictos que ya no casan con nada | {len(stale)} |\n")

    out.append("## Contrato: sospechosos y veredictos\n")
    out.append("| Fichero | Líneas Java | Literal | Veredicto | Nota |\n| --- | --- | --- | --- | --- |")
    for mod, rel, v, lines, cls, verdict, note in rows:
        if cls != "contrato":
            continue
        out.append(f"| `{mod}/{rel}` | {','.join(map(str, lines))} | `{ac.md_escape(v)}` | "
                   f"{verdict or '**PENDIENTE**'} | {ac.md_escape(note)} |")
    out.append("\n## Regex de split o replace (se revisan en T2)\n")
    out.append("| Fichero | Líneas Java | Literal |\n| --- | --- | --- |")
    for mod, rel, v, lines, cls, *_ in rows:
        if cls == "regex":
            out.append(f"| `{mod}/{rel}` | {','.join(map(str, lines))} | `{ac.md_escape(v)}` |")
    if stale:
        out.append("\n## Veredictos sin literal\n")
        for key in stale:
            out.append(f"- `{' / '.join(ac.md_escape(x) for x in key)}`")
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text("\n".join(out) + "\n", encoding="utf-8")

    print(f"pares={len(ac.pairs())} contrato={totals['contrato']} pendientes={len(pending)} "
          f"traduccion={totals['traducción']} regex={totals['regex']} texto={totals['texto']} "
          f"veredictos_invalidos={len(bad)} veredictos_sobrantes={len(stale)}")
    return 1 if pending or bad else 0


if __name__ == "__main__":
    sys.exit(main())
