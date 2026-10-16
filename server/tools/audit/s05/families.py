#!/usr/bin/env python3
"""Reparto de los métodos de GameClient por familia de paquetes (sprint S05).

Desde cada método de entrada (`parseXxx` de `parsePacket`) recorre las llamadas internas; un
método va a la familia que lo alcanza sola. Los que alcanzan varias se quedan en GameClient.
Uso: families.py  (imprime una línea por familia con los métodos, lista para move-methods.py)
"""
import re
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kt_members as km  # noqa: E402

ENTRIES = {
    "AccountPackets account": ["parseAccountPacket"],
    "BasicsPackets basics": ["parseBasicsPacket"],
    "ConquestPackets conquest": ["parseConquestPacket"],
    "ChannelPackets channel": ["parseChanelPacket"],
    "DialogPackets dialog": ["parseDialogPacket"],
    "DocumentPackets document": ["parseDocumentPacket"],
    "ExchangePackets exchange": ["parseExchangePacket"],
    "EnvironmentPackets environment": ["parseEnvironementPacket"],
    "FriendPackets friend": ["parseFrienDDacket"],
    "FightPackets fight": ["parseFightPacket"],
    "GamePackets game": ["parseGamePacket"],
    "GuildPackets guild": ["parseGuildPacket"],
    "HousePackets house": ["parseHousePacket", "parseHouseKodePacket"],
    "EnemyPackets enemy": ["parseEnemyPacket"],
    "JobPackets job": ["parseJobOption"],
    "ObjectPackets objects": ["parseObjectPacket"],
    "PartyPackets party": ["parseGroupPacket"],
    "MountPackets mount": ["parseMountPacket"],
    "QuestPackets quest": ["parseQuestData"],
    "SpellPackets spell": ["parseSpellPacket"],
    "TrollFairPackets trollFair": ["parseFoireTroll"],
    "WaypointPackets waypoint": ["parseWaypointPacket"],
    "PanelPackets panel": ["parsePanel"],
    "DemonisPackets demonis": ["parseDemonisClientPacket"],
    "MapPackets map": ["parseMapPacket"],
    "RapidStuffPackets rapidStuff": ["parseNativeRapidStuff"],
}

src = (km.ac.SERVER / "game/src/game/GameClient.kt").read_text(encoding="utf-8")
ms = [m for m in km.members(src, "GameClient") if m.kind == "fun"]
names = {m.name for m in ms}
calls = defaultdict(set)
for m in ms:
    code = km.ac.lex(m.text(src), True).code
    body = code[code.index("("):]
    for w in re.findall(r"(?<![\w.])(?:this\.)?([A-Za-z_]\w*)\s*\(", body):
        if w in names and w != m.name:
            calls[m.name].add(w)
reach = defaultdict(set)
for fam, entries in ENTRIES.items():
    stack = [e for e in entries if e in names]
    seen = set(stack)
    while stack:
        n = stack.pop()
        for c in calls[n]:
            if c not in seen and c != "parsePacket":
                seen.add(c)
                stack.append(c)
    for n in seen:
        reach[n].add(fam)
# llamados desde parsePacket u otros métodos que se quedan: compartidos
by_fam = defaultdict(list)
shared = []
for m in ms:
    fams = reach.get(m.name, set())
    if len(fams) == 1:
        by_fam[next(iter(fams))].append(m.name)
    elif fams:
        shared.append((m.name, sorted(f.split()[0] for f in fams)))
for fam in ENTRIES:
    if by_fam.get(fam):
        lines = sum(m.end - m.start for m in ms if m.name in by_fam[fam])
        print(f"{fam} {' '.join(dict.fromkeys(by_fam[fam]))}  # {src.count(chr(10), 0, 0)}{lines} chars")
print("# compartidos:", shared)
print("# sin familia:", [m.name for m in ms if m.name not in reach])
