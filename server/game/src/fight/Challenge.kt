/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: Challenge.java
Descripción: Résolution de hechizos dedicados en los Challenges Gladiatrool.
Ejecutar como: Servidor Game Demonis
Contexto: Los comparaisons natives quedan inchangées fuera de arena.
*/
package fight

import client.Player
import common.Formulas
import common.PathFinding
import common.SocketManager
import fight.spells.Effect
import fight.spells.EffectConstant
import fight.spells.SpellGrade
import game.GameClient
import org.apache.commons.lang3.ArrayUtils

import java.util.ArrayList
import java.util.Collections
import java.util.Iterator
import java.util.List
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("fight.Challenge")

class Challenge {

    private var Type: Int = 0
    private var xpWin: Int = 0
    private var dropWin: Int = 0
    private var Arg: Int = 0
    private var challengeAlive: Boolean = false
    private var challengeWin_: Boolean = false
    private var looseBy: String = ""
    private var Args: String = ""
    private var lastActions: String = ""
    private var failedTurn: Int = 0
    private lateinit var fight: Fight
    private var _cible: Fighter? = null
    private val _ordreJeu: MutableList<Fighter> = ArrayList()

    constructor(fight: Fight, Type: Int, xp: Int, drop: Int) {
        this.challengeAlive = true
        this.fight = fight
        this.Type = Type
        this.xpWin = xp
        this.dropWin = drop
        this._ordreJeu.clear()
        this._ordreJeu.addAll(fight.getOrderPlaying())
    }

    fun getType(): Int {
        return this.Type
    }

    fun getAlive(): Boolean {
        return challengeAlive
    }

    fun getXp(): Int {
        return xpWin
    }

    fun getDrop(): Int {
        return dropWin
    }

    fun getWin(): Boolean {
        return challengeWin_
    }

    fun loose(): Boolean {
        return looseBy.isEmpty()
    }

    fun getPacketEndFight(): String {
        return (if (this.challengeWin_) "OK" + Type else "KO" + Type)
    }

    private fun challengeWin() {
        challengeWin_ = true
        challengeAlive = false
        SocketManager.GAME_SEND_CHALLENGE_FIGHT(fight, 1, "OK" + Type)
    }

    fun challengeLoose(fighter: Fighter) {
        if (!challengeAlive) return
        var name = ""
        if (fighter != null && fighter.getPlayer() != null)
            name = fighter.getPlayer()!!.getName()
        looseBy = name
        failedTurn = fight.getTurnTotal()
        challengeWin_ = false
        challengeAlive = false
        SocketManager.GAME_SEND_CHALLENGE_FIGHT(fight, 7, failurePacket())
        SocketManager.GAME_SEND_Im_PACKET_TO_CHALLENGE(fight, 1, "0188;" + name)
    }

    fun challengeSpecLoose(player: Player) {
        SocketManager.GAME_SEND_CHALLENGE_PERSO(player, failurePacket())
        SocketManager.GAME_SEND_Im_PACKET_TO_CHALLENGE_PERSO(player, "0188;"
                + looseBy)
    }

    private fun failurePacket(): String {
        // Native clients read the leading numeric ID; the optional suffix is presentation only.
        return "KO" + "" + Type + ";" + "" + java.net.URLEncoder.encode(looseBy, java.nio.charset.StandardCharsets.UTF_8).replace("+", "%20") + ";" + failedTurn
    }

    fun parseToPacket(): String {
        val packet: StringBuilder = StringBuilder()
        packet.append(Type).append(";").append(if (_cible != null) "1" else "0").append(";").append(if (_cible != null) ((_cible!!.getId()).toInt()) else "").append(";").append(xpWin).append(";0;").append(dropWin).append(";0;")
        if (!challengeAlive) {
            if (challengeWin_)
                packet.append("").append(Type)
            else
                packet.append("").append(Type)
        }
        return packet.toString()
    }

    fun showCibleToPerso(p: Player) {
        if (!challengeAlive || _cible == null || _cible!!.getCell() == null
                || p == null)
            return
        val Pws: ArrayList<GameClient> = ArrayList()
        Pws.add(p.getGameClient())
        SocketManager.GAME_SEND_FIGHT_SHOW_CASE(Pws, _cible!!.getId(), _cible!!.getCell()!!.getId())
    }

    fun showCibleToFight() {
        if (!challengeAlive || _cible == null || _cible!!.getCell() == null)
            return
        val Pws: ArrayList<GameClient> = ArrayList()
        for (fighter in  fight.getFighters(1)) {
            if (fighter.hasLeft())
                continue
            if (fighter.getPlayer() == null
                    || !fighter.getPlayer()!!.isOnline())
                continue
            Pws.add(fighter.getPlayer()!!.getGameClient())
        }
        SocketManager.GAME_SEND_FIGHT_SHOW_CASE(Pws, _cible!!.getId(), _cible!!.getCell()!!.getId())
    }

    fun fightStart() {
        if (!challengeAlive)
            return
        when (Type) {
            //Désigné Volontaire
            //Sursis
            //Elitiste
            //Asesino é gages
            3, 4, 32, 35 -> {
                if (_cible == null && _ordreJeu.size > 0) //Si ningún objetivo no es choise se en elegida una
                {
                    val Choix = ArrayList<Fighter>()
                    Choix.addAll(_ordreJeu)
                    Collections.shuffle(Choix); //Mezcla el ArrayList
                    for (f in  Choix) {
                        if (f.getPlayer() != null)
                            continue
                        if (f.getMob() != null && f.getTeam2() == 2 && !f.isDead() && !f.isInvocation())
                            _cible = f
                    }
                }
                showCibleToFight(); //Se el muestra a todos los jugadores
            }
            //Cruel
            10 -> {
                var levelMin = 2000
                for (fighter in  fight.getFighters(2)) //La objetivo será el nivel lo más débil
                {
                    if (fighter.isInvocation())
                        continue
                    if (fighter.getPlayer() == null
                            && fighter.getMob() != null
                            && fighter.getLvl() < levelMin
                            && fighter.getInvocator() == null) {
                        levelMin = fighter.getLvl()
                        _cible = fighter
                    }
                }
                if (_cible != null)
                    showCibleToFight()
            }
            //Ordenado
            25 -> {
                var levelMax = 0
                for (fighter in  fight.getFighters(2)) //la objetivo será el nivel más élevé
                {
                    if (fighter.isInvocation() || fighter.isDouble())
                        continue
                    if (fighter.getPlayer() == null
                            && fighter.getMob() != null
                            && fighter.getInvocator() == null
                            && fighter.getLvl() > levelMax) {
                        levelMax = fighter.getLvl()
                        this._cible = fighter
                    }
                }
                if (_cible != null)
                    showCibleToFight()
        }
            }
    }

    fun fightEnd() {
        if (!challengeAlive)
            return
        when (Type) {
            //Comparte
            //Cada uno su monstruo
            44, 46 -> {
                for (fighter in  fight.getFighters(1)) {
                    if (!Args.contains(java.lang.String.valueOf(fighter.getId())) && !(fighter.isInvocation()) ) {
                        challengeLoose(fighter)
                        return
                    }
                }
        }
            }
        challengeWin()
    }

    fun onFighterDie(fighter: Fighter) {
        if (!challengeAlive)
            return
        when (Type) {
            // survivant
            // Protégez vuestros mulas
            33, 49 -> {
                if (fighter.getPlayer() != null && !(fighter.isInvocation()))
                    challengeLoose(fight.getFighterByOrdreJeu()!!)
            }
            //Comparte
            44 -> {
                if (fighter.getPlayer() != null && !(fighter.isInvocation()))
                    if (!Args.contains(java.lang.String.valueOf(fighter.getId())))
                        challengeLoose(fighter)
        }
            }
    }

    fun onFighterAttacked(caster: Fighter, target: Fighter) {
        if (!challengeAlive)
            return
        when (Type) {
            // Intouchable
            17 -> {
                if (target.getTeam() == 0 && !target.isInvocation()) {
                    if (target.getBuff(9) == null) // Si dérobade
                        challengeLoose(target)
                }
            }
            // Focus
            31 -> {
                if (caster.getTeam() == 0 && target.getTeam() == 1) {
                    if (Args.isEmpty())
                        Args += "" + target.getId()
                    else if (!Args.contains("" + target.getId()))
                        challengeLoose(caster)
                }
        }
            }
    }

    fun onFightersAttacked(targets: ArrayList<Fighter>, caster: Fighter, SE: Effect, spellid: Int, isTrap: Boolean) {
        val effectID: Int = SE.getEffectID()
        if (!challengeAlive)
            return

        when (Type) {
            31 -> {
            }
            // Incurable
            18 -> {
                if ((caster.getTeam() == 0) && !caster.isInvocation() && ArrayUtils.contains(EffectConstant.EFFECTS_HEAL,effectID))
                    targets.stream().filter({ fighter -> fighter.getTeam() == 0 }).forEach({ fighter -> challengeLoose(caster) })
            }
            // Elémentaire
            20 -> {
                if ((!caster.isInvocation()) && (caster.getTeam() == 0) && ArrayUtils.contains(EffectConstant.EFFECTS_ATTAK_DAMMAGE,effectID) && effectID != 141) {
                    when (spellid) {
                        //Palabra stimulant
                        //Mutilation
                        //Roue de la fortuna
                        //Contrecoup
                        //Espíritu félin
                        //Transfert de vida
                        //Palabra de sacrificio
                        //Palabra drainant
                        126, 149, 106, 111, 108, 435, 135, 123 -> {
                            return
                    }
                        }

                    if (Arg == 0) {
                        if(!ArrayUtils.contains(EffectConstant.EFFECTS_ATTAK_NOELEM,effectID))
                            Arg = effectID
                    }
                    if (Arg != effectID) {
                        if(ArrayUtils.contains(EffectConstant.EFFECTS_ATTAK_EAU,Arg)
                                && ArrayUtils.contains(EffectConstant.EFFECTS_ATTAK_EAU,effectID) ) {
                        } else if (ArrayUtils.contains(EffectConstant.EFFECTS_ATTAK_TERRE,Arg)
                                && ArrayUtils.contains(EffectConstant.EFFECTS_ATTAK_TERRE,effectID) ) {
                        } else if (ArrayUtils.contains(EffectConstant.EFFECTS_ATTAK_AIR,Arg)
                                && ArrayUtils.contains(EffectConstant.EFFECTS_ATTAK_AIR,effectID) ) {
                        } else if (ArrayUtils.contains(EffectConstant.EFFECTS_ATTAK_FEU,Arg)
                                && ArrayUtils.contains(EffectConstant.EFFECTS_ATTAK_FEU,effectID)) {
                        } else if (ArrayUtils.contains(EffectConstant.EFFECTS_ATTAK_NEUTRE,Arg)
                                && ArrayUtils.contains(EffectConstant.EFFECTS_ATTAK_NEUTRE,effectID)) {
                        }
                        else if(ArrayUtils.contains(EffectConstant.EFFECTS_ATTAK_NOELEM,effectID)){
                        }
                        challengeLoose(caster)
                    }
                }
            }
            // Circulez !
            21 -> {
                if ((!caster.isInvocation()) && (caster.getTeam() == 0) && ArrayUtils.contains(EffectConstant.EFFECTS_RETPM,effectID)) {
                    for (target in  targets) {
                        if (target.getTeam() == 1) {
                            challengeLoose(caster)
                            break
                        }
                    }
                }
            }
            // El tiempo que court !
            22 -> {
                if ((!caster.isInvocation()) && (caster.getTeam() == 0)
                        && ArrayUtils.contains(EffectConstant.EFFECTS_RETPA,effectID)) {
                    for (target in  targets) {
                        if (target.getTeam() == 1) {
                            challengeLoose(caster)
                            break
                        }
                    }
                }
            }
            // Perdido de vista !
            23 -> {
                if ((!caster.isInvocation()) && (caster.getTeam() == 0)
                        && ArrayUtils.contains(EffectConstant.EFFECTS_RET_PO,effectID)) {
                    for (target in  targets) {
                        if (target.getTeam() == 1) {
                            challengeLoose(caster)
                            break
                        }
                    }
                }
            }
            // Elitiste
            // Imprévisible
            32, 34 -> {
                if ( (!caster.isInvocation()) &&  (caster.getTeam() == 0) && ArrayUtils.contains(EffectConstant.EFFECTS_ATTAK_DAMMAGE_WITHNOELEM,effectID) ) {
                    for (target in  targets) {
                        if (target.getTeam() == 1) {
                            if (_cible == null || _cible!!.getId() != target.getId())
                                challengeLoose(caster)
                        }
                    }
                }
            }
            // Blitzkrieg
            38 -> {
                if ((caster.getTeam() == 0) && ArrayUtils.contains(EffectConstant.EFFECTS_ATTAK_DAMMAGE_WITHNOELEM,effectID)) {
                    for (target in  targets) {
                        if (target.getTeam() == 1) {
                            val id: StringBuilder = StringBuilder()
                            id.append(";").append(target.getId()).append(",")
                            if (!this.Args.contains(id.toString())) {
                                id.append(caster.getId())
                                this.Args += id.toString()
                            }
                        }
                    }
                }
            }
            // Abnégation
            43 -> {
                if ((caster.getTeam() == 0) && ArrayUtils.contains(EffectConstant.EFFECTS_HEAL,effectID) && caster.getInvocator() == null)
                    for (target in  targets)
                        if (target.getId() == caster.getId())
                            challengeLoose(caster)
            }
            // Duel
            // Cada uno su monstruo
            45, 46 -> {
                if ((!caster.isInvocation()) && (caster.getTeam() == 0)
                        && ArrayUtils.contains(EffectConstant.EFFECTS_ATTAK_DAMMAGE_WITHNOELEM,effectID)) {
                    for (target in  targets) {
                        if (target.getTeam() == 1) {
                            if (!Args.contains(";" + "" + target.getId() + ","))
                                Args += ";" + "" + target.getId() + "," + "" + caster.getId() + ";"
                            else if (Args.contains(";" + "" + target.getId() + ",")
                                    && !Args.contains(";" + "" + target.getId() + "," + "" + caster.getId() + ";"))
                                challengeLoose(target)
                        }
                    }
                }
            }
            // Contamination
            47 -> {
                if (ArrayUtils.contains(EffectConstant.EFFECTS_ATTAK_DAMMAGE_WITHNOELEM,effectID))
                    targets.stream().filter { target -> target.getTeam() == 0 && target.getPdv() != target.getPdvMax() }.filter { target -> !Args.contains(";" + "" + target.getId() + ",") }.forEach { target -> Args += ";" + "" + target.getId() + "," + "3;" }
        }
            }
    }

    fun onMobDie(mob: Fighter, killer: Fighter) {
        if (mob.getMob() == null)
            return
        if (mob.getPlayer() != null)
            return
        if (mob.getTeam() != 1)
            return
        if (mob.isInvocation() && mob.getInvocator()!!.getPlayer() != null)
            return

        val isKiller = (killer.getId() != mob.getId())

        if (!challengeAlive)
            return

        when (Type) {
            // Désigné Volontaire
            3 -> {
                if (_cible == null)
                    return
                if(mob.isInvocation()) return

                if (mob.getInvocator() != null)
                    if (mob.getInvocator()!!.getId() == _cible!!.getId())
                        return

                if (_cible!!.getId() != mob.getId()) {
                    challengeLoose(fight.getFighterByOrdreJeu()!!)
                } else {
                    challengeWin()
                }
                _cible = null

            }
            // Manos limpias
            19 -> {
                if ( killer.getTeam() != 0 || killer.isInvocation() || !killer.canPlay())
                    return

                if (mob.getTeam() == 1 && !mob.isInvocation()) {
                    challengeLoose(killer)
                }

            }
            // Sursis
            4 -> {
                if (_cible == null)
                    return

                if (_cible!!.getId() == mob.getId() && !fight.verifIfTeamIsDead()) {
                    challengeLoose(fight.getFighterByOrdreJeu()!!)
                }

            }
            // Ni Pioutes ni Soumises
            28 -> {
                if (!mob.isInvocation() && isKiller && killer.getPlayer() != null)
                    if (killer.getPlayer()!!.getSexe() == 0) {
                        challengeLoose(fight.getFighterByOrdreJeu()!!)
                    }

            }
            // Ni Pious ni Soumis
            29 -> {
                if (!mob.isInvocation() && isKiller && killer.getPlayer() != null) {
                    if (killer.getPlayer()!!.getSexe() == 1) {
                        challengeLoose(fight.getFighterByOrdreJeu()!!)
                    }
                }

            }
            // Focus
            31 -> {
                if (killer.getMob() != null || killer == mob || mob.getLevelUp() || mob.isInvocation())
                if (Args.contains("" + mob.getId()))
                    Args = ""
                else
                    challengeLoose(killer)
            }
            // Elitiste
            32 -> {
                if (_cible!!.getId() == mob.getId())
                    challengeWin()

            }
            // Imprévisible
            34 -> {
                _cible = null
            }
            // Espalda para el precio de un
            42 -> {
                if (mob.isInvocation() || killer.isInvocation())
                    return
                Args += (if (Args.isEmpty()) killer.getId() else ";" + killer.getId())
            }
            // Comparte
            // Cada uno su monstruo
            44, 46 -> {
                if (isKiller) {
                    var killer = killer
                    if(killer.isInvocation())
                        killer = killer.getInvocator()!!
                    if(!mob.isInvocation())
                        Args += (if (Args.isEmpty()) killer.getId() else ";" + killer.getId())
                }
            }
            // Los petits primero
            // Los mulas primero
            30, 48 -> {
                if (mob.isInvocation() || mob.isDouble())
                    return
                if (mob.getId() != killer.getId()) {
                    var lvlMin = 5000
                    for (f in  fight.getFighters2(1)) {
                        if (f.isInvocation())
                            continue
                        if (f.getLvl() < lvlMin)
                            lvlMin = f.getLvl()
                    }
                    if (killer.getLvl() > lvlMin)
                        challengeLoose(fight.getFighterByOrdreJeu()!!)
                }

            }
            // Asesino é gages
            35 -> {
                if (_cible == null)
                    return
                if (_cible!!.getId() != mob.getId()) {
                    if (!mob.isInvocation() && !killer.isInvocation())
                        challengeLoose(fight.getFighterByOrdreJeu()!!)
                } else {
                    try {
                        _cible = null
                        val fighters = ArrayList<Fighter>(fight.getFighters(2))
                        val it = fighters.iterator()
                        while (it.hasNext()) {
                            val f: Fighter = it.next()
                            if (f.isInvocation() || f.isDead()
                                    || f.getPlayer() != null)
                                it.remove()
                        }
                        Collections.sort(fighters)
                        for (f in  fighters) {
                            if (!f.isInvocation() && !f.isDead()
                                    && f.getPlayer() == null) {
                                _cible = f
                                break
                            }
                        }
                        showCibleToFight()
                    } catch (e: Exception) {
                        log.error("Error en onMobDie", e)
                    }
                }
            }
            // Cruel
            10 -> {
                if (_cible == null)
                    return
                if (_cible!!.isInvocation() || _cible!!.isDouble() || mob.getPlayer() != null || killer.isInvocation())
                    return
                if (_cible!!.getId() != mob.getId() && _cible!!.getLvl() != mob.getLvl()) {
                    if (mob.getLvl() > _cible!!.getLvl())
                        challengeLoose(fight.getFighterByOrdreJeu()!!)
                } else {
                    try {
                        var levelMin = 2000
                        for (fighter in  fight.getFighters(2)) {
                            if (fighter.isInvocation() || fighter.isDouble() || fighter.getPlayer() != null || fighter.isDead())
                                continue

                            if (fighter.getPlayer() == null
                                    && fighter.getLvl() < levelMin) {
                                levelMin = fighter.getLvl()
                                _cible = fighter
                            }
                        }
                        if (_cible != null)
                            showCibleToFight()
                    } catch (e: Exception) {
                        log.error("Error en onMobDie", e)
                    }
                }

            }
            // Ordenado
            25 -> {
                if (_cible == null)
                    return
                if (killer.isMob() || mob.isInvocation() || mob.isDouble() || mob.getPlayer() != null)
                    return

                if (_cible!!.getId() != mob.getId()) {
                    if (mob.getLvl() < _cible!!.getLvl())
                        challengeLoose(fight.getFighterByOrdreJeu()!!)
                } else {
                    try {
                        var levelMax = 0
                        for (fighter in  fight.getFighters(2)) {
                            if (fighter.isInvocation() || fighter.isDouble()
                                    || fighter.getPlayer() != null || fighter.isDead())
                                continue
                            if (fighter.getLvl() > levelMax) {
                                levelMax = fighter.getLvl()
                                _cible = fighter
                            }
                        }
                        if (_cible != null)
                            showCibleToFight()
                    } catch (e: Exception) {
                        log.error("Error en onMobDie", e)
                    }
                }
        }
            }
    }

    fun onPlayerMove(fighter: Fighter) {
        if (!challengeAlive)
            return
        when (Type) {
            // Zombie
            1 -> {
                if (this.fight.getCurFighterUsedPm() > 1) // Si el se a usado más de un PM
                    //if (fighter.getPm() - fighter.getCurPm(fight) > 1)
                    challengeLoose(fight.getFighterByOrdreJeu()!!)
        }
            }
    }

    fun onPlayerAction(fighter: Fighter, actionID: Int) {
        if (!challengeAlive || fighter.getTeam() == 1)
            return
        val action: StringBuilder = StringBuilder()
        action.append(";").append(fighter.getId())
        action.append(",").append(actionID).append(";")
        when (Type) {
            // Versatile
            // Econome
            6, 5 -> {
                if (lastActions.contains(action.toString()))
                    challengeLoose(fight.getFighterByOrdreJeu()!!)
                lastActions += action.toString()

            }
            // Acotado
            24 -> {
                if (!lastActions.contains(action.toString())
                        && lastActions.contains(";" + "" + fighter.getId() + ","))
                    challengeLoose(fight.getFighterByOrdreJeu()!!)
                lastActions += action.toString()
        }
            }

    }

    fun onPlayerCac(fighter: Fighter) {

        if (!challengeAlive)
            return

        when (Type) {
            // Mystique
            11 -> {
                challengeLoose(fight.getFighterByOrdreJeu()!!)
            }
            // Versatile
            // Econome
            6, 5 -> {
                val action: StringBuilder = StringBuilder()
                action.append(";").append(fighter.getId())
                action.append(",").append("cac").append(";")
                if (lastActions.contains(action.toString()))
                    challengeLoose(fight.getFighterByOrdreJeu()!!)
                lastActions += action.toString()
        }
            }
    }

    fun onPlayerSpell(fighter: Fighter, spellStats: SpellGrade) {
        if (!challengeAlive)
            return
        if (fighter.getPlayer() == null)
            return
        when (Type) {
            // Bárbaro
            9 -> {
                challengeLoose(fight.getFighterByOrdreJeu()!!)
            }
            // Casino Royal (hechizo #101)
            14 -> {
                if (fighter.getPlayer() != null)
                    if (feature.gladiatrool.GladiaRuntime.nativeSpell(spellStats.getSpellID()) == 101)
                        Args = "cast"
        }
            }
    }

    fun onPlayerStartTurn(fighter: Fighter) {
        if (!challengeAlive)
            return
        when (Type) {
            // Estatua
            2 -> {
                if (fighter.getPlayer() == null)
                    return
                Arg = fighter.getCell()!!.getId()
            }
            // Versatile
            6 -> {
                lastActions = ""
            }
            // Casino Royal (hechizo #101)
            14 -> {
                if (fighter.getPlayer() != null)
                    if (fighter.canLaunchSpell(feature.gladiatrool.GladiaRuntime.challengeSpell(fighter,101)))
                        Args = "ok"
                    else Args = "cant"
            }
            // Imprévisible
            34 -> {
                if (fighter.getTeam() == 1 || fighter.isInvocation())
                    return
                try {
                    var noBoucle = 0
                    var GUID = 0
                    _cible = null
                    while (_cible == null) {
                        if (_ordreJeu.size > 0) {
                            GUID = Formulas.getRandomValue(0, _ordreJeu.size - 1)
                            val f = _ordreJeu.get(GUID)
                            if (f.getPlayer() == null && !f.isDead() && !f.isInvocation())
                                _cible = f
                            noBoucle++
                            if (noBoucle > 150)
                                return
                        }
                    }
                    showCibleToFight()
                } catch (e: Exception) {
                    log.error("Error en onPlayerStartTurn", e)
                }
            }
            // Blitzkrieg
            38 -> {
                if (fighter.getTeam() == 1 && Args.contains(";" + "" + fighter.getId() + ",")) {
                    if (fighter.isDead()) return

                    var id = 0

                    for (string in  java.util.regex.Pattern.compile(";").split(this.Args) ) {
                        if (string.contains("" + fighter.getId())) {
                            for (test in  java.util.regex.Pattern.compile(",").split(string) )
                                id = (test).toInt()
                            break
                        }
                    }

                    for (target in  this.fight.getFighters(1))
                        if (target.getId() == id)
                            if(fighter.getPdv() != fighter.getPdvMax())
                                challengeLoose(target)
                }
            }
            // Contamination
            47 -> {
                if (fighter.getTeam() == 0) {
                    val str = ";" + "" + fighter.getId() + ","
                    if (Args.contains("" + str + "1;"))
                        challengeLoose(fighter)
                    else if (Args.contains("" + str + "2;"))
                        Args += "" + str + "1;"
                    else if (Args.contains("" + str + "3;"))
                        Args += "" + str + "2;"
                }
        }
            }
    }

    fun onPlayerEndTurn(fighter: Fighter) {
        if (!challengeAlive)
            return

        var hasFailed = false
        val fighters = PathFinding.getFightersAround(fighter.getCell()!!.getId(), fight.getMap(), fight)

        when (Type) {
            // Zombie
            1 -> {
                if (this.fight.getCurFighterUsedPm() <= 0) // Si el no se ha bougé
                    challengeLoose(fighter)

            }
            // Estatua
            2 -> {
                if (fighter.getPlayer() != null)
                    if (fighter.getCell()!!.getId() != Arg && !fighter.getPlayer()!!.passturn)
                        challengeLoose(fighter)

            }
            // Jardinier (hechizo #367)
            7 -> {
                if (fighter.getPlayer() != null)
                    if (fighter.canLaunchSpell(feature.gladiatrool.GladiaRuntime.challengeSpell(fighter,367)))
                        challengeLoose(fighter)

            }
            // Nómada
                //System.out.println(fighter.getCurPm(this.fight));
            8 -> {
                if (!fighter.isInvocation() && fighter.getCurPm(this.fight) > 0) //this.fight.getCurFighterPm() != 0
                    challengeLoose(fighter)

            }
            // Fossoyeur (hechizo #373)
            12 -> {
                if (fighter.getPlayer() != null)
                    if (fighter.canLaunchSpell(feature.gladiatrool.GladiaRuntime.challengeSpell(fighter,373)))
                        challengeLoose(fighter)

            }
            // Casino Royal (hechizo #101)
            14 -> {
                if (fighter.getPlayer() != null)
                    if(Args.equals("ok"))
                        challengeLoose(fighter)

            }
            // Araknophile (hechizo #370)
            15 -> {
                if (fighter.getPlayer() != null)
                    if (fighter.canLaunchSpell(feature.gladiatrool.GladiaRuntime.challengeSpell(fighter,370)))
                        challengeLoose(fighter)

            }
            // Hardi
            36 -> {
                hasFailed = true
                if (!fighters.isEmpty())
                    for (f in  fighters)
                        if (f.getTeam() != fighter.getTeam())
                            hasFailed = false

            }
            // Collant
            37 -> {
                hasFailed = true
                if (!fighters.isEmpty())
                    for (f in  fighters)
                        if (f.getTeam() == fighter.getTeam())
                            hasFailed = false

            }
            // Anachoréte
            39 -> {
                if (!fighters.isEmpty())
                    fighters.stream().filter({ f -> f.getTeam() == fighter.getTeam() }).forEach({ f -> challengeLoose(fighter) })

            }
            // Pusillanime
            40 -> {
                if (!fighters.isEmpty())
                    fighters.stream().filter({ f -> f.getTeam() != fighter.getTeam() }).forEach({ f -> challengeLoose(fighter) })

            }
            // Pétulant
            41 -> {
                if (!fighter.isInvocation() && fighter.getCurPa(this.fight) > 0)
                    challengeLoose(fighter)

            }
            // Espalda para el precio de un
            42 -> {
                if (!Args.isEmpty())
                    if (!(java.util.regex.Pattern.compile(";").split(Args).size % 2 == 0))
                        hasFailed = true
                Args = ""
        }
            }
        if (hasFailed) challengeLoose(fighter)
    }
}
