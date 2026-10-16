#!/usr/bin/env python3
"""Último paso de moves.sh (sprint S05): quita lo que el traslado deja sin uso.

- `private val log` (y su import) en los manejadores que no registran nada;
- `javaSplit` privado de GameClient.kt si ya no lo llama nadie allí.
"""
import re
from pathlib import Path

SERVER = Path(__file__).resolve().parents[3]
GC = SERVER / "game/src/game/GameClient.kt"
for p in sorted((SERVER / "game/src/game/handler").glob("*Packets.kt")):
    t = p.read_text(encoding="utf-8")
    if not re.search(r"(?<![\w.])log\.", t):
        t = re.sub(r"^private val log = LoggerFactory\.getLogger\(.*\)\n\n", "", t, flags=re.M)
        if "LoggerFactory" not in t.split("\nclass ", 1)[1]:
            t = t.replace("import org.slf4j.LoggerFactory\n", "")
        p.write_text(t, encoding="utf-8")
# `import area.map.entity.*` heredado de GameClient: imports explícitos de lo que se usa.
ENTITY = SERVER / "game/src/area/map/entity"
entity_classes = set()
for f in ENTITY.glob("*.kt"):
    entity_classes |= set(re.findall(r"^(?:class|object|enum class|data class|interface|open class|abstract class)\s+(\w+)",
                                     f.read_text(encoding="utf-8"), re.M))
for p in sorted((SERVER / "game/src/game/handler").glob("*Packets.kt")):
    t = p.read_text(encoding="utf-8")
    if "import area.map.entity.*\n" in t:
        body = t.split("\nclass ", 1)[1]
        used = sorted(c for c in entity_classes if re.search(r"\b" + c + r"\b", body))
        t = t.replace("import area.map.entity.*\n", "".join(f"import area.map.entity.{c}\n" for c in used))
        p.write_text(t, encoding="utf-8")
gc = GC.read_text(encoding="utf-8")
if len(re.findall(r"(?<!String)\.javaSplit\(", gc)) == 0:
    i = gc.find("/** Java String.split parity")
    if i >= 0:
        j = gc.index("dropLastWhile(String::isEmpty) }\n", i) + len("dropLastWhile(String::isEmpty) }\n")
        gc = gc[:i].rstrip("\n") + "\n" + gc[j:]
    GC.write_text(gc, encoding="utf-8")

# Los campos de los manejadores, juntos y sin líneas en blanco entre ellos.
gc = GC.read_text(encoding="utf-8")
gc2 = re.sub(r"(    @JvmField val \w+Packets = game\.handler\.\w+\(this\)\n)\n(?=    @JvmField val \w+Packets)", r"\1", gc)
gc2 = gc2.replace("    @JvmField val mountPackets", "    // Manejadores por familia de paquetes (sprint S05): parsePacket reparte por la primera letra.\n    @JvmField val mountPackets", 1) \
    if "// Manejadores por familia" not in gc2 else gc2
if gc2 != gc:
    GC.write_text(gc2, encoding="utf-8")
