package client

import `object`.GameObject
import client.Player.Companion._hashedPositionToHex
import common.Formulas
import common.SocketManager
import database.Database
import feature.modernclass.ModernSpellLegacyBridgeCatalog
import feature.modernclass.ModernSpellProgressionPolicy
import fight.spells.EffectConstant
import fight.spells.SpellGrade
import game.GameServer
import game.world.World
import java.util.*
import java.util.regex.Pattern
import kernel.Constant
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("client.Player")

// Trasladado de `Player` en el sprint S05b: extensiones con el cuerpo original (ver `tools/audit/s05b`).

fun Player.setSpells(spells: MutableMap<Int, SpellGrade>) {
    _sorts.clear()
    _sortsPlaces.clear()
    _sorts = spells
    _sortsPlaces = Constant.getStartSortsPlaces(this.getClasse())
}

// DEMONIS_R64_UNITY_RUNTIME_RANK
// El grado runtime sigue el rango Unity calculado desde el nivel del personaje.
private fun Player.getModernSourcePersistedRankR47(sourceSpellId: Int): Int {
    val activeRank = ModernSpellProgressionPolicy.getActiveRank(sourceSpellId, getLevel())
return if (activeRank == null) 0 else activeRank.getRankIndex() + 1
}

private fun Player.appendPersistedSpellR47(sorts: StringBuilder, runtimeSpellId: Int, spellGrade: SpellGrade?, runtimePlaces: MutableMap<Int, Char>, emittedSourceIds: MutableSet<Int>) {
    if (spellGrade == null) {
        return
    }
    val sourceSpellId = if (ModernSpellLegacyBridgeCatalog.isInitialized()) ModernSpellLegacyBridgeCatalog.getSourceSpellId(runtimeSpellId) else null
    if (sourceSpellId != null) {
        val persistedRank = getModernSourcePersistedRankR47(sourceSpellId)
        var place = runtimePlaces.get(runtimeSpellId)
        if (place == null) {
            place = _modernSourceSpellPlaces.get(sourceSpellId)
        }
        sorts.append(sourceSpellId).append(";").append(persistedRank).append(";")
                .append(if (place == null) '_' else place).append(",")
        emittedSourceIds.add(sourceSpellId)
        return
    }
    val place = runtimePlaces.get(runtimeSpellId)
    sorts.append(spellGrade.spellID).append(";").append(spellGrade.level).append(";")
            .append(if (place == null) '_' else place).append(",")
}

private fun Player.appendLockedModernSourceSpellsR47(sorts: StringBuilder, emittedSourceIds: MutableSet<Int>) {
    for (entry in _modernSourceSpellPlaces.entries) {
        val sourceSpellId = entry.key
        if (emittedSourceIds.contains(sourceSpellId)) {
            continue
        }
        val persistedRank = getModernSourcePersistedRankR47(sourceSpellId)
        sorts.append(sourceSpellId).append(";").append(persistedRank).append(";")
                .append(if (entry.value == null) '_' else entry.value).append(",")
    }
}

fun Player.parseSpellToDB(): String {
    val sorts = StringBuilder()
    val emittedSourceIds: MutableSet<Int> = HashSet()
    val runtimeSorts = if (_morphMode) _saveSorts else _sorts
    val runtimePlaces = if (_morphMode) _saveSortsPlaces else _sortsPlaces
    for (key in runtimeSorts.keys) {
        appendPersistedSpellR47(sorts, key, runtimeSorts.get(key)!!, runtimePlaces, emittedSourceIds)
    }
    appendLockedModernSourceSpellsR47(sorts, emittedSourceIds)
return if (sorts.length == 0) "" else sorts.substring(0, sorts.length - 1)
}

fun Player.parseSpells(str: String) {
    if (str.equals("", ignoreCase = true)) {
        return
    }
    if (!ModernSpellLegacyBridgeCatalog.isInitialized()) {
        throw IllegalStateException("El puente legacy moderno debe inicializarse antes de la carga de los hechizos de personaje.")
    }

    val spells = java.util.regex.Pattern.compile(",").split(str)
    val runtimeSorts = if (_morphMode) _saveSorts else _sorts
    val runtimePlaces = if (_morphMode) _saveSortsPlaces else _sortsPlaces
    runtimeSorts.clear()
    runtimePlaces.clear()
    _modernSourceSpellPlaces.clear()
    for (e in spells) {
        try {
            val fields = java.util.regex.Pattern.compile(";").split(e,  -1)
            if (fields.size != 3 || fields[2].isEmpty()) {
                throw IllegalStateException("Entrada players.spells inválida : " + e)
            }
            val id = (fields[0]).toInt()
            var persistedRank = (fields[1]).toInt()
            val place = fields[2][0]
            val legacySpellId = ModernSpellLegacyBridgeCatalog.getLegacySpellId(id)
            if (legacySpellId != null) {
                _modernSourceSpellPlaces.put(id, place)
                var effectiveRank = getModernSourcePersistedRankR47(id)
        // DEMONIS_R66_LEVEL_BASED_UNITY_RANK
        // Los hechizos modernos suivent automáticamente el rango DofusDB desbloqueado por el nivel del personaje.
        val demonisActiveRankR66 = ModernSpellProgressionPolicy.getActiveRank(id, this.getLevel())
        if (demonisActiveRankR66 != null) {
            effectiveRank = demonisActiveRankR66.getRankIndex() + 1
        }
                if (persistedRank != effectiveRank) {
                    persistedRank = effectiveRank
                }
                if (persistedRank > 0) {
                    if (_morphMode) {
                        learnSpell(legacySpellId, effectiveRank)
                    } else {
                        learnSpell(legacySpellId, effectiveRank, false, false, false)
                    }
                    runtimePlaces.put(legacySpellId, place)
                }
                continue
            }

            if (_morphMode) {
                learnSpell(id, persistedRank)
            } else {
                learnSpell(id, persistedRank, false, false, false)
            }
            runtimePlaces.put(id, place)
        } catch (e1: NumberFormatException) {
            log.error("Error en parseSpells", e1)
        }
    }
}

fun Player.setSpellsPlace(ok: Boolean) {
    if (ok)
        _sortsPlaces = Constant.getStartSortsPlaces(this.getClasse())
    else
        _sortsPlaces.clear()
    SocketManager.GAME_SEND_SPELL_LIST(this)
}

fun Player.learnSpell(spell: Int, level: Int, pos: Char) {
    if (World.world.getSort(spell)!!.getStatsByLevel(level) == null) {
        GameServer.a("LearnSpell " + spell + " level " + level)
        return
    }

    if ((!_sorts.containsKey(spell))){
        _sorts.put(spell, World.world.getSort(spell)!!.getStatsByLevel(level)!!)
        replace_SpellInBook(pos)
        _sortsPlaces.remove(spell)
        _sortsPlaces.put(spell, pos)
        SocketManager.GAME_SEND_SPELL_LIST(this)
        SocketManager.GAME_SEND_Im_PACKET(this, "03;" + spell)
    }
}

fun Player.learnSpell(spellID: Int, level: Int, save: Boolean, send: Boolean, learn: Boolean): Boolean {
        var level = level

    if (ModernSpellProgressionPolicy.usesAutomaticRank(spellID)) {
        val active = ModernSpellProgressionPolicy.getActiveRank(spellID, getLevel())
        if (active == null) return false
        level = active.getRankIndex() + 1
    }

    if (World.world.getSort(spellID)!!.getStatsByLevel(level) == null) {
        GameServer.a("Learn Spell " + spellID + " level "+ level + "/ Sin definir")
        return false
    }

    if (_sorts.containsKey(Integer.valueOf(spellID)) && learn) {
        SocketManager.GAME_SEND_MESSAGE(this, "Ya tienes este hechizo.")
        return false
    } else {
        _sorts.put(Integer.valueOf(spellID), World.world.getSort(spellID)!!.getStatsByLevel(level)!!)
        val source = ModernSpellProgressionPolicy.resolveSourceSpellId(spellID)
        val remembered = if (source == null) null else _modernSourceSpellPlaces.get(source)
        if (!_sortsPlaces.containsKey(spellID) && remembered != null && remembered != '_' && !_sortsPlaces.containsValue(remembered)) _sortsPlaces.put(spellID, remembered)
        if (send) {
            SocketManager.GAME_SEND_SPELL_LIST(this)
            SocketManager.GAME_SEND_Im_PACKET(this, "03;" + spellID)
        }
        if (save)
            Database.getStatics().playerData.update(this)
        return true
    }
}

fun Player.learnSpell(spellID: Int, level: Int): Boolean {
    if (World.world.getSort(spellID)!!.getStatsByLevel(level) == null) {
        GameServer.a("Learn Spell " + spellID + " level "+ level + "/ Sin definir")
        return false
    }

    if (_saveSorts.containsKey(Integer.valueOf(spellID))) {
        return false
    } else {
        _saveSorts.put(Integer.valueOf(spellID), World.world.getSort(spellID)!!.getStatsByLevel(level)!!)
        return true
    }
}

fun Player.unlearnSpell(spell: Int): Boolean {
    if (World.world.getSort(spell) == null) {
        GameServer.a("Learn Spell " + spell +"/ Sin definir")
        return false
    }

    _sorts.remove(spell)
    this._sortsPlaces.remove(spell)
    SocketManager.GAME_SEND_SPELL_LIST(this)
    SocketManager.GAME_SEND_STATS_PACKET(this)
    Database.getStatics().playerData.update(this)
    return true
}

/**
 * Quita en una única operación los hechizos indiqués del grimoire y de la barra,
 * luego reembolso exactement los puntos investis al-delà del nivel 1.
 *
 * @parámetro spellIds hechizos a quitar
 * @parámetro guardar verdadero para persister immédiatement el personaje
 * @return número total de puntos de hechizos reembolsados
 */
fun Player.removeSpellsAndRefund(spellIds: MutableSet<Int>, save: Boolean): Int {
    if (spellIds == null || spellIds.isEmpty()) {
        return 0
    }

    var refunded = 0
    var changed = false
    for (spellId in spellIds) {
        if (spellId == null) {
            continue
        }

        // Elimina persisted fuente shortcuts too, including bloqueado ranks.
        val sourceId = ModernSpellProgressionPolicy.resolveSourceSpellId(spellId)
        if (sourceId != null && _modernSourceSpellPlaces.remove(sourceId) != null) changed = true
        val current = _sorts.get(spellId)
        if (current == null) {
            continue
        }

        if (ModernSpellProgressionPolicy.canRefundSpellPoints(spellId)) {
            refunded += Formulas.spellCost(current.level)
        }
        _sorts.remove(spellId)
        _sortsPlaces.remove(spellId)
        changed = true
    }

    if (!changed) {
        return 0
    }

    addSpellPoint(refunded)
    if (save) {
        Database.getStatics().playerData.update(this)
    }

    return refunded
}

fun Player.unlearnSpell(perso: Player, spellID: Int, level: Int, ancLevel: Int, save: Boolean, send: Boolean): Boolean {
    if (ModernSpellProgressionPolicy.usesAutomaticRank(spellID))
        return false
    var spellPoint = 1
    if (ancLevel == 2)
        spellPoint = 1
    if (ancLevel == 3)
        spellPoint = 2 + 1
    if (ancLevel == 4)
        spellPoint = 3 + 3
    if (ancLevel == 5)
        spellPoint = 4 + 6
    if (ancLevel == 6)
        spellPoint = 5 + 10
    if (World.world.getSort(spellID)!!.getStatsByLevel(level) == null) {
        GameServer.a("Learn Spell " + spellID + " level "+ level + "/ Sin definir")
        return false
    }

    _sorts.put(Integer.valueOf(spellID), World.world.getSort(spellID)!!.getStatsByLevel(level)!!)
    if (send) {
        SocketManager.GAME_SEND_SPELL_LIST(this)
        SocketManager.GAME_SEND_Im_PACKET(this, "0154;" + "<b>" + ancLevel + "</b>" + "~" + "<b>" + spellPoint + "</b>")
        addSpellPoint(spellPoint)
        SocketManager.GAME_SEND_STATS_PACKET(perso)
    }
    if (save)
        Database.getStatics().playerData.update(this)
    return true
}

fun Player.boostSpell(spellID: Int): Boolean {
    if (gladiaRun != null) return false
    if (!ModernSpellProgressionPolicy.canSpendSpellPoints(spellID))
        return false
    if (getSortStatBySortIfHas(spellID) == null)
        return false
    val AncLevel = getSortStatBySortIfHas(spellID)!!.level
    if (AncLevel == 6)
        return false
    if (_spellPts >= AncLevel && World.world.getSort(spellID)!!.getStatsByLevel(AncLevel + 1)!!.reqLevel <= this.getLevel()) {
        if (learnSpell(spellID, AncLevel + 1, true, false, false)) {
            _spellPts -= AncLevel
            Database.getStatics().playerData.update(this)
            return true
        } else {
            return false
        }
    } else
    //No el nivel o no los Puntos
    {
        if (_spellPts < AncLevel)
            if (World.world.getSort(spellID)!!.getStatsByLevel(AncLevel + 1)!!.reqLevel > this.getLevel())
                return false
    }
    return false
}

fun Player.downgradeSpell(spellID: Int): Boolean {
    if (gladiaRun != null) return false
    if (ModernSpellProgressionPolicy.usesAutomaticRank(spellID))
        return false
    val current = getSortStatBySortIfHas(spellID)
    if (current == null || current.level <= 1)
        return false
    if (World.world.getSort(spellID) == null)
        return false
    val currentLevel = current.level
    val previous = World.world.getSort(spellID)!!.getStatsByLevel(currentLevel - 1)
    if (previous == null)
        return false
    // El cout del pasaje N-1 hacia N es N-1 : este importe único es reembolso.
    val refund = currentLevel - 1
    this._sorts.put(spellID, previous)
    this._spellPts += refund
    Database.getStatics().playerData.update(this)
    return true
}

fun Player.boostSpellIncarnation() {
    for (i in _sorts.entries) {
        if (getSortStatBySortIfHas(i.value.spell.spellID) == null)
            continue
        if (learnSpell(i.value.spell.spellID, i.value.level + 1, true, false, false))
            Database.getStatics().playerData.update(this)
    }
}

fun Player.forgetSpell(spellID: Int): Boolean {
    if (gladiaRun != null) return false
    if (ModernSpellProgressionPolicy.usesAutomaticRank(spellID))
        return false
    if (getSortStatBySortIfHas(spellID) == null) {
        return false
    }
    val AncLevel = getSortStatBySortIfHas(spellID)!!.level
    if (AncLevel <= 1)
        return false
    if (learnSpell(spellID, 1, true, false, false)) {
        _spellPts += Formulas.spellCost(AncLevel)
        Database.getStatics().playerData.update(this)
        return true
    } else {
        return false
    }
}

fun Player.parseSpellList(): String {
    val packet = StringBuilder()
    packet.append("SL")
    val i = _sorts.values.iterator()
    while (i.hasNext()) {
        val SS = (i.next())
        packet.append(SS.spellID).append("~").append(SS.level).append("~").append(_hashedPositionToHex(_sortsPlaces.get(SS.spellID))).append(";")
    }
    if(feature.gladiatrool.GladiaRuntime.boufteaCharge(this)!=null&&!_sorts.containsKey(30165))packet.append("30165~1~").append(_hashedPositionToHex(_sortsPlaces.get(30165))).append(";")
    return packet.toString()
}

fun Player.set_SpellPlace(SpellID: Int, Place: Char) {
    if(isGladiaRun()){feature.gladiatrool.GladiaRuntime.spellPlace(this,SpellID,Place);return;}
    if(SpellID==30165&&feature.gladiatrool.GladiaRuntime.boufteaCharge(this)==null)return
    replace_SpellInBook(Place)
    _sortsPlaces.remove(SpellID)
    _sortsPlaces.put(SpellID, Place)
    val source = ModernSpellProgressionPolicy.resolveSourceSpellId(SpellID)
    if (source != null) _modernSourceSpellPlaces.put(source, Place)
    Database.getStatics().playerData.update(this)
}

fun Player.remove_SpellPlace(Place: Char): Boolean {
    if(isGladiaRun()) {
        for (entry in _sortsPlaces.entries)if(entry.value!=null&&entry.value.equals(Place))return feature.gladiatrool.GladiaRuntime.spellPlace(this,entry.key,null)
        return false
    }
    var spellId: Int? = null

    for (entry in _sortsPlaces.entries) {
        val currentPlace = entry.value
        if (currentPlace != null && currentPlace.equals(Place)) {
            spellId = entry.key
            break
        }
    }

    if (spellId == null)
        return false
    _sortsPlaces.remove(spellId)
    val source = ModernSpellProgressionPolicy.resolveSourceSpellId(spellId)
    if (source != null) _modernSourceSpellPlaces.put(source, '_')
    Database.getStatics().playerData.update(this)
    return true
}

private fun Player.replace_SpellInBook(Place: Char) {
    _modernSourceSpellPlaces.replaceAll({ source,position -> if (position!=null&&position.equals(Place)) '_' else position})
    // Carga es temporal y no appartient a _sorts. Sabido posición
    // mémorisée nunca debe duplicar aquella de un hechizo ordinario.
    if(_sortsPlaces.get(30165)!=null&&_sortsPlaces.get(30165)!!.equals(Place))_sortsPlaces.remove(30165)
    for (key in _sorts.keys)
        if (_sortsPlaces.get(key) != null)
            if (_sortsPlaces.get(key)!!.equals(Place))
                _sortsPlaces.remove(key)
}

fun Player.getSortStatBySortIfHas(spellID: Int): SpellGrade? {
    refreshModernSpellRanks()
    if (spellID == 30165 && !isGladiaRun()) return feature.gladiatrool.GladiaRuntime.boufteaCharge(this)
    return _sorts.get(spellID)
}

/** Synchronizes only learned modern spells, without spending, SQL || shortcut reset. */
fun Player.refreshModernSpellRanks() {
    if (_morphMode || isGladiaRun()) return
    for (alias in ArrayList<Int>(_sorts.keys)) {
        if (!ModernSpellProgressionPolicy.usesAutomaticRank(alias)) continue
        val active = ModernSpellProgressionPolicy.getActiveRank(alias, getLevel())
        if (active == null) {
            val source = ModernSpellProgressionPolicy.resolveSourceSpellId(alias)
            val place = _sortsPlaces.remove(alias)
            if (source != null && place != null) _modernSourceSpellPlaces.put(source, place)
            _sorts.remove(alias)
        } else if (_sorts.get(alias)!!.level != active.getRankIndex() + 1) {
            val spell = World.world.getSort(alias)
            if (spell != null && (spell.getStatsByLevel(active.getRankIndex() + 1) != null))
                _sorts.put(alias, spell.getStatsByLevel(active.getRankIndex() + 1)!!)
        }
    }
}

fun Player.NerfSpell(spellID: Int): Boolean {
    if (ModernSpellProgressionPolicy.usesAutomaticRank(spellID)) return false
    if(getFight() != null)
        return false
    val antNivel = getSortStatBySortIfHas(spellID)!!.level
    if (antNivel <= 1)
        return false
    if (learnSpell(spellID, (antNivel-1), true, false, false)) {
        var total = 0
        for (i in (antNivel-1) until antNivel)
            total += i
        _spellPts += total
        Database.getStatics().playerData.update(this)
        SocketManager.GAME_SEND_STATS_PACKET(this)
        SocketManager.GAME_SEND_SPELL_LIST(this)
        return true
    }
    return false
}

fun Player.addSpellPoint(pts: Int) {
    if (_morphMode)
        _saveSpellPts += pts
    else
        _spellPts += pts
}

fun Player.addObjectClassSpell(spell: Int, effect: Int, value: Int) {
    if (!objectsClassSpell.containsKey(spell)) {
        val newMap: HashMap<Int, Int> = HashMap()
        newMap.put(effect, value)
        objectsClassSpell.put(spell, newMap)
    }
    else
    {
        val map = objectsClassSpell.get(spell)
        if(map!!.containsKey(effect))
        {
            val newValue = map.get(effect)!! + value
            map.remove(effect)
            map.put(effect, newValue)
        }
        else
        {
            map.put(effect, value)
        }
        objectsClassSpell.remove(spell)
        objectsClassSpell.put(spell, map)
    }
}

fun Player.removeObjectClassSpell(spell: Int) {
    if (objectsClassSpell.containsKey(spell)) {
        objectsClassSpell.remove(spell)
    }
}

fun Player.refreshObjectsClass() {
    for (position in 1..74) {
        if (getObjetByPos(position) == null)
            continue
        val obj = getObjetByPos(position)
        val template = obj!!.getTemplate().getId()
        if(obj.getSortStats().isEmpty()) continue
        for (stat in obj.getSortStats()) {
            val `val` = java.util.regex.Pattern.compile("#").split(stat)
            val effect = `val`[0].toInt(16)
            val spell = `val`[1].toInt(16)
            val modif = `val`[3].toInt(16)
            val modifi =(effect).toString()+ ";" + spell + ";" + modif
            SocketManager.SEND_SB_SPELL_BOOST(this, modifi)
            refreshItemClasseSpell(spell, effect, modif)
        }
    }
}

fun Player.getValueOfClassObject(spell: Int, effect: Int): Int {
    val modif = 0
    if (objectsClassSpell.containsKey(spell)) {
        if ((objectsClassSpell.get(spell)!!.containsKey(effect))){
            return objectsClassSpell.get(spell)!!.get(effect)!!
        }
    }
    return modif
}

fun Player.stringListeSorts(): String {
    refreshModernSpellRanks()
    val str = StringBuilder()
    for (hp in _sorts.values) {
        if (hp.spell == null) {
            continue
        }
        if (str.length > 0) {
            str.append(";")
        }

        str.append(hp.spellID).append("~").append(hp.level).append("~").append(_hashedPositionToHex(_sortsPlaces.get(hp.spellID)))
    }
    return str.toString()
}

fun Player.removeItemClasseSpell(spell: Int) {
    if (objectsClassSpell.containsKey(spell)) {
        objectsClassSpell.remove(spell)
    }
}

fun Player.refreshItemClasseSpell(spell: Int, effect: Int, modif: Int) {
    if (!objectsClassSpell.containsKey(spell)) {
        //objectsClassSpell.put(spell, World.Couple<Int, Integer>(effect, modif))
        val newMap: HashMap<Int, Int> = HashMap()
        newMap.put(effect, modif)
        objectsClassSpell.put(spell, newMap)
    }
    else
    {
        val map = objectsClassSpell.get(spell)
        if(map!!.containsKey(effect))
        {
            //int newValue = map.get(effect) + modif
            map.remove(effect)
            //map.put(effect, newValue)
            map.put(effect, modif)
        }
        else
        {
            map.put(effect, modif)
        }

        objectsClassSpell.remove(spell)
        objectsClassSpell.put(spell, map)
    }
}

fun Player.addItemClasseSpell(spell: Int, effect: Int, modif: Int) {
    if (!objectsClassSpell.containsKey(spell)) {
        //objectsClassSpell.put(spell, World.Couple<Int, Integer>(effect, modif))
        val newMap: HashMap<Int, Int> = HashMap()
        newMap.put(effect, modif)
        objectsClassSpell.put(spell, newMap)
    }
    else
    {
        val map = objectsClassSpell.get(spell)
        if(map!!.containsKey(effect))
        {
            val newValue = map.get(effect)!! + modif
            map.remove(effect)
            map.put(effect, newValue)
        }
        else
        {
            map.put(effect, modif)
        }

        objectsClassSpell.remove(spell)
        objectsClassSpell.put(spell, map)
    }
}

fun Player.removeSpellEffectofObject(exObj: GameObject) {
    val stats = java.util.regex.Pattern.compile(",").split(exObj.getTemplate().getStrTemplate())
    for (stat in stats) {
        val `val` = java.util.regex.Pattern.compile("#").split(stat)
        try {
            val idStat = `val`[0].toInt(16)
            val idSpell = `val`[1].toInt(16)
            if (EffectConstant.IS_SPELL_BOOST_EFFECT(idStat)){
                val modifi =(idStat).toString()+ ";" + idSpell+ ";0"
                SocketManager.SEND_SB_SPELL_BOOST(this, modifi)
                this.removeObjectClassSpell(idSpell)
            }

        }
        catch (e: Exception){
            continue
        }
    }
}
