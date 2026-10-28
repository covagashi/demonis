# Paridad de protocolo

Generado por `pnpm parity` (`tools/bot/scripts/parity/protocol.ts`). No se edita a mano: se regenera.

Cruza los catálogos `server-packets.json` y `client-packets.json` (tablas de P §4, P §5 y D §1) con `PACKET_TABLE`, `OUT_REGISTRY`, `fixtures/golden/**` y `fixtures/scenarios/**`. Estados: `ok` (parser o emisor y golden), `sinGolden` (implementado sin captura), `falta` (sin parser ni emisor), `excluido` (ver `exclusions.json`), `desconocido` (línea `unknown` en una captura).

## Resumen

| Familia | ok | sinGolden | falta | excluido | desconocido | total |
|---|---:|---:|---:|---:|---:|---:|
| account | 5 | 1 | 3 | 7 | 0 | 16 |
| basic | 4 | 6 | 11 | 2 | 0 | 23 |
| char | 9 | 1 | 2 | 0 | 0 | 12 |
| chat | 5 | 0 | 1 | 0 | 0 | 6 |
| conquest | 0 | 0 | 0 | 15 | 0 | 15 |
| demonis | 37 | 2 | 0 | 36 | 0 | 75 |
| dialog | 6 | 0 | 0 | 0 | 0 | 6 |
| exchange | 23 | 1 | 3 | 0 | 0 | 27 |
| fight | 18 | 4 | 12 | 0 | 0 | 34 |
| friends | 15 | 1 | 1 | 0 | 0 | 17 |
| guild | 17 | 3 | 6 | 0 | 0 | 26 |
| heroes | 0 | 0 | 2 | 0 | 0 | 2 |
| house | 7 | 1 | 1 | 0 | 0 | 9 |
| info | 8 | 0 | 2 | 1 | 0 | 11 |
| item | 17 | 4 | 6 | 3 | 0 | 30 |
| job | 9 | 0 | 4 | 0 | 0 | 13 |
| login | 1 | 0 | 0 | 0 | 0 | 1 |
| map | 19 | 5 | 8 | 3 | 0 | 35 |
| mount | 20 | 1 | 3 | 0 | 0 | 24 |
| party | 15 | 0 | 0 | 0 | 0 | 15 |
| quest | 4 | 0 | 0 | 0 | 0 | 4 |
| spell | 9 | 3 | 2 | 0 | 0 | 14 |
| zaap | 9 | 0 | 0 | 4 | 0 | 13 |
| **total** | 257 | 33 | 67 | 71 | 0 | 428 |

Resumen por familia: account: 5 ok/1 sinGolden/3 falta/7 excluido/0 desconocido; basic: 4 ok/6 sinGolden/11 falta/2 excluido/0 desconocido; char: 9 ok/1 sinGolden/2 falta/0 excluido/0 desconocido; chat: 5 ok/0 sinGolden/1 falta/0 excluido/0 desconocido; conquest: 0 ok/0 sinGolden/0 falta/15 excluido/0 desconocido; demonis: 37 ok/2 sinGolden/0 falta/36 excluido/0 desconocido; dialog: 6 ok/0 sinGolden/0 falta/0 excluido/0 desconocido; exchange: 23 ok/1 sinGolden/3 falta/0 excluido/0 desconocido; fight: 18 ok/4 sinGolden/12 falta/0 excluido/0 desconocido; friends: 15 ok/1 sinGolden/1 falta/0 excluido/0 desconocido; guild: 17 ok/3 sinGolden/6 falta/0 excluido/0 desconocido; heroes: 0 ok/0 sinGolden/2 falta/0 excluido/0 desconocido; house: 7 ok/1 sinGolden/1 falta/0 excluido/0 desconocido; info: 8 ok/0 sinGolden/2 falta/1 excluido/0 desconocido; item: 17 ok/4 sinGolden/6 falta/3 excluido/0 desconocido; job: 9 ok/0 sinGolden/4 falta/0 excluido/0 desconocido; login: 1 ok/0 sinGolden/0 falta/0 excluido/0 desconocido; map: 19 ok/5 sinGolden/8 falta/3 excluido/0 desconocido; mount: 20 ok/1 sinGolden/3 falta/0 excluido/0 desconocido; party: 15 ok/0 sinGolden/0 falta/0 excluido/0 desconocido; quest: 4 ok/0 sinGolden/0 falta/0 excluido/0 desconocido; spell: 9 ok/3 sinGolden/2 falta/0 excluido/0 desconocido; zaap: 9 ok/0 sinGolden/0 falta/4 excluido/0 desconocido.

## account

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `AB` | S→C | `common/SocketManager.java:3037-3090` | account.leaderInfo | 7 | ok |
| `AB` | C→S | `game/GameClient.java:1961` | hud.boostStat | 1 | ok |
| `AC` | S→C | `common/SocketManager.java:2935-2938` | - | 0 | falta |
| `AEc` | C→S | `game/GameClient.java:1769-1774` | - | 0 | excluido |
| `AEi` | C→S | `game/GameClient.java:859` | - | 0 | excluido |
| `AI` | S→C | `common/SocketManager.java:2950-2953` | account.playedId | 7 | ok |
| `AN` | S→C | `common/SocketManager.java:1575-1578` | stats.levelUp | 0 | sinGolden |
| `Aa` | S→C | `common/SocketManager.java:3037-3090` | account.playedId | 7 | ok |
| `Ab` | S→C | `common/SocketManager.java:1580-1588` | - | 0 | excluido |
| `Ai` | C→S | `game/GameClient.java:2088` | - | 0 | excluido |
| `Ak` | S→C | `common/SocketManager.java:1580-1588` | - | 0 | excluido |
| `Ak` | C→S | `game/GameClient.java:1798` | - | 0 | excluido |
| `Apc` | C→S | `game/GameClient.java:1807-1852` | - | 0 | falta |
| `Apk` | C→S | `game/GameClient.java:1807-1852` | - | 0 | falta |
| `Aps` | C→S | `game/GameClient.java:1807-1852` | - | 0 | excluido |
| `As` | S→C | `client/Player.java:2877-2921` | stats.full | 94 | ok |

## basic

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `BA` | C→S | `game/GameClient.java:2210` | basic.adminCommand | 0 | sinGolden |
| `BAT2` | S→C | `common/SocketManager.java:2578-2584` | basic.console | 0 | sinGolden |
| `BD` | S→C | `game/GameClient.java:2225-2234` | basic.date | 0 | sinGolden |
| `BD` | C→S | `game/GameClient.java:2225` | basic.date | 0 | sinGolden |
| `BK` | C→S | `game/GameClient.java:2186-2188` | - | 0 | excluido |
| `BM` | C→S | `game/GameClient.java:2236` | chat.say | 43 | ok |
| `BN` | S→C | `common/SocketManager.java:1116-1126` | basic.noop | 40 | ok |
| `BR` | C→S | `game/GameClient.java:2192` | - | 0 | excluido |
| `BS` | C→S | - | - | 0 | falta |
| `BT` | S→C | `game/GameClient.java:2225-2234` | basic.serverTime | 0 | sinGolden |
| `BW` | C→S | `game/GameClient.java:2517` | - | 0 | falta |
| `BWK` | S→C | `common/SocketManager.java:2320-2324` | - | 0 | falta |
| `BYA` | C→S | `game/GameClient.java:2553` | - | 0 | falta |
| `BYI` | C→S | `game/GameClient.java:2553` | - | 0 | falta |
| `BaM` | C→S | `game/GameClient.java:2577` | - | 0 | falta |
| `TC` | S→C | `other/Action.java:1278` | - | 0 | falta |
| `TV` | C→S | `game/GameClient.java:10111` | - | 0 | falta |
| `eD` | S→C | `common/SocketManager.java:1419-1424` | actor.direction | 0 | sinGolden |
| `eD` | C→S | `game/GameClient.java:6016` | - | 0 | falta |
| `eL` | S→C | `common/SocketManager.java:1419-1424` | char.emotes | 4 | ok |
| `eU` | C→S | `game/GameClient.java:6030` | - | 1 | falta |
| `eUE` | S→C | `common/SocketManager.java:1419-1424` | - | 0 | falta |
| `eUK` | S→C | `common/SocketManager.java:1419-1424` | actor.emote | 1 | ok |

## char

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `AA` | C→S | `game/GameClient.java:1872` | game.createCharacter | 2 | ok |
| `AD` | C→S | `game/GameClient.java:1978` | game.deleteCharacter | 1 | ok |
| `AG` | C→S | `game/GameClient.java:2024` | - | 0 | falta |
| `AL` | C→S | `game/GameClient.java:2090` | game.characterList | 4 | ok |
| `ALf` | C→S | `game/GameClient.java:2090` | game.characterList | 0 | sinGolden |
| `AP` | C→S | `game/GameClient.java:1862-1868` | game.requestRandomName | 1 | ok |
| `AR` | S→C | `common/SocketManager.java:299-303` | account.restrictions | 4 | ok |
| `AR` | C→S | `game/GameClient.java:2104` | - | 0 | falta |
| `AS` | C→S | `game/GameClient.java:2115` | game.selectCharacter | 3 | ok |
| `AT` | C→S | `game/GameClient.java:2132` | game.ticket | 4 | ok |
| `AV` | C→S | `game/GameClient.java:2170` | game.regionalVersion | 4 | ok |
| `Ag` | C→S | `game/GameClient.java:1999` | game.language | 4 | ok |

## chat

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `cC` | S→C | `common/SocketManager.java:287-291` | chat.channels | 7 | ok |
| `cC` | C→S | `game/GameClient.java:2784` | chat.channel | 2 | ok |
| `cMEf` | S→C | `common/SocketManager.java:1413-1417` | chat.error | 1 | ok |
| `cMK` | S→C | `common/SocketManager.java:1274-1353` | chat.message | 18 | ok |
| `cS` | S→C | `common/SocketManager.java:1155-1160` | - | 0 | falta |
| `cs` | S→C | `common/SocketManager.java:797-815` | chat.server | 142 | ok |

## conquest

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `CA` | S→C | `common/SocketManager.java:2749-2827` | - | 0 | excluido |
| `CB` | S→C | `common/SocketManager.java:2749-2827` | - | 0 | excluido |
| `CB` | C→S | `game/GameClient.java:2684` | - | 0 | excluido |
| `CD` | S→C | `common/SocketManager.java:2749-2827` | - | 0 | excluido |
| `CF` | C→S | `game/GameClient.java:2719` | - | 0 | excluido |
| `CI` | C→S | `game/GameClient.java:2704` | - | 0 | excluido |
| `CIJ` | S→C | `common/SocketManager.java:2749-2827` | - | 0 | excluido |
| `CIV` | S→C | `common/SocketManager.java:2749-2827` | - | 0 | excluido |
| `CP` | S→C | `common/SocketManager.java:2749-2827` | - | 0 | excluido |
| `CS` | S→C | `common/SocketManager.java:2749-2827` | - | 0 | excluido |
| `CW` | S→C | `common/SocketManager.java:2749-2827` | - | 0 | excluido |
| `CW` | C→S | `game/GameClient.java:2692` | - | 0 | excluido |
| `Cb` | S→C | `common/SocketManager.java:2749-2827` | - | 0 | excluido |
| `Cb` | C→S | `game/GameClient.java:2672` | - | 0 | excluido |
| `Cp` | S→C | `common/SocketManager.java:2749-2827` | - | 0 | excluido |

## demonis

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `XC` | S→C | `common/SocketManager.java:3127-3142` | demonis.controllableSummons | 1 | ok |
| `XC` | C→S | `game/GameClient.java:10268` | - | 0 | excluido |
| `XE` | S→C | `game/GameClient.java:1649` | - | 0 | excluido |
| `XE` | C→S | `game/GameClient.java:1494` | - | 0 | excluido |
| `XF` | S→C | `game/GameClient.java:1649` | - | 0 | excluido |
| `XM` | C→S | `game/GameClient.java:1014` | - | 0 | excluido |
| `XN` | C→S | `game/GameClient.java:1656` | - | 0 | excluido |
| `XR` | S→C | `game/GameClient.java:1649` | - | 0 | excluido |
| `XS` | C→S | `game/GameClient.java:1452` | - | 0 | excluido |
| `XT` | C→S | `game/GameClient.java:1002-1009` | - | 0 | excluido |
| `XV` | C→S | `game/GameClient.java:1675` | - | 0 | excluido |
| `Xc` | C→S | `game/GameClient.java:10268` | - | 0 | excluido |
| `Xe` | C→S | `game/GameClient.java:1494` | - | 0 | excluido |
| `Xr` | S→C | `game/GameClient.java:1649` | - | 0 | excluido |
| `Xs` | C→S | `game/GameClient.java:1452` | - | 0 | excluido |
| `Xt` | C→S | `game/GameClient.java:1002-1009` | - | 0 | excluido |
| `Xv` | C→S | `game/GameClient.java:1675` | - | 0 | excluido |
| `Xw` | C→S | `game/GameClient.java:1002-1009` | - | 0 | excluido |
| `YAC` | C→S | `game/GameClient.java:396-412` | demonis.autopilotCancel, demonis.cancelAutopilot | 15 | ok |
| `YAM` | S→C | `game/GameClient.java:528-549` | demonis.archimonsters | 43 | ok |
| `YAM` | C→S | `game/GameClient.java:414-435` | demonis.attackGroup | 6 | ok |
| `YAP` | C→S | `game/GameClient.java:437-453` | demonis.autopilotTo | 4 | ok |
| `YDC` | S→C | `game/GameClient.java:498-522` | demonis.dualClass | 5 | ok |
| `YDQ` | C→S | `game/GameClient.java:468-491` | demonis.dualClassQuery | 2 | ok |
| `YDR` | C→S | `game/GameClient.java:468-491` | demonis.dualClassRemove | 1 | ok |
| `YDS` | C→S | `game/GameClient.java:468-491` | demonis.dualClassChoose | 2 | ok |
| `YED` | C→S | `game/GameClient.java:455-461` | demonis.edgeGo | 2 | ok |
| `YEM` | S→C | `game/GameClient.java:528-549` | demonis.edgeExits | 4 | ok |
| `YEQ` | C→S | `game/GameClient.java:463-466` | demonis.edgeQuery | 4 | ok |
| `YFM` | S→C | `game/GameClient.java:386` | demonis.fm | 52 | ok |
| `YFM` | C→S | `game/GameClient.java:386` | demonis.fmAttempt, demonis.fmClose, demonis.fmRead | 57 | ok |
| `YGA` | C→S | `feature/gladiatrool/GladiaProtocol.java:18-39` | demonis.gladiaAction, demonis.gladiaExit, demonis.gladiaView | 12 | ok |
| `YGS` | S→C | `feature/gladiatrool/GladiaProtocol.java:18-39` | demonis.gladiaState | 13 | ok |
| `YHM` | S→C | `feature/hdv/HdvMarketProtocol.java:47-71` | demonis.hdvMarket | 23 | ok |
| `YHM` | C→S | `feature/hdv/HdvMarketProtocol.java:47-71` | hdv.market, hdv.sales | 25 | ok |
| `YHQ` | S→C | `feature/heroes/HeroQuestSync.java:115-166` | heroes.questTicket | 3 | ok |
| `YHQ` | C→S | `feature/heroes/HeroQuestSync.java:115-166` | demonis.heroesEnable, heroes.questReplay | 6 | ok |
| `YHQE1` | C→S | `game/GameClient.java:392` | demonis.heroesEnable, heroes.questReplay | 0 | sinGolden |
| `YHT` | S→C | `feature/heroes/HeroTeamProtocol.java:18-38` | heroes.team | 89 | ok |
| `YHT` | C→S | `feature/heroes/HeroTeamProtocol.java:18-38` | heroes.teamAction, heroes.teamConsumables, heroes.teamQuests +2 | 91 | ok |
| `YHV` | S→C | `feature/hdv/HdvHistoryProtocol.java:15-33` | demonis.hdvHistory | 4 | ok |
| `YHV` | C→S | `feature/hdv/HdvHistoryProtocol.java:15-33` | hdv.history | 6 | ok |
| `YIS` | S→C | `object/ItemSetPreview.java:15-58` | demonis.itemSet | 6 | ok |
| `YIS` | C→S | `object/ItemSetPreview.java:15-58` | hdv.itemSet | 7 | ok |
| `YPR` | C→S | `feature/prestige/PrestigeRuntime.java:45-48` | demonis.prestige | 2 | ok |
| `YRC` | S→C | `client/Player.java:2418` | demonis.runeShield | 4 | ok |
| `ZC` | S→C | `common/SocketManager.java:281-297` | - | 0 | excluido |
| `ZHA` | S→C | `feature/achievements/AchievementRuntime.java:159-224` | demonis.achievementCount, demonis.achievementDetail, demonis.achievementList +2 | 20 | ok |
| `ZPR` | S→C | `PrestigeRuntime.java:41-42` | demonis.prestigeCatalog, demonis.prestigeState | 104 | ok |
| `ZS` | S→C | `common/SocketManager.java:281-297` | char.alignment | 4 | ok |
| `aM` | S→C | `common/SocketManager.java:281-297` | - | 0 | excluido |
| `al` | S→C | `common/SocketManager.java:281-297` | conquest.subareas | 4 | ok |
| `am` | S→C | `common/SocketManager.java:281-297` | - | 0 | excluido |
| `bOC` | S→C | `game/GameClient.java:671-674` | - | 0 | excluido |
| `bV` | S→C | `game/GameClient.java:671-674` | - | 0 | excluido |
| `bn` | S→C | `game/GameClient.java:671-674` | - | 0 | excluido |
| `k` | C→S | `game/GameClient.java:300-307` | - | 0 | excluido |
| `r` | C→S | `game/GameClient.java:300-307` | basic.rpong | 0 | sinGolden |
| `w` | S→C | `game/GameClient.java:588-759` | - | 0 | excluido |
| `wC` | C→S | `game/GameClient.java:588` | - | 0 | excluido |
| `wG` | C→S | `game/GameClient.java:588` | - | 0 | excluido |
| `wL` | C→S | `game/GameClient.java:588` | - | 0 | excluido |
| `wa` | C→S | `game/GameClient.java:588` | - | 0 | excluido |
| `wc` | C→S | `game/GameClient.java:588` | - | 0 | excluido |
| `wg` | C→S | `game/GameClient.java:588` | - | 0 | excluido |
| `wl` | C→S | `game/GameClient.java:588` | - | 0 | excluido |
| `wmm` | C→S | `game/GameClient.java:588` | - | 0 | excluido |
| `wn` | C→S | `game/GameClient.java:588` | - | 0 | excluido |
| `xC` | S→C | `common/SocketManager.java:205-214` | item.quickSet | 11 | ok |
| `xD` | C→S | `game/GameClient.java:1362` | item.quickSetDelete | 4 | ok |
| `xE` | C→S | `game/GameClient.java:1362` | item.quickSetEdit | 6 | ok |
| `xL` | C→S | `game/GameClient.java:1362` | item.quickSetLoad | 4 | ok |
| `xS` | C→S | `game/GameClient.java:1362` | item.quickSetSave | 4 | ok |
| `z` | C→S | `game/GameClient.java:300-307` | - | 0 | excluido |
| `ÑJ` | S→C | `common/SocketManager.java:1111-1114` | - | 0 | excluido |

## dialog

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `DC` | C→S | `game/GameClient.java:2898` | dialog.talk | 11 | ok |
| `DCK` | S→C | `common/SocketManager.java:1466-1484` | dialog.create | 11 | ok |
| `DQ` | S→C | `common/SocketManager.java:1466-1484` | dialog.question | 12 | ok |
| `DR` | C→S | `game/GameClient.java:3001` | dialog.answer | 9 | ok |
| `DV` | S→C | `common/SocketManager.java:1466-1484` | dialog.leave | 20 | ok |
| `DV` | C→S | `game/GameClient.java:3146` | dialog.leave | 8 | ok |

## exchange

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `EA` | C→S | `game/GameClient.java:3228` | exchange.accept | 3 | ok |
| `EB` | C→S | `game/GameClient.java:3272` | exchange.buy | 4 | ok |
| `EBE` | S→C | `common/SocketManager.java:1486-1522` | exchange.buyError | 1 | ok |
| `EBK` | S→C | `common/SocketManager.java:1486-1522` | exchange.buyOk | 2 | ok |
| `ECK` | S→C | `common/SocketManager.java:1426-1440` | exchange.create | 30 | ok |
| `EH` | S→C | `common/SocketManager.java:2419-2468` | exchange.hdvLineUpdate, exchange.hdvLines, exchange.hdvPrice +3 | 38 | ok |
| `EH` | C→S | `game/GameClient.java:3530` | hdv.buy, hdv.lines, hdv.price +2 | 34 | ok |
| `EK` | S→C | `common/SocketManager.java:1651-1661` | exchange.ready | 50 | ok |
| `EK` | C→S | `game/GameClient.java:3708` | exchange.ready | 11 | ok |
| `EL` | S→C | `common/SocketManager.java:1442-1458` | exchange.list | 16 | ok |
| `EL` | C→S | `game/GameClient.java:3966` | job.replay | 1 | ok |
| `EM` | C→S | `game/GameClient.java:3972` | exchange.addItem, exchange.kamas, exchange.removeItem +4 | 98 | ok |
| `EMK` | S→C | `common/SocketManager.java:1614-1649` | exchange.localMove | 51 | ok |
| `EP` | C→S | `game/GameClient.java:5084` | - | 0 | falta |
| `EQ` | C→S | `game/GameClient.java:5108` | - | 0 | falta |
| `ER` | C→S | `game/GameClient.java:5396` | exchange.request, hdv.open | 17 | ok |
| `ERE` | S→C | `common/SocketManager.java:1595-1606` | exchange.requestError | 3 | ok |
| `ERK` | S→C | `common/SocketManager.java:1595-1606` | exchange.request | 6 | ok |
| `ES` | C→S | `game/GameClient.java:5800` | exchange.sell | 3 | ok |
| `ESE` | S→C | `common/SocketManager.java:1486-1522` | exchange.sellError | 1 | ok |
| `ESK` | S→C | `common/SocketManager.java:1486-1522` | exchange.sellOk | 2 | ok |
| `EV` | S→C | `common/SocketManager.java:1460-1464` | exchange.leave | 35 | ok |
| `EV` | C→S | - | exchange.leave | 23 | ok |
| `Em` | S→C | `common/SocketManager.java:1898-1945` | exchange.distantMove, exchange.hdvOfferAdded, exchange.hdvOfferRemoved | 0 | sinGolden |
| `EmK` | S→C | `common/SocketManager.java:1614-1649` | exchange.distantMove, exchange.hdvOfferAdded, exchange.hdvOfferRemoved | 41 | ok |
| `EsK` | S→C | `common/SocketManager.java:1898-1945` | exchange.storageMove | 47 | ok |
| `Ew` | S→C | `common/SocketManager.java:1898-1945` | - | 0 | falta |

## fight

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `FC` | S→C | `game/GameClient.java:7491` | fight.closedNotice | 8 | ok |
| `GE` | S→C | `fight/Fight.java:5251-6620` | fight.end | 6 | ok |
| `GJK` | S→C | `common/SocketManager.java:485-496` | fight.join | 8 | ok |
| `GP` | S→C | `common/SocketManager.java:498-509` | fight.places | 7 | ok |
| `GP` | C→S | - | - | 0 | falta |
| `GQ` | C→S | `game/GameClient.java:7443` | fight.kick, fight.leave | 0 | sinGolden |
| `GR` | S→C | `common/SocketManager.java:721-741` | fight.ready | 0 | sinGolden |
| `GR` | C→S | `game/GameClient.java:7506` | fight.ready | 7 | ok |
| `GS` | S→C | `common/SocketManager.java:871-888` | fight.start | 9 | ok |
| `GTF` | S→C | `common/SocketManager.java:1128-1140` | fight.turnEnd | 10 | ok |
| `GTL` | S→C | `fight/Fight.java:6977-6984` | fight.turnList | 11 | ok |
| `GTM` | S→C | `common/SocketManager.java:908-947` | fight.turnStats | 18 | ok |
| `GTR` | S→C | `common/SocketManager.java:1142-1153` | fight.turnReady | 10 | ok |
| `GTS` | S→C | `common/SocketManager.java:949-968` | fight.turnStart | 19 | ok |
| `GV` | S→C | `common/SocketManager.java:970-974` | fight.leave | 0 | sinGolden |
| `Gc` | S→C | `common/SocketManager.java:518-539` | map.fightFlagAdd, map.fightFlagRemove | 1 | ok |
| `Gd` | S→C | `common/SocketManager.java:2625-2645` | fight.challenge, fight.challengeResult | 13 | ok |
| `Gd` | C→S | `game/GameClient.java:7212` | - | 0 | falta |
| `Gf` | S→C | `common/SocketManager.java:1904-1921` | map.cellMark | 2 | ok |
| `Gf` | C→S | `game/GameClient.java:7222` | - | 0 | falta |
| `Gm` | C→S | `game/GameClient.java:6403` | fight.moveControlled, fight.swap | 0 | sinGolden |
| `Go` | S→C | `common/SocketManager.java:713-719` | - | 0 | falta |
| `Gp` | C→S | `game/GameClient.java:7432` | fight.place | 6 | ok |
| `Gt` | S→C | `common/SocketManager.java:541-563` | map.fightTeam | 3 | ok |
| `Gt` | C→S | `game/GameClient.java:6382-6391` | fight.pass | 4 | ok |
| `fC` | S→C | `common/SocketManager.java:479-483` | map.fightCount | 45 | ok |
| `fD` | S→C | `common/SocketManager.java:1281-1291` | - | 0 | falta |
| `fD` | C→S | `game/GameClient.java:6265-6275` | - | 0 | falta |
| `fH` | C→S | `game/GameClient.java:6278-6302` | - | 0 | falta |
| `fL` | S→C | `common/SocketManager.java:1281-1291` | - | 0 | falta |
| `fL` | C→S | `game/GameClient.java:6276` | - | 0 | falta |
| `fN` | C→S | `game/GameClient.java:6278-6302` | - | 0 | falta |
| `fP` | C→S | `game/GameClient.java:6278-6302` | - | 0 | falta |
| `fS` | C→S | `game/GameClient.java:6278-6302` | - | 0 | falta |

## friends

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `FA` | S→C | `common/SocketManager.java:1954-1981` | friends.add, friends.addError | 7 | ok |
| `FA` | C→S | `game/GameClient.java:6128` | friends.add | 8 | ok |
| `FD` | S→C | `common/SocketManager.java:1954-1981` | friends.remove, friends.removeError | 5 | ok |
| `FD` | C→S | `game/GameClient.java:6170` | friends.remove | 4 | ok |
| `FJ` | C→S | `game/GameClient.java:6212` | - | 0 | falta |
| `FL` | S→C | `common/SocketManager.java:1954-1981` | friends.list | 4 | ok |
| `FL` | C→S | `game/GameClient.java:6107` | friends.list | 4 | ok |
| `FO` | S→C | `common/SocketManager.java:1954-1981` | friends.notify | 4 | ok |
| `FO` | C→S | `game/GameClient.java:6110-6120` | friends.notify | 3 | ok |
| `FS` | S→C | `common/SocketManager.java:1954-1981` | friends.spouse | 0 | sinGolden |
| `iA` | C→S | `game/GameClient.java:8313` | friends.enemyAdd | 3 | ok |
| `iAE` | S→C | `common/SocketManager.java:2292-2318` | friends.enemyAddError | 1 | ok |
| `iAK` | S→C | `common/SocketManager.java:2292-2318` | friends.enemyAdd | 2 | ok |
| `iD` | S→C | `common/SocketManager.java:2292-2318` | friends.enemyRemove, friends.enemyRemoveError | 2 | ok |
| `iD` | C→S | `game/GameClient.java:8313` | friends.enemyRemove | 3 | ok |
| `iL` | S→C | `common/SocketManager.java:2292-2318` | friends.enemyList | 4 | ok |
| `iL` | C→S | `game/GameClient.java:8313` | friends.enemyList | 4 | ok |

## guild

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `gA` | S→C | `common/SocketManager.java:2152-2235` | - | 0 | falta |
| `gB` | C→S | `game/GameClient.java:7607` | guild.boost | 1 | ok |
| `gC` | S→C | `common/SocketManager.java:2152-2235` | guild.createResult | 3 | ok |
| `gC` | C→S | `game/GameClient.java:7670` | guild.create | 3 | ok |
| `gE` | C→S | `game/GameClient.java:7928` | guild.editAnnounce, guild.editNote | 2 | ok |
| `gF` | C→S | `game/GameClient.java:7786` | - | 0 | falta |
| `gH` | C→S | `game/GameClient.java:7843` | guild.placeCollector | 0 | sinGolden |
| `gI` | S→C | `common/SocketManager.java:2152-2235` | guild.announce, guild.boosts, guild.collectorAttack +6 | 15 | ok |
| `gI` | C→S | `game/GameClient.java:7962` | guild.info | 9 | ok |
| `gJ` | S→C | `common/SocketManager.java:2152-2235` | guild.inviteResult, guild.invited, guild.joined | 11 | ok |
| `gJE` | C→S | `game/GameClient.java:7997` | guild.refuse | 1 | ok |
| `gJK` | C→S | `game/GameClient.java:7997` | guild.accept | 1 | ok |
| `gJR` | C→S | `game/GameClient.java:7997` | guild.invite | 6 | ok |
| `gK` | S→C | `common/SocketManager.java:2152-2235` | guild.kick | 4 | ok |
| `gK` | C→S | `game/GameClient.java:8067` | guild.kick | 4 | ok |
| `gP` | C→S | `game/GameClient.java:8140` | guild.profile | 1 | ok |
| `gS` | S→C | `common/SocketManager.java:2152-2235` | guild.stats | 4 | ok |
| `gT` | S→C | `common/SocketManager.java:2152-2235` | guild.collectorEvent | 0 | sinGolden |
| `gT` | C→S | `game/GameClient.java:8223` | - | 0 | falta |
| `gU` | S→C | `common/SocketManager.java:2152-2235` | - | 0 | falta |
| `gV` | S→C | `common/SocketManager.java:2152-2235` | guild.createClose | 2 | ok |
| `gV` | C→S | `game/GameClient.java:8259` | guild.closeCreate | 1 | ok |
| `gb` | C→S | `game/GameClient.java:7607` | guild.boostSpell | 0 | sinGolden |
| `gf` | C→S | `game/GameClient.java:7763` | - | 0 | falta |
| `gh` | C→S | `game/GameClient.java:7763` | - | 0 | falta |
| `gn` | S→C | `common/SocketManager.java:2152-2235` | guild.createOpen | 1 | ok |

## heroes

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `HS` | S→C | `game/GameClient.java:584` | - | 0 | falta |
| `HS` | C→S | `game/GameClient.java:567` | - | 0 | falta |

## house

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `K` | S→C | `common/SocketManager.java:2326-2336` | house.code | 15 | ok |
| `KK` | C→S | `game/GameClient.java:8433` | house.code | 6 | ok |
| `KV` | C→S | `game/GameClient.java:8422` | house.closeCode | 1 | ok |
| `h` | S→C | `common/SocketManager.java:2326-2336` | house.close, house.guild, house.owned +3 | 39 | ok |
| `hB` | C→S | `game/GameClient.java:8268` | house.buy | 1 | ok |
| `hG` | C→S | `game/GameClient.java:8268` | - | 0 | falta |
| `hQ` | C→S | `game/GameClient.java:8268` | house.leave | 1 | ok |
| `hS` | C→S | `game/GameClient.java:8268` | house.sell | 2 | ok |
| `hV` | C→S | `game/GameClient.java:8268` | house.closeDialog | 0 | sinGolden |

## info

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `I` | C→S | `game/GameClient.java:300-307` | - | 0 | excluido |
| `IC` | S→C | `common/SocketManager.java:2379-2396` | info.compass | 6 | ok |
| `IH` | S→C | `common/SocketManager.java:2373-2377` | info.highlight | 4 | ok |
| `ILF` | S→C | `client/Player.java:2402-2403` | stats.regenStop | 9 | ok |
| `ILS` | S→C | `client/Player.java:2402-2403` | stats.regenStart | 5 | ok |
| `IO` | S→C | `common/SocketManager.java:1947-1952` | info.objectSign | 21 | ok |
| `IQ` | S→C | `common/SocketManager.java:1768-1772` | info.quantity | 1 | ok |
| `Im` | S→C | `common/SocketManager.java:758-795` | info.message | 55 | ok |
| `M` | S→C | `common/SocketManager.java:2211-2243` | info.server | 4 | ok |
| `dCK` | S→C | `area/map/entity/InteractiveObject.java:240` | - | 0 | falta |
| `dV` | C→S | `game/GameClient.java:3159` | - | 0 | falta |

## item

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `OAEL` | S→C | `common/SocketManager.java:1569-1573` | item.addError | 0 | sinGolden |
| `OAKO` | S→C | `common/SocketManager.java:1511-1515` | item.add | 61 | ok |
| `OC` | S→C | `common/SocketManager.java:113-118` | item.change | 1 | ok |
| `OCK` | S→C | `common/SocketManager.java:128-143` | - | 0 | falta |
| `OCO` | S→C | `common/SocketManager.java:241-245` | item.change | 0 | sinGolden |
| `OD` | C→S | `game/GameClient.java:8622` | item.drop | 1 | ok |
| `OM` | S→C | `common/SocketManager.java:1541-1548` | item.move | 3 | ok |
| `OM` | C→S | `game/GameClient.java:8681` | item.move | 6 | ok |
| `OQ` | S→C | `common/SocketManager.java:1504-1509` | item.quantity | 48 | ok |
| `OR` | S→C | `common/SocketManager.java:1529-1533` | item.remove | 52 | ok |
| `OS` | S→C | `common/SocketManager.java:2005-2066` | item.setBonus | 6 | ok |
| `OS` | C→S | `game/GameClient.java:9166` | - | 0 | excluido |
| `OT` | S→C | `common/SocketManager.java:311-317` | item.tool | 4 | ok |
| `OU` | C→S | `game/GameClient.java:9242` | item.use | 0 | sinGolden |
| `Oa` | S→C | `common/SocketManager.java:606-627` | actor.accessories | 4 | ok |
| `Od` | C→S | `game/GameClient.java:8581` | item.destroy | 3 | ok |
| `OdE` | S→C | `common/SocketManager.java:1535-1539` | item.deleteError | 0 | sinGolden |
| `Of` | C→S | `game/GameClient.java:9310` | - | 0 | falta |
| `Ol` | C→S | `game/GameClient.java:809` | - | 0 | falta |
| `Om` | C→S | `game/GameClient.java:809` | - | 0 | excluido |
| `OrA` | S→C | `client/Player.java:223-245` | item.shortcutAdded | 5 | ok |
| `OrA` | C→S | `game/GameClient.java:8512` | hud.setItemShortcut | 2 | ok |
| `OrM` | S→C | `game/GameClient.java:8505-8577` | - | 0 | falta |
| `OrM` | C→S | `game/GameClient.java:8512` | hud.moveItemShortcut | 2 | ok |
| `OrR` | S→C | `client/Player.java:223-245` | item.shortcutRemoved | 4 | ok |
| `OrR` | C→S | `game/GameClient.java:8512` | hud.removeItemShortcut | 1 | ok |
| `Os` | C→S | `game/GameClient.java:9310` | - | 0 | falta |
| `Ou` | C→S | `game/GameClient.java:9242` | - | 0 | excluido |
| `Ow` | S→C | `common/SocketManager.java:305-309` | inventory.pods | 199 | ok |
| `Ox` | C→S | `game/GameClient.java:9310` | - | 0 | falta |

## job

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `EA` | S→C | `common/SocketManager.java:1898-1945` | job.craftRepeat | 6 | ok |
| `EJ` | S→C | `common/SocketManager.java:1898-1945` | - | 0 | falta |
| `EJ` | C→S | `game/GameClient.java:5818` | - | 0 | falta |
| `EW` | S→C | `common/SocketManager.java:1898-1945` | job.publicCrafts | 76 | ok |
| `EW` | C→S | `game/GameClient.java:5856` | - | 0 | falta |
| `Ea` | S→C | `common/SocketManager.java:1898-1945` | job.craftRepeat | 4 | ok |
| `Ec` | S→C | `common/SocketManager.java:1898-1945` | job.craftResult | 21 | ok |
| `Ej` | S→C | `common/SocketManager.java:1898-1945` | - | 0 | falta |
| `JN` | S→C | `common/SocketManager.java:1774-1778` | job.level | 3 | ok |
| `JO` | S→C | `common/SocketManager.java:1774-1778` | job.options | 169 | ok |
| `JO` | C→S | `game/GameClient.java:8400` | job.options | 1 | ok |
| `JS` | S→C | `common/SocketManager.java:1774-1778` | job.skills | 8 | ok |
| `JX` | S→C | `common/SocketManager.java:1774-1778` | job.xp | 32 | ok |

## login

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `Af` | C→S | `game/GameClient.java:1994` | game.queuePosition, login.queuePosition | 4 | ok |

## map

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `GA` | S→C | `common/SocketManager.java:683-691` | fight.actionsEnd, fight.actionsStart, move.action | 131 | ok |
| `GA001` | C→S | `game/GameClient.java:6636` | move.request | 11 | ok |
| `GA034` | C→S | `game/GameClient.java:6800` | - | 0 | excluido |
| `GA300` | C→S | `game/GameClient.java:6809` | fight.castSpell | 6 | ok |
| `GA303` | C→S | `game/GameClient.java:6859` | fight.weaponAttack | 0 | sinGolden |
| `GA500` | C→S | `game/GameClient.java:6879` | move.useObject | 34 | ok |
| `GA507` | C→S | `game/GameClient.java:6906` | - | 0 | falta |
| `GA512` | C→S | `game/GameClient.java:6474-6478` | - | 0 | excluido |
| `GA618` | C→S | `game/GameClient.java:6480-6497` | - | 0 | falta |
| `GA619` | C→S | `game/GameClient.java:6480-6497` | - | 0 | falta |
| `GA900` | C→S | `game/GameClient.java:6925` | fight.challenge | 1 | ok |
| `GA901` | C→S | `game/GameClient.java:6968` | fight.acceptChallenge | 0 | sinGolden |
| `GA902` | C→S | `game/GameClient.java:6990` | fight.refuseChallenge | 0 | sinGolden |
| `GA903` | C→S | `game/GameClient.java:7005` | - | 0 | falta |
| `GA906` | C→S | `game/GameClient.java:7096` | - | 0 | falta |
| `GA909` | C→S | `game/GameClient.java:7160` | - | 0 | falta |
| `GA912` | C→S | `game/GameClient.java:7188` | - | 0 | excluido |
| `GAF` | S→C | `common/SocketManager.java:988-1000` | fight.actionsEnd, move.action | 13 | ok |
| `GAS` | S→C | `common/SocketManager.java:988-1000` | fight.actionsStart, move.action | 13 | ok |
| `GC` | C→S | `game/GameClient.java:6319-6322` | game.gameCreate | 10 | ok |
| `GD` | C→S | `game/GameClient.java:6326-6328` | game.mapFull | 33 | ok |
| `GDC` | S→C | `common/SocketManager.java:1393-1405` | map.cellOverride | 0 | sinGolden |
| `GDD` | S→C | `game/GameClient.java:7291` | map.capabilities | 35 | ok |
| `GDE` | S→C | `common/SocketManager.java:700-711` | - | 0 | falta |
| `GDF` | S→C | `common/SocketManager.java:1780-1793` | map.objectFrames | 52 | ok |
| `GDK` | S→C | `common/SocketManager.java:351-355` | map.loaded | 36 | ok |
| `GDM` | S→C | `common/SocketManager.java:332-336` | map.data | 70 | ok |
| `GDO` | S→C | `common/SocketManager.java:2125-2138` | map.groundObjects | 1 | ok |
| `GDZ` | S→C | `common/SocketManager.java:1355-1368` | fight.zone | 0 | sinGolden |
| `GF` | C→S | `game/GameClient.java:6332-6333` | - | 0 | falta |
| `GI` | C→S | `game/GameClient.java:6342-6366` | game.extraInfo | 34 | ok |
| `GIC` | S→C | `common/SocketManager.java:629-640` | fight.positionError, fight.positions | 14 | ok |
| `GIE` | S→C | `common/SocketManager.java:1192-1235` | fight.effect | 4 | ok |
| `GK` | C→S | `game/GameClient.java:7305` | move.ack, move.cancel | 17 | ok |
| `GM` | S→C | `fight/Fight.java:211` | actor.list | 185 | ok |

## mount

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `Ee` | S→C | `common/SocketManager.java:1898-1945` | exchange.stableMove | 8 | ok |
| `Ef` | S→C | `common/SocketManager.java:1898-1945` | exchange.parkMove | 2 | ok |
| `Ef` | C→S | `game/GameClient.java:5326` | mount.parkMove | 2 | ok |
| `Eq` | S→C | `common/SocketManager.java:1898-1945` | - | 0 | falta |
| `Eq` | C→S | `game/GameClient.java:5108` | - | 0 | falta |
| `Er` | C→S | `game/GameClient.java:5179` | mount.stableMove | 6 | ok |
| `Rb` | C→S | `game/GameClient.java:9707` | mount.buyPark | 1 | ok |
| `Rc` | C→S | `game/GameClient.java:9771-9856` | mount.castrate | 1 | ok |
| `Rd` | S→C | `common/SocketManager.java:229-255` | mount.description | 2 | ok |
| `Rd` | C→S | `game/GameClient.java:9762` | mount.describe | 1 | ok |
| `Re` | S→C | `common/SocketManager.java:229-255` | mount.equipped | 7 | ok |
| `Rf` | C→S | `game/GameClient.java:9771-9856` | mount.free | 1 | ok |
| `Rn` | S→C | `common/SocketManager.java:229-255` | mount.name | 1 | ok |
| `Rn` | C→S | `game/GameClient.java:9771-9856` | mount.rename | 1 | ok |
| `Ro` | C→S | `game/GameClient.java:9771-9856` | - | 0 | falta |
| `Rp` | S→C | `common/SocketManager.java:229-255` | mount.park | 2 | ok |
| `Rp` | C→S | `game/GameClient.java:9762` | mount.describePark | 1 | ok |
| `Rr` | S→C | `common/SocketManager.java:229-255` | mount.ride | 2 | ok |
| `Rr` | C→S | `game/GameClient.java:9771-9856` | mount.ride | 2 | ok |
| `Rs` | C→S | `game/GameClient.java:9707` | mount.sellPark | 0 | sinGolden |
| `Rv` | S→C | `common/SocketManager.java:229-255` | mount.parkClose | 2 | ok |
| `Rv` | C→S | `game/GameClient.java:9707` | mount.closePark | 1 | ok |
| `Rx` | S→C | `common/SocketManager.java:229-255` | mount.xp | 8 | ok |
| `Rx` | C→S | `game/GameClient.java:9771-9856` | mount.xpShare | 1 | ok |

## party

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `PA` | C→S | `game/GameClient.java:9458` | hud.partyAccept | 2 | ok |
| `PCK` | S→C | `common/SocketManager.java:1682-1687` | party.create | 15 | ok |
| `PF` | S→C | `common/SocketManager.java:1696-1706` | party.follow | 6 | ok |
| `PF` | C→S | `game/GameClient.java:9489` | hud.partyFollow | 2 | ok |
| `PG` | C→S | `game/GameClient.java:9489` | hud.partyFollowAll | 2 | ok |
| `PI` | C→S | `game/GameClient.java:9568` | hud.partyInvite | 10 | ok |
| `PIE` | S→C | `common/SocketManager.java:1669-1673` | party.inviteError | 9 | ok |
| `PIK` | S→C | `common/SocketManager.java:1675-1680` | party.invite | 6 | ok |
| `PL` | S→C | `common/SocketManager.java:1689-1694` | party.leader | 15 | ok |
| `PM` | S→C | `common/SocketManager.java:1708-1745` | party.members | 51 | ok |
| `PR` | S→C | `common/SocketManager.java:1696-1706` | party.refused | 11 | ok |
| `PR` | C→S | `game/GameClient.java:9458` | hud.partyRefuse | 1 | ok |
| `PV` | S→C | `common/SocketManager.java:1696-1706` | party.leave | 3 | ok |
| `PV` | C→S | `game/GameClient.java:9614` | hud.partyKick, hud.partyLeave | 2 | ok |
| `PW` | C→S | `game/GameClient.java:9645` | hud.partyLocate | 2 | ok |

## quest

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `QL` | S→C | `common/SocketManager.java:2900-2918` | quest.list | 6 | ok |
| `QL` | C→S | `game/GameClient.java:9897` | quest.list | 6 | ok |
| `QS` | S→C | `common/SocketManager.java:2900-2918` | quest.detail | 8 | ok |
| `QS` | C→S | `game/GameClient.java:9897` | quest.detail | 9 | ok |

## spell

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `SB` | S→C | `common/SocketManager.java:1048-1051` | spell.boost | 0 | sinGolden |
| `SB` | C→S | `game/GameClient.java:9936` | hud.upgradeSpell | 2 | ok |
| `SC` | S→C | `fight/Fight.java:1951-1981` | spell.cooldown | 7 | ok |
| `SD` | C→S | `game/GameClient.java:9936` | hud.downgradeSpell | 0 | sinGolden |
| `SF` | S→C | `game/GameClient.java:9990` | - | 0 | falta |
| `SF` | C→S | `game/GameClient.java:9936` | - | 0 | falta |
| `SL` | S→C | `client/Player.java:2236-2263` | spell.launchedCooldown, spell.list, spell.option | 25 | ok |
| `SLA` | S→C | `common/SocketManager.java:3003-3035` | spell.launchedCooldown, spell.list | 0 | sinGolden |
| `SM` | S→C | `game/GameClient.java:9990` | spell.moved | 3 | ok |
| `SM` | C→S | `game/GameClient.java:9983` | hud.moveSpell | 3 | ok |
| `SR` | S→C | `game/GameClient.java:9990` | spell.removed | 2 | ok |
| `SR` | C→S | `game/GameClient.java:9983` | hud.removeSpell | 2 | ok |
| `SUE` | S→C | `common/SocketManager.java:1162-1173` | spell.upgradeError | 1 | ok |
| `SUK` | S→C | `common/SocketManager.java:1162-1173` | spell.upgradeOk | 1 | ok |

## zaap

| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |
|---|---|---|---|---:|---|
| `WC` | S→C | `common/SocketManager.java:2245-2249` | zaap.list | 3 | ok |
| `WU` | C→S | `game/GameClient.java:10051` | zaap.use | 5 | ok |
| `WUE` | S→C | `common/SocketManager.java:2251-2273` | zaap.error | 1 | ok |
| `WV` | S→C | `common/SocketManager.java:2251-2273` | zaap.close | 3 | ok |
| `WV` | C→S | `game/GameClient.java:10051` | zaap.close | 2 | ok |
| `Wc` | S→C | `common/SocketManager.java:2257-2267` | zaap.zaapiList | 3 | ok |
| `Wp` | S→C | `common/SocketManager.java:2731-2739` | - | 0 | excluido |
| `Wp` | C→S | `game/GameClient.java:10086` | - | 0 | excluido |
| `Wu` | C→S | `game/GameClient.java:10069` | zaap.useZaapi | 1 | ok |
| `Wv` | S→C | `common/SocketManager.java:2257-2267` | zaap.zaapiClose | 3 | ok |
| `Wv` | C→S | `game/GameClient.java:10069` | zaap.closeZaapi | 2 | ok |
| `Ww` | S→C | `common/SocketManager.java:2731-2739` | - | 0 | excluido |
| `Ww` | C→S | `game/GameClient.java:10086` | - | 0 | excluido |

## Exclusiones

| Prefijo | Dir | Motivo | Firma |
|---|---|---|---|
| `AEc` | C→S | Respuesta de la ventana de edición de personaje, que solo se abre con `AE*` S→C; el Java no manda `AE*` en ningún sitio, así que no hay de dónde enviarlo. | sin firmar |
| `AEi` | C→S | Respuesta de la ventana de mimibiote, que solo se abre con `AEi` S→C (`DataProcessor.as:181`); el Java no manda `AE*` en ningún sitio. | sin firmar |
| `Ab` | S→C | Solo lo manda `ENVIAR_Ak_KAMAS_PDV_EXP_PJ`, cuya única llamada está comentada (Player.java:3593). | sin firmar |
| `Ai` | C→S | Identidad del cliente 1.43.7: método vacío en el servidor (GameClient.java:2088); P §6. | sin firmar |
| `Ak` | S→C | Solo lo manda `ENVIAR_Ak_KAMAS_PDV_EXP_PJ`, cuya única llamada está comentada (Player.java:3593). | sin firmar |
| `Ak` | C→S | Llaves de cuenta del 1.43.7: el servidor no lo atiende (`case 'k'` con el cuerpo comentado en `parseAccountPacket`, GameClient.java:1798). | sin firmar |
| `Aps` | C→S | El loader no lo envía: solo `Apc` y `Apk` desde la ficha (`StatsJob.as:727`). | sin firmar |
| `BK` | C→S | Sanción por palabra del cliente 1.43.7: el servidor solo responde BN (GameClient.java:2186-2188); P §6. | sin firmar |
| `BR` | C→S | Reporte de mensaje del cliente 1.43.7: el servidor lo ignora (GameClient.java:2192); P §6. | sin firmar |
| `CA` | S→C | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `CB` | S→C | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `CB` | C→S | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `CD` | S→C | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `CF` | C→S | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `CI` | C→S | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `CIJ` | S→C | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `CIV` | S→C | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `CP` | S→C | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `CS` | S→C | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `CW` | S→C | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `CW` | C→S | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `Cb` | S→C | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `Cb` | C→S | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `Cp` | S→C | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `GA034` | C→S | El loader no manda la acción 34: `sendActions` del AS2 solo usa 500, 507, 512, 618, 619, 900 a 903, 906, 909, 910, 912, 920 y 976. | sin firmar |
| `GA512` | C→S | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `GA912` | C→S | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `HT` | C→S | Paquete del cliente 1.43.7 sin manejador en el servidor: el `case 'H'` solo atiende `HS` (GameClient.java:306-312); P §6. El catálogo no tiene fila `HT`. | sin firmar |
| `I` | C→S | Ventana `Ir` del cliente 1.43.7: el servidor no hace nada (`case 'I': break`, GameClient.java:304-305); P §6. | sin firmar |
| `OS` | C→S | El loader 1.43.7 no lo envía (búsqueda de `send("OS` en el AS2). | sin firmar |
| `Om` | C→S | El loader 1.43.7 no lo envía (búsqueda de `send("Om` en el AS2). | sin firmar |
| `Ou` | C→S | El loader 1.43.7 no lo envía (búsqueda de `send("Ou` en el AS2). | sin firmar |
| `Wp` | S→C | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `Wp` | C→S | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `Ww` | S→C | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `Ww` | C→S | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `XC` | C→S | El loader 1.43.7 no envía ningún `X*` (búsqueda de `send("X` en el AS2): bestiario antiguo, títulos, mercaderes y cambio de nombre heredados (D §3.7 y §3.20). Las respuestas S→C solo llegan tras esas peticiones. | sin firmar |
| `XE` | S→C | El loader 1.43.7 no envía ningún `X*` (búsqueda de `send("X` en el AS2): bestiario antiguo, títulos, mercaderes y cambio de nombre heredados (D §3.7 y §3.20). Las respuestas S→C solo llegan tras esas peticiones. | sin firmar |
| `XE` | C→S | El loader 1.43.7 no envía ningún `X*` (búsqueda de `send("X` en el AS2): bestiario antiguo, títulos, mercaderes y cambio de nombre heredados (D §3.7 y §3.20). Las respuestas S→C solo llegan tras esas peticiones. | sin firmar |
| `XF` | S→C | El loader 1.43.7 no envía ningún `X*` (búsqueda de `send("X` en el AS2): bestiario antiguo, títulos, mercaderes y cambio de nombre heredados (D §3.7 y §3.20). Las respuestas S→C solo llegan tras esas peticiones. | sin firmar |
| `XM` | C→S | El loader 1.43.7 no envía ningún `X*` (búsqueda de `send("X` en el AS2): bestiario antiguo, títulos, mercaderes y cambio de nombre heredados (D §3.7 y §3.20). Las respuestas S→C solo llegan tras esas peticiones. | sin firmar |
| `XN` | C→S | El loader 1.43.7 no envía ningún `X*` (búsqueda de `send("X` en el AS2): bestiario antiguo, títulos, mercaderes y cambio de nombre heredados (D §3.7 y §3.20). Las respuestas S→C solo llegan tras esas peticiones. | sin firmar |
| `XR` | S→C | El loader 1.43.7 no envía ningún `X*` (búsqueda de `send("X` en el AS2): bestiario antiguo, títulos, mercaderes y cambio de nombre heredados (D §3.7 y §3.20). Las respuestas S→C solo llegan tras esas peticiones. | sin firmar |
| `XS` | C→S | El loader 1.43.7 no envía ningún `X*` (búsqueda de `send("X` en el AS2): bestiario antiguo, títulos, mercaderes y cambio de nombre heredados (D §3.7 y §3.20). Las respuestas S→C solo llegan tras esas peticiones. | sin firmar |
| `XT` | C→S | El loader 1.43.7 no envía ningún `X*` (búsqueda de `send("X` en el AS2): bestiario antiguo, títulos, mercaderes y cambio de nombre heredados (D §3.7 y §3.20). Las respuestas S→C solo llegan tras esas peticiones. | sin firmar |
| `XV` | C→S | El loader 1.43.7 no envía ningún `X*` (búsqueda de `send("X` en el AS2): bestiario antiguo, títulos, mercaderes y cambio de nombre heredados (D §3.7 y §3.20). Las respuestas S→C solo llegan tras esas peticiones. | sin firmar |
| `Xc` | C→S | El loader 1.43.7 no envía ningún `X*` (búsqueda de `send("X` en el AS2): bestiario antiguo, títulos, mercaderes y cambio de nombre heredados (D §3.7 y §3.20). Las respuestas S→C solo llegan tras esas peticiones. | sin firmar |
| `Xe` | C→S | El loader 1.43.7 no envía ningún `X*` (búsqueda de `send("X` en el AS2): bestiario antiguo, títulos, mercaderes y cambio de nombre heredados (D §3.7 y §3.20). Las respuestas S→C solo llegan tras esas peticiones. | sin firmar |
| `Xr` | S→C | El loader 1.43.7 no envía ningún `X*` (búsqueda de `send("X` en el AS2): bestiario antiguo, títulos, mercaderes y cambio de nombre heredados (D §3.7 y §3.20). Las respuestas S→C solo llegan tras esas peticiones. | sin firmar |
| `Xs` | C→S | El loader 1.43.7 no envía ningún `X*` (búsqueda de `send("X` en el AS2): bestiario antiguo, títulos, mercaderes y cambio de nombre heredados (D §3.7 y §3.20). Las respuestas S→C solo llegan tras esas peticiones. | sin firmar |
| `Xt` | C→S | El loader 1.43.7 no envía ningún `X*` (búsqueda de `send("X` en el AS2): bestiario antiguo, títulos, mercaderes y cambio de nombre heredados (D §3.7 y §3.20). Las respuestas S→C solo llegan tras esas peticiones. | sin firmar |
| `Xv` | C→S | El loader 1.43.7 no envía ningún `X*` (búsqueda de `send("X` en el AS2): bestiario antiguo, títulos, mercaderes y cambio de nombre heredados (D §3.7 y §3.20). Las respuestas S→C solo llegan tras esas peticiones. | sin firmar |
| `Xw` | C→S | El loader 1.43.7 no envía ningún `X*` (búsqueda de `send("X` en el AS2): bestiario antiguo, títulos, mercaderes y cambio de nombre heredados (D §3.7 y §3.20). Las respuestas S→C solo llegan tras esas peticiones. | sin firmar |
| `ZC` | S→C | `GAME_SEND_ZC_PACKET` (SocketManager.java:2140) no tiene llamadas en el Java: el servidor no lo manda. | sin firmar |
| `aM` | S→C | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `am` | S→C | Conquista y prismas (T3, propuesta de la pregunta 3 del sprint 32): el game no enseña prismas (`World.world.showPrismes` comentado en la entrada al mapa, GameClient.java:7349) y D §3.20 no cuenta la conquista entre las funciones de Demonis. `al` y `ZS` no entran aquí: llegan en cada entrada al juego y necesitan parser. | sin firmar |
| `bOC` | S→C | Panel de tienda, puntos y nombre heredado de 1.34 (GameClient.java:588-760, D §3.20): el loader 1.43.7 no manda ningún `w*` (búsqueda de `send("w` en el AS2) salvo `wc` desde la ruleta (`Items.as:33`), que Demonis no abre; sus respuestas `w`, `bOC`, `bV` y `bn` no llegan sin esas peticiones. | sin firmar |
| `bV` | S→C | Panel de tienda, puntos y nombre heredado de 1.34 (GameClient.java:588-760, D §3.20): el loader 1.43.7 no manda ningún `w*` (búsqueda de `send("w` en el AS2) salvo `wc` desde la ruleta (`Items.as:33`), que Demonis no abre; sus respuestas `w`, `bOC`, `bV` y `bn` no llegan sin esas peticiones. | sin firmar |
| `bn` | S→C | Panel de tienda, puntos y nombre heredado de 1.34 (GameClient.java:588-760, D §3.20): el loader 1.43.7 no manda ningún `w*` (búsqueda de `send("w` en el AS2) salvo `wc` desde la ruleta (`Items.as:33`), que Demonis no abre; sus respuestas `w`, `bOC`, `bV` y `bn` no llegan sin esas peticiones. | sin firmar |
| `k` | C→S | Kolizeum del cliente 1.43.7: el servidor lo trata como no-op (GameClient.java:300-322); P §6. | sin firmar |
| `w` | S→C | Panel de tienda, puntos y nombre heredado de 1.34 (GameClient.java:588-760, D §3.20): el loader 1.43.7 no manda ningún `w*` (búsqueda de `send("w` en el AS2) salvo `wc` desde la ruleta (`Items.as:33`), que Demonis no abre; sus respuestas `w`, `bOC`, `bV` y `bn` no llegan sin esas peticiones. | sin firmar |
| `wC` | C→S | Panel de tienda, puntos y nombre heredado de 1.34 (GameClient.java:588-760, D §3.20): el loader 1.43.7 no manda ningún `w*` (búsqueda de `send("w` en el AS2) salvo `wc` desde la ruleta (`Items.as:33`), que Demonis no abre; sus respuestas `w`, `bOC`, `bV` y `bn` no llegan sin esas peticiones. | sin firmar |
| `wG` | C→S | Panel de tienda, puntos y nombre heredado de 1.34 (GameClient.java:588-760, D §3.20): el loader 1.43.7 no manda ningún `w*` (búsqueda de `send("w` en el AS2) salvo `wc` desde la ruleta (`Items.as:33`), que Demonis no abre; sus respuestas `w`, `bOC`, `bV` y `bn` no llegan sin esas peticiones. | sin firmar |
| `wL` | C→S | Panel de tienda, puntos y nombre heredado de 1.34 (GameClient.java:588-760, D §3.20): el loader 1.43.7 no manda ningún `w*` (búsqueda de `send("w` en el AS2) salvo `wc` desde la ruleta (`Items.as:33`), que Demonis no abre; sus respuestas `w`, `bOC`, `bV` y `bn` no llegan sin esas peticiones. | sin firmar |
| `wa` | C→S | Panel de tienda, puntos y nombre heredado de 1.34 (GameClient.java:588-760, D §3.20): el loader 1.43.7 no manda ningún `w*` (búsqueda de `send("w` en el AS2) salvo `wc` desde la ruleta (`Items.as:33`), que Demonis no abre; sus respuestas `w`, `bOC`, `bV` y `bn` no llegan sin esas peticiones. | sin firmar |
| `wc` | C→S | Panel de tienda, puntos y nombre heredado de 1.34 (GameClient.java:588-760, D §3.20): el loader 1.43.7 no manda ningún `w*` (búsqueda de `send("w` en el AS2) salvo `wc` desde la ruleta (`Items.as:33`), que Demonis no abre; sus respuestas `w`, `bOC`, `bV` y `bn` no llegan sin esas peticiones. | sin firmar |
| `wg` | C→S | Panel de tienda, puntos y nombre heredado de 1.34 (GameClient.java:588-760, D §3.20): el loader 1.43.7 no manda ningún `w*` (búsqueda de `send("w` en el AS2) salvo `wc` desde la ruleta (`Items.as:33`), que Demonis no abre; sus respuestas `w`, `bOC`, `bV` y `bn` no llegan sin esas peticiones. | sin firmar |
| `wl` | C→S | Panel de tienda, puntos y nombre heredado de 1.34 (GameClient.java:588-760, D §3.20): el loader 1.43.7 no manda ningún `w*` (búsqueda de `send("w` en el AS2) salvo `wc` desde la ruleta (`Items.as:33`), que Demonis no abre; sus respuestas `w`, `bOC`, `bV` y `bn` no llegan sin esas peticiones. | sin firmar |
| `wmm` | C→S | Panel de tienda, puntos y nombre heredado de 1.34 (GameClient.java:588-760, D §3.20): el loader 1.43.7 no manda ningún `w*` (búsqueda de `send("w` en el AS2) salvo `wc` desde la ruleta (`Items.as:33`), que Demonis no abre; sus respuestas `w`, `bOC`, `bV` y `bn` no llegan sin esas peticiones. | sin firmar |
| `wn` | C→S | Panel de tienda, puntos y nombre heredado de 1.34 (GameClient.java:588-760, D §3.20): el loader 1.43.7 no manda ningún `w*` (búsqueda de `send("w` en el AS2) salvo `wc` desde la ruleta (`Items.as:33`), que Demonis no abre; sus respuestas `w`, `bOC`, `bV` y `bn` no llegan sin esas peticiones. | sin firmar |
| `z` | C→S | Almanax y encuestas del cliente 1.43.7: el servidor lo trata como no-op (GameClient.java:300-322); P §6. | sin firmar |
| `ÑJ` | S→C | Solo responde a un comando de MJ (`ENVIAR_NJ_STATS_DEFECTO_MOB`, CommandAdmin.java:4649 y 4668); herramienta de administración sin pantalla en el Flash. | sin firmar |

Exclusiones sin fila en el catálogo: `HT` (C→S).

## Líneas unknown sin fila

Ninguna.
