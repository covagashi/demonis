"""Ejemplos verificados de los algoritmos de Demonis (port 1:1 de Java/AS2)."""
import urllib.parse

HASH = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_"

# --- Login: cifrado de contrasena (AS2 ank.utils.Crypt.cryptPassword) ---
def crypt_password(pwd, key):
    out = "#1"
    for i, ch in enumerate(pwd):
        c = ord(ch); k = ord(key[i])
        hi = c // 16; lo = c % 16
        out += HASH[(hi + k % 64) % 64] + HASH[(lo + k % 64) % 64]
    return out

# --- Login: descifrado (Java Password.decryptPassword) ---
def decrypt_password(p, key):
    if p.startswith("#1"): p = p[2:]
    res = ""
    for i in range(0, len(p), 2):
        k = ord(key[i // 2])
        a = HASH.index(p[i]) + 64 - k
        if a < 0: a += 64
        a *= 16
        b = HASH.index(p[i + 1]) + 64 - k
        if b < 0: b += 64
        res += chr(a + b)
    return res

# --- celdas ---
def cell_to_code(c): return HASH[c // 64] + HASH[c % 64]
def code_to_cell(s): return HASH.index(s[0]) * 64 + HASH.index(s[1])

# --- mapas (Java CryptManager.decryptMapData / AS2 Aks.decypherData) ---
def prepare_key(hexkey):
    s = "".join(chr(int(hexkey[i:i+2], 16)) for i in range(0, len(hexkey), 2))
    return urllib.parse.unquote(s)

def checksum(s):
    return "0123456789ABCDEF"[sum(ord(c) % 16 for c in s) % 16]

def decypher(data, key, c):
    out = []
    for i in range(0, len(data) - 1, 2):
        out.append(chr(int(data[i:i+2], 16) ^ ord(key[(i // 2 + c) % len(key)])))
    return urllib.parse.unquote("".join(out))

def cypher(plain, key, c):  # inverso (para generar ejemplo); el cliente no lo necesita
    return "".join("%02x" % (ord(ch) ^ ord(key[(i + c) % len(key)])) for i, ch in enumerate(plain))

def decrypt_map(data, hexkey):
    k = prepare_key(hexkey)
    return decypher(data, k, int(checksum(k), 16) * 2)

# --- decodificacion de celda (AS2 ank.battlefield.utils.Compressor.uncompressCell) ---
def uncompress_cell(s):
    b = [HASH.index(ch) for ch in s]
    cell = {"active": bool((b[0] & 32) >> 5)}
    cell.update(
        lineOfSight=bool(b[0] & 1),
        layerGroundRot=(b[1] & 48) >> 4,
        groundLevel=b[1] & 15,
        movement=(b[2] & 56) >> 3,
        layerGroundNum=((b[0] & 24) << 6) + ((b[2] & 7) << 6) + b[3],
        groundSlope=(b[4] & 60) >> 2,
        layerGroundFlip=bool((b[4] & 2) >> 1),
        layerObject1Num=((b[0] & 4) << 11) + ((b[4] & 1) << 12) + (b[5] << 6) + b[6],
        layerObject1Rot=(b[7] & 48) >> 4,
        layerObject1Flip=bool((b[7] & 8) >> 3),
        layerObject2Flip=bool((b[7] & 4) >> 2),
        layerObject2Interactive=bool((b[7] & 2) >> 1),
        layerObject2Num=((b[0] & 2) << 12) + ((b[7] & 1) << 12) + (b[8] << 6) + b[9],
    )
    return cell

if __name__ == "__main__":
    key = "abcdefghijklmnopqrstuvwxyzabcdef"  # clave HC de ejemplo (32 letras a-z)
    enc = crypt_password("admin", key)
    print("cryptPassword('admin', key) =", enc)
    print("decrypt ->", decrypt_password(enc, key))
    print("cell 314 ->", cell_to_code(314), "| 'eA' ->", code_to_cell("eA"), "| 0 ->", cell_to_code(0), "| 478 ->", cell_to_code(478))
    hexkey = "".join("%02x" % ord(c) for c in "ClaveDeEjemplo42")
    k = prepare_key(hexkey); c = int(checksum(k), 16) * 2
    plain = "Hhaaeaaaaa" + "bhGaeaaaaa"
    enc_map = cypher(plain, k, c)
    print("hexkey", hexkey, "prepared", k, "checksum", checksum(k), "offset", c)
    print("cyphered", enc_map, "-> decrypt", decrypt_map(enc_map, hexkey))
    for s in ["Hhaaeaaaaa", "bhGaeaaaaa", "aaGaaaaaaa"]:
        print(s, uncompress_cell(s))
