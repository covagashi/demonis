"""Parche de la referencia para el sprint 06: cadenas literales de AVM1 en UTF-8.

Importarlo antes de usar avm1eval.evaluate (lo hacen langdump.py y mapdump.py)."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import struct
import avm1eval
from swflib import Reg, Undef


def push_vals_utf8(p, pool):
    """push_vals de swflib.py con las cadenas literales (tipo 0) en UTF-8 y no en latin1.

    Los SWF de datos son version 6: sus cadenas son UTF-8. Con latin1, "N°" sale como
    "NÂ°" (mojibake). Es la unica diferencia con swflib.push_vals."""
    out = []; i = 0
    while i < len(p):
        t = p[i]; i += 1
        if t == 0: e = p.index(bytes([0]), i); out.append(p[i:e].decode("utf-8", "replace")); i = e + 1
        elif t == 1: out.append(struct.unpack("<f", p[i:i+4])[0]); i += 4
        elif t == 2: out.append(None)
        elif t == 3: out.append(Undef())
        elif t == 4: out.append(Reg(p[i])); i += 1
        elif t == 5: out.append(bool(p[i])); i += 1
        elif t == 6:
            raw = p[i:i+8]; v = struct.unpack("<d", raw[4:] + raw[:4])[0]; i += 8; out.append(int(v) if v == int(v) else v)
        elif t == 7: out.append(struct.unpack("<i", p[i:i+4])[0]); i += 4
        elif t == 8: k = p[i]; i += 1; out.append(pool[k] if k < len(pool) else None)
        elif t == 9: k = struct.unpack("<H", p[i:i+2])[0]; i += 2; out.append(pool[k] if k < len(pool) else None)
        else: break
    return out


avm1eval.push_vals = push_vals_utf8
