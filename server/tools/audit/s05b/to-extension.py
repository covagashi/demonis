#!/usr/bin/env python3
"""Traslada métodos de `Player` a funciones de extensión en `game/src/client/<Fichero>.kt` (sprint S05b).

Uso: to-extension.py [--class Fight] <Fichero> <método> [<método>...]

Por defecto parte `Player` (S05b); con `--class Fight`, `fight/Fight.kt` (S05c).

- Saca los métodos (todas las sobrecargas) de `Player.kt` con su KDoc y los escribe como
  `fun Player.m(...)` en `game/src/client/<Fichero>.kt`, en el paquete `client` (lo crea o añade
  al final). El cuerpo no cambia: dentro de una extensión `this` sigue siendo el `Player`.
- Únicas transformaciones: la sangría baja un nivel, `this@Player` pasa a `this@m`, y
  `@Synchronized` (que en una extensión bloquearía la clase del fichero) pasa a
  `return synchronized(this) { cuerpo }`, que toma el mismo monitor.
- Lo de `Player` que el cuerpo usa y era `private` se abre (`@JvmField` en propiedades sin
  accesos, para no chocar con los `getX()` escritos a mano).
- Lo trasladado queda `private` (del fichero) si nadie lo llama desde fuera de él.
- Los ficheros de otros paquetes que llaman `.m(` o `::m` reciben `import client.m`.

No compila: eso es `./gradlew compileKotlin`.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "s05"))
import kt_members as km  # noqa: E402

ac = km.ac
SERVER = ac.SERVER
SRC = SERVER / "game/src"
# Clase que se parte: Player (S05b, por defecto) o Fight (S05c, con --class Fight).
CLASSES = {"Player": ("client", "S05b"), "Fight": ("fight", "S05c")}
CLS = "Player"
if len(sys.argv) > 2 and sys.argv[1] == "--class":
    CLS = sys.argv[2]
    del sys.argv[1:3]
PKG, SPRINT = CLASSES[CLS]
CDIR = SRC / PKG
PLAYER = CDIR / f"{CLS}.kt"
WORD = re.compile(r"[A-Za-z_]\w*")
JAVA_SPLIT = ("private fun String.javaSplit(delim: String): kotlin.collections.List<String> =\n"
              "    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }\n")
LOG = f'private val log = LoggerFactory.getLogger("{PKG}.{CLS}")\n'


def package_classes(pkg: str) -> set[str]:
    out = set()
    for p in SRC.rglob("*.kt"):
        t = p.read_text(encoding="utf-8", errors="replace")
        if re.search(r"^package\s+" + re.escape(pkg) + r"\s*;?\s*$", t, re.M):
            out |= set(re.findall(r"^(?:(?:data|enum|abstract|open|sealed)\s+)*(?:class|object|interface)\s+(\w+)", t, re.M))
    return out


def extension_files() -> list[Path]:
    return sorted(p for p in CDIR.glob(f"{CLS}[A-Z]*.kt"))


def dedent(text: str) -> str:
    return "\n".join(ln[4:] if ln.startswith("    ") else ln.lstrip(" ") for ln in text.split("\n"))


def indent(text: str, n: int) -> str:
    pad = " " * n
    return "\n".join(pad + ln if ln.strip() else ln for ln in text.split("\n"))


def body_braces(text: str, decl_off: int) -> tuple[int, int] | None:
    """Posiciones de `{` y `}` del cuerpo de la función que empieza en decl_off."""
    code = ac.lex(text, True).code
    p = code.index("(", code.index("fun", decl_off))
    pe = km.match_close(code, p, "(", ")")
    k = pe + 1
    while k < len(code):
        if code[k] == "{":
            return k, km.match_close(code, k, "{", "}")
        if code[k] == "=":
            return None
        k += 1
    return None


def convert(text: str, m: km.Member, start: int) -> tuple[str, list[str]]:
    """Texto de un miembro (con KDoc) a extensión de nivel superior."""
    notes = []
    decl_off = m.decl - start
    head_end = text.index("\n", decl_off) if "\n" in text[decl_off:] else len(text)
    head = text[decl_off:head_end]
    new_head = re.sub(r"\bfun\s+(<[^>]*>\s+)?" + re.escape(m.name) + r"\s*\(",
                      lambda g: "fun " + (g.group(1) or "") + CLS + "." + m.name + "(", head, count=1)
    if new_head == head:
        raise SystemExit(f"no sé convertir la cabecera: {head.strip()}")
    text = text[:decl_off] + new_head + text[head_end:]
    if f"this@{CLS}" in text:
        text = text.replace(f"this@{CLS}", "this@" + m.name)
        notes.append(f"{m.name}: this@{CLS} -> this@{m.name}")
    sync = re.compile(r"^[ \t]*@Synchronized[ \t]*\n", re.M)
    sm = sync.search(text, 0, decl_off + len(new_head))
    if sm:
        text = text[:sm.start()] + text[sm.end():]
        decl_off -= sm.end() - sm.start()
        br = body_braces(text, decl_off)
        if br is None:
            raise SystemExit(f"{m.name}: @Synchronized con cuerpo de expresión")
        o, c = br
        inner = text[o + 1:c].strip("\n")
        text = text[:o + 1] + "\n        return synchronized(this) {\n" + indent(inner, 4) + "\n        }\n    " + text[c:]
        notes.append(f"{m.name}: @Synchronized -> synchronized(this)")
    # la cabecera a columna 0 aunque el original la tuviera mal sangrada
    text = re.sub(r"^[ \t]+((?:private\s+)?fun\s+(?:<[^>]*>\s+)?" + CLS + r"\.)", r"\1", dedent(text), count=1, flags=re.M)
    return text, notes


def main() -> int:
    if len(sys.argv) < 3:
        print(__doc__)
        return 2
    fname, names = sys.argv[1], set(sys.argv[2:])
    if not re.fullmatch(CLS + r"[A-Z]\w*", fname):
        raise SystemExit(f"el fichero se llama {CLS}<Algo>")
    src = PLAYER.read_text(encoding="utf-8")
    ms = km.members(src, CLS)
    moved = [m for m in ms if m.kind == "fun" and m.name in names]
    missing = names - {m.name for m in moved}
    if missing:
        raise SystemExit(f"no están en {CLS}: {sorted(missing)}")

    notes: list[str] = []
    out = []
    for m in moved:
        text, n = convert(m.text(src), m, m.start)
        notes += n
        out.append((m, text))

    rest = src
    for m in sorted(moved, key=lambda x: -x.start):
        rest = rest[:m.start] + rest[m.end:]
    rest = re.sub(r"\n{3,}", "\n\n", rest)

    # quién llama a lo trasladado desde fuera del fichero nuevo
    target = CDIR / f"{fname}.kt"
    others = [p for p in SRC.rglob("*.kt") if p not in (PLAYER, target)] + list((SERVER / "game/test").rglob("*.kt"))
    other_code = {p: ac.lex(p.read_text(encoding="utf-8", errors="replace"), True).code for p in others}
    rest_code = ac.lex(rest, True).code
    external = set()
    for n in names:
        rx = re.compile(r"(?<![\w])" + n + r"\s*\(|::" + n + r"\b")
        if rx.search(rest_code) or any(rx.search(c) for c in other_code.values()):
            external.add(n)
    bodies = []
    for m, text in out:
        if m.name in external:
            text = re.sub(r"^(\s*)private\s+(fun\s)", r"\1\2", text, count=1, flags=re.M)
        bodies.append(text.rstrip("\n") + "\n")
    body_text = "\n".join(bodies)
    body_code = ac.lex(body_text, True).code
    words = set(WORD.findall(body_code))

    # abrir lo privado de Player que usan los cuerpos
    ms2 = km.members(rest, CLS)
    edits = []
    for m2 in ms2:
        if m2.name not in words:
            continue
        head = rest[m2.decl:rest.find("\n", m2.decl)]
        if not re.search(r"\bprivate\b", head.split("=")[0]):
            continue
        new = re.sub(r"\bprivate\s+", "", head, count=1)
        if m2.kind != "fun" and "@JvmField" not in new and "lateinit" not in new:
            full = m2.text(rest)
            if "get()" not in full and "set(" not in full and "@JvmName" not in full and " by " not in head:
                new = re.sub(r"^(\s*)", r"\1@JvmField ", new, count=1)
        edits.append((m2.decl, m2.decl + len(head), new))
        notes.append(f"{CLS}.{m2.name}: deja de ser private")
    for a, b, t in sorted(edits, reverse=True):
        rest = rest[:a] + t + rest[b:]

    # miembros del companion usados sin calificar
    pcode = ac.lex(src, True).code
    ci = pcode.index("{", pcode.index("companion object"))
    ce = km.match_close(pcode, ci, "{", "}")
    comp_names = {}  # nombre -> posición de su línea en src (solo miembros directos del companion)
    k = ci + 1
    while k < ce:
        if pcode[k] == "{":
            k = km.match_close(pcode, k, "{", "}") + 1
            continue
        dm = re.compile(r"\b(?:val|var|fun)\s+(\w+)").match(pcode, k)
        if dm and not (pcode[k - 1].isalnum() or pcode[k - 1] == "_"):
            comp_names[dm.group(1)] = pcode.rfind("\n", 0, k) + 1
            k = dm.end()
            continue
        k += 1
    comp_imports = {f"import {PKG}.{CLS}.Companion.{c}" for c in comp_names
                    if re.search(r"(?<![\w.])" + c + r"\b", body_code) and not re.search(r"\bfun\s+" + CLS + r"\." + c + r"\b", body_code)}

    # lo privado del companion que usan los cuerpos
    for c in sorted(comp_names):
        if f"import {PKG}.{CLS}.Companion.{c}" not in comp_imports:
            continue
        ls = rest.find("\n", rest.index("companion object"))
        hm = re.compile(r"^([ \t]*)private\s+((?:const\s+)?(?:val|var|fun)\s+" + re.escape(c) + r"\b)", re.M).search(rest, ls)
        if hm:
            rest = rest[:hm.start()] + hm.group(1) + hm.group(2) + rest[hm.end():]
            notes.append(f"{CLS}.Companion.{c}: deja de ser private")

    # fichero nuevo o existente
    imports = re.findall(r"^import .*$", src, re.M)
    need = set(comp_imports)
    for imp in imports:
        last = imp.split()[-1].split(".")[-1].strip("`")
        if last == "*" and imp.startswith("import java."):
            need.add(imp)
        elif last == "*":
            # comodín de un paquete propio: solo las clases que se usan (detekt veta comodines nuevos)
            pkg = imp.split()[-1][:-2]
            need |= {f"import {pkg}.{c}" for c in package_classes(pkg) if c in words}
        elif last in words:
            need.add(imp)
    if "LoggerFactory" in body_code or re.search(r"\blog\.", body_code):
        need.add("import org.slf4j.LoggerFactory")
    if target.exists():
        t = target.read_text(encoding="utf-8")
        have = set(re.findall(r"^import .*$", t, re.M))
        t = re.sub(r"^import .*\n", "", t, flags=re.M)
        tail_marker = "\nprivate fun String.javaSplit"
        if tail_marker in t:
            i = t.index(tail_marker)
            t = t[:i].rstrip("\n") + "\n\n" + body_text + t[i:]
        else:
            t = t.rstrip("\n") + "\n\n" + body_text
        need |= have
    else:
        t = (f"package {PKG}\n\n"
             + (LOG + "\n" if re.search(r"\blog\.", body_code) else "")
             + f"// Trasladado de `{CLS}` en el sprint {SPRINT}: extensiones con el cuerpo original (ver `tools/audit/s05b`).\n\n"
             + body_text)
    if re.search(r"\blog\.", body_code) and LOG not in t:
        t = t.replace(f"package {PKG}\n\n", f"package {PKG}\n\n" + LOG + "\n", 1)
    if "javaSplit" in body_code and "private fun String.javaSplit" not in t:
        t = t.rstrip("\n") + "\n\n" + JAVA_SPLIT
    pkg_end = t.index("\n") + 1
    t = t[:pkg_end] + "\n" + "\n".join(sorted(need)) + "\n\n" + t[pkg_end:].lstrip("\n")
    target.write_text(t, encoding="utf-8")
    PLAYER.write_text(rest, encoding="utf-8")

    # imports en los llamadores de otros paquetes
    pub = external
    touched = 0
    for p, code in other_code.items():
        txt = p.read_text(encoding="utf-8", errors="replace")
        pm = re.search(r"^package\s+([\w.]+)", txt, re.M)
        if pm and pm.group(1) == PKG:
            continue
        add = []
        for n in sorted(pub):
            if re.search(r"\.\s*" + n + r"\s*\(|::" + n + r"\b", code) and f"import {PKG}.{n}\n" not in txt:
                add.append(f"import {PKG}.{n}")
        if not add:
            continue
        lines = txt.split("\n")
        idx = max((i for i, ln in enumerate(lines) if ln.startswith("import ")), default=None)
        if idx is None:
            idx = next(i for i, ln in enumerate(lines) if ln.startswith("package "))
            lines[idx + 1:idx + 1] = [""] + add
        else:
            lines[idx + 1:idx + 1] = add
        p.write_text("\n".join(lines), encoding="utf-8")
        touched += 1
    for n in notes:
        print(n)
    print(f"{fname}: {len(moved)} funciones; {CLS} {src.count(chr(10))} -> {rest.count(chr(10))} líneas; "
          f"imports nuevos en {touched} ficheros")
    return 0


if __name__ == "__main__":
    sys.exit(main())
