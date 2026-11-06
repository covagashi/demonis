package fight

import area.map.GameCase
import client.Player
import client.getTotalStats
import client.getValueOfClassObject
import client.unsetMorph
import common.Formulas
import common.PathFinding
import common.SocketManager
import feature.frigost.FrigostRuntime
import feature.frigost.FrigostSpellConditionRegistry
import feature.modernclass.ModernClassEffectRegistry
import feature.modernclass.ModernSpellRegistry
import feature.modernclass.ModernSpellVisualRegistry
import feature.modernclass.ModernSpellVisualRegistry.SpellVisual
import feature.modernclass.combat.EliotropeRuntimeCatalog
import feature.modernclass.combat.HuppermageRuntimeCatalog
import feature.modernclass.combat.ModernInvocationControl
import feature.modernclass.combat.PortalModernRuntimeCatalog
import feature.modernclass.combat.RoublardBombManager
import feature.modernclass.combat.RoublardRuntimeCatalog
import feature.modernclass.combat.SteamerTurretManager
import feature.modernclass.combat.ZobalRuntimeCatalog
import fight.Fight.Companion.buildSpellVisualPacket
import fight.spells.Effect
import fight.spells.EffectConstant
import fight.spells.LaunchedSpell
import fight.spells.SpellGrade
import fight.traps.Trap
import game.action.GameAction
import game.world.World
import game.world.World.Couple
import java.util.*
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference
import kernel.Config
import kernel.Constant
import kernel.Logging
import org.slf4j.LoggerFactory
import util.TimerWaiter

private val log = LoggerFactory.getLogger("fight.Fight")

// Trasladado de `Fight` en el sprint S05c: extensiones con el cuerpo original (ver `tools/audit/s05b`).

fun Fight.getAllTrapsinAera(cellid: Int, area: String): MutableList<Trap> {
    val traptoShow: MutableList<Trap> = ArrayList()
    val cells = PathFinding.getCellListFromAreaString(this.getMap(), cellid, cellid, area)
    for (trap in allTraps) {
        if(cells.contains(trap.cell))
            traptoShow.add(trap)
    }
    return traptoShow
}

fun Fight.demorph(p: Player) {
    if(p.isGladiaRun())return
    if (!p.getMorphMode() && p.isMorph() && (p.getGroupe() == null) && (p.getMorphId() != 8006 && p.getMorphId() != 8007 && p.getMorphId() != 8009))
        p.unsetMorph()
}

fun Fight.tryCaC(perso: Player, cellID: Int) {
    val current = this.getFighterByOrdreJeu()
    if (current == null)
        return

    val caster = getFighterByPerso(perso)
    if (caster == null)
        return
    if (current.getId() != caster.getId())// Si no es a lui de jugar
        return

    if (current.isInvocation()) {
        try {
            if (current.getPlayer() != null) {
                val lol = current.getInvocator()
                if(lol != null) {
                    SocketManager.GAME_SEND_GA_PACKET(lol.getPlayer()!!.getGameClient(), "", "0", "", "")
                    lol.getPlayer()!!.sendMessage("Una invocación no puede usar el Cuerpo a Cuerpo")
                }
                else {
                    SocketManager.GAME_SEND_GA_PACKET(current.getPlayer()!!.getGameClient(), "", "0", "", "")
                    current.getPlayer()!!.sendMessage("Una invocación no puede usar el Cuerpo a Cuerpo")
                }
            }
            this.setCurAction("")
        }
        catch (e: Exception){
            log.info("{}", e.message)
        }
        return
    }

    if (!perso.canCac()) {
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 305, perso.getId().toString() + "", "") // Fallo Critique Cac
        endTurn(false, current)
        return
    }
    if ((getType() == Constant.FIGHT_TYPE_PVM) && (getAllChallenges().size > 0) || getType() == Constant.FIGHT_TYPE_DOPEUL && getAllChallenges().size > 0) {
        for (c in getAllChallenges().entries) {
            if (c.value == null)
                continue
            c.value.onPlayerCac(current)
        }
    }
    if(!feature.gladiatrool.GladiaRuntime.weaponAllowed(this,caster,cellID)) {
        SocketManager.GAME_SEND_Im_PACKET(perso,"1174");return
    }
    val arenaOrNormalWeapon =feature.gladiatrool.GladiaRuntime.weapon(perso)
    if (arenaOrNormalWeapon == null) {
        tryCastSpell(caster, World.world.getSort(0)!!.getStatsByLevel(1)!!, cellID)
    } else {
        val arme = arenaOrNormalWeapon
        // Piedra de émes = EC
        if (arme.getTemplate().getType() == 83) {
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 305, perso.getId().toString() + "", "") // Fallo Critique Cac
            this.endTurn(false, current)
            return
        }

        val PACost = arme.getTemplate().getPACost()
        if (getCurFighterPa() < PACost) {
            if (current.getPlayer() != null) {
                val lol = current.getInvocator()
                if(lol != null) {
                    SocketManager.GAME_SEND_GA_PACKET(lol.getPlayer()!!.getGameClient(), "", "0", "", "")
                }
                else {
                    SocketManager.GAME_SEND_GA_PACKET(current.getPlayer()!!.getGameClient(), "", "0", "", "")
                }
            }
            SocketManager.GAME_SEND_Im_PACKET(perso, "1170;" + getCurFighterPa() + "~" + PACost)
            return
        }

        val dist = PathFinding.getDistanceBetween(getMap(), caster.getCell()!!.getId(), cellID)
        val MaxPO = arme.getTemplate().getPOmax()
        val MinPO = arme.getTemplate().getPOmin()
        if (dist < MinPO || dist > MaxPO) {
            if (current.getPlayer() != null) {
                val lol = current.getInvocator()
                if(lol != null) {
                    SocketManager.GAME_SEND_GA_PACKET(lol.getPlayer()!!.getGameClient(), "", "0", "", "")
                }
                else {
                    SocketManager.GAME_SEND_GA_PACKET(current.getPlayer()!!.getGameClient(), "", "0", "", "")
                }
            }
            SocketManager.GAME_SEND_Im_PACKET(perso, "1171;" + MinPO + "~" + MaxPO + "~" + dist)
            return
        }

        val isEc = arme.getTemplate().getTauxEC() != 0 && Formulas.getRandomValue(1, arme.getTemplate().getTauxEC()) == arme.getTemplate().getTauxEC()
        if (isEc) {
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 305, perso.getId().toString() + "", "") // Fallo Critique Cac
            // Upstream 1.8.102 (Fight.java:3154-3161): el fallo crítico gasta los PA siempre y solo
            // acaba el turno si gameplay.combat.weaponCriticalFailureEndsTurn está activo.
            setCurFighterPa(getCurFighterPa()-PACost)
            if(perso.isGladiaRun()) {
                this.curFighterUsedPa+=PACost
            }
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this,7,102,perso.getId().toString()+"",perso.getId().toString()+",-"+PACost)
            feature.gladiatrool.GladiaFightRules.action(this,caster,null,false,true)
            if (kernel.GameplayOptions.isWeaponCriticalFailureEndsTurn())
                TimerWaiter.addNext({ this.endTurn(false, current) }, 200, TimeUnit.MILLISECONDS)
        } else {
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 303, perso.getId().toString().toString() + "", cellID.toString() + "")
            val isCC = caster.testIfCC(arme.getTemplate().getTauxCC())
            if (isCC) {
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 301, perso.getId().toString() + "", "0")
            }

            // Si el jugador es invisible
            if (caster.isHide())
                caster.unHide(-1)
            var effets: ArrayList<Effect> = ArrayList()
            if (isCC)
                effets = arme.getCritEffects()
            else
                effets = arme.getEffects()
            //ArrayList<Fighter> cibles = PathFinding.getCiblesByZoneByWeapon(this, arme.getTemplate().getType(), getMap().getCase(cellID), caster.getCell().getId())
            val effets2: MutableList<Effect> = ArrayList()
            effets2.addAll(effets)
            val weaponTarget = if (getMap().getCase(cellID) == null)
                    null else getMap().getCase(cellID)!!.getFirstFighter()
            Effect.applyAllEffectFromList(this,effets2,isCC,caster,getMap().getCase(cellID)!!)
            FrigostRuntime.INSTANCE.onWeaponHitResolved(this, caster, weaponTarget!!, cellID)
            feature.gladiatrool.GladiaFightRules.action(this,caster,weaponTarget,isCC,false)
            /* Los armas Cura ya no su gestionadas aquí * 7172 Varita Rhon * 7156 Martillo Ronton * 1355 Arco Hidsad * 7182 Raíz Hécouanone * 7040 Arco de Kuri * 6539 Pala Gicque * 6519 Varita de Kouartz * 8118 Varita del Scarabosse Dorado
             */
            /*int idArme = arme.getTemplate().getId(), basePdvSoin = 1, pdvSoin
            if (idArme == 7172 || idArme == 7156 || idArme == 1355 || idArme == 7182 || idArme == 7040 || idArme == 6539 || idArme == 6519 || idArme == 8118) {
                pdvSoin = Constant.getArmeSoin(idArme)
                if (pdvSoin != -1) {
                    if (isCC) {
                        basePdvSoin = basePdvSoin + arme.getTemplate().getBonusCC()
                        pdvSoin = pdvSoin + arme.getTemplate().getBonusCC()
                    }
                    var intel = perso.getStats().getEffect(EffectConstant.STATS_ADD_INTE) + perso.getStuffStats().getEffect(EffectConstant.STATS_ADD_INTE) + perso.getDonsStats().getEffect(EffectConstant.STATS_ADD_INTE) + perso.getBuffsStats().getEffect(EffectConstant.STATS_ADD_INTE)
                    var soins = perso.getStats().getEffect(EffectConstant.STATS_ADD_SOIN) + perso.getStuffStats().getEffect(EffectConstant.STATS_ADD_SOIN) + perso.getDonsStats().getEffect(EffectConstant.STATS_ADD_SOIN) + perso.getBuffsStats().getEffect(EffectConstant.STATS_ADD_SOIN)
                    var minSoin = basePdvSoin * (100 + intel) / 100 + curaciones
                    var maxSoin = pdvSoin * (100 + intel) / 100 + curaciones
                    for (target in cibles) {
                        if (target == null) continue
                        var finalSoin = Formulas.getRandomValue(minSoin, maxSoin)
                        if ((finalSoin + target.getPdv()) > target.getPdvMax())
                            finalSoin = target.getPdvMax() - target.getPdv() // Target

                        target.removePdv(target, -finalSoin)
                        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 100, target.getId().toString() + "", target.getId().toString() + ",+" + finalSoin)
                    }
                }
            }*/
            setCurFighterPa(getCurFighterPa() - PACost)
            if(perso.isGladiaRun())this.curFighterUsedPa+=PACost
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 102, perso.getId().toString() + "", perso.getId().toString() + ",-" + PACost)
            verifIfTeamAllDead()
        }
    }
}

fun Fight.tryCastSpell(fighter: Fighter, spell: SpellGrade, cell: Int): Int {
    return synchronized(this) {
        val current = this.getFighterByOrdreJeu()
        if (current == null || spell == null  || current != fighter)
            return 10
        val player = fighter.getPlayer()
        val Cell = getMap().getCase(cell)
        // A modern displacement can vacío or reemplaza the clicked celda. Quotas
        // must still identify the entity that was targeted before the efectos.
        val originalResolvedCell = if (Cell==null) null else feature.modernclass.combat.EliotropeSpellProjection.effective(this,fighter,spell,Cell)
        val modernTargetTracking =ModernSpellRegistry.isModernSpell(spell.getSpellID())
                ||spell is feature.modernclass.combat.SteamerTurretSpellGrade
                ||spell is feature.modernclass.combat.RoublabotSpellGrade||originalResolvedCell!=Cell
        val modernOriginalTarget = if (modernTargetTracking && originalResolvedCell != null) originalResolvedCell.getFirstFighter() else null
        val steamerTideSwitch =feature.modernclass.combat.SteamerPortalSupport.isTideSwitch(fighter,spell,Cell)
        if (this.canCastSpell1(fighter, spell, Cell!!, -1)) {
            // Hechizos lanzados por cada lado del combate puntuado (anti abuso de la liga).
            this.ranked?.onCast(fighter)
            if (fighter.getPlayer() != null) {

                if(System.currentTimeMillis() - player!!.getGameClient().readyDup < 400){
                    World.sendWebhookMessage(Config.INSTANCE.DISCORD_CHANNEL_FAILLE!!,"KICK : Tentative de SpeedHack LaunchSpell.",fighter.getPlayer()!! )
                    fighter.getPlayer()!!.kick()
                    return 10
                }

                if (fighter.getInvocator() != null) {
                    SocketManager.GAME_SEND_STATS_PACKET_TO_LEADER(fighter.getPlayer()!!, fighter.getInvocator()!!.getPlayer()!!) // envío de stats del lanzador
                } else {
                    SocketManager.GAME_SEND_STATS_PACKET(fighter.getPlayer()!!) // envío de stats del lanzador
                }
            }

            var valuePA = spell.getPACost()
            // Si se a de stuff que réduise el PA
            if (fighter.getType() == 1 && player!!.getObjectsClassSpell().containsKey(spell.getSpellID())) {
                val value = player.getValueOfClassObject(spell.getSpellID(), EffectConstant.STATS_SPELL_REM_PA)
                valuePA -= value
            }

            // Si se a de buffs que réduisent los no
            if(fighter.hasBuff(EffectConstant.STATS_SPELL_REM_PA)){
                if(spell.getSpellID() == fighter.getBuff(EffectConstant.STATS_SPELL_REM_PA)!!.fixvalue) {
                    val value = fighter.getBuff(EffectConstant.STATS_SPELL_REM_PA)!!.args3
                    valuePA -= value
                }
            }

            if(valuePA <= 1)
                valuePA = 1
            // Los poses successives de una mismo bomba aumentan su coste sin modificar el coste de base del hechizo.
            valuePA += RoublardRuntimeCatalog.additionalBombApCost(fighter, spell.getSpellID())
            var paidPA = RoublardRuntimeCatalog.effectivePaidApCost(spell.getSpellID(), valuePA)
            if(steamerTideSwitch){paidPA=0;valuePA=0;}
            this.setCurFighterPa(getCurFighterPa() - paidPA)
            // Le coût nominal reste comptabilisé comme action utilisée ; seul le solde courant bénéficie du remboursement immédiat.
            this.curFighterUsedPa += valuePA
            val isEc = spell.tauxEC != 0 && Formulas.getRandomValue(1, spell.tauxEC) == spell.tauxEC
            if (isEc) {
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 302, fighter.getId().toString() + "", spell.getSpellID().toString() + "") // envío de  el EC
                feature.gladiatrool.GladiaFightRules.action(this,fighter,null,false,true)
            } else {
                if (this.getType() != Constant.FIGHT_TYPE_CHALLENGE && this.getAllChallenges().size > 0 && !current.isInvocation() && !current.isDouble() && !current.isCollector()) {
                    this.getAllChallenges().values.stream().filter { challenge -> challenge != null }
                            .forEach { challenge -> 
                                challenge.onPlayerAction(current, spell.getSpellID())
                                if (spell.spell.spellID != 0)
                                    challenge.onPlayerSpell(current, spell) }
                }

                val isCC = fighter.testIfCC(spell.tauxCC, spell)
                val modernVisual = ModernSpellVisualRegistry.get(spell.getSpellID())
                val sort = buildSpellVisualPacket(spell, cell, modernVisual)
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 300, fighter.getId().toString() + "", sort) // xx lanza el hechizo
                sendSupplementalSpellVisuals(fighter, cell, spell.level, modernVisual)
                if (isCC)
                    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 301, fighter.getId().toString() + "", sort) // CC !
                if (fighter.isHide()) // Si el jugador es invi, se muestra la casilla
                {
                    if (spell.getSpellID() == 0)// Si el coup es Coup de Puño entonces se rehecho apparaitre el personaje
                        fighter.unHide(cell)
                    else
                        showCaseToAll(fighter.getId(), fighter.getCell()!!.getId())
                }
                spell.applySpellEffectToFight(this, fighter, Cell, isCC, false) // se aplica los efectos del hechizo
                val spellTarget = if (Cell == null) null else Cell.getFirstFighter()
                FrigostRuntime.INSTANCE.onSpellHitResolved(this, fighter, spellTarget)
                feature.gladiatrool.GladiaFightRules.action(this,fighter,spellTarget,isCC,false)
            }
            // el cliente  puede continuar sin el envío de este paquete que anuncio el coét en PA
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 102, fighter.getId().toString() + "", fighter.getId().toString() + ",-" + paidPA)
            if (!isEc && !steamerTideSwitch)
                fighter.addLaunchedSort(if (modernTargetTracking) modernOriginalTarget else Cell.getFirstFighter(), spell, fighter)
            if ((isEc && spell.isEcEndTurn)) {
                TimerWaiter.addNext({ this.setCurAction("") }, 300, TimeUnit.MILLISECONDS)
                if (fighter.getMob() != null || (fighter.isInvocation() && fighter.getPlayer() == null) ) {
                    return 5
                } else {
                    endTurn(false, current)
                    return 5
                }
            }
        } else if (fighter.getMob() != null || (fighter.isInvocation() && fighter.getPlayer() == null) ) {
            TimerWaiter.addNext({ this.setCurAction("") }, 300, TimeUnit.MILLISECONDS)
            return 10
        }

        this.verifIfTeamAllDead()
        TimerWaiter.addNext( {
            this.setCurAction("")
            if (fighter.getPlayer() != null) {
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 102, fighter.getId().toString() + "", fighter.getId().toString() + ",-0")
            }
        }, 800, TimeUnit.MILLISECONDS)
        return 0

    }
}

private fun Fight.sendSupplementalSpellVisuals(caster: Fighter, targetCell: Int, spellLevel: Int, visual: SpellVisual?) {
    if (caster == null || caster.getCell() == null || visual == null) return
    val casterCell = caster.getCell()!!.getId()
    if (visual.isPrimaryOnCaster && visual.primaryGfxId > 0) {
        sendSpellVisualEffect(caster.getId(), casterCell, visual.primaryGfxId,
                visual.primaryDisplayType, visual.animationId, spellLevel)
    }
    for (event in visual.getSupplemental()) {
        if (event == null || event.gfxId <= 0) continue
        sendSpellVisualEffect(caster.getId(),if (event.isCasterCell) casterCell else targetCell,
                event.gfxId, event.displayType, -1, spellLevel)
    }
}

fun Fight.canCastSpell1(caster: Fighter, spell: SpellGrade, cell: GameCase, targetCell: Int): Boolean {
    if(!feature.frigost.quests.QuestCompanionSpells.castAllowed(this,caster,spell,cell))return false
    val current = this.getFighterByOrdreJeu()
    if (current == null)
        return false
    val casterCell = if (targetCell <= -1) caster.getCell()!!.getId() else targetCell
    val player = caster.getPlayer()
    if (spell == null) {
        if (player != null) {
            SocketManager.GAME_SEND_GA_CLEAR_PACKET_TO_FIGHT(this, 7)
            SocketManager.GAME_SEND_Im_PACKET(player, "1169")
            SocketManager.GAME_SEND_GAF_PACKET_TO_FIGHT(this, 7, 0, player.getId())
        }
        return false
    }

     if (current.getId() != caster.getId()) {
        if (player != null)
            SocketManager.GAME_SEND_Im_PACKET(player, "1175")
        return false
    }
    var usedPA: Int = 0
    if (caster.getType() == 1 && player!!.getObjectsClassSpell().containsKey(spell.getSpellID())) {
        val modi = player.getValueOfClassObject(spell.getSpellID(), EffectConstant.STATS_SPELL_REM_PA)
        usedPA = spell.getPACost() - modi
    } else {
        usedPA = spell.getPACost()
    }

    if(caster.hasBuff(EffectConstant.STATS_SPELL_REM_PA)){
        if(spell.getSpellID() == caster.getBuff(EffectConstant.STATS_SPELL_REM_PA)!!.fixvalue) {
            val value = caster.getBuff(EffectConstant.STATS_SPELL_REM_PA)!!.args3
            usedPA -= value
        }
    }

    if (usedPA <= 1)
        usedPA = 1
    // El control de disponibilité debe usar exactement el mismo coste progressif que el débit real.
    usedPA += RoublardRuntimeCatalog.additionalBombApCost(caster, spell.getSpellID())
    if(feature.modernclass.combat.SteamerPortalSupport.isTideSwitch(caster,spell,cell))usedPA=0
    if (getCurFighterPa() < usedPA) {
        if (player != null)
            SocketManager.GAME_SEND_Im_PACKET(player, "1175;" + getCurFighterPa() + "~" + usedPA)
        return false
    }

    if(!feature.gladiatrool.GladiaSpells.requiredStates(spell,caster))return false
    if(spell.stateRequire != -1) {
        if (!caster.haveState(spell.stateRequire)) {
            if (player != null)
                SocketManager.GAME_SEND_Im_PACKET(player, "1175;")
            return false
        }
    }

    if (!FrigostSpellConditionRegistry.hasRequiredStates(caster, spell)) {
        if (player != null)
            SocketManager.GAME_SEND_Im_PACKET(player, "1175;")
        return false
    }

    for (stateId in spell.statesForbidden!!) {
        if (caster.haveState(stateId)) {
            if (player != null)
                SocketManager.GAME_SEND_Im_PACKET(player, "1175;")
            return false
        }
    }

    if (cell == null) {
        if (player != null)
            SocketManager.GAME_SEND_Im_PACKET(player, "1172")
        return false
    }

    if(spell is feature.modernclass.combat.SteamerTurretSpellGrade && !(spell as feature.modernclass.combat.SteamerTurretSpellGrade).canTarget(this,caster,cell))return false
    if(spell is feature.modernclass.combat.RoublabotSpellGrade && !(spell as feature.modernclass.combat.RoublabotSpellGrade).canTarget(this,caster,cell))return false
    if(!feature.modernclass.combat.EliotropeSpellProjection.allowed(this,caster,spell,cell))return false
    val resolvedTargetCell =feature.modernclass.combat.EliotropeSpellProjection.effective(this,caster,spell,cell)
    if (ModernSpellRegistry.isModernSpell(spell.getSpellID()) && !ModernSpellRegistry.canCast(caster, spell.getSpellID(), resolvedTargetCell)) {
        if (player != null) {
            player.sendMessage("<b>Clase moderna :</b> las condiciones específicas de este hechizo no se cumplen.")
        }
        return false
    }

    if(!feature.modernclass.ModernCastPolicy.allows(this,caster,spell,cell,casterCell))return false
    if (caster.getType() == 1 && player!!.getObjectsClassSpell().containsKey(spell.getSpellID())) {
        val modi = player.getValueOfClassObject(spell.getSpellID(), EffectConstant.STATS_SPELL_LINE_LAUNCH)
        val modif = modi >= 1
        if (spell.isLineLaunch && !modif && !feature.modernclass.ModernCastPolicy.acceptsNativeLine(spell,getMap().getCase(casterCell),cell) && !PathFinding.casesAreInSameLine(getMap(), casterCell, cell.getId(), 'z', 70)) {
            SocketManager.GAME_SEND_Im_PACKET(player, "1173")
            return false
        }

    } else if (spell.isLineLaunch && !feature.modernclass.ModernCastPolicy.acceptsNativeLine(spell,getMap().getCase(casterCell),cell) && !PathFinding.casesAreInSameLine(getMap(), casterCell, cell.getId(), 'z', 70)) {
        if (player != null)
            SocketManager.GAME_SEND_Im_PACKET(player, "1173")
        return false
    }

    val dir = PathFinding.getDirBetweenTwoCase(casterCell, cell.getId(), getMap(), true)
    if (spell.getSpellID() == 67) {
        if (PathFinding.checkLoS(getMap(), PathFinding.GetCaseIDFromDirrection(casterCell, dir, getMap(), true), cell.getId(), null, true)) {
            if (player != null) {
                SocketManager.GAME_SEND_Im_PACKET(player, "1174")
            }
            return false
        }
    }

    if (caster.getType() == 1 && player != null) {
        if(player.getObjectsClassSpell().containsKey(spell.getSpellID())) {
            val modi = player.getValueOfClassObject(spell.getSpellID(), EffectConstant.STATS_SPELL_LOS)
            val modif = modi >= 1
            if ( feature.modernclass.ModernCastPolicy.requiresLOS(caster,spell,resolvedTargetCell!!) && !modif && !PathFinding.checkView(getMap(), casterCell, cell.getId()) ) {
            //if ( spell.hasLDV() && !modif && !PathFinding.checkLoS(getMap(), casterCell, cell.getId(), caster, false)) {
                if(caster.isInvocation()){
                    if(caster.getInvocator()!!.getPlayer()!!.getSlaveLeader() != null){
                        SocketManager.GAME_SEND_Im_PACKET(caster.getInvocator()!!.getPlayer()!!.getSlaveLeader()!!, "1174")
                    }
                    SocketManager.GAME_SEND_Im_PACKET(caster.getInvocator()!!.getPlayer()!!, "1174")
                }
                else{
                    if(player.getSlaveLeader() != null){
                        SocketManager.GAME_SEND_Im_PACKET(player.getSlaveLeader()!!, "1174")
                    }
                    SocketManager.GAME_SEND_Im_PACKET(player, "1174")
                }
                SocketManager.GAME_SEND_Im_PACKET(player, "1174")
                return false
            }
        }
        else{
            if (feature.modernclass.ModernCastPolicy.requiresLOS(caster,spell,resolvedTargetCell!!) && !PathFinding.checkView(getMap(), casterCell, cell.getId())) {
                SocketManager.GAME_SEND_Im_PACKET(player, "1174")
                return false
            }
        }
    }
    else if (feature.modernclass.ModernCastPolicy.requiresLOS(caster,spell,resolvedTargetCell!!) && !PathFinding.checkView(getMap(), casterCell, cell.getId())) {
        if (player != null) {
            SocketManager.GAME_SEND_Im_PACKET(player, "1174")
        }
        return false
    }

    var dist = PathFinding.getDistanceBetween(getMap(), casterCell, cell.getId())
    dist=feature.modernclass.ModernCastPolicy.distance(spell,getMap().getCase(casterCell)!!,cell,dist)
    var maxAlc = feature.modernclass.ModernCastPolicy.maximum(caster,spell,resolvedTargetCell)
    val minAlc = spell.minPO
    // + llevado
    if (caster.getType() == 1 && player != null) {
        if(player.getObjectsClassSpell().containsKey(spell.getSpellID())) {
            val modi = player.getValueOfClassObject(spell.getSpellID(), EffectConstant.STATS_SPELL_ADD_PO)
            maxAlc = maxAlc + modi
        }
    }

    // llevado modificable
    if (caster.getType() == 1 && player != null) {
        if(player.getObjectsClassSpell().containsKey(spell.getSpellID())) {
            val modi = player.getValueOfClassObject(spell.getSpellID(), EffectConstant.STATS_SPELL_PO_MODIF)
            val modif = modi == 1
            if (spell.isModifPO || modif) {
                maxAlc += caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_PO)
                if (maxAlc <= minAlc)
                    maxAlc = minAlc + 1
            }
        }
        else{
                if (spell.isModifPO) {
                    maxAlc += caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_PO)
                    if (maxAlc <= minAlc)
                        maxAlc = minAlc + 1
                }
        }
    } else if (spell.isModifPO) {
        maxAlc += caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_PO)
        if (maxAlc <= minAlc)
            maxAlc = minAlc + 1
    }

    // A cast through the placed Lanza uses a fixed mapwide fuente branch,
    // not the normal alcance modified by equipment or alcance-derrota efectos.
    if (feature.modernclass.ModernCastPolicy.isFixedRemoteRange(caster,spell,resolvedTargetCell)) maxAlc=63
    if (maxAlc < minAlc)
        maxAlc = minAlc
    if (dist < minAlc || dist > maxAlc) {
        if (player != null)
            SocketManager.GAME_SEND_Im_PACKET(player, "1171;" + minAlc + "~" + maxAlc + "~" + dist)
        return false
    }

    if (!LaunchedSpell.cooldownGood(caster, spell.getSpellID())) {
        return false
    }
    if(feature.modernclass.combat.SteamerPortalSupport.isTideSwitch(caster,spell,cell))return true
    var numLunch = spell.maxLaunchbyTurn
    numLunch += ModernSpellRegistry.additionalCasts(caster, spell.getSpellID())
    if (caster.getType() == 1 && player != null)
        if(player.getObjectsClassSpell().containsKey(spell.getSpellID()))
            numLunch += player.getValueOfClassObject(spell.getSpellID(), 290)
    if(caster.hasBuff(EffectConstant.STATS_SPELL_ADD_LAUNCH)){
        if(spell.getSpellID() == caster.getBuff(EffectConstant.STATS_SPELL_ADD_LAUNCH)!!.fixvalue) {
            val value = caster.getBuff(EffectConstant.STATS_SPELL_ADD_LAUNCH)!!.args3
            numLunch += value
        }
    }

    if (!LaunchedSpell.hasRemainingLaunches(numLunch, LaunchedSpell.getNbLaunch(caster, spell.getSpellID()))) {
        return false
    }
    val t = resolvedTargetCell.getFirstFighter()
    var numLunchT = spell.getMaxLaunchByTarget()
    if (caster.getType() == 1 && player != null)
        if(player.getObjectsClassSpell().containsKey(spell.getSpellID()))
            numLunchT += player.getValueOfClassObject(spell.getSpellID(), EffectConstant.STATS_SPELL_ADD_PER_TARGET)
    return LaunchedSpell.hasRemainingLaunches(numLunchT,
            LaunchedSpell.getNbLaunchTarget(caster, t, spell.getSpellID()))
}

fun Fight.getEnnemiesAroundPlayerCac(fighter: Fighter): ArrayList<Fighter> {
    val ennemiesAround: ArrayList<Fighter> = ArrayList()
    val ennemies = this.getTeam(fighter.getOtherTeam())
    for (ennemie in ennemies.values) {
        if(PathFinding.isCacTo(this.getMap(), fighter.getCell()!!.getId(), ennemie.getCell()!!.getId()))
        {
            ennemiesAround.add(ennemie)
        }
    }
    return ennemiesAround
}

fun Fight.onFighterDeplace(fighter: Fighter, GA: GameAction): Boolean {
    val current = this.getFighterByOrdreJeu()
    if (current == null)
        return false
    val path = GA.args
    if (path.equals(""))
        return false
    if (this.getOrderPlayingSize() <= getCurPlayer())
        return false
    if (current.getId() != fighter.getId() || this.getState() != Constant.FIGHT_STATE_ACTIVE)
        return false
    val targetTacle = PathFinding.getEnemyAround(fighter.getCell()!!.getId(), getMap(), this)
    this.setCurAction("deplace")
    if (targetTacle != null && !fighter.haveState(6) && !fighter.haveState(8) && !fighter.haveState(ModernClassEffectRegistry.STATE_ZOBAL_UNTACKLABLE)) {
        val esquive = Formulas.getTacleChance(fighter, targetTacle)
        val rand = Formulas.getRandomValue(0, 99)
        if (rand > esquive) {
            // El hook Zobal es disparado uniquement cuando el motor histórico a réellement constaté el fallo de tacle.
            ZobalRuntimeCatalog.onTackleFailure(this, fighter, targetTacle)
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, GA.id, "104", fighter.getId().toString() + ";", "")
            var pierdePA = getCurFighterPa() * esquive / 100
            if (pierdePA < 0)
                pierdePA = -pierdePA
            if (getCurFighterPm() < 0)
                setCurFighterPm(0)
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, GA.id, "129", (fighter.getId()).toString() + "", (fighter.getId()).toString() + ",-" + getCurFighterPm())
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, GA.id, "102", fighter.getId().toString() + "", fighter.getId().toString() + ",-" + pierdePA)
            setCurFighterPm(0)
            setCurFighterPa(getCurFighterPa() - pierdePA)
            this.setCurAction("")
            return false
        }
    }
    val pathRef: AtomicReference<String> = AtomicReference(path)
    var nStep = PathFinding.isValidPath(getMap(), fighter.getCell()!!.getId(), pathRef, this, null, -1)
    val newPath = pathRef.get()
    if (nStep > getCurFighterPm() || nStep == -1000) {
        if (fighter.getPlayer() != null) {
            val lol = fighter.getInvocator()
            if(lol != null) {
                SocketManager.GAME_SEND_GA_PACKET(fighter.getPlayer()!!.getGameClient(), "", "0", "", "")
            }
            else {
                SocketManager.GAME_SEND_GA_PACKET(fighter.getPlayer()!!.getGameClient(), "", "0", "", "")
            }
        }

        this.setCurAction("")
        return false
    }
    setCurFighterPm(getCurFighterPm() - nStep)
    this.curFighterUsedPm += nStep
    val nextCellID = World.world.getCryptManager().cellCode_To_ID(newPath.substring(newPath.length - 2))
    // los monstruos no han de GAS//GAF
    if (current.getPlayer() != null)
        if(current.getInvocator() != null) {
            SocketManager.GAME_SEND_GAS_PACKET_TO_FIGHT(this, 7, current.getInvocator()!!.getId())
        }
    else
        {
            SocketManager.GAME_SEND_GAS_PACKET_TO_FIGHT(this, 7, current.getId())
        }

    // Si el jugador no es invisible
    if (!current.isHide()) {
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, GA.id, "1", current.getId().toString() + "", "a" + World.world.getCryptManager().cellID_To_Code(fighter.getCell()!!.getId()) + newPath)
    } else {
        if (current.getPlayer() != null) {
            if (current.getPlayer()!!.getSlaveLeader() != null) {
                if(current.getPlayer()!!.getSlaveLeader()!!.oneWindows){
                    //Se envía también al líder si él en como un.
                    SocketManager.GAME_SEND_GA_PACKET(current.getPlayer()!!.getSlaveLeader()!!.getGameClient(), GA.id.toString() + "", "1", current.getId().toString() + "", "a" + World.world.getCryptManager().cellID_To_Code(fighter.getCell()!!.getId()) + newPath)
                }
            }

            // Se envía el ruta que al jugador que se desplaza
                var out = current.getPlayer()!!.getGameClient()
                if (current.getInvocator() != null) {
                    if (current.getInvocator()!!.getPlayer()!!.getCurrentCompagnon() != null) {
                        out = current.getInvocator()!!.getPlayer()!!.getGameClient()
                    }
                }
                SocketManager.GAME_SEND_GA_PACKET(out, GA.id.toString() + "", "1", current.getId().toString() + "", "a" + World.world.getCryptManager().cellID_To_Code(fighter.getCell()!!.getId()) + newPath)
        }
    }

    // Si llevado
    val po = current.getHoldedBy()
    if (po != null) {
        // si el jugador va mover
        if (nextCellID != po.getCell()!!.getId()) {
            // se quita los estados
            po.setState(EffectConstant.ETAT_PORTEUR, 0)
            current.setState(EffectConstant.ETAT_PORTE, 0)
            // se quita dado vincula los 2 luchadores
            po.setIsHolding(null)
            current.setHoldedBy(null)
            // La nueva casilla será definida más tard en el código. Se
            // envía los paquetes !
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 950, po.getId().toString() + "", po.getId().toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 950, current.getId().toString() + "", current.getId().toString() + "," + EffectConstant.ETAT_PORTE + ",0")
        }
    }

    val previousCellId = current.getCell()!!.getId()
    current.getCell()!!.getFighters().clear()
    current.setCell(getMap().getCase(nextCellID))
    current.getCell()!!.addFighter(current)
    RoublardBombManager.INSTANCE.onFighterMoved(this, current)
    FrigostRuntime.INSTANCE.onMoveResolved(this, current, previousCellId, nextCellID)
    EliotropeRuntimeCatalog.onFighterMoved(this, current)
    feature.modernclass.combat.ForgelanceSpearManager.INSTANCE.refresh(this)
    if (po != null)// méme error que tantét, bug o más de luchador sobria la
        // casilla
        po.getCell()!!.addFighter(po)
    if (nStep < 0) {
        nStep = nStep * (-1)
    }

    setCurAction("GA;129;" + current.getId().toString() + ";" + current.getId().toString() + ",-" + nStep)
    // Si porteur
     val po2 = current.getIsHolding()
    if (po2 != null && current.haveState(EffectConstant.ETAT_PORTEUR) && po2.haveState(EffectConstant.ETAT_PORTE)) {
        // se desplaza el llevado sobria la casilla
        po2.setCell(current.getCell())
    }

    if (fighter.getPlayer() == null) {
        try
        {
            Thread.sleep((400 + 100 * Math.sqrt(nStep.toDouble())).toLong())
        }
        catch (e: Exception)
        {
        }
        this.setWalkingPacket("")
        Trap.doTraps(this, fighter)
        return true
    }

    if ((getType() == Constant.FIGHT_TYPE_PVM) && (getAllChallenges().size > 0) && !current.isInvocation() && !current.isDouble() && !current.isCollector() || (getType() == Constant.FIGHT_TYPE_DOPEUL) && (getAllChallenges().size > 0) && !current.isInvocation() && !current.isDouble() && !current.isCollector())
        this.getAllChallenges().values.stream().filter { c -> c != null }.forEach { c -> c.onPlayerMove(fighter) }
    // Si es una invocación controllé
    if(fighter.getInvocator() != null && fighter.getMob() == null)
    {
        fighter.getInvocator()!!.getPlayer()!!.getGameClient().addAction(GA)
        val Leader = fighter.getInvocator()!!.getPlayer()!!.getSlaveLeader()
        if(Leader != null){
           if(Leader.oneWindows){
                Leader.getGameClient().addAction(GA)
            }
        }
    // SocketManager.GAME_SEND_GM_REFRESH_FIGHTER_IN_FIGHT(this, fighter)
     }
     else { // Si es un personaje controllé
        fighter.getPlayer()!!.getGameClient().addAction(GA)
        val leader = fighter.getPlayer()!!.getSlaveLeader()
        if (leader != null && leader.oneWindows && leader.getFight() == this && leader.getCurrentCompagnon() == fighter && leader.getGameClient() != null) {
            // El maestro debe poder acquitter el mouvement desde su ventana,
            // sin depender del rendu/ACK de la ventana del personaje secondaire.
            leader.getGameClient().addAction(GA)
        }

     }
    return true
}

fun Fight.onFighterDie(target: Fighter, caster: Fighter) {
    // Modern jugador-backed invocaciones must release their slot exactly once, including recursive muertes.
    if (SteamerTurretManager.INSTANCE.isTurret(target) && target.isDead()) return
    if(Config.INSTANCE.HEROIC) {
        val player = caster.getPlayer()
        val deadPlayer = target.getPlayer()

        if(deadPlayer != null) {
            val type: Byte = if (caster.isMob()) 2.toByte() else if (player === deadPlayer) (-1).toByte() else 1.toByte()
            val id: Long = if (type.toInt() == 1) player!!.getId().toLong() else if (type.toInt() == 2) caster.getMob()!!.template.getId().toLong() else 0
            target.killedBy = Couple<Byte, Long>(type, id)
        }
        if (player != null && target != caster && deadPlayer != null)
            player.increaseTotalKills()
    }

    val current = this.getFighterByOrdreJeu()
    if (current == null)
        return

    target.setIsDead(true)
    feature.modernclass.combat.ForgelancePortalRuntime.onDeath(this,target)
    feature.gladiatrool.GladiaRaval.beginDeath(this,target)
    try {
    if (ModernInvocationControl.isMandatory(target)) {
        resetMandatoryInvocationControl(target)
        val owner = target.getInvocator()!!.getPlayer()
        if (owner != null) owner.getAllCompagnons().remove(target.getPlayer())
        if(feature.frigost.quests.QuestCompanionCombat.isCompanion(target))target.getPlayer()!!.fight = null
    }
    if (!target.hasLeft() )
        this.getDeadList().put(target.getId(), target)
    RoublardBombManager.INSTANCE.onFighterDeath(this, target, caster)
    ZobalRuntimeCatalog.onFighterDeath(this, target)
    SteamerTurretManager.INSTANCE.onFighterDeath(this, target)
    EliotropeRuntimeCatalog.onFighterDeath(this, target)
    HuppermageRuntimeCatalog.onFighterDeath(this, target)
    PortalModernRuntimeCatalog.onFighterDeath(this, target)
    FrigostRuntime.INSTANCE.onFighterDeath(this, target, caster)
    SocketManager.GAME_SEND_FIGHT_PLAYER_DIE_TO_FIGHT(this, 7, target.getId())
    target.getCell()!!.getFighters().clear() // Elimina todo causait bug si llevado/porteur
    if (target.haveState(EffectConstant.ETAT_PORTEUR)) {
        val f = target.getIsHolding()
        f!!.setCell(f.getCell())
        f.getCell()!!.addFighter(f) // El bug venía por falta de esto, él ni tenía más de firstFighter
        f.setState(EffectConstant.ETAT_PORTE, 0) // Yo añade esto cuando méme para señalar que ellos ya no su en estado llevado/porteur
        target.setState(EffectConstant.ETAT_PORTEUR, 0)
        f.setHoldedBy(null)
        target.setIsHolding(null)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 950, f.getId().toString() + "", f.getId().toString() + "," + EffectConstant.ETAT_PORTE + ",0")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 950, target.getId().toString() + "", target.getId().toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
    }
    if ((this.getType() == Constant.FIGHT_TYPE_PVM) && (this.getAllChallenges().size > 0) || this.getType() == Constant.FIGHT_TYPE_DOPEUL && this.getAllChallenges().size > 0)
        this.getAllChallenges().values.stream().filter { challenge -> challenge != null }.forEach { challenge -> challenge.onFighterDie(target) }
    if (target.getTeam() == 0) {
        val team: HashMap<Int, Fighter> = HashMap(this.getTeam0())
        for (entry in team.values) {
            if (entry.getInvocator() == null)
                continue
            if (entry.getPdv() == 0 || entry.isDead())
                continue
            if (entry.getInvocator()!!.getId() == target.getId()) {
                this.onFighterDie(entry, caster)
                try {
                    if(this.getOrderPlaying() != null) {
                        val index = this.getOrderPlaying().indexOf(entry)
                        if (index != -1)
                            this.getOrderPlaying().removeAt(index)
                    }
                    if (this.getTeam0().containsKey(entry.getId()))
                        this.getTeam0().remove(entry.getId())
                    else if (this.getTeam1().containsKey(entry.getId()))
                        this.getTeam1().remove(entry.getId())
                } catch (e: Exception) {
                    if (Logging.USE_LOG)
                        Logging.getInstance().write("Error", "onFighterDie error" + e.message)
                    log.error("Error en onFighterDie", e)
                }
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 999, target.getId().toString() + "", this.getGTL())
            }
        }
    } else if (target.getTeam() == 1) {
        val team: HashMap<Int, Fighter> = HashMap(this.getTeam1())
        for (fighter in team.values) {
            if (fighter.getInvocator() == null)
                continue
            if (fighter.getPdv() == 0 || fighter.isDead())
                continue
            if (fighter.getInvocator()!!.getId() == target.getId()) {// si él a sido invocado por el jugador muerte
                fighter.setLevelUp(true)
                this.onFighterDie(fighter, caster)
                if (this.getOrderPlaying() != null && !this.getOrderPlaying().isEmpty()) {
                    try {
                        val index = this.getOrderPlaying().indexOf(fighter)
                        if (index != -1)
                            this.getOrderPlaying().removeAt(index)
                    } catch (e: Exception) {
                        log.error("Error en onFighterDie", e)
                        if (Logging.USE_LOG)
                            Logging.getInstance().write("Error", "onFighterDie2 error" + e.message)
                    }
                }
                if (this.getTeam0().containsKey(fighter.getId()))
                    this.getTeam0().remove(fighter.getId())
                else if (this.getTeam1().containsKey(fighter.getId()))
                    this.getTeam1().remove(fighter.getId())
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 999, target.getId().toString() + "", getGTL())
            }
        }
    }

    if (target.getMob() != null || SteamerTurretManager.INSTANCE.isTurret(target)) {
        try {
            if (target.isInvocation() && !target.isStatique) {
                if(!SteamerTurretManager.INSTANCE.isTurret(target)&&!feature.frigost.quests.QuestAllies.isSupport(target)&&!feature.frigost.quests.QuestCompanionCombat.isCompanion(target))target.getInvocator()!!.nbrInvoc--
                // Él ya no puede jugar, y es muerte se vuelve al jugador
                // précedent para que el startTurn pasada al siguiente TODO : Pq se reviendrai al anterior ?
                if (!target.canPlay() && current.getId() == target.getId()) {
                    //this.setCurPlayer(getCurPlayer() - 1)
                    this.setCurAction("")
                    this.endTurn(false, current)
                }
                // Él puede jugar, y es muerte entonces se pasada su turno
                // para que el otro juega, luego se el elimina de el índice
                // sin problémes
                if (target.canPlay() && current.getId() == target.getId()) {
                    this.setCurAction("")
                    this.endTurn(false, current)
                }
                if (this.getOrderPlaying() != null && !this.getOrderPlaying().isEmpty()) {
                    val index = this.getOrderPlaying().indexOf(target)
                    // Si el jugador corriente a un índice más élevé, se el
                    // disminuye para evitar el outOfBound
                    if (index != -1) {
                        if (getCurPlayer() > index && getCurPlayer() > 0)
                            this.setCurPlayer(getCurPlayer() - 1)
                        this.getOrderPlaying().removeAt(index)
                    }

                    if (this.getCurPlayer() < 0)
                        return
                    if (this.getTeam0().containsKey(target.getId()))
                        this.getTeam0().remove(target.getId())
                    else if (this.getTeam1().containsKey(target.getId()))
                        this.getTeam1().remove(target.getId())
                    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 999, target.getId().toString() + "", this.getGTL())
                }
            }
        } catch (e: Exception) {
            if (Logging.USE_LOG)
                Logging.getInstance().write("Error", "onFighterDie3 error" + e.message)
            log.error("Error en onFighterDie", e)
        }
    }
    else if(target.isControllable())
    {
        if(!feature.frigost.quests.QuestCompanionCombat.isCompanion(target))target.getInvocator()!!.nbrInvoc--
    }
    if ((getType() == Constant.FIGHT_TYPE_PVM || getType() == Constant.FIGHT_TYPE_DOPEUL) && getAllChallenges().size > 0)
        this.getAllChallenges().values.stream().filter { challenge -> challenge != null }.forEach { challenge -> challenge.onMobDie(target, caster) }
    ArrayList(this.getAllGlyphs()).stream().filter { glyph -> glyph.caster.getId() == target.getId() }.forEach { glyph -> 
        //SocketManager.GAME_SEND_GDZ_PACKET_TO_FIGHT(this, 7, "-", glyph.getCell().getId(), glyph.getSize(), 4)
        //SocketManager.GAME_SEND_GDC_PACKET_TO_FIGHT(this, 7, glyph.getCell().getId())
        glyph.disappear()
        this.getAllGlyphs().remove(glyph) }
    ArrayList(this.getAllTraps()).stream().filter { trap -> trap.caster.getId() == target.getId() }.forEach { trap -> 
        trap.desappear()
        this.getAllTraps().remove(trap) }
    if (target.canPlay() && current.getId() == target.getId() && !current.hasLeft()) // java.lang.NullPointerException
        this.endTurn(false, target)
    if (target.isCollector()) {// El recaudador vengo de morir se pone fin al
        this.getFighters(target.getTeam2()).stream().filter { f -> !f.isDead() }.forEach { f -> 
            this.onFighterDie(f, target)
            this.verifIfTeamAllDead() }
    }
    if (target.isPrisme()) {
        this.getFighters(target.getTeam2()).stream().filter { f -> !f.isDead() }.forEach { f -> 
            this.onFighterDie(f, target)
            this.verifIfTeamAllDead() }
    }

    for (fighter in getFighters(3)) {
        val newBuffs: ArrayList<Effect> = ArrayList()
        for (entry in fighter.getFightBuff()) {
            when ((entry.getSpell()).toInt()) {
                431, 433, 437, 441, 443 -> {
                    newBuffs.add(entry)
                    continue
                }
            }
            if (entry.caster!!.getId() != target.getId())
                newBuffs.add(entry)
        }
        fighter.getFightBuff().clear()
        fighter.getFightBuff().addAll(newBuffs)
    }
    feature.gladiatrool.GladiaRaval.finishedDeath(this,target)
    SocketManager.GAME_SEND_GTL_PACKET_TO_FIGHT(this, 7)
    this.verifIfTeamAllDead()
    } finally { feature.gladiatrool.GladiaRaval.releaseDeath(this,target); }
}

fun Fight.deplace(TEAM1: ArrayList<Fighter>, Invocator: Int, Invocation: Int): ArrayList<Fighter> {
    var k = 0
    var p = 0
    var j = 0
    val s = TEAM1.size - 1
    var b = true
    var invok: Fighter? = null
    for (i in TEAM1) {
        if (i.getId() == Invocation) {
            invok = i
            b = false
        }
        if (!b && invok != i) {
            TEAM1.set((k - 1), i)
        }
        k++
    }
    TEAM1.set(s, invok!!)
    k = 0
    b = true
    for (i in TEAM1) {
        if (i.getId() == Invocator) {
            p = k
            b = false
        }
        if (!b && i.getId() != Invocator) {
            j++
            if (k < s)
                TEAM1.set((s - j + 1), TEAM1.get(s - j))
        }
        k++
    }
    TEAM1.set(p + 1, invok)
    return TEAM1
}

fun Fight.cast(fighter: Fighter, runnable: Runnable) {
    // El cerrojo de acción debe seguir la duración real del turno anunciada al cliente.
    // El antiguo hardcode 30000 bloqueaba déplacement, hechizos y CaC después 30 s,
    // même lorsque gameplay.combat.turnSeconds était configuré à 60 s.
    if (this.turn != null && System.currentTimeMillis() - this.turn!!.startTime >= this.turn!!.getDurationMillis()) {
        return
    }

    SocketManager.GAME_SEND_GAS_PACKET_TO_FIGHT(this, 7, fighter.getId())
    try { runnable.run(); } catch (e: Exception) {
        if (Logging.USE_LOG)
            Logging.getInstance().write("Error", "cast error" + e.message + " " + e.localizedMessage)
        log.error("Error en cast", e)
    }
    SocketManager.GAME_SEND_GAF_PACKET_TO_FIGHT(this, 7, 0, fighter.getId())
}

fun Fight.isCurAction(): Boolean {
    if(!curAction.isEmpty()){
        return true
    }
    return false
}

fun Fight.removeTraped() {
    if(this.isTraped())
        TimerWaiter.addNext( {
            this.setTraped(false)
        },1000, TimeUnit.MILLISECONDS)
}
