package client

import client.other.Stats
import common.SocketManager
import database.Database
import entity.monster.Monster
import feature.modernclass.ModernClassRegistry
import fight.Fighter
import fight.spells.EffectConstant
import fight.spells.SpellGrade
import game.world.World
import java.util.*
import java.util.regex.Pattern
import kernel.Constant
import org.apache.commons.lang3.ArrayUtils
import org.slf4j.LoggerFactory
import fight.demorph

private val log = LoggerFactory.getLogger("client.Player")

// Trasladado de `Player` en el sprint S05b: extensiones con el cuerpo original (ver `tools/audit/s05b`).

fun Player.snapshotGladia(): feature.gladiatrool.GladiaState.Snapshot {
    if (gladiaRun != null || _morphMode || fight != null) throw IllegalStateException("Transformación o combate ya activo")
    val s = feature.gladiatrool.GladiaState.Snapshot()
    s.primaryClass = classe; s.secondaryClass = getSecondaryClass(); s.spellPoints = _spellPts; s.morph = _morphId; s.gfx = gfxId
    refreshLife(false);s.hp=curPdv;s.map = curMap!!.getId().toInt(); s.cell = curCell!!.getId();s.mounted=_onMount
    s.spells=parseSpellToDB();s.itemBars=parseInventoryShortcutsToDB()
    s.extra.put("hpPercent",java.lang.Integer.toString(get_pdvper()));s.extra.put("maxHp",java.lang.Integer.toString(maxPdv))
    s.extra.put("inventoryAllowed",java.lang.Boolean.toString(useInventory));s.extra.put("cacAllowed",java.lang.Boolean.toString(useCac))
    val weapon =getObjetByPos(Constant.ITEM_POS_ARME);s.equippedWeapon= if (weapon==null) 0 else weapon.getGuid()
    return s
}

fun Player.applyGladia(run: feature.gladiatrool.GladiaState.Run, arena: Stats) {
    return synchronized(this) {
        if (run==null || run.owner!=id || arena==null) throw IllegalStateException("Sobrecapa Gladiatrool inválida")
        val kit: MutableMap<Int, SpellGrade> = LinkedHashMap()
        for (e in run.spells.entries) {
            val definition =World.world.getSort(e.key)
            val grade = if (definition==null) null else definition.getStatsByLevel(e.value.rank())
            if (grade==null) throw IllegalStateException("Kit Gladiatrool no cargado");kit.put(e.key,grade)
        }
        if (kit.size!=15) throw IllegalStateException("Kit Gladiatrool incomplet")
        if (gladiaRun==null) {
            if (_morphMode) throw IllegalStateException("Transformation native incompatible")
            _saveSorts.clear();_saveSorts.putAll(_sorts);_saveSortsPlaces.clear();_saveSortsPlaces.putAll(_sortsPlaces);_saveSpellPts=_spellPts
        }
        _sortsPlaces.clear();_sortsPlaces.putAll(run.spellPlaces)
        gladiaRun=run;gladiaStats=arena;_morphMode=true;_morphId=100+run.incarnation;useInventory=false;useCac=true;_onMount=false
        _sorts.clear();_sorts.putAll(kit);_spellPts=0;gfxId=run.incarnation*10+sexe
        maxPdv=Math.max(1,arena.getEffect(EffectConstant.STATS_ADD_VITA));curPdv=Math.min(Math.max(1,curPdv),maxPdv)

    }
}

fun Player.restoreGladia() {
    return synchronized(this) {
        if (gladiaRun==null) return
        val s = gladiaRun!!.normal
        _morphMode=false;_morphId=s.morph;gfxId=s.gfx;_spellPts=_saveSpellPts
        _sorts.clear();_sorts.putAll(_saveSorts);_sortsPlaces.clear();_sortsPlaces.putAll(_saveSortsPlaces)
        _onMount=s.mounted;useInventory=(s.extra["inventoryAllowed"]!!).toBoolean();useCac=(s.extra["cacAllowed"]!!).toBoolean()
        maxPdv=(s.extra["maxHp"]!!).toInt();curPdv=Math.min(Math.max(1,s.hp),maxPdv)
        gladiaStats=null;gladiaRun=null;regenTime=System.currentTimeMillis()
        // El arma, la clase secondaire y los raccourcis de objetos nunca han sido modificados.

    }
}

fun Player.modifStatByInvocator(caster: Fighter, MobModelo: Monster.MobGrade) {
    val tauxlvl = (1.0F + (caster.getLvl()) / 100.0F)
    val tauxstat = 0.25F
    val tauxhp = 0.1F
    val boostlife = caster.getPdvMax() * tauxhp
    val casterboost = caster.getTotalStats()
    var force2 = 0f
    var intel2 = 0f
    var agili2 = 0f
    var sages2 = 0f
    var chanc2 = 0f
    if(!ArrayUtils.contains(Constant.STATIC_INVO,MobModelo.template.getId())) {
        force2 = casterboost.get(EffectConstant.STATS_ADD_FORC) * tauxstat
        intel2 = casterboost.get(EffectConstant.STATS_ADD_INTE) * tauxstat
        agili2 = casterboost.get(EffectConstant.STATS_ADD_AGIL) * tauxstat
        sages2 = casterboost.get(EffectConstant.STATS_ADD_SAGE) * tauxstat
        chanc2 = casterboost.get(EffectConstant.STATS_ADD_CHAN) * tauxstat
    }

    val stats = this.stats!!
    val force3 = (stats.get(EffectConstant.STATS_ADD_FORC) * tauxlvl) 
    val intel3 =  (stats.get(EffectConstant.STATS_ADD_INTE) * tauxlvl) 
    val agili3 = (stats.get(EffectConstant.STATS_ADD_AGIL) * tauxlvl) 
    val sages3 =  (stats.get(EffectConstant.STATS_ADD_SAGE) * tauxlvl) 
    val chanc3 =  (stats.get(EffectConstant.STATS_ADD_CHAN) * tauxlvl) 
    val life = Math.round(this.maxPdv * tauxlvl) + Math.round(boostlife)
    this.curPdv = life
    this.maxPdv = life
    val force = Math.round( force3 + force2 )
    val intel = Math.round( intel3 + intel2 )
    val agili = Math.round( agili3 + agili2 )
    val sages = Math.round( sages3 + sages2 )
    val chanc = Math.round( chanc3 + chanc2 )
    stats.addOneStat(EffectConstant.STATS_ADD_FORC, -(stats.get(EffectConstant.STATS_ADD_FORC)))
    stats.addOneStat(EffectConstant.STATS_ADD_INTE, -(stats.get(EffectConstant.STATS_ADD_INTE)))
    stats.addOneStat(EffectConstant.STATS_ADD_AGIL, -(stats.get(EffectConstant.STATS_ADD_AGIL)))
    stats.addOneStat(EffectConstant.STATS_ADD_SAGE, -(stats.get(EffectConstant.STATS_ADD_SAGE)))
    stats.addOneStat(EffectConstant.STATS_ADD_CHAN, -(stats.get(EffectConstant.STATS_ADD_CHAN)))
    stats.addOneStat(EffectConstant.STATS_ADD_FORC, force)
    stats.addOneStat(EffectConstant.STATS_ADD_INTE, intel)
    stats.addOneStat(EffectConstant.STATS_ADD_AGIL, agili)
    stats.addOneStat(EffectConstant.STATS_ADD_SAGE, sages)
    stats.addOneStat(EffectConstant.STATS_ADD_CHAN, chanc)
}

/** Account-less combat proxies are not persistent characters; do not call setName/setGfxId. */
fun Player.setControlledInvocationAppearance(invocationName: String, invocationGfx: Int) {
    if (!isInvocControlable || account != null) {
        throw IllegalStateException("La sustitución de apariencia está reservada a los proxies de invocación controlada")
    }
    this.name = invocationName
    this.gfxId = invocationGfx
}

private fun Player.parseSpellsFullMorph(str: String) {
    val spells = java.util.regex.Pattern.compile(",").split(str)
    _sorts.clear()
    _sortsPlaces.clear()
    for (e in spells) {
        try {
            val id = java.util.regex.Pattern.compile(";").split(e)[0].toInt()
            val lvl = java.util.regex.Pattern.compile(";").split(e)[1].toInt()
            val place = java.util.regex.Pattern.compile(";").split(e)[2][0]
            if (!_morphMode)
                learnSpell(id, lvl, false, false, false)
            else
                learnSpell(id, lvl, false, true, false)
            _sortsPlaces.put(id, place)
        } catch (e1: NumberFormatException) {
            log.error("Error en parseSpellsFullMorph", e1)
        }
    }
}

private fun Player.parseSpellsFullMorphGladia(str: String) {
    val spells = java.util.regex.Pattern.compile(",").split(str)
    _sorts.clear()
    _sortsPlaces.clear()
    for (e in spells) {
        try {
            val id = java.util.regex.Pattern.compile(";").split(e)[0].toInt()
            val lvl = java.util.regex.Pattern.compile(";").split(e)[1].toInt()
            val placeid = java.util.regex.Pattern.compile(";").split(e)[2].toInt(16)
            val place = Constant.SPELL_PLACES.get(placeid)
            learnSpell(id, lvl, false, false, false)
            _sortsPlaces.put(id, place)
        } catch (e1: NumberFormatException) {
            log.error("Error en parseSpellsFullMorphGladia", e1)
        }
    }
    SocketManager.GAME_SEND_SPELL_LIST(this)
}

fun Player.demorph() {
    if (this.getMorphMode()) {
        val morphID = ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe())
        this.setGfxId(morphID)
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.getCurMap(), this.getId().toLong())
        SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(this.getCurMap(), this)
    }
    else if(_morphId != ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe()))
    {
        this.setGfxId(ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe()))
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.getCurMap(), this.getId().toLong())
        SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(this.getCurMap(), this)
    }
}

fun Player.setFullMorph(morphid: Int, isLoad: Boolean, join: Boolean) {
    if (gladiaRun != null) return
    if (this.isOnMount()) this.toogleOnMount()
    if (_morphMode && !join)
        unsetFullMorph()
    if (this.isGhost) {
        SocketManager.send(this, "Im1185")
        return
    }

    val fullMorph = World.world.getFullMorph(morphid)
    if (fullMorph == null) return
    if (!join) {
        if (!_morphMode) {
            _saveSpellPts = _spellPts
            _saveSorts.putAll(_sorts)
            _saveSortsPlaces.putAll(_sortsPlaces)
        }
        if (isLoad) {
            _saveSpellPts = _spellPts
            _saveSorts.putAll(_sorts)
            _saveSortsPlaces.putAll(_sortsPlaces)
        }
    }

    _morphMode = true
    _sorts.clear()
    _sortsPlaces.clear()
    _spellPts = 0
    if( 10 <= (fullMorph.get("gfxid"))!!.toInt() && (fullMorph.get("gfxid"))!!.toInt() <= 120) {
        setGfxId((fullMorph.get("gfxid"))!!.toInt()+this.getSexe())
    }
    else{
        setGfxId((fullMorph.get("gfxid"))!!.toInt())
    }

    //setGfxId((fullMorph.get("gfxid")).toInt())
    if (this.fight == null) SocketManager.GAME_SEND_ALTER_GM_PACKET(this.getCurMap(), this)
    if(this.getObjetByPos(Constant.ITEM_POS_ARME) != null) {
        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(this, this.getObjetByPos(Constant.ITEM_POS_ARME)!!)
    }

    this.send("SLo-")
    if(Constant.isGladiatroolMorph(morphid)){
        //GladiatroolSpells gladiatroolSpells!! = World.world.getGladiatroolSpellsFromPlayer(this, morphid)
        parseSpellsFullMorphGladia(fullMorph.get("spells")!!)
    }
    else {
        parseSpellsFullMorph(fullMorph.get("spells")!!)
    }
    setMorphId(morphid)
    if (this.getObjetByPos(Constant.ITEM_POS_ARME) != null)
        if (Constant.isIncarnationWeapon(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId()))
            for (i in 0..this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.STATS_NIVEAU)!!)
                if (i == 10 || i == 20 || i == 30 || i == 40 || i == 50)
                    boostSpellIncarnation()
    if (this.fight == null && !Constant.isGladiatroolWeapon(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId())) {
        SocketManager.GAME_SEND_ASK(this.getGameClient(), this)
        SocketManager.GAME_SEND_Ow_PACKET(this)
        SocketManager.GAME_SEND_SPELL_LIST(this)
    }

    if (this.getObjetByPos(Constant.ITEM_POS_ARME) != null) {
        if (Constant.isGladiatroolWeapon(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId())) {
            this.useStats = false
            this.donjon = fullMorph.get("donjon").equals("1")
            this.useCac = true
        } else {
            if (fullMorph.get("vie") != null) {
                try {
                    this.maxPdv = (fullMorph.get("vie"))!!.toInt()
                    this.setPdv(this.getMaxPdv())
                    this.pa = (fullMorph.get("pa"))!!.toInt()
                    this.pm = (fullMorph.get("pm"))!!.toInt()
                    this.vitalite = (fullMorph.get("vitalite"))!!.toInt()
                    this.sagesse = (fullMorph.get("sagesse"))!!.toInt()
                    this.terre = (fullMorph.get("terre"))!!.toInt()
                    this.feu = (fullMorph.get("feu"))!!.toInt()
                    this.eau = (fullMorph.get("eau"))!!.toInt()
                    this.air = (fullMorph.get("air"))!!.toInt()
                    this.initiative = (fullMorph.get("initiative"))!!.toInt() + this.sagesse + this.terre + this.feu + this.eau + this.air
                    this.useStats = fullMorph.get("stats").equals("1")
                    this.donjon = fullMorph.get("donjon").equals("1")
                    this.useCac = false
                } catch (e: Exception) {
                    log.error("Error en setFullMorph", e)
                }
            }
        }
    }
    if (this.fight == null) {
        if (!Constant.isGladiatroolWeapon(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId())) {
            SocketManager.GAME_SEND_STATS_PACKET(this)
        }
    }

    if (this.fight == null) SocketManager.GAME_SEND_STATS_PACKET(this)
    if (!join)
        Database.getStatics().playerData.update(this)
}

fun Player.unsetMorph() {
    this.setGfxId(ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe()))
    SocketManager.GAME_SEND_ALTER_GM_PACKET(this.curMap!!, this)
    Database.getStatics().playerData.update(this)
}

fun Player.unsetFullMorph() {
    if (gladiaRun != null) return
    if (!_morphMode)
        return

    val morphID = ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe())
    setGfxId(morphID)
    useStats = false
    donjon = false
    _morphMode = false
    this.useCac = true
    _sorts.clear()
    _sortsPlaces.clear()
    _spellPts = _saveSpellPts
    _sorts.putAll(_saveSorts)
    _sortsPlaces.putAll(_saveSortsPlaces)
    parseSpells(parseSpellToDB())
    setMorphId(0)
    if (this.getFight() == null) {
        SocketManager.GAME_SEND_SPELL_LIST(this)
        SocketManager.GAME_SEND_STATS_PACKET(this)
        SocketManager.GAME_SEND_ALTER_GM_PACKET(this.curMap!!, this)
    }
    Database.getStatics().playerData.update(this)
}

fun Player.newStatsMorph(): Stats {
    val stats = Stats()
    stats.addOneStat(EffectConstant.STATS_ADD_PA, this.pa)
    stats.addOneStat(EffectConstant.STATS_ADD_PM, this.pm)
    stats.addOneStat(EffectConstant.STATS_ADD_VITA, this.vitalite)
    stats.addOneStat(EffectConstant.STATS_ADD_SAGE, this.sagesse)
    stats.addOneStat(EffectConstant.STATS_ADD_FORC, this.terre)
    stats.addOneStat(EffectConstant.STATS_ADD_INTE, this.feu)
    stats.addOneStat(EffectConstant.STATS_ADD_CHAN, this.eau)
    stats.addOneStat(EffectConstant.STATS_ADD_AGIL, this.air)
    stats.addOneStat(EffectConstant.STATS_ADD_INIT, this.initiative)
    stats.addOneStat(EffectConstant.STATS_ADD_PROS, 100)
    stats.addOneStat(EffectConstant.STATS_CREATURE, 1)
    this.useCac = false
    return stats
}

fun Player.setTonique(id: Int, pos: Int, StatsToAdd: String) {
    if (getObjetByPos(pos) != null) {
        val guid = getObjetByPos(pos)!!.getGuid()
        SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, guid)
        this.deleteItem(guid)
    }

    val template = World.world.getObjTemplate(id) ?: return
    val StatsString =  template.getStrTemplate() + "," + StatsToAdd
    val obj = template.createNewTonique(pos,StatsString)
    if (obj != null)
        if (this.addObjet(obj, false))
            World.world.addGameObject(obj,true)
    SocketManager.GAME_SEND_Im_PACKET(this, "021;" + 1 + "~" + id)
    this.getGameClient().onMovementItemClass(obj!!, pos)
    //this.equipItem(obj)
    SocketManager.GAME_SEND_Ow_PACKET(this)
    SocketManager.GAME_SEND_STATS_PACKET(this)
    Database.getStatics().playerData.update(this)
    //SocketManager.GAME_SEND_ASK(this.getGameClient(), this)
}

fun Player.setToniqueEquilibrage(stats: Stats) {
    val obj = World.world.getObjTemplate(16268)!!.createNewToniqueEquilibrage(stats)
    if (obj != null)
        if (this.addObjet(obj, false))
            World.world.addGameObject(obj,true)
    //this.getGameClient().onMovementItemClass(obj, Constant.ITEM_POS_TONIQUE_EQUILIBRAGE)
    SocketManager.GAME_SEND_Ow_PACKET(this)
    SocketManager.GAME_SEND_STATS_PACKET(this)
    Database.getStatics().playerData.update(this)
}

fun Player.removeAllsToniques() {
    for (i in Constant.ITEM_POS_TONIQUE_EQUILIBRAGE..Constant.ITEM_POS_TONIQUE9){
        this.removeTonique(i)
    }
}

fun Player.removeTonique(pos: Int) {
    val obj = getObjetByPos(pos)
    if (obj != null) {
        //this.unEquipItem(pos)
        this.getGameClient().onMovementItemClass(obj, -1)
        SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, obj.getGuid())
        this.deleteItem(obj.getGuid())
        SocketManager.GAME_SEND_Im_PACKET(this, "022;" + 1 + "~" + obj.getTemplate().getId())
        SocketManager.GAME_SEND_STATS_PACKET(this)
        Database.getStatics().playerData.update(this)
        //SocketManager.GAME_SEND_ASK(this.getGameClient(), this)
    }
}

fun Player.generateStatsTonique(fullMorph: MutableMap<String, String>): Stats {
    val statTonique = Stats()
    // Vida
    statTonique.equilibreStat(EffectConstant.STATS_ADD_VITA,EffectConstant.STATS_REM_VITA,this,fullMorph,"vie")
    // PA
    if (getTotalStats().getEffect(EffectConstant.STATS_ADD_PA) == (fullMorph.get("pa"))!!.toInt()) {}
    else if (getTotalStats().getEffect(EffectConstant.STATS_ADD_PA) > (fullMorph.get("pa"))!!.toInt()) {
        statTonique.addOneStat(EffectConstant.STATS_REM_PA3, getTotalStats().getEffect(EffectConstant.STATS_ADD_PA) - (fullMorph.get("pa"))!!.toInt())
    } else {
        statTonique.addOneStat(EffectConstant.STATS_ADD_PA2, (fullMorph.get("pa"))!!.toInt() - getTotalStats().getEffect(EffectConstant.STATS_ADD_PA))
    }
    // PM
    if (getTotalStats().getEffect(EffectConstant.STATS_ADD_PM) == (fullMorph.get("pm"))!!.toInt()) {}
    else if(getTotalStats().getEffect(EffectConstant.STATS_ADD_PM) > (fullMorph.get("pm"))!!.toInt()) {
        statTonique.addOneStat(EffectConstant.STATS_REM_PM2, getTotalStats().getEffect(EffectConstant.STATS_ADD_PM) - (fullMorph.get("pm"))!!.toInt())
    } else {
        statTonique.addOneStat(EffectConstant.STATS_ADD_PM2, (fullMorph.get("pm"))!!.toInt() - getTotalStats().getEffect(EffectConstant.STATS_ADD_PM))
    }
    // Sabiduría
    statTonique.equilibreStat(EffectConstant.STATS_ADD_SAGE,EffectConstant.STATS_REM_SAGE,this,fullMorph,"sagesse")
    // Fuerza
    statTonique.equilibreStat(EffectConstant.STATS_ADD_FORC,EffectConstant.STATS_REM_FORC,this,fullMorph,"terre")
    // Intel
    statTonique.equilibreStat(EffectConstant.STATS_ADD_INTE,EffectConstant.STATS_REM_INTE,this,fullMorph,"feu")
    // Suerte
    statTonique.equilibreStat(EffectConstant.STATS_ADD_CHAN,EffectConstant.STATS_REM_CHAN,this,fullMorph,"eau")
    // Agi
    statTonique.equilibreStat(EffectConstant.STATS_ADD_AGIL,EffectConstant.STATS_REM_AGIL,this,fullMorph,"air")
    // Ini
    statTonique.equilibreStat(EffectConstant.STATS_ADD_INIT,EffectConstant.STATS_REM_INIT,this,fullMorph,"initiative")
    // DO
    statTonique.equilibreStat(EffectConstant.STATS_ADD_DOMA,EffectConstant.STATS_REM_DOMA,this,fullMorph,"do")
    // % DO
    statTonique.equilibreStat(EffectConstant.STATS_ADD_PERDOM,EffectConstant.STATS_REM_PERDOM,this,fullMorph,"doper")
    // CreaInvo
    statTonique.equilibreStat(EffectConstant.STATS_CREATURE,EffectConstant.STATS_REM_INVO,this,fullMorph,"invo")
    // resiPerNEU
    statTonique.equilibreStat(EffectConstant.STATS_ADD_RP_NEU,EffectConstant.STATS_REM_RP_NEU,this,fullMorph,"resiNeu")
    // resiPerTER
    statTonique.equilibreStat(EffectConstant.STATS_ADD_RP_TER,EffectConstant.STATS_REM_RP_TER,this,fullMorph,"resiTer")
    // resiPerFEU
    statTonique.equilibreStat(EffectConstant.STATS_ADD_RP_FEU,EffectConstant.STATS_REM_RP_FEU,this,fullMorph,"resiFeu")
    // resiPerEAU
    statTonique.equilibreStat(EffectConstant.STATS_ADD_RP_EAU,EffectConstant.STATS_REM_RP_EAU,this,fullMorph,"resiEau")
    // resiPerAIR
    statTonique.equilibreStat(EffectConstant.STATS_ADD_RP_AIR,EffectConstant.STATS_REM_RP_AIR,this,fullMorph,"resiAir")
    // resiFixNEU
    statTonique.equilibreStat(EffectConstant.STATS_ADD_R_NEU,EffectConstant.STATS_REM_R_NEU,this,fullMorph,"rfixNeu")
    // resiFixTER
    statTonique.equilibreStat(EffectConstant.STATS_ADD_R_TER,EffectConstant.STATS_REM_R_TER,this,fullMorph,"rfixTer")
    // resiFixFEU
    statTonique.equilibreStat(EffectConstant.STATS_ADD_R_FEU,EffectConstant.STATS_REM_R_FEU,this,fullMorph,"rfixFeu")
    // resiFixEAU
    statTonique.equilibreStat(EffectConstant.STATS_ADD_R_EAU,EffectConstant.STATS_REM_R_EAU,this,fullMorph,"rfixEau")
    // resiFixAIR
    statTonique.equilibreStat(EffectConstant.STATS_ADD_R_AIR,EffectConstant.STATS_REM_R_AIR,this,fullMorph,"rfixAir")
    // Curación
    statTonique.equilibreStat(EffectConstant.STATS_ADD_SOIN,EffectConstant.STATS_REM_SOIN,this,fullMorph,"soin")
    // CC
    statTonique.equilibreStat(EffectConstant.STATS_ADD_CC,EffectConstant.STATS_REM_CC,this,fullMorph,"crit")
    // EC
    //statTonique.equilibreStat(EffectConstant.STATS_ADD_CC,EffectConstant.STATS_REM_CC,this,fullMorph,"crit")
    // Créa invo
    //statTonique.equilibreStat(EffectConstant.STATS_ADD_CC,EffectConstant.STATS_REM_CC,this,fullMorph,"crit")
    // PO
    statTonique.equilibreStat(EffectConstant.STATS_ADD_PO,EffectConstant.STATS_REM_PO,this,fullMorph,"PO")
    // Renvoi Do
    statTonique.equilibreStat(EffectConstant.STATS_RETDOM,EffectConstant.STATS_REM_RENVOI,this,fullMorph,"renvoie")
    // Do Pieg
    statTonique.equilibreStat(EffectConstant.STATS_TRAPDOM,EffectConstant.STATS_REM_TRAPDOM,this,fullMorph,"dotrap")
    // %Do Pieg
    statTonique.equilibreStat(EffectConstant.STATS_TRAPPER,EffectConstant.STATS_REM_TRAPPER,this,fullMorph,"perdotrap")
    // %Do Pieg
    statTonique.equilibreStat(EffectConstant.STATS_ADD_PDOM,EffectConstant.STATS_REM_PDOM,this,fullMorph,"dophysique")
    // %Do Pieg
    //statTonique.equilibreStat(EffectConstant.STATS_ADD_MFLEE,EffectConstant.STATS_REM_MFLEE,this,fullMorph,"esPM")
    // %Do Pieg
    //statTonique.equilibreStat(EffectConstant!!.STATS_ADD_AFLEE,EffectConstant.STATS_REM_AFLEE,this,fullMorph,"esPA")
    this.initiative = (fullMorph.get("initiative"))!!.toInt()
    return statTonique
}

fun Player.getAllToniqueID(): ArrayList<Int> {
    val tableTonic: ArrayList<Int> = ArrayList()
    for (i in Constant.ITEM_POS_TONIQUE1..Constant.ITEM_POS_TONIQUE9) {
        val Obj = this.getObjetByPos(i)
        if(Obj != null)
            tableTonic.add(Obj.getTemplate().getId())
    }
    return tableTonic
}
