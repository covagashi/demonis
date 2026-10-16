#!/usr/bin/env python3
"""Traslada métodos de `GameClient` a un manejador de `game/handler/` (sprint S05, T1).

Uso: move-methods.py <Clase> <campo> <método> [<método>...]

- Saca los métodos (todas las sobrecargas) de `GameClient.kt` con su KDoc y los escribe en
  `game/src/game/handler/<Clase>.kt` (lo crea o añade al final).
- Dentro de los cuerpos: `this` suelto y `this@GameClient` pasan a `client`; una llamada a un
  método que sigue en `GameClient` pasa a `client.m(...)` y a uno de otro manejador a
  `client.<campo>.m(...)`. Los campos de `GameClient` se leen por accesos con el mismo nombre.
- En `GameClient` y en los demás manejadores, las llamadas a lo trasladado pasan por el campo
  del manejador nuevo (`@JvmField val <campo> = <Clase>(this)`).
- Visibilidad: lo trasladado queda `private` salvo que se llame desde fuera del manejador; lo de
  `GameClient` que el manejador usa deja de ser `private`.

Imprime los cambios que no son textuales para revisarlos. No compila: eso es `./gradlew`.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kt_members as km  # noqa: E402

ac = km.ac
SERVER = ac.SERVER
GC = SERVER / "game/src/game/GameClient.kt"
HDIR = SERVER / "game/src/game/handler"
WORD = re.compile(r"[A-Za-z_]\w*")
HANDLER_FIELD = re.compile(r"@JvmField val (\w+) = (?:game\.handler\.)?(\w+)\(this\)")

LITERAL_TYPES = [
    (re.compile(r"^-?\d+L$"), "Long"),
    (re.compile(r"^-?\d+$"), "Int"),
    (re.compile(r"^(true|false)$"), "Boolean"),
    (re.compile(r"^Int\.(MIN|MAX)_VALUE$"), "Int"),
    (re.compile(r"^Lang\.\w+$"), "Byte"),
]


def prop_type(head: str) -> str:
    m = re.search(r"\b(?:val|var)\s+\w+\s*:\s*([^=]+?)\s*(=|$)", head)
    if m:
        return m.group(1).strip()
    init = head.split("=", 1)[1].strip()
    for rx, t in LITERAL_TYPES:
        if rx.match(init):
            return t
    raise SystemExit(f"no sé el tipo de: {head.strip()}")


def handlers() -> dict[str, tuple[str, Path, set[str]]]:
    """campo -> (clase, fichero, funciones)"""
    out = {}
    gc = GC.read_text(encoding="utf-8")
    for field, cls in HANDLER_FIELD.findall(gc):
        f = HDIR / f"{cls}.kt"
        names = {m.name for m in km.members(f.read_text(encoding="utf-8"), cls) if m.kind == "fun"}
        out[field] = (cls, f, names)
    return out


def tokens(code: str):
    for m in WORD.finditer(code):
        yield m.start(), m.end(), m.group(0)


def rewrite(src: str, code: str, fn) -> str:
    """Aplica fn(pos, end, word, code) -> reemplazo|None sobre cada palabra de código."""
    out = []
    last = 0
    for s, e, w in tokens(code):
        if s > 0 and (code[s - 1].isalnum() or code[s - 1] == "_"):
            continue
        r = fn(s, e, w, code)
        if r is not None:
            rs, re_, txt = r
            out.append(src[last:rs])
            out.append(txt)
            last = re_
    out.append(src[last:])
    return "".join(out)


def prev_char(code: str, s: int) -> str:
    j = s - 1
    while j >= 0 and code[j] in " \t":
        j -= 1
    return code[j] if j >= 0 else ""


def next_char(code: str, e: int) -> str:
    j = e
    while j < len(code) and code[j] in " \t":
        j += 1
    return code[j] if j < len(code) else ""


def strip_private(text: str) -> str:
    """Quita `private` de la línea de la declaración (no del KDoc)."""
    lines = text.split("\n")
    for i, ln in enumerate(lines):
        if re.search(r"\b(fun|val|var)\b", ln) and not ln.lstrip().startswith(("*", "/")):
            lines[i] = re.sub(r"\bprivate\s+", "", ln, count=1)
            break
    return "\n".join(lines)


VIA_CLIENT = r"((?:getGameClient\(\)|gameClient)\s*!*\??\.\s*)"


def via_client(text: str, names: set[str], field: str) -> tuple[str, bool]:
    """`x.getGameClient().m(` hacia un método trasladado pasa por el campo del manejador."""
    rx = re.compile(VIA_CLIENT + r"(" + "|".join(map(re.escape, sorted(names))) + r")(\s*\()")
    new = rx.sub(lambda m: m.group(1) + field + "." + m.group(2) + m.group(3), text)
    return new, new != text


def main():
    if len(sys.argv) < 4:
        print(__doc__)
        return 2
    cls, field, names = sys.argv[1], sys.argv[2], set(sys.argv[3:])
    hs = handlers()
    if field in hs and hs[field][0] != cls:
        raise SystemExit(f"el campo {field} ya es de {hs[field][0]}")
    other = {f: v for f, v in hs.items() if f != field}
    fn_owner = {}
    for f, (_, _, fns) in other.items():
        for n in fns:
            fn_owner[n] = f

    gc = GC.read_text(encoding="utf-8")
    ms = km.members(gc, "GameClient")
    moved = [m for m in ms if m.kind == "fun" and m.name in names]
    missing = names - {m.name for m in moved}
    if missing:
        raise SystemExit(f"no están en GameClient: {sorted(missing)}")
    gc_funs = {m.name for m in ms if m.kind == "fun"} - names
    gc_props = {m.name: m for m in ms if m.kind in ("val", "var") and not HANDLER_FIELD.search(m.head)}

    # --- cuerpos trasladados
    notes = []
    used_props: set[str] = set()
    used_gc_funs: set[str] = set()
    bodies = []
    for m in moved:
        text = m.text(gc)
        code = ac.lex(text, True).code

        def fix(s, e, w, code=code, mname=m.name):
            pc = prev_char(code, s)
            if w == "this":
                if code.startswith("@GameClient", e):
                    notes.append(f"{mname}: this@GameClient -> client")
                    return s, e + len("@GameClient"), "client"
                if code[e:e + 1] == "@":
                    return None
                if code[e:e + 1] == ".":
                    nm = WORD.match(code, e + 1)
                    if nm:
                        w2 = nm.group(0)
                        is_call = next_char(code, nm.end()) == "("
                        if is_call and w2 in gc_funs:
                            used_gc_funs.add(w2)
                            return s, e, "client"
                        if is_call and w2 in fn_owner:
                            return s, e, "client." + fn_owner[w2]
                        if w2 in gc_props:
                            used_props.add(w2)
                    return None
                notes.append(f"{mname}: this suelto -> client")
                return s, e, "client"
            if pc == "." or pc == ":" and w[0].isupper():
                return None
            if next_char(code, e) == "(" and pc not in (".",):
                # declaración `fun w(` no se toca
                before = code[max(0, s - 5):s]
                if before.endswith("fun "):
                    return None
                if w in gc_funs:
                    used_gc_funs.add(w)
                    return s, s, "client."
                if w in fn_owner:
                    return s, s, f"client.{fn_owner[w]}."
                return None
            if w in gc_props and pc != ".":
                used_props.add(w)
            return None

        new = rewrite(text, code, fix)
        new, hit = via_client(new, names, field)
        if hit:
            notes.append(f"{m.name}: getGameClient() hacia {field}")
        bodies.append((m, new))

    # visibilidad de lo trasladado: público si alguien de fuera lo llama
    rest_gc = gc
    for m in sorted(moved, key=lambda x: -x.start):
        rest_gc = rest_gc[:m.start] + rest_gc[m.end:]
    rest_code = ac.lex(rest_gc, True).code
    external = set()
    for n in names:
        if re.search(r"(?<![\w.])(this\.)?" + n + r"\s*\(", rest_code) or re.search(r"\." + n + r"\s*\(", rest_code):
            external.add(n)
    for n in names:
        if re.search(VIA_CLIENT + n + r"\s*\(", rest_code) or any(
                re.search(VIA_CLIENT + n + r"\s*\(", b) for _, b in bodies):
            external.add(n)
    for f, (_, path, _) in other.items():
        oc = ac.lex(path.read_text(encoding="utf-8"), True).code
        for n in names:
            if re.search(r"client\." + n + r"\s*\(", oc):
                external.add(n)
    # llamadas de fuera de game/ (p. ej. client.leave()): esos métodos se quedan en GameClient
    outside = set()
    for p in (SERVER / "game/src").rglob("*.kt"):
        if p == GC or p.parent == HDIR:
            continue
        c = re.sub(r"//.*", "", p.read_text(encoding="utf-8", errors="replace"))
        for n in names:
            if re.search(r"\b(getGameClient\(\)|[gG]ameClient|socket|client)\s*!*\??\.\s*" + n + r"\s*\(", c):
                outside.add(n)
    if outside:
        raise SystemExit(f"se llaman desde fuera de game/ y deben quedarse en GameClient: {sorted(outside)}")

    out_bodies = []
    for m, new in bodies:
        if m.name in external:
            new = strip_private(new)
        out_bodies.append(new.rstrip("\n") + "\n")

    # --- GameClient: quitar, redirigir llamadas, abrir visibilidad, campo del manejador
    def fix_gc(s, e, w, code):
        if w in names and next_char(code, e) == "(":
            if code[max(0, s - 4):s] == "fun ":
                return None
            pc = prev_char(code, s)
            if pc == ".":
                if code[max(0, s - 5):s] == "this.":
                    return s - 5, s, field + "."
                return None
            return s, s, field + "."
        return None

    rest_gc = rewrite(rest_gc, rest_code, fix_gc)
    rest_gc, hit = via_client(rest_gc, names, field)
    if hit:
        notes.append(f"GameClient: getGameClient() hacia {field}")
    # abrir visibilidad de lo que usa el manejador
    ms2 = km.members(rest_gc, "GameClient")
    edits = []
    for m2 in ms2:
        if (m2.kind == "fun" and m2.name in used_gc_funs) or (m2.kind in ("val", "var") and m2.name in used_props):
            head = rest_gc[m2.decl:rest_gc.find("\n", m2.decl)]
            if re.search(r"\bprivate\b", head):
                newhead = re.sub(r"\bprivate\s+", "", head, count=1)
                if m2.kind != "fun" and "@JvmField" not in newhead:
                    newhead = re.sub(r"^(\s*)", r"\1@JvmField ", newhead, count=1)
                edits.append((m2.decl, m2.decl + len(head), newhead))
                notes.append(f"GameClient.{m2.name}: deja de ser private")
    for a, b, t in sorted(edits, reverse=True):
        rest_gc = rest_gc[:a] + t + rest_gc[b:]
    if field not in hs:
        anchor = rest_gc.index("    constructor(session: IoSession)")
        rest_gc = rest_gc[:anchor] + f"    @JvmField val {field} = game.handler.{cls}(this)\n\n" + rest_gc[anchor:]
    writes = [(GC, rest_gc)]

    # --- otros manejadores: client.m( -> client.<campo>.m(
    for f, (_, path, _) in other.items():
        t = path.read_text(encoding="utf-8")
        c = ac.lex(t, True).code

        def fix_o(s, e, w, code):
            if w in names and next_char(code, e) == "(" and code[max(0, s - 7):s] == "client.":
                return s, s, field + "."
            return None
        t2 = rewrite(t, c, fix_o)
        t2, _ = via_client(t2, names, field)
        if t2 != t:
            writes.append((path, t2))
            notes.append(f"{path.name}: llamadas redirigidas a {field}")

    # --- manejador
    HDIR.mkdir(exist_ok=True)
    hpath = HDIR / f"{cls}.kt"
    body_text = "\n".join(out_bodies)
    if hpath.exists():
        h = hpath.read_text(encoding="utf-8")
        existing_acc = set(re.findall(r"^    private va[lr] (\w+): .* get\(\) = client\.", h, re.M))
        close = h.rindex("\n}")
        acc = accessors(used_props - existing_acc, gc_props)
        # accesos nuevos justo antes del primer `fun`
        if acc:
            first_fun = h.index("\n    fun ") if "\n    fun " in h else h.index("\n    private fun ")
            h = h[:first_fun + 1] + acc + h[first_fun + 1:]
            close = h.rindex("\n}")
        h = h[:close + 1] + "\n" + body_text + h[close + 1:]
        h = with_imports(h, gc)
    else:
        h = header(cls) + accessors(used_props, gc_props) + "\n" + body_text + "}\n"
        h = with_imports(h, gc)
    if "javaSplit" in ac.lex(body_text, True).code:
        ensure_java_split()
    hpath.write_text(h, encoding="utf-8")
    for path, text in writes:
        path.write_text(text, encoding="utf-8")
    for n in notes:
        print(n)
    print(f"{cls}: {len(moved)} métodos; GameClient {gc.count(chr(10))} -> {rest_gc.count(chr(10))} líneas")
    return 0


def params_of(head: str) -> str:
    p = head.index("(")
    return head[p + 1:head.rindex(")")]


def split_params(p: str) -> list[str]:
    out, depth, cur = [], 0, ""
    for ch in p:
        if ch in "<(":
            depth += 1
        elif ch in ">)":
            depth -= 1
        if ch == "," and depth == 0:
            out.append(cur)
            cur = ""
        else:
            cur += ch
    if cur.strip():
        out.append(cur)
    return out


def accessors(props: set[str], gc_props: dict) -> str:
    lines = []
    for n in sorted(props):
        m = gc_props[n]
        t = prop_type(m.head)
        if m.kind == "var" and "get()" not in m.text(GC.read_text(encoding="utf-8")) and "@JvmName" not in m.text(GC.read_text(encoding="utf-8")):
            lines.append(f"    private var {n}: {t} get() = client.{n}; set(v) {{ client.{n} = v }}\n")
        else:
            lines.append(f"    private val {n}: {t} get() = client.{n}\n")
    return "".join(lines)


def header(cls: str) -> str:
    return (f"package game.handler\n\n"
            f"private val log = LoggerFactory.getLogger(\"game.handler.{cls}\")\n\n"
            f"/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */\n"
            f"class {cls}(private val client: GameClient) {{\n")


def with_imports(h: str, gc: str) -> str:
    """Imports de GameClient que el manejador usa, más GameClient y LoggerFactory."""
    imports = re.findall(r"^import .*$", gc, re.M)
    have = set(re.findall(r"^import .*$", h, re.M))
    code = ac.lex(h, True).code
    words = set(WORD.findall(code))
    need = {"import game.GameClient", "import org.slf4j.LoggerFactory"}
    for imp in imports:
        name = imp.split()[-1].split(".")[-1]
        if name == "*" or name in words:
            need.add(imp)
    # clases del paquete game que GameClient usaba sin import
    for p in (SERVER / "game/src").rglob("*.kt"):
        t = p.read_text(encoding="utf-8", errors="replace")[:3000]
        if re.search(r"^package game;?$", t, re.M) and p != GC:
            for c in re.findall(r"^(?:class|object|enum class|data class|interface)\s+(\w+)", t, re.M):
                if c in words:
                    need.add(f"import game.{c}")
    gcode = ac.lex(gc, True).code
    ci = gcode.index("{", gcode.index("companion object"))
    comp = gcode[ci:km.match_close(gcode, ci, "{", "}")]
    for c in set(re.findall(r"(?:const val|@JvmField val|fun)\s+(\w+)", comp)):
        if c in words and not re.search(r"\bfun\s+" + c + r"\b", code):
            need.add(f"import game.GameClient.Companion.{c}")
    body = re.sub(r"^import .*\n", "", h, flags=re.M)
    lines = sorted(need | have)
    pkg_end = body.index("\n") + 1
    return body[:pkg_end] + "\n" + "\n".join(lines) + "\n" + body[pkg_end:].lstrip("\n").join(["\n", ""]) if False else \
        body[:pkg_end] + "\n" + "\n".join(lines) + "\n\n" + body[pkg_end:].lstrip("\n")


def ensure_java_split():
    p = HDIR / "JavaSplit.kt"
    if p.exists():
        return
    p.write_text(
        "package game.handler\n\n"
        "/** Java String.split parity: drops trailing empty segments (incl. \"\" -> [\"\"], \",\" -> []). */\n"
        "fun String.javaSplit(delim: String): kotlin.collections.List<String> =\n"
        "    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }\n",
        encoding="utf-8")


if __name__ == "__main__":
    sys.exit(main())
