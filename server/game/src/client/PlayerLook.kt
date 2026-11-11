package client

import client.Player.Companion.getCompiledEmote
import client.Player.Companion.nombreValido
import client.other.Stats
import common.SocketManager
import database.Database
import feature.modernclass.ModernClassRegistry
import fight.spells.EffectConstant
import java.util.*
import java.util.regex.Pattern
import kernel.Config
import kernel.Constant
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("client.Player")

// Trasladado de `Player` en el sprint S05b: extensiones con el cuerpo original (ver `tools/audit/s05b`).

fun Player.useSmiley(str: String) {
    try {
        val id = (str).toInt()
        val map = curMap
        if (fight == null)
            SocketManager.GAME_SEND_EMOTICONE_TO_MAP(map!!, this.getId(), id)
        else
            SocketManager.GAME_SEND_EMOTICONE_TO_FIGHT(fight!!, 7, this.getId(), id)
    } catch (e: NumberFormatException) {
        log.error("Error en useSmiley", e)
    }
}

fun Player.addStaticEmote(emote: Int) {
    if (this.emotes.contains(emote))
        return
    this.emotes.add(emote)
    if (!isOnline())
        return
    SocketManager.GAME_SEND_EMOTE_LIST(this, getCompiledEmote(getEmotes()))
    SocketManager.GAME_SEND_STATS_PACKET(this)
    SocketManager.send(this, "eA" + emote)
}

fun Player.SwapClasse(classetochange: Int) {

    if(isMorph())
    {
        return
    }
    if (!ModernClassRegistry.isPlayableClass(classetochange)) {
        SocketManager.GAME_SEND_BN_OUT(this, "Cambio de Clase - Clase inválida")
        return
    }
    if (classetochange == getClasse()) {
        SocketManager.GAME_SEND_BN_OUT(this, "Cambio de Clase - Misma Clase")
        return
    }

    Database.getStatics().playerData.update(this)
    parseSpells(parseSpellToDB())
    for (id in _sorts.keys) {
        val AncLevel = getSortStatBySortIfHas(id)!!.level
        //this.sendMessage("El hechizo "+id+" est lvl "+ AncLevel)
        if (getSortStatBySortIfHas(id) != null){
            if (AncLevel <= 1){}
            else{
                unlearnSpell(this, id, 1, AncLevel, true, true)
            }
        }
        //getGameClient().forgetSpell(id)
    }

    _sorts.clear()
    _sortsPlaces.clear()
    //Se guarda el todo
    SocketManager.GAME_SEND_STATS_PACKET(this)
    //this.sendMessage("Retirada de los hechizos terminada")
    //_saveSpellPts = _spellPts
    //_saveSorts.putAll(_sorts)
    //_saveSortsPlaces.putAll(_sortsPlaces)
    //No hace falta
    //this.setLevel(1)
    //this.addXp(oldXp)
    //this.sendMessage("Reinicio de las características")
    this.getStatsParcho().getMap().clear()
    this.getStats().addOneStat(125,-this.getStats().getEffect(125))
    this.getStats().addOneStat(124,-this.getStats().getEffect(124))
    this.getStats().addOneStat(118,-this.getStats().getEffect(118))
    this.getStats().addOneStat(123,-this.getStats().getEffect(123))
    this.getStats().addOneStat(119,-this.getStats().getEffect(119))
    this.getStats().addOneStat(126,-this.getStats().getEffect(126))
    this.addCapital((this.getLevel() - 1) * 5 - this.get_capital())
    //perso.addCapital((perso.getLevel() * 5) - 5)
    SocketManager.GAME_SEND_STATS_PACKET(this)
    SocketManager.GAME_SEND_Im_PACKET(this,"023;" + (this.getLevel() * 5 - 5))
    this.setClasse(classetochange)
    //this.sendMessage("Nouveau Morph")
    // Se morph con la Nueva Clase
    val UnMorphID = ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe())
    this.setGfxId(UnMorphID)
    SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.getCurMap(), this.getId().toLong())
    SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(this.getCurMap(), this)
    if (this.fight == null) SocketManager.GAME_SEND_ALTER_GM_PACKET(this.getCurMap(), this)
    //this.sendMessage("Añadidos los hechizos de la nueva clase")
    //se añade los nuevo hechizo
    _sorts = Constant.getStartSorts(classetochange)
    for (a in 1..this.getLevel())
        Constant.onLevelUpSpells(this, a)
    _sortsPlaces = Constant.getStartSortsPlaces(classetochange)
    //this._sorts.putAll(_saveSorts)
    //_sortsPlaces.putAll(_saveSortsPlaces)
    if (this.fight == null) {
        SocketManager.GAME_SEND_ASK(this.getGameClient(), this)
        SocketManager.GAME_SEND_SPELL_LIST(this)
    }

    //if (this.fight == null) SocketManager.GAME_SEND_STATS_PACKET(this)
    //parseSpells(parseSpellToDB())
    Database.getStatics().playerData.update(this)
}

fun Player.changeClasse(clase: Int): Boolean {
    if(isMorph())
    {
        this.sendMessage("No puedes cambiar de clase mientras estás transformado")
        return false
    }
    if (!ModernClassRegistry.isPlayableClass(clase)) {
        this.sendMessage("Clase inválida. IDs autorizados : 1 a 12 o 21 a 27.")
        return false
    }
    if (clase == getClasse()) {
        this.sendMessage("No puedes cambiar de clase a la misma clase")
        //ocketManager.GAME_SEND_BN_OUT(this, "Cambio de Clase - Misma Clase")
        return false
    }

    for (sort in this._sorts.values) {
        var point = 0
        when (sort.level){
            // Player.java:7676-7680: el nivel 1 no devuelve puntos (`case 1: break`) y el 2 devuelve uno.
            1 -> {
            }
            2 -> {
                point =1
            }
            3 -> {
                point =3
            }
            4 -> {
                point =6
            }
            5 -> {
                point =10
            }
            6 -> {
                point =15
            }
            else -> {
                point = 0
            }
        }
        this.set_spellPts(this.get_spellPts() + point)
    }

    this.setClasse(clase)
    //Clase = Mundo.getClase(ClaseID)
    SocketManager.GAME_SEND_AC_CHANGE_CLASSE(this, getClasse())
    this._sorts = Constant.getStartSorts(classe)
    for (a in 1..this.getLevel()) {
        Constant.onLevelUpSpells(this, a)
    }
    this._sortsPlaces = Constant.getStartSortsPlaces(classe)
    /*int spellpoints = 0
    for (i in 2 until 201)
    {
        spellpoints += 1
    }
    this._spellPts = spellpoints;*/
    if(isOnline)
    {
        SocketManager.GAME_SEND_SL_LISTE_SORTS(this)
    }
    demorph()
    restat()
    this.stats = Stats(this.stats!!.getMap(), true, this)
    if(this.getisParcho()==1){
        this.getStatsParcho().getMap().clear()
        this.getStatsParcho().getEffects().clear()
        this.getStats().addOneStat(125, 101)
        this.getStats().addOneStat(124, 101)
        this.getStats().addOneStat(118, 101)
        this.getStats().addOneStat(126, 101)
        this.getStats().addOneStat(119, 101)
        this.getStats().addOneStat(123, 101)
        this.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_VITA, 101)
        this.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_SAGE, 101)
        this.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_FORC, 101)
        this.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_INTE, 101)
        this.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_CHAN, 101)
        this.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_AGIL, 101)
    }
    SocketManager.GAME_SEND_STATS_PACKET(this)
    refreshToMap()
    Database.getStatics().playerData.updateInfos(this)
    Database.getStatics().playerData.update(this)
    this.sendMessage("Guardado del Personaje terminado")
    this.sendMessage("¡Bravo! has cambiado de clase")
    this.getGameClient().kick()
   // SocketManager.GAME_SEND_Im_PACKET(this, "1CHANGED_CLASSE_SUCCESS")
    return true
}

private fun Player.refreshToMap() {
    if (fight == null) {
        SocketManager.GAME_SEND_GM_REFRESH_PL_TO_MAP(getCurMap(), this)
    } else if (fight!!.getState() == Constant.FIGHT_STATE_PLACE) {
        val fight = this.fight!!
        val luchador = fight.getFighterByPerso(this)
        if (luchador != null) {
            SocketManager.GAME_SEND_GM_REFRESH_FIGHTER_IN_FIGHT(fight, luchador)
        }
    }
}

fun Player.changeColor(packet: String) {
    val playerOgrine = getAccount().getBoutiquePoints() - Config.INSTANCE.PRIX_CHANGEMENT_COULEUR
    getAccount().setBoutiquePoints(playerOgrine)
    if(!packet.isEmpty())
    {
        val colores = java.util.regex.Pattern.compile(java.util.regex.Pattern.quote("|")).split(packet.substring(3))
        setColors((colores[0]).toInt(), (colores[1]).toInt(), (colores[2]).toInt())
        refreshToMap()
        SocketManager.GAME_SEND_bV_CLOSE_PANEL(this)
    }
}

fun Player.setColors(color1: Int, color2: Int, color3: Int) {
        var color1 = color1
        var color2 = color2
        var color3 = color3
    if (color1 < -1) {
        color1 = -1
    } else if (color1 > 16777215) {
        color1 = 16777215
    }
    if (color2 < -1) {
        color2 = -1
    } else if (color2 > 16777215) {
        color2 = 16777215
    }
    if (color3 < -1) {
        color3 = -1
    } else if (color3 > 16777215) {
        color3 = 16777215
    }
    this.color1 = color1
    this.color2 = color2
    this.color3 = color3
    Database.getStatics().playerData.UPDATE_PLAYER_COLORS(this)
}

fun Player.changePlayerName(packet: String) {
    if (!packet.isEmpty()) {
        val playerOgrine = getAccount().getBoutiquePoints() - Config.INSTANCE.PRIX_CHANGEMENT_PSEUDO
        getAccount().setBoutiquePoints(playerOgrine)
        val params = java.util.regex.Pattern.compile(";").split(packet.substring(3))
        var nombre = params[0]
        /*int colorN = 0
        try {
            colorN = (params[1]).toInt()
            if (colorN > 16777215) {
                colorN = 0
            }
        } catch (e: Exception) {
            return
        }
        if (nombre.equals(getName())) { // si tiene el mismo nombre y diferente color
            if (colorN == colorNombre) {
                return
            }
        }*/
        nombre = nombreValido(nombre, false)
        if (nombre == null) {
            SocketManager.ENVIAR_AAE_ERROR_CREAR_PJ(this, "a")
            return
        }
        if (nombre.isEmpty()) {
            SocketManager.ENVIAR_AAE_ERROR_CREAR_PJ(this, "n")
            return
        }
        //_perso.colorNombre = colorN
        setName(nombre)
        SocketManager.ENVIAR_bn_CAMBIAR_NOMBRE_CONFIRMADO(this, nombre)
        refreshToMap()
        SocketManager.GAME_SEND_Im_PACKET(this, "1NAME_CHANGED;" + nombre)
    } else {
        //send(this, "bN" + this.colorNombre)
    }
}
