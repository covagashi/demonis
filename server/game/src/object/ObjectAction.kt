/*
Versión: 1.0.67
Author: Demonis contributor
Script/File: ObjectAction.java
Descripción: Ejecuta las acciones déobjets y crédite los puntos tienda vía léabstraction de cuenta activa.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package `object`

import area.map.entity.MountPark
import client.Player
import common.ConditionParser
import common.SocketManager
import database.Database
import dynamic.Noel
import entity.Prism
import entity.pet.PetEntry
import fight.spells.Effect
import fight.spells.EffectConstant
import game.action.ExchangeAction
import game.world.World
import job.JobStat
import kernel.Config
import kernel.Constant
import `object`.entity.Fragment
import `object`.entity.SoulStone
import other.Action
import org.slf4j.LoggerFactory
import client.toogleOnMount
import client.getMetierByID
import client.learnJob
import client.teleport
import client.verifAndAddZaap
import client.warpToSavePos
import client.getSortStatBySortIfHas
import client.learnSpell
import client.unlearnSpell
import client.addObject
import client.addObjet
import client.addObjetSimiler
import client.getObjetByPos
import client.hasItemTemplate
import client.removeItem
import client.addXp
import client.boostStat
import client.setBenediction
import client.setCandy
import client.setMalediction
import client.setMascotte
import client.setRoleplayBuff
import client.addStaticEmote
import client.setAllTitle

private val log = LoggerFactory.getLogger("ObjectAction")

class ObjectAction(private val type: String, private val args: String, private val cond: String) {

    private var send = true

    /** Narrow Héros allow-list guard; the native action still checks conditions.  */
    fun isSimpleHeroRestoration(effect: Int): Boolean {
        return "3" == type && effect.toString() == args
    }

    fun apply(player0: Player?, target: Player?, objet: Long, cellid: Int, qty: Int) {
        var qty = qty
        var qtyuse = qty
        if (player0 == null || !player0.isOnline || player0.doAction || player0.gameClient == null)
            return
        if (!this.cond.equals("", ignoreCase = true) && !this.cond.equals("-1", ignoreCase = true) && !ConditionParser.validConditions(player0, this.cond)) {
            SocketManager.GAME_SEND_Im_PACKET(player0, "119")
            return
        }
        if (player0.level < World.world.getGameObject(objet)!!.template.level) {
            SocketManager.GAME_SEND_Im_PACKET(player0, "119")
            return
        }

        val player = target ?: player0

        if (World.world.getGameObject(objet) == null) {
            SocketManager.GAME_SEND_MESSAGE(player, "Error objeto null. Avisa a un administrador e indica el mensaje.")
            return
        }
        if (World.world.getGameObject(objet)!!.quantity < qty) {
            SocketManager.GAME_SEND_MESSAGE(player, "No tienes la cantidad pedida")
            return
        }


        var sureIsOk = false
        var isOk = true
        var canMultiple = false
        var turn = 0
        var arg = ""
        var id0 = 0
        var mapId: Short = 0
        var cellId = 0
        var obj: GameObject? = null
        var job = 0
        var map0 = player.curMap
        try {
            for (type in this.type.javaSplit(";")) {
                val split = args.split("\\|".toRegex(), 2).toTypedArray()
                if (this.args.isNotEmpty() && split.size > turn)
                    arg = split[turn]

                when (Integer.parseInt(type)) {
                    -1 -> {
                        if (player0.fight != null) return
                        isOk = true
                        send = false
                    }

                    0 -> {
                        //Téléportation.
                        if (player0.fight != null) return
                        mapId = arg.split(",", limit = 2)[0].toShort()
                        cellId = Integer.parseInt(arg.split(",", limit = 2)[1])
                        if (mapId.toInt() == 8978) {
                            isOk = false
                            send = false
                            return
                        }
                        if (!player.cantTP())
                            player.teleport(mapId, cellId)
                        else if (player.curCell!!.id == 268)
                            player.teleport(mapId, cellId)
                    }

                    1 -> {
                        //Téléportation al punto de guarda.
                        if (player0.fight != null) return
                        if (!player.cantTP())
                            player.warpToSavePos()
                    }

                    2 -> {
                        //Don de Kamas.
                        if (player0.fight != null) return
                        val count = Integer.parseInt(arg)
                        val curKamas = player.kamas
                        var newKamas = curKamas + count
                        if (newKamas < 0)
                            newKamas = 0
                        player.kamas = newKamas
                        if (player.isOnline)
                            SocketManager.GAME_SEND_STATS_PACKET(player)
                    }

                    3 -> {
                        //Don de vida.
                        canMultiple = true
                        if (qty <= 1) {
                            if (this.type.javaSplit(";").size > 1 && player.fight != null) return
                            var isOk1 = true
                            var isOk2 = true
                            for (arg0 in arg.javaSplit(",")) {
                                var value: Int
                                val statId1: Int
                                if (arg.contains(";")) {
                                    statId1 = Integer.parseInt(arg.javaSplit(";")[0])
                                    value = World.world.getGameObject(objet)!!.getRandomValue(World.world.getGameObject(objet)!!.parseStatsString(), Integer.parseInt(arg.javaSplit(";")[0]))
                                } else {
                                    statId1 = Integer.parseInt(arg0)
                                    value = World.world.getGameObject(objet)!!.getRandomValue(World.world.getGameObject(objet)!!.parseStatsString(), Integer.parseInt(arg0))
                                }
                                when (statId1) {
                                    110 -> {
                                        //Vida.
                                        if (player.curPdv == player.maxPdv) {
                                            isOk1 = false
                                            continue
                                        }
                                        if (player.curPdv + value > player.maxPdv)
                                            value = player.maxPdv - player.curPdv
                                        player.setPdv(player.curPdv + value)
                                        if (player.fight != null)
                                            player.getFight().getFighterByPerso(player)!!.setPdv(player.curPdv)
                                        SocketManager.GAME_SEND_STATS_PACKET(player)
                                        SocketManager.GAME_SEND_Im_PACKET(player, "01;$value")
                                        sureIsOk = true
                                    }
                                    139 -> {
                                        //Energie.
                                        if (player.energy == 10000) {
                                            isOk2 = false
                                            continue
                                        }
                                        if (player.energy + value > 10000)
                                            value = 10000 - player.energy
                                        player.energy = player.energy + value
                                        SocketManager.GAME_SEND_STATS_PACKET(player)
                                        SocketManager.GAME_SEND_Im_PACKET(player, "07;$value")
                                        sureIsOk = true
                                    }
                                    605 -> {
                                        //Experiencia.
                                        player.addXp((value * Config.INSTANCE.RATE_XP).toLong())
                                        SocketManager.GAME_SEND_STATS_PACKET(player)
                                        SocketManager.GAME_SEND_Im_PACKET(player, "08;$value")
                                        sureIsOk = true
                                    }
                                    614 -> {
                                        //Experiencia oficio.
                                        val parchemin = World.world.getGameObject(objet)!!.parseStatsString()
                                        val metier = player.getMetierByID(Integer.parseInt(parchemin.javaSplit("#")[2], 16))
                                        value = Integer.parseInt(parchemin.javaSplit("#")[3], 16) * Config.INSTANCE.RATE_JOB
                                        if (metier == null) {
                                            isOk1 = false
                                            isOk2 = false
                                            continue
                                        }
                                        if (metier.get_lvl() >= 100) {
                                            isOk1 = false
                                            isOk2 = false
                                        }
                                        metier.addXp(player, value.toLong())
                                        SocketManager.GAME_SEND_Im_PACKET(player, "017;" + value + "~" + Integer.parseInt(arg0.javaSplit(";")[1]))
                                        sureIsOk = true
                                    }
                                }
                            }
                            if (arg.javaSplit(",").size == 1)
                                if (!isOk1 || !isOk2)
                                    isOk = false
                                else if (!isOk1 && !isOk2)
                                    isOk = false
                            send = false
                        } else {
                            if (this.type.javaSplit(";").size > 1 && player.fight != null) return
                            var isOk1 = true
                            var isOk2 = true
                            for (arg0 in arg.javaSplit(",")) {
                                var value: Int
                                val statId1: Int
                                if (arg.contains(";")) {
                                    statId1 = Integer.parseInt(arg.javaSplit(";")[0])
                                    value = World.world.getGameObject(objet)!!.getRandomValue(World.world.getGameObject(objet)!!.parseStatsString(), Integer.parseInt(arg.javaSplit(";")[0]))
                                } else {
                                    statId1 = Integer.parseInt(arg0)
                                    value = World.world.getGameObject(objet)!!.getRandomValue(World.world.getGameObject(objet)!!.parseStatsString(), Integer.parseInt(arg0))
                                }
                                when (statId1) {
                                    110 -> {
                                        //Vida.
                                        var finalval = 0
                                        for (i in 1..qty) {
                                            if (player.curPdv == player.maxPdv) {
                                                isOk1 = false
                                                continue
                                            }
                                            if (player.curPdv + value > player.maxPdv) {
                                                value = player.maxPdv - player.curPdv
                                            }
                                            finalval += value
                                            player.setPdv(player.curPdv + value)
                                            if (player.fight != null)
                                                player.getFight().getFighterByPerso(player)!!.setPdv(player.curPdv)

                                            if (qtyuse != qty) {
                                                if (qty - qtyuse <= i)
                                                    qtyuse--
                                            } else {
                                                qtyuse--
                                            }
                                        }
                                        SocketManager.GAME_SEND_STATS_PACKET(player)
                                        SocketManager.GAME_SEND_Im_PACKET(player, "01;$finalval")
                                        sureIsOk = true
                                    }
                                    139 -> {
                                        //Energie.
                                        var finalval = 0
                                        for (i in 1..qty) {
                                            if (player.energy == 10000) {
                                                isOk2 = false
                                                continue
                                            }
                                            if (player.energy + value > 10000)
                                                value = 10000 - player.energy
                                            finalval += value
                                            player.energy = player.energy + value

                                            if (qtyuse != qty) {
                                                if (qty - qtyuse <= i)
                                                    qtyuse--
                                            } else {
                                                qtyuse--
                                            }
                                        }
                                        SocketManager.GAME_SEND_STATS_PACKET(player)
                                        SocketManager.GAME_SEND_Im_PACKET(player, "07;$finalval")
                                        sureIsOk = true
                                    }
                                    605 -> {
                                        //Experiencia.
                                        var finalval = 0
                                        for (i in 1..qty) {
                                            finalval += (value * Config.INSTANCE.RATE_XP).toInt()
                                            player.addXp((value * Config.INSTANCE.RATE_XP).toLong())
                                            if (qtyuse != qty) {
                                                if (qty - qtyuse <= i)
                                                    qtyuse--
                                            } else {
                                                qtyuse--
                                            }
                                        }
                                        SocketManager.GAME_SEND_STATS_PACKET(player)
                                        SocketManager.GAME_SEND_Im_PACKET(player, "08;$finalval")
                                        sureIsOk = true
                                    }
                                    614 -> {
                                        //Experiencia oficio.
                                        var finalval = 0
                                        val parchemin = World.world.getGameObject(objet)!!.parseStatsString()
                                        val metier = player.getMetierByID(Integer.parseInt(parchemin.javaSplit("#")[2], 16))
                                        for (i in 1..qty) {
                                            if (metier == null) {
                                                isOk1 = false
                                                isOk2 = false
                                                continue
                                            }
                                            if (metier.get_lvl() >= 100) {
                                                isOk1 = false
                                                isOk2 = false
                                                continue
                                            }
                                            value = Integer.parseInt(parchemin.javaSplit("#")[3], 16) * Config.INSTANCE.RATE_JOB
                                            finalval += value
                                            metier.addXp(player, value.toLong())
                                            if (qtyuse != qty) {
                                                if (qty - qtyuse <= i)
                                                    qtyuse--
                                            } else {
                                                qtyuse--
                                            }
                                        }
                                        SocketManager.GAME_SEND_Im_PACKET(player, "017;" + finalval + "~" + Integer.parseInt(arg0.javaSplit(";")[1]))
                                        sureIsOk = true
                                    }
                                }
                            }
                            if (arg.javaSplit(",").size == 1)
                                if (!isOk1 || !isOk2)
                                    isOk = false
                                else if (!isOk1 && !isOk2)
                                    isOk = false
                            send = true
                        }
                    }
                    4 -> {
                        //Don de Stats.
                        if (player0.fight != null) return
                        for (arg0 in arg.javaSplit(",")) {
                            val statId = Integer.parseInt(arg0.javaSplit(";")[0])
                            val `val` = Integer.parseInt(arg0.javaSplit(";")[1])
                            when (statId) {
                                1 -> {
                                    //Vitalidad.
                                    for (i in 0 until `val`) {
                                        player.boostStat(11, false)
                                        player.statsParcho.addOneStat(EffectConstant.STATS_ADD_VITA, 1)
                                    }
                                }
                                2 -> {
                                    //Sabiduría.
                                    for (i in 0 until `val`) {
                                        player.statsParcho.addOneStat(EffectConstant.STATS_ADD_SAGE, 1)
                                        player.boostStat(12, false)
                                    }
                                }
                                3 -> {
                                    //Fuerza.
                                    for (i in 0 until `val`) {
                                        player.boostStat(10, false)
                                        player.statsParcho.addOneStat(EffectConstant.STATS_ADD_FORC, 1)
                                    }
                                }
                                4 -> {
                                    //Inteligencia.
                                    for (i in 0 until `val`) {
                                        player.boostStat(15, false)
                                        player.statsParcho.addOneStat(EffectConstant.STATS_ADD_INTE, 1)
                                    }
                                }
                                5 -> {
                                    //Suerte.
                                    for (i in 0 until `val`) {
                                        player.boostStat(13, false)
                                        player.statsParcho.addOneStat(EffectConstant.STATS_ADD_CHAN, 1)
                                    }
                                }
                                6 -> {
                                    //Agilidad.
                                    for (i in 0 until `val`) {
                                        player.boostStat(14, false)
                                        player.statsParcho.addOneStat(EffectConstant.STATS_ADD_AGIL, 1)
                                    }
                                }
                                7 -> //Punto de Hechizo.
                                    player.set_spellPts(player.get_spellPts() + `val`)
                            }
                        }
                        sureIsOk = true
                        SocketManager.GAME_SEND_STATS_PACKET(player)
                    }

                    5 -> {
                        //Fée de artifice.
                        if (player0.fight != null) return
                        id0 = Integer.parseInt(arg)
                        val anim = World.world.getAnimation(id0)
                        if (player.fight != null)
                            return
                        player.changeOrientation(1)
                        SocketManager.GAME_SEND_GA_PACKET_TO_MAP(player.getCurMap(), "0", 228, player.id.toString() + ";" + cellid + "," + anim!!.prepareToGA(), "")
                    }

                    6 -> {
                        //Aprender un hechizo.
                        if (player0.fight != null) return
                        id0 = Integer.parseInt(arg)
                        if (World.world.getSort(id0) == null)
                            return
                        if (!player.learnSpell(id0, 1, true, true, true))
                            return
                        send = false
                    }

                    7 -> {
                        //Désapprendre un hechizo.
                        if (player0.fight != null) return
                        id0 = Integer.parseInt(arg)
                        val oldLevel = player.getSortStatBySortIfHas(id0)!!.level
                        if (player.getSortStatBySortIfHas(id0) == null)
                            return
                        if (oldLevel <= 1)
                            return
                        player.unlearnSpell(player, id0, 1, oldLevel, true, true)
                    }

                    8 -> {
                        //Désapprendre un hechizo é un recaudador.
                        val guild = player0.guild
                        if (player0.fight != null || guild == null || player0.guildMember == null) return

                        obj = World.world.getGameObject(objet)

                        if (obj != null) {
                            val spell = obj.stats.get(Constant.STATS_FORGET_ONE_LEVEL_SPELL)

                            if (spell != 0) {
                                if (spell <= 4) {
                                    var quantity = -1
                                    when (spell) {
                                        1 -> quantity = guild.resetStats(158) // Pods
                                        2 -> {
                                            // Nb recaudadores
                                            quantity = guild.nbCollectors
                                            guild.nbCollectors = 0
                                            guild.capital = guild.capital + quantity * 10
                                            quantity = -1
                                        }
                                        3 -> quantity = guild.resetStats(176) // Prospección
                                        4 -> quantity = guild.resetStats(124) // Sabiduría
                                    }
                                    if (quantity != -1) {
                                        guild.capital = guild.capital + quantity
                                    }
                                } else {
                                    guild.unBoostSpell(spell)
                                }
                                isOk = true
                                send = true
                                Database.getStatics().guildData.update(guild)
                                SocketManager.GAME_SEND_gIB_PACKET(player0, guild.parseCollectorToGuild())
                            } else {
                                isOk = false
                                send = false
                            }
                        } else {
                            isOk = false
                            send = false
                        }
                    }

                    9 -> {
                        //Olvidado un oficio.
                        if (player0.fight != null) return
                        player.sendMessage("Todos los oficios son permanentes en Demonis. La poción no se consume.")
                        return
                    }

                    10 -> {
                        //EPO.
                        if (player0.fight != null) return
                        obj = World.world.getGameObject(objet)
                        if (obj == null)
                            return
                        val pets = player.getObjetByPos(Constant.ITEM_POS_FAMILIER)
                            ?: return
                        val MyPets = World.world.getPetsEntry(pets.guid)
                            ?: return
                        if (obj.template.conditions.contains(pets.template.id.toString() + ""))
                            MyPets.giveEpo(player)
                    }

                    11 -> {
                        //Cambiado de Sexo.
                        if (player0.fight != null) return
                        if (player.sexe == 0)
                            player.sexe = 1
                        else
                            player.sexe = 0

                        SocketManager.GAME_SEND_ALTER_GM_PACKET(player.getCurMap(), player)
                        Database.getStatics().playerData.updateInfos(player)
                    }

                    12 -> {
                        //Cambiado de nombre.
                        if (player0.fight != null) return
                        player.setChangeName(true)
                        isOk = false
                        send = false
                    }

                    13 -> {
                        //Aprender una émote.
                        if (player0.fight != null) return
                        val emote = Integer.parseInt(arg)

                        if (player.emotes.contains(emote)) {
                            SocketManager.GAME_SEND_MESSAGE(player, "¡Ya conoces esta aptitud!")
                            return
                        }

                        player.addStaticEmote(emote)
                    }

                    14 -> {
                        //Aprender un oficio.
                        if (player0.fight != null) return
                        job = Integer.parseInt(arg)
                        if (World.world.getMetier(job) == null)
                            return
                        if (player.getMetierByID(job) != null)//Oficio déjé aprendido
                        {
                            SocketManager.GAME_SEND_Im_PACKET(player, "111")
                            return
                        }


                        if (job == 27) {
                            if (!player.hasItemTemplate(966, 1))
                                return
                            SocketManager.GAME_SEND_Im_PACKET(player, "022;" +
                                    966 + "~" + 1)
                            player.learnJob(World.world.getMetier(job)!!)
                        } else {
                            player.learnJob(World.world.getMetier(job)!!)
                        }
                    }

                    15 -> {
                        //TP al hogar.
                        if (player0.fight != null) return
                        var tp = false
                        for (i in World.world.getHouses().values) {
                            if (i.ownerId == player.account!!.id) {
                                player.teleport(i.houseMapId.toShort(), i.houseCellId)
                                tp = true
                                break
                            }
                        }
                        if (!tp) {
                            player.send("Im161")
                            return
                        }
                    }

                    16 -> {
                        //Pnj Follower.
                        if (player0.fight != null) return
                        // Pequeña larve dorada = 7425
                        player.setMascotte(Integer.parseInt(this.args))
                    }

                    17 -> {
                        //Bendición.
                        if (player0.fight != null) return
                        player.setBenediction(World.world.getGameObject(objet)!!.template.id)
                    }

                    18 -> {
                        //Maldición.
                        if (player0.fight != null) return
                        player.setMalediction(World.world.getGameObject(objet)!!.template.id)
                    }

                    19 -> {
                        //RolePlay Buff.
                        if (player0.fight != null) return
                        player.setRoleplayBuff(World.world.getGameObject(objet)!!.template.id)
                    }

                    20 -> {
                        //Bonbon.
                        if (player0.fight != null) return
                        player.setCandy(World.world.getGameObject(objet)!!.template.id)
                    }

                    21 -> {
                        //Colocar un objeto de élevage.
                        if (player0.fight != null) return
                        map0 = player.curMap
                        val `object` = World.world.getGameObject(objet)
                        id0 = `object`!!.template.id

                        val resist = `object`.getResistance(`object`.parseStatsString())
                        val resistMax = `object`.getResistanceMax(`object`.template.strTemplate)
                        if (map0!!.mountPark == null)
                            return
                        val MP = map0.mountPark
                        if (player.guild == null) {
                            SocketManager.GAME_SEND_BN(player)
                            return
                        }
                        if (!player.guildMember!!.canDo(Constant.G_AMENCLOS)) {
                            SocketManager.GAME_SEND_Im_PACKET(player, "193")
                            return
                        }
                        if (MP!!.cellOfObject.size == 0 || !MP.cellOfObject.contains(cellid) || MP.cellAndObject.containsKey(cellid)) {
                            SocketManager.GAME_SEND_BN(player)
                            return
                        }
                        if (MP.breedingObject.size < MP.maxObject) {
                            MP.addObject(cellid, id0, player.id, resistMax, resist)
                            SocketManager.SEND_GDO_PUT_OBJECT_MOUNT(map0, "$cellid;$id0;1;$resist;$resistMax")
                        } else {
                            SocketManager.GAME_SEND_Im_PACKET(player, "1107")
                            return
                        }
                    }

                    22 -> {
                        //Colocar un prisma.
                        if (player0.fight != null) return
                        map0 = player.curMap
                        val cellId1 = player.curCell!!.id
                        val subArea = map0!!.subArea
                        val area = subArea!!.area
                        val alignement = player.get_align().toInt()
                        if (cellId1 <= 0)
                            return
                        if (alignement == 0 || alignement == 3) {
                            SocketManager.GAME_SEND_MESSAGE(player, "No tienes la alineación necesaria para colocar un prisma.")
                            return
                        }
                        if (!player.is_showWings()) {
                            SocketManager.GAME_SEND_MESSAGE(player, "Tus alas deben estar activadas para colocar un prisma.")
                            return
                        }
                        if (map0.mapNoPrism() || (subArea != null && (subArea.id == 9 || subArea.id == 95)) || map0.haveMobFix() || map0.mobGroups.isEmpty()) {
                            SocketManager.GAME_SEND_MESSAGE(player, "No puedes colocar prisma en este mapa.")
                            return
                        }
                        if (subArea.alignement != 0 || !subArea.conquistable) {
                            SocketManager.GAME_SEND_MESSAGE(player, "¡La alineación de esta subzona está en conquista o no es neutral!")
                            return
                        }
                        val Prisme = Prism(World.world.getNextIDPrisme(), alignement, 1, map0.id, cellId1, player.get_honor(), -1)
                        subArea.setAlignement(alignement)
                        subArea.prismId = Prisme.id
                        for (z in World.world.getOnlinePlayers()) {
                            if (z == null)
                                continue
                            if (z.get_align().toInt() == 0) {
                                SocketManager.GAME_SEND_am_ALIGN_PACKET_TO_SUBAREA(z, subArea.id.toString() + "|" + alignement + "|1")
                                if (area!!.getAlignement() == 0)
                                    SocketManager.GAME_SEND_aM_ALIGN_PACKET_TO_AREA(z, area.id.toString() + "|" + alignement)
                                continue
                            }
                            SocketManager.GAME_SEND_am_ALIGN_PACKET_TO_SUBAREA(z, subArea.id.toString() +
                                    "|" + alignement + "|0")
                            if (area!!.getAlignement() == 0)
                                SocketManager.GAME_SEND_aM_ALIGN_PACKET_TO_AREA(z, area.id.toString() +
                                        "|" + alignement)
                        }
                        if (area!!.getAlignement() == 0) {
                            area.prismId = Prisme.id
                            area.setAlignement(alignement)
                            Prisme.conquestArea = area.id
                        }
                        World.world.addPrisme(Prisme)
                        Database.getDynamics().prismData.add(Prisme)
                        player.curMap!!.subArea!!.setAlignement(player.get_align().toInt())
                        Database.getDynamics().subAreaData.update(player.curMap!!.subArea!!)
                        SocketManager.GAME_SEND_PRISME_TO_MAP(map0, Prisme)
                    }

                    23 -> {
                        //Recordatorio Prismatique.
                        if (player0.fight != null) return
                        var dist = 99999
                        var alea: Int
                        mapId = 0
                        cellId = 0
                        for (i in World.world.AllPrisme() ?: emptyList()) {
                            if (i.alignement != player.get_align().toInt())
                                continue
                            alea = ((World.world.getMap(i.map)!!.x - player.curMap!!.x) *
                                    (World.world.getMap(i.map)!!.x - player.curMap!!.x) +
                                    (World.world.getMap(i.map)!!.y - player.curMap!!.y) *
                                    (World.world.getMap(i.map)!!.y - player.curMap!!.y))
                            if (alea < dist) {
                                dist = alea
                                mapId = i.map
                                cellId = i.cell
                            }
                        }
                        if (mapId.toInt() != 0)
                            player.teleport(mapId, cellId)
                    }

                    24 -> {
                        //TP Pueblo aligné.
                        if (player0.fight != null) return
                        mapId = Integer.parseInt(arg.javaSplit(",")[0]).toShort()
                        cellId = Integer.parseInt(arg.javaSplit(",")[1])
                        if (World.world.getMap(mapId)!!.subArea!!.alignement == player.get_align().toInt())
                            player.teleport(mapId, cellId)
                    }

                    25 -> {
                        //Spawn grupo.
                        if (player0.fight != null || player0.curMap!!.haveMobFix()) return
                        val inArena = arg.javaSplit(";")[0] == "true"
                        var groupData = ""
                        if (inArena && !SoulStone.isInArenaMap(player.curMap!!.id.toInt()))
                            return
                        if (arg.javaSplit(";")[1] == "1") {
                            groupData = arg.javaSplit(";")[2]
                        } else {
                            val soulStone = World.world.getGameObject(objet) as SoulStone
                            groupData = soulStone.parseGroupData()
                        }
                        val condition = "MiS = " + player.id
                        player.curMap!!.spawnNewGroup(true, player.curCell!!.id, groupData, condition)
                    }

                    26 -> {
                        //Añadido de objeto.
                        canMultiple = true
                        if (qty <= 1) {
                            if (player0.fight != null) return
                            for (i in arg.javaSplit(";")) {
                                obj = World.world.getObjTemplate(Integer.parseInt(i.javaSplit(",")[0]))!!.createNewItem(Integer.parseInt(i.javaSplit(",")[1]), false, 0)
                                if (player.addObjet(obj!!, true))
                                    World.world.addGameObject(obj, true)
                            }
                            SocketManager.GAME_SEND_Ow_PACKET(player)
                        } else {
                            for (j in 1..qty) {
                                if (player0.fight != null) return
                                for (i in arg.javaSplit(";")) {
                                    obj = World.world.getObjTemplate(Integer.parseInt(i.javaSplit(",")[0]))!!.createNewItem(Integer.parseInt(i.javaSplit(",")[1]), false, 0)
                                    if (player.addObjet(obj!!, true))
                                        World.world.addGameObject(obj, true)
                                }
                                qtyuse--
                            }
                            SocketManager.GAME_SEND_Ow_PACKET(player)
                        }
                    }
                    27 -> {
                        //Añadido de título.
                        if (player0.fight != null) return
                        player.setAllTitle(arg)
                    }

                    28 -> {
                        //Añadido de zaap.
                        if (player0.fight != null) return
                        player.verifAndAddZaap(Integer.parseInt(arg).toShort())
                    }

                    29 -> {
                        //Panel de oubli de hechizo.
                        if (player0.fight != null) return
                        player.exchangeAction = ExchangeAction(ExchangeAction.FORGETTING_SPELL, 0)
                        SocketManager.GAME_SEND_FORGETSPELL_INTERFACE('+', player)
                    }

                    31 -> {
                        //Regalo bworker.
                        if (player0.fight != null) return
                        Action(511, "", "", null).apply(player, null, objet, -1)
                    }

                    32 -> {
                        //Géoposition traque.
                        if (player0.fight != null) return
                        val traque = World.world.getGameObject(objet)!!.getTraquedName()

                        if (traque != null) {
                            val cible = World.world.getPlayerByName(traque)

                            if (cible != null) {
                                if (!cible.isOnline) {
                                    SocketManager.GAME_SEND_Im_PACKET(player, "1198")
                                } else {
                                    SocketManager.GAME_SEND_FLAG_PACKET(player, cible)
                                }
                            }
                        }
                    }

                    33 -> {
                        //Añadido de puntos tienda.
                        canMultiple = true
                        if (qty <= 1) {
                            if (player.fight != null) return
                            if (!player.account!!.hasBoutiqueAccount()) {
                                player.sendMessage("Ninguna cuenta de tienda compatible está disponible.")
                                return
                            }
                            player.account!!.setBoutiquePoints(player.account!!.getBoutiquePoints() + Integer.parseInt(arg))
                        } else {
                            for (j in 1..qty) {
                                if (player.fight != null) return
                                if (!player.account!!.hasBoutiqueAccount()) {
                                    player.sendMessage("Ninguna cuenta de tienda compatible está disponible.")
                                    return
                                }
                                player.account!!.setBoutiquePoints(player.account!!.getBoutiquePoints() + Integer.parseInt(arg))
                                qtyuse--
                            }
                        }
                        sureIsOk = true
                    }

                    34 -> {
                        //Fm cac
                        val gameObject = player.getObjetByPos(Constant.ITEM_POS_ARME)

                        if (gameObject == null) {
                            player.sendMessage("No llevas cuerpo a cuerpo.")
                            isOk = false
                            send = false
                            return
                        }

                        var containNeutre = false

                        for (effect in gameObject.effects)
                            if (effect.effectID == 100 || effect.effectID == 95)
                                containNeutre = true

                        if (containNeutre) {
                            for (i in gameObject.effects.indices) {
                                if (gameObject.effects[i].effectID == 100) {
                                    when (this.args.uppercase()) {
                                        "EAU" -> gameObject.effects[i].effectID = 96
                                        "TERRE" -> gameObject.effects[i].effectID = 97
                                        "AIR" -> gameObject.effects[i].effectID = 98
                                        "FEU" -> gameObject.effects[i].effectID = 99
                                    }
                                }
                                if (gameObject.effects[i].effectID == 95) {
                                    when (this.args.uppercase()) {
                                        "EAU" -> gameObject.effects[i].effectID = 91
                                        "TERRE" -> gameObject.effects[i].effectID = 92
                                        "AIR" -> gameObject.effects[i].effectID = 93
                                        "FEU" -> gameObject.effects[i].effectID = 94
                                    }
                                }
                            }

                            SocketManager.GAME_SEND_STATS_PACKET(player)
                            SocketManager.GAME_SEND_UPDATE_ITEM(player, gameObject)
                            player.sendMessage("Tu cuerpo a cuerpo ha sido modificado con éxito.")
                        } else {
                            player.sendMessage("Tu cuerpo a cuerpo no contiene ningún daño de tipo neutro.")
                            isOk = false
                            send = false
                        }
                    }

                    35 -> {
                        // Mount cameleon
                        if (player.mount != null) {
                            player.mount!!.setCapacitys(9)
                            if (player.isOnMount()) {
                                SocketManager.GAME_SEND_ALTER_GM_PACKET(player.getCurMap(), player)
                            }
                            SocketManager.GAME_SEND_MOUNT_DESCRIPTION_PACKET(player, player.mount!!)
                            player.sendMessage("Tu montura ahora es camaleónica.")
                            sureIsOk = true
                            send = true
                        } else {
                            player.sendMessage("No tienes montura.")
                            return
                        }
                    }
                    36 -> {
                        // Mimibionte
                        if (player.fight != null) {
                            player.sendMessage("No puedes usar un Mimibiote en combate")
                            return
                        }
                        val object1 = World.world.getObjTemplate(4)!!.createNewItem(1, false, 0)
                        if (player.addObjet(object1!!, true))
                            World.world.addGameObject(object1, true)

                        SocketManager.GAME_SEND_Ow_PACKET(player)
                        SocketManager.send(player, "XM")
                    }
                }
                turn++
            }
        } catch (e: Exception) {
            log.error("Error en apply", e)
        }

        var effect = this.haveEffect(World.world.getGameObject(objet)!!.template.id, World.world.getGameObject(objet)!!, player, qty)
        if (effect > 0)
            isOk = true

        if (isOk && effect == 0)
            effect = 1

        if (effect > 1) {
            canMultiple = true
            qtyuse -= effect
            send = true
        }

        if (this.type.javaSplit(";").size > 1)
            isOk = true
        if (objet != -1L) {
            if (!canMultiple || qty == 1) {
                if (qty > 1)
                    player0.sendMessage("El uso múltiple para este tipo de consumible no ha sido desarrollado.")

                if (send)
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + World.world.getGameObject(objet)!!.template.id)
                if (sureIsOk || (isOk && effect > 0 && World.world.getGameObject(objet)!!.template.id != 7799)) {
                    if (World.world.getGameObject(objet) != null) {
                        player0.removeItem(objet, 1, true, true)
                    }
                }
            } else {
                qty = qty - qtyuse
                if (qty > 0) {
                    if (send)
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qty + "~" + World.world.getGameObject(objet)!!.template.id)
                    if (sureIsOk || (isOk && effect > 0 && World.world.getGameObject(objet)!!.template.id != 7799)) {
                        if (World.world.getGameObject(objet) != null) {
                            player0.removeItem(objet, qty, true, true)
                        }
                    }
                }
            }
        }
    }

    private fun haveEffect(id: Int, gameObject: GameObject, player: Player, quantity: Int): Int {
        if (player.fight != null) return 1
        when (id) {
            8378 -> {
                //Fragmento mágico.
                for (couple in (gameObject as Fragment).getRunes()) {
                    val objectTemplate = World.world.getObjTemplate(couple.first)
                        ?: continue

                    val newGameObject = objectTemplate.createNewItem(couple.second, true, 0)
                        ?: continue

                    if (!player.addObjetSimiler(newGameObject, true, -1)) {
                        World.world.addGameObject(newGameObject, true)
                        player.addObjet(newGameObject)
                    }
                }
                send = true
                return 1
            }
            7799 -> {
                //El Saut Sifflard
                player.toogleOnMount()
                send = false
                return 0
            }
            10832 -> {
                //Craqueloroche
                if (player.fight != null || player.curMap!!.haveMobFix()) return 0
                player.curMap!!.spawnNewGroup(true, player.curCell!!.id, "483,1,1000", "MiS=" +
                        player.id)
                return 1
            }
            10664 -> {
                //Abragland
                if (player.fight != null || player.curMap!!.haveMobFix()) return 0
                player.curMap!!.spawnNewGroup(true, player.curCell!!.id, "47,1,1000", "MiS=" +
                        player.id)
                return 1
            }

            10665 -> {
                //Cofre de Jorbak
                player.setCandy(10688)
                return 1
            }

            10670 -> {
                //Pergamino de persimol
                player.setBenediction(10682)
                return 1
            }

            8435 -> {
                //Ballon Rojo Mágico
                SocketManager.sendPacketToMap(player.getCurMap(), "GA;208;" +
                        player.id + ";" + player.curCell!!.id +
                        ",2906,11,8,1")
                return 1
            }

            8624 -> {
                //Ballon Azul Mágico
                SocketManager.sendPacketToMap(player.getCurMap(), "GA;208;" +
                        player.id + ";" + player.curCell!!.id +
                        ",2907,11,8,1")
                return 1
            }

            8625 -> {
                //Ballon Verde Mágico
                SocketManager.sendPacketToMap(player.getCurMap(), "GA;208;" +
                        player.id + ";" + player.curCell!!.id +
                        ",2908,11,8,1")
                return 1
            }

            8430 -> {
                //Ballon Amarillo Mágico
                SocketManager.sendPacketToMap(player.getCurMap(), "GA;208;" +
                        player.id + ";" + player.curCell!!.id +
                        ",2909,11,8,1")
                return 1
            }

            8621 -> {
                //Cawotte Maudite
                player.gfxId = 1109
                SocketManager.GAME_SEND_ALTER_GM_PACKET(player.getCurMap(), player)
                return 1
            }

            8626 -> {
                //Nisitik Miditik
                player.gfxId = 1046
                SocketManager.GAME_SEND_ALTER_GM_PACKET(player.getCurMap(), player)
                return 1
            }

            10833 -> {
                //Chapain
                player.gfxId = 9001
                SocketManager.GAME_SEND_ALTER_GM_PACKET(player.getCurMap(), player)
                return 1
            }

            10839 -> {
                //Monstruo Pan
                if (player.fight != null || player.curMap!!.haveMobFix()) return 0
                player.curMap!!.spawnNewGroup(true, player.curCell!!.id, "2787,1,1000", "MiS=" +
                        player.id)
                return 1
            }

            8335 -> {
                //Regalo 1
                for (i in 1..quantity)
                    Noel.getRandomObjectOne(player)
                return quantity
            }
            8336 -> {
                //Regalo 2
                for (i in 1..quantity)
                    Noel.getRandomObjectTwo(player)
                return quantity
            }
            8337 -> {
                //Regalo 3
                for (i in 1..quantity)
                    Noel.getRandomObjectTree(player)
                return quantity
            }
            8339 -> {
                //Regalo 4
                for (i in 1..quantity)
                    Noel.getRandomObjectFour(player)
                return quantity
            }
            8340 -> {
                //Regalo 5
                for (i in 1..quantity)
                    Noel.getRandomObjectFive(player)
                return quantity
            }
            10912 -> return 0 //Regalo nowel 1
            10913 -> return 0 //Regalo nowel 2
            10914 -> return 0 //Regalo nowel 3
            12839 -> {
                //Gemme Spirituel emballée
                for (i in 1..quantity) {
                    val templateid = Constant.getRandomGemmesSpritiuels()
                    val obj = World.world.getObjTemplate(templateid)!!.createNewItem(1, false, 0)
                    if (player.addObjet(obj!!, true))
                        World.world.addGameObject(obj, true)
                    SocketManager.GAME_SEND_Ow_PACKET(player)
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;1~$templateid")
                }
                return quantity
            }
        }
        return 0
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

