package `object`

import area.map.entity.Trunk
import client.Account
import client.Player
import client.other.Stats
import common.Formulas
import common.SocketManager
import database.Database
import entity.mount.Mount
import entity.pet.PetEntry
import fight.spells.Effect
import fight.spells.EffectConstant
import game.world.World
import game.world.World.Couple
import hdv.HdvEntry
import job.JobAction
import kernel.Constant
import kernel.Logging
import `object`.entity.Fragment
import `object`.entity.SoulStone
import org.apache.commons.lang3.ArrayUtils
import java.util.ArrayList
import java.util.Collections
import java.util.HashMap
import java.util.LinkedHashSet
import java.util.Random
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("GameObject")

open class GameObject {

    @get:JvmName("getTemplateProp")
    @set:JvmName("setTemplateProp")
    var template: ObjectTemplate = World.uncheckedCast(null)
        set(value) {
            field = value
        }

    private var _quantity = 1

    @get:JvmName("getQuantityProp")
    @set:JvmName("setQuantityProp")
    var quantity: Int
        get() = _quantity
        set(quantity) {
            feature.frigost.quests.QuestPersistenceFence.nativeWrite().use {
                if (!feature.frigost.quests.QuestPersistenceFence.objectAllowed(this.guid, this) && !feature.maging.ModernFmRuntime.allowMemoryMutation(this)) throw IllegalStateException("Object reconciliation pending")
                var quantity = quantity
                if (quantity <= 0) {
                    quantity = 0
                }
                if (quantity >= 100000) {
                    if (Logging.USE_LOG)
                        Logging.getInstance().write("Object", "Objeto guid : " + guid + " supera los 100 000 de cantidad (" + quantity + ") con como template : " + template.getName() + " (" + template.getId() + ")")
                    quantity = 99999
                }
                _quantity = quantity
                Database.getStatics().objectData.update(this)
                this.setModification()
            }
        }

    private var _position = Constant.ITEM_POS_NO_EQUIPED

    @get:JvmName("getPositionProp")
    @set:JvmName("setPositionProp")
    var position: Int
        get() = _position
        set(position) {
            feature.frigost.quests.QuestPersistenceFence.nativeWrite().use {
                if (!feature.frigost.quests.QuestPersistenceFence.objectAllowed(this.guid, this) && !feature.maging.ModernFmRuntime.allowMemoryMutation(this)) throw IllegalStateException("Object reconciliation pending")
                _position = position
                Database.getStatics().objectData.update(this)
                this.setModification()
            }
        }

    @get:JvmName("getGuidProp")
    @set:JvmName("setGuidProp")
    var guid: Long = 0

    @get:JvmName("getObvijevanPosProp")
    @set:JvmName("setObvijevanPosProp")
    var obvijevanPos = 0
        set(pos) {
            field = pos
            this.setModification()
        }

    @get:JvmName("getObvijevanLookProp")
    @set:JvmName("setObvijevanLookProp")
    var obvijevanLook = 0
        set(look) {
            field = look
            this.setModification()
        }

    @get:JvmName("getObvijevanIdProp")
    @set:JvmName("setObvijevanIdProp")
    var obvijevanId = 0

    @get:JvmName("getPuitProp")
    @set:JvmName("setPuitProp")
    var puit = 0

    @get:JvmName("getRarityProp")
    @set:JvmName("setRarityProp")
    var rarity = 0

    // Upstream 1.8.102 (GameObject.java:48-58): estado del bouclier runique (columna rune_shield_state).
    private var runeShieldState = ""
    fun getRuneShieldState(): String = runeShieldState
    fun setRuneShieldState(raw: String?) {
        if (!feature.runeshield.RuneShieldSystem.isRuneShield(template)) {
            require(raw == null || raw.isEmpty()) { "Runic state on unrelated object" }
            runeShieldState = ""; return
        }
        require(rarity == 0) { "Runic shield has independent rarity" }
        runeShieldState = feature.runeshield.RuneShieldState.decode(raw ?: "").encode()
        setModification()
    }

    // Los constructores escriben `_stats` directamente, como el Java (`this.Stats = ...`); el setter
    // marca el objeto y solo es para cambios posteriores (setStats() del Java).
    private var _stats: Stats = Stats()

    @get:JvmName("getStatsProp")
    @set:JvmName("setStatsProp")
    var stats: Stats
        get() = _stats
        set(SS) {
            _stats = SS
            this.setModification()
        }

    @get:JvmName("getEffectsProp")
    var effects: ArrayList<Effect> = ArrayList()

    private val sortStats: ArrayList<String> = ArrayList()

    @get:JvmName("getTxtStatProp")
    @set:JvmName("setTxtStatProp")
    var txtStat: MutableMap<Int, String> = HashMap()

    @get:JvmName("getSoulStatProp")
    @set:JvmName("setSoulStatProp")
    var soulStat: MutableMap<Int, Int> = HashMap()

    @get:JvmName("getMimibioteProp")
    @set:JvmName("setMimibioteProp")
    // Campo simple como en el Java (GameObject.java:53, `private int mimibiote`): el setter con
    // setModification() que dejó la conversión marcaba como modificado cada objeto construido, y el
    // primer guardado tras arrancar reescribía la tabla entera. setMimibiote() sigue marcando.
    var mimibiote = -1

    @JvmField
    var modification: Byte = -1

    @get:JvmName("isAttachProp")
    val isAttach: Boolean
        get() = this.isAttach()

    @get:JvmName("getSpellStatsProp")
    val spellStats: ArrayList<String>
        get() = sortStats

    constructor(Guid: Long, template: Int, qua: Int, pos: Int, strStats: String, puit: Int, rarity: Int, mimibiote: Int) {
        this.guid = Guid
        this.template = World.world.getObjTemplate(template)!!
        this._quantity = qua
        this._position = pos
        this.puit = puit
        this.rarity = rarity
        this.mimibiote = mimibiote
        this._stats = Stats()
        // Cambio deliberado frente al Java (GameObject.java:66 en 1.8.60, `true`): este constructor es el
        // de carga desde la base, y con `true` cada objeto cargado hacía un UPDATE inmediato y quedaba
        // marcado como modificado, así que el arranque y el primer guardado reescribían la tabla entera
        // (~450.000 filas, ~1 min con el game en estado 2 y el login en AXEd). Las correcciones de
        // parseStringToStats siguen marcando el objeto con setModification() y se guardan igual.
        this.parseStringToStats(strStats, false)
        this.getStatsClass()
    }

    constructor(Guid: Long) {
        this.guid = Guid
        this.template = World.world.getObjTemplate(8378)!!
        this._quantity = 1
        this._position = -1
        this.puit = 0
        this.rarity = 0
    }

    constructor(Guid: Long, template: Int, qua: Int, pos: Int, stats: Stats, effects: ArrayList<Effect>, _SoulStat: MutableMap<Int, Int>, _txtStats: MutableMap<Int, String>, puit: Int, rarity: Int, mimibiote: Int) {
        this.guid = Guid
        this.template = World.world.getObjTemplate(template)!!
        this._quantity = qua
        this._position = pos
        this._stats = stats
        this.effects = effects
        this.soulStat = _SoulStat
        this.txtStat = _txtStats
        this.obvijevanPos = 0
        this.obvijevanLook = 0
        this.obvijevanId = 0
        this.puit = puit
        this.rarity = rarity
        this.mimibiote = mimibiote
        this.getStatsClass()
    }

    /*private static ArrayList<SpellEffect> getEffectTemplate(String statsTemplate) {
        ArrayList<SpellEffect> Effets = new ArrayList<SpellEffect>();
        if (statsTemplate.equals(""))
            return Effets;

        String[] splitted = statsTemplate.javaSplit(",");
        for (String s : splitted) {
            String[] stats = s.javaSplit("#");
            int statID = Integer.parseInt(stats[0], 16);
            for (int a : Constant.ARMES_EFFECT_IDS) {
                if (a == statID) {
                    int id = statID;
                    String min = stats[1];
                    String max = stats[2];
                    String jet = stats[4];
                    String args = min + ";" + max + ";-1;-1;0;" + jet;
                    Effets.add(new SpellEffect(id, args, 0, -1));
                }
            }
            switch (statID) {
                casilla 110:
                casilla 139:
                casilla 605:
                casilla 614:
                    String min = stats[1];
                    String max = stats[2];
                    String jet = stats[4];
                    String args = min + ";" + max + ";-1;-1;0;" + jet;
                    Effets.add(new SpellEffect(statID, args, 0, -1));
                    break;
            }
        }
        return Effets;
    }*/

    fun getMimibiote(): Int {
        return mimibiote
    }

    fun setMimibiote(mimibiote: Int) {
        this.mimibiote = mimibiote
        this.setModification()
    }

    fun setId(): Long {
        this.guid = Database.getStatics().objectData.getNextId()
        return this.getGuid()
    }

    fun getPuit(): Int {
        return this.puit
    }

    fun setPuit(puit: Int) {
        this.puit = puit
    }

    fun getObvijevanPos(): Int {
        return obvijevanPos
    }

    fun setObvijevanPos(pos: Int) {
        obvijevanPos = pos
        this.setModification()
    }

    fun getObvijevanLook(): Int {
        return obvijevanLook
    }

    fun setObvijevanLook(look: Int) {
        obvijevanLook = look
        this.setModification()
    }

    fun setObvijevanId(id: Int) {
        this.obvijevanId = id
    }

    fun getObvijevanId(): Int {
        return this.obvijevanId
    }

    fun setModification() {
        if (this.modification.toInt() == -1) {
            this.modification = 1
        }
    }

    fun stringObjetoConGuino(): String {
        val str = StringBuilder()
        try {
            str.append(java.lang.Long.toHexString(guid)).append("~")
                    .append(Integer.toHexString(getTemplate().getId())).append("~").append(
                    Integer.toHexString(quantity))
                    .append("~")
            if (position == Constant.ITEM_POS_NO_EQUIPED)
                str.append("")
            else {
                str.append(Integer.toHexString(position))
            }
            str.append("~").append(parseStatsString()).append("~").append(getTemplate().getPrice() / 10)
            str.append(";")
        } catch (e: Exception) {
            //System.out.println("OBJETO BUG stringObjetoConGuiño " + guid + " Exception: " + e.toString());
        }
        return str.toString()
    }

    fun parseStringToStats(strStats: String, save: Boolean) {
        if (World.uncheckedCast<Any?>(this.template) != null && (this.template.getId() == 7010 || this.template.getId() == 10417 || this.template.getId() == 10418)) return
        if (ArrayUtils.contains(Constant.SPIRITGEMID, this.template.getId())) return

        val statsToOrder = StringBuilder() // for fm
        val isFirst = true // for fm

        var dj1 = ""
        if (!strStats.equals("", ignoreCase = true)) {
            for (split in strStats.javaSplit(",")) {
                // Transport-only V1 metadata is never un efecto, stat or persistence fuente.
                if (split.regionMatches(0, "f186#", 0, 5, ignoreCase = true)) continue

                try {
                    if (split.equals("", ignoreCase = true))
                        continue
                    if (split.substring(0, 3).equals("325", ignoreCase = true) && (this.getTemplate().getId() == 10207 || this.getTemplate().getId() == 10601)) {
                        txtStat.put(Constant.STATS_DATE, split.substring(3) + "")
                        continue
                    }

                    if (split.substring(0, 3).equals("3dc", ignoreCase = true)) {// Si es una runa de firma crea
                        txtStat.put(Constant.STATS_SIGNATURE, split.javaSplit("#")[4])
                        continue
                    }
                    if (split.substring(0, 3).equals("3d9", ignoreCase = true)) {// Si es una runa de firma modificado
                        txtStat.put(Constant.STATS_CHANGE_BY, split.javaSplit("#")[4])
                        continue
                    }

                    val stats = split.javaSplit("#")
                    // DEMONIS_INVALID_STAT_ID_GUARD_1539
                    // Los anciennes donnees pueden contener ffffffff como identificador sentinelle (-1).
                    // Este token no corresponde a un identificador de estadística Dofus válido y debe ser ignora.
                    if (stats.isEmpty() || stats[0].trim().isEmpty() || stats[0].equals("ffffffff", ignoreCase = true)) {
                        continue
                    }
                    var id = Integer.parseInt(stats[0], 16)

                    // Class modifiers are fixed by the template, not ordinary or textual stats.
                    // Reconstructed below when serializing, including existing damaged objetos.
                    if (EffectConstant.IS_SPELL_BOOST_EFFECT(id)) continue

                    if (id == Constant.STATS_PETS_DATE
                            && this.getTemplate().getType() == Constant.ITEM_TYPE_CERTIFICAT_CHANIL) {
                        txtStat.put(id, split.substring(3))
                        continue
                    }
                    if (id == Constant.STATS_PETS_PDV || id == Constant.STATS_PETS_POIDS) {
                        if (stats[3].contains("1d")) {
                            txtStat.put(id, stats[3].substring(0, 2))
                        } else {
                            txtStat.put(id, stats[3])
                        }
                        continue
                    }
                    if (id == Constant.STATS_CHANGE_BY || id == Constant.STATS_NAME_TRAQUE || id == Constant.STATS_OWNER_1) {
                        txtStat.put(id, stats[4])
                        continue
                    }
                    if (id == Constant.STATS_GRADE_TRAQUE || id == Constant.STATS_ALIGNEMENT_TRAQUE || id == Constant.STATS_NIVEAU_TRAQUE) {
                        txtStat.put(id, stats[3])
                        continue
                    }
                    if (id == Constant.STATS_PETS_SOUL) {
                        soulStat.put(Integer.parseInt(stats[1], 16), Integer.parseInt(stats[3], 16)) // put(id_monstre, nombre_tué)
                        continue
                    }
                    if (id == Constant.STATS_NAME_DJ) {
                        dj1 += (if (dj1.isNotEmpty()) "," else "") + stats[3]
                        txtStat.put(Constant.STATS_NAME_DJ, dj1)
                        continue
                    }
                    if (id == Constant.COMPATIBLE_AVEC) {
                        txtStat.put(Constant.COMPATIBLE_AVEC, stats[4])
                        continue
                    }

                    if (id == 997 || id == 996) {
                        txtStat.put(id, stats[4])
                        continue
                    }
                    if (World.uncheckedCast<Any?>(this.template) != null && this.template.getId() == 77 && id == Constant.STATS_PETS_DATE) {
                        txtStat.put(id, split.substring(3))
                        continue
                    }
                    if (id == Constant.STATS_DATE) {
                        txtStat.put(id, stats[3])
                        continue
                    }
                    if (id == Constant.APPARAT_ITEM) {
                        txtStat.put(id, stats[3])
                        continue
                    }
                    if (id == Constant.APPARAT_NAME) {
                        txtStat.put(id, stats[3])
                        continue
                    }
                    if (id == Constant.STATS_PETS_DATE && split.startsWith(Integer.toHexString(Constant.STATS_PETS_DATE) + "#")) {
                        // El efecto 808 contiene año, mes/día y hora/minuto en sus parámetros hexadecimales.
                        txtStat.put(id, split.substring(Integer.toHexString(id).length))
                        continue
                    }

                    // Aquí se conocen los stats de consumibles
                    var follow1 = true
                    when (id) {
                        EffectConstant.STATS_ADD_VIE, // Ahhh eso por eso este cura (género el pan etc)
                        EffectConstant.STATS_ADD_ENERGIE, // Ahhh eso por eso el energie (género el pan etc)
                        EffectConstant.STATS_ADD_XP, // Pergamino XP
                        EffectConstant.STATS_ADD_XPJOB -> {
                            // Pergamino XP OFICIO
                            val min = stats[1]
                            val max = stats[2]
                            val args3 = stats[3]
                            var jet = ""
                            if (stats.size >= 5)
                                jet = stats[4]
                            val args = min + ";" + max + ";" + args3 + ";" + jet
                            effects.add(Effect(id, args, 0, -1, true))
                            follow1 = false
                        }
                    }
                    if (!follow1) {
                        continue
                    }
                    //Si stats con Texto (Firma, apartenance, etc)//FIXME Eso es de la mierda
                    if (id != Constant.STATS_RESIST && (id < 970 || id > 975) && (stats[3] != "" && (stats[3] != "0" || id == Constant.STATS_PETS_DATE || id == Constant.STATS_PETS_PDV || id == Constant.STATS_PETS_POIDS || id == Constant.STATS_PETS_EPO || id == Constant.STATS_PETS_REPAS))) {//Si el stats no es vacío y (no es égale é 0 o es de tipo mascota)
                        if (!(this.getTemplate().getType() == Constant.ITEM_TYPE_CERTIFICAT_CHANIL && id == Constant.STATS_PETS_DATE)) {

                            txtStat.put(id, stats[3])
                            continue
                        }
                    }
                    if (id == Constant.STATS_RESIST && World.uncheckedCast<Any?>(this.getTemplate()) != null && this.getTemplate().getType() == 93) {
                        txtStat.put(id, stats[4])
                        continue
                    }
                    if (id == Constant.STATS_RESIST) {
                        txtStat.put(id, stats[4])
                        continue
                    }

                    if (id >= 281 && id <= 294) {
                        val jet = Integer.parseInt(stats[1], 16)
                        this.stats.addOneStat(id, jet)
                        continue
                    }



                    if (id >= 970 && id <= 975) {
                        // Los efectos de objeto vivant su transmitido en hexadécimal por el protocolo Dofus.
                        val livingValue = if (stats.size > 3 && stats[3].isNotEmpty())
                            Integer.parseInt(stats[3], 16)
                        else
                            0

                        if (id == Constant.OBVIJEVANT_SKIN) {
                            setObvijevanLook(livingValue)
                        } else if (id == Constant.OBVIJEVANT_TYPE) {
                            setObvijevanPos(livingValue)
                        } else if (id == 970) {
                            setObvijevanId(livingValue)
                        }

                        // Una única representación interno evita los duplicados Stats/txtStats a la guarda.
                        txtStat.remove(id)
                        this.stats.addOneStat(id, livingValue)
                        continue
                    }


                    var follow2 = true
                    for (a in Constant.ARMES_EFFECT_IDS) {
                        if (a == id) {
                            var min = 0
                            var max = 0
                            try {
                                min = Integer.parseInt(stats[1], 16)
                                max = Integer.parseInt(stats[2], 16)
                            } catch (e: Exception) {
                                min = Integer.parseInt(stats[1])
                                max = Integer.parseInt(stats[2])
                            }
                            val jet = stats[4]

                            val weaponType = this.getTemplate().getType()
                            val weaponId = this.getTemplate().getId()

                            effects.add(Effect(id, weaponId, weaponType, jet, min, max))
                            follow2 = false
                        }
                    }

                    if (!follow2)
                        continue//Si era un efecto Actif de arma o una firma

                    var statsString = stats[0]

                    // Gestión de daños raros
                    var statMax = JobAction.getStatBaseMaxLegendaire(this.template, statsString)

                    /*if(this.getTemplate().getType() == Constant.ITEM_TYPE_FAMILIER){
                            Pet pets = World.world.getPets(this.template.getId() );
                            statMax = pets.getMax();
                            if (statMax < Integer.parseInt(stats[1], 16) && this.getTemplate().getId() != 6894) {
                                txtStats.put(Constant.STATS_CHANGE_BY, "Arwase [corregido]");
                                this.stats.addOneStat(id, statMax);
                                this.setModification();
                            }
                            else{
                                this.stats.addOneStat(id, Integer.parseInt(stats[1], 16) );
                            }
                    }*/
                    if (this.getTemplate().getType() == Constant.ITEM_TYPE_FAMILIER) {

                        val pets = World.world.getPets(this.getTemplate().getId())
                        val petentry = World.world.getPetsEntry(this.getGuid())
                        statMax = pets!!.max
                        val poid = Formulas.getWeightByStat(id)
                        if (statMax < Math.round(poid * (Integer.parseInt(stats[1], 16))) && this.getTemplate().getId() != 6894) {
                            txtStat.put(Constant.STATS_CHANGE_BY, "Arwase [corregido]")
                            this.stats.addOneStat(id, Math.round(statMax / poid).toInt())
                            this.setModification()
                        } else {
                            this.stats.addOneStat(id, Integer.parseInt(stats[1], 16))
                        }
                    }

                    if (statMax == 0 && statsString == "70") {
                        statsString = "79"
                        statMax = JobAction.getStatBaseMaxLegendaire(this.template, statsString)
                        id = 121
                    }

                    if (statMax == 0 && statsString == "79") {
                        statsString = "70"
                        statMax = JobAction.getStatBaseMaxLegendaire(this.template, statsString)
                        id = 112
                    }

                    val poidmax = 151
                    val poiduni = JobAction.getPwrPerEffet(id)
                    var poidligne = 0
                    try {
                        poidligne = Math.round(Integer.parseInt(stats[1], 16) * poiduni).toInt()
                    } catch (e: Exception) {
                        poidligne = 0
                    }

                    if (this.getTemplate().getType() == Constant.ITEM_TYPE_CERTIF_MONTURE || this.getTemplate().getType() == Constant.ITEM_TYPE_DRAGODINDE) {
                        if (id == Constant.STATS_DD_ID) {
                            this.stats.addOneStat(id, java.lang.Long.parseLong(stats[1], 16).toInt())
                            continue
                        }
                        //
                    }


                    if (this.getTemplate().getType() != Constant.ITEM_TYPE_FAMILIER && this.getTemplate().getType() != Constant.ITEM_TYPE_FANTOME_FAMILIER && this.getTemplate().getType() != Constant.ITEM_TYPE_CERTIFICAT_CHANIL) {
                        if (poidligne <= poidmax) {
                            try {
                                this.stats.addOneStat(id, Integer.parseInt(stats[1], 16))
                            } catch (e: Exception) {
                                //e.printStackTrace();
                                this.setModification()
                                log.info("Stats id = " + id + " la valeur " + stats[1] + " por eso bug objeto " + this.getTemplate().getName() + " guid " + this.getGuid())
                                continue
                            }
                        } else {
                            if (statMax >= Integer.parseInt(stats[1], 16)) {
                                this.stats.addOneStat(id, Integer.parseInt(stats[1], 16))
                            } else {
                                this.stats.addOneStat(id, statMax)

                                log.info("[" + this.getGuid() + "]" + "!! Item illégal :" + this.template.getName() + " Stat " + id + " valeur " + Integer.parseInt(stats[1], 16) + " Entonces línea a " + poidligne + " aunque máx " + statMax)
                                this.txtStat.put(Constant.STATS_CHANGE_BY, "Arwase [Correction]")
                                this.setModification()
                            }
                        }
                    } else {
                        if (this.getTemplate().getType() != Constant.ITEM_TYPE_FAMILIER) {
                            this.stats.addOneStat(id, Integer.parseInt(stats[1], 16))
                        }
                    }
                } catch (e: Exception) {
                    log.error("Error en parseStringToStats", e)
                    log.info("{}", this.getTemplate().getName() + " Stat no gestionada " + strStats)
                }
            }
        }

        val stringOrder = statsToOrder.toString()

        if (stringOrder.isNotEmpty()) {
            for (stat in Formulas.sortStatsByOrder(stringOrder).javaSplit(",")) {
                val split = stat.javaSplit("#")
                val id = Integer.parseInt(split[0], 16)
                val value = Integer.parseInt(split[1], 16)
                this.stats.addOneStat(id, value)
            }
        }

        if (save) {
            this.setModification()
            // Upstream 1.8.102 (GameObject.java:565-566): hydration loads the state just after
            // construction, never flush a transient blank.
            if (!feature.runeshield.RuneShieldSystem.isRuneShield(template) || runeShieldState.isNotEmpty())
                Database.getStatics().objectData.update(this)
        }
    }

    fun addTxtStat(id: Int, stringName: String) {
        this.txtStat.put(id, stringName)
        //this.setModification();
    }

    private fun getStatsClass() {
        for (s in this.getTemplate().getStrTemplate().javaSplit(",")) {
            if (s.isEmpty()) continue
            val stats = s.javaSplit("#")
            val statID = Integer.parseInt(stats[0], 16)
            if (statID < EffectConstant.STATS_SPELL_ADD_PO || statID > EffectConstant.STATS_SPELL_REM_PO)
                continue
            this.sortStats.add(s)
        }
    }

    fun getTraquedName(): String? {
        for (entry in txtStat.entries) {
            if (Integer.toHexString(entry.key).compareTo("3dd") == 0) {
                return entry.value
            }
        }
        return null
    }

    fun getStats(): Stats {
        return stats
    }

    fun setStats(SS: Stats) {
        stats = SS
        this.setModification()
    }

    fun stringObjectMimibiote(): String {
        val str = StringBuilder(java.lang.Long.toHexString(this.guid)
                + "~" + Integer.toHexString(getTemplate().getId())
                + "~" + Integer.toHexString(getQuantity()) + "~"
                + (if (getPosition() == -1) "" else Integer.toHexString(getPosition()) + "~"
                + this.parseStatsString()))

        return str.toString()
    }

    fun getQuantity(): Int {
        return quantity
    }

    fun setQuantity(quantity: Int) {
        this.quantity = quantity
    }

    fun getPosition(): Int {
        return position
    }

    /** Publish an exact rune debit already committed with its receipt. No SQL. Upstream 1.8.102 (GameObject.java:747-753). */
    fun publishRunicDebit(expected: Int, consumed: Int) {
        feature.frigost.quests.QuestPersistenceFence.assertExclusive()
        check(!(_quantity != expected || consumed <= 0 || consumed > _quantity || _position != -1
                || !feature.frigost.quests.QuestPersistenceFence.objectAllowed(guid, this))) { "Runic debit publication mismatch" }
        _quantity -= consumed; setModification()
    }

    /** Publish the exacto estado already committed by the HDV settlement. No SQL. */
    fun publishHdvState(quantity: Int, position: Int) {
        feature.frigost.quests.QuestPersistenceFence.assertExclusive()
        if (quantity <= 0 || quantity >= 100000) throw IllegalArgumentException("HDV quantity")
        this.quantity = quantity; this.position = position; this.setModification()
    }

    /** Publication mémoire d'une migration de pierre déjà confirmée en SQL (upstream 1.8.102, GameObject.java:773). */
    fun publishSoulPosition(expected: Int, destination: Int) {
        feature.frigost.quests.QuestPersistenceFence.assertExclusive()
        require(this._position == expected && expected == 1 && (destination == 17 || destination == -1)
                && this.template.getType() == 83) { "Soul position publication" }
        // Escritura directa del campo, como el Java: el SQL ya está confirmado (migrateSoulPosition).
        this._position = destination
        this.setModification()
    }

    fun setPosition(position: Int) {
        this.position = position
    }

    open fun getTemplate(): ObjectTemplate {
        return template
    }

    fun setTemplate(Tid: Int) {
        this.template = World.world.getObjTemplate(Tid)!!
        Database.getStatics().objectData.update(this)
        this.setModification()
    }

    fun getGuid(): Long {
        return guid
    }

    fun setGuid(guid: Long) {
        this.guid = guid
    }

    fun getSoulStat(): MutableMap<Int, Int> {
        return soulStat
    }

    fun getTxtStat(): MutableMap<Int, String> {
        return this.txtStat
    }

    fun CopyTxtStat(): MutableMap<Int, String> {
        val effetText: MutableMap<Int, String> = HashMap()
        for (entry in this.txtStat.entries) {
            effetText.put(entry.key,
                    entry.value)
        }
        return effetText
    }

    fun CopyEffectStat(): ArrayList<Effect> {
        val effectsCac = ArrayList<Effect>()
        for (test in this.getEffects()) {
            when (test.getEffectID()) {
                EffectConstant.STATS_ADD_VIE, // Ahhh eso por eso este cura (género el pan etc)
                EffectConstant.STATS_ADD_ENERGIE, // Ahhh eso por eso el energie (género el pan etc)
                EffectConstant.STATS_ADD_XP, // Pergamino XP
                EffectConstant.STATS_ADD_XPJOB -> {
                    // Pergamino XP OFICIO
                    val min = test.args1
                    val max = test.args2
                    val args3 = test.args3
                    var jet = ""
                    if (test.jet != null)
                        jet = test.jet!!

                    val args = min.toString() + ";" + max + ";" + args3 + ";" + jet
                    effectsCac.add(Effect(test.getEffectID(), args, 0, -1, false))
                }
                else -> {
                    val iddd = test.getEffectID()
                    val newmin = test.args1
                    val newmax = test.args2
                    val newjet = test.jet
                    val neWweaponType = this.getTemplate().getType()
                    val neWweaponId = this.getTemplate().getId()
                    effectsCac.add(Effect(iddd, neWweaponId, neWweaponType, newjet!!, newmin, newmax))
                }
            }

        }
        return effectsCac
    }

    fun setMountStats(player: Player, mount: Mount?, castrated: Boolean): Mount {
        var mount = mount
        if (mount == null)
            mount = Mount(Constant.getMountColorByParchoTemplate(this.getTemplate().getId()), player.getId(), false)
        if (castrated) mount.setCastrated()

        this.clearStats()

        // El certificado refleja los características réelles de la Mount al moment de su création.
        // Los bonus su copiés antes del enlace STATS_DD_ID a fin de conservar un cartelería cohérent en el inventario y en HDV.
        if (mount.getStats() != null) {
            for (stat in mount.getStats().getMap().entries) {
                if (stat.value != 0)
                    this.getStats().addOneStat(stat.key, stat.value)
            }
        }

        this.getStats().addOneStat(Constant.STATS_DD_ID, -mount.getId())
        this.getTxtStat().put(Constant.STATS_DD_OWNER, player.getName())
        this.getTxtStat().put(Constant.STATS_DD_NAME, mount.getName())
        this.setModification()
        return mount
    }

    fun attachToPlayer(player: Player) {
        this.getTxtStat().put(Constant.STATS_OWNER_1, player.getName())
        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, this)
        this.setModification()
        Database.getStatics().objectData.update(this)
    }

    fun dettachToPlayer(player: Player) {
        this.getTxtStat().remove(Constant.STATS_OWNER_1)
        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, this)
        this.setModification()
        Database.getStatics().objectData.update(this)
    }

    fun isAttach(): Boolean {
        if (feature.frigost.quests.QuestPersonalItems.personal(this)) return true

        val ok = this.getTxtStat().containsKey(Constant.STATS_OWNER_1)

        if (ok) {
            val player = World.world.getPlayerByName(this.getTxtStat()[Constant.STATS_OWNER_1] ?: return false)
            if (player != null) player.send("BN")
        }

        return ok

    }

    fun parseItem(): String {
        val posi = if (position == Constant.ITEM_POS_NO_EQUIPED) "" else Integer.toHexString(position)
        return java.lang.Long.toHexString(guid) + "~" +
                Integer.toHexString(template.getId()) + "~" +
                Integer.toHexString(quantity) + "~" + posi + "~" +
                parseStatsString() + "~" +
                rarity + feature.runeshield.RuneShieldSystem.clientMetadata(this) + ";"
    }

    fun parseItemNormal(): String {
        val posi = if (position == Constant.ITEM_POS_NO_EQUIPED) "" else Integer.toHexString(position)
        return guid.toString() + "~" +
                template.getId() + "~" +
                quantity + "~" + posi + "~" +
                parseStatsString() + "~" +
                rarity + ";"
    }

    fun getParamStatTexto(stat: Int, parametro: Int): String {
        try {
            val s = getTxtStat()[stat]
            if (!s!!.isEmpty()) {
                if (s.javaSplit("#").size > parametro - 1) {
                    return s.javaSplit("#")[parametro - 1]
                }
            }
        } catch (ignored: Exception) {
        }
        return ""
    }

    open fun parseStatsString(): String {
        val nativeStats = parseNativeStatsString()
        if (!feature.runeshield.RuneShieldSystem.isRuneShield(getTemplate()) && feature.rarity.ItemRarity.TYPES.contains(getTemplate().getType()))
            return nativeStats + (if (nativeStats.isEmpty()) "" else ",") + "f186#" + Integer.toHexString(feature.rarity.ItemRarity.COMMON + feature.rarity.ItemRarity.tier(rarity)) + "#0#0#0d0+0"
        return nativeStats
    }

    /** Five perfect stones have an empty server template. Values verified against
     * the active itemstats_fr_1154 catalog (705); quest stone 9718 is NOT inferred.
     * Existing nonempty templates and all rolled/text stats remain unchanged.
     * Upstream 1.8.102 (GameObject.java:941-956). */
    private fun soulStoneCaptureWire(): String {
        val wire = getTemplate().getStrTemplate()
        if (!wire.isEmpty()) return wire
        val maximum = when (getTemplate().getId()) {
            9686 -> 50
            9687 -> 100
            9688 -> 150
            9689 -> 250
            9690 -> 1000
            else -> return wire
        }
        return "2c1#64#0#" + Integer.toHexString(maximum)
    }

    private fun parseNativeStatsString(): String {
        if (getTemplate().getType() == Constant.ITEM_TYPE_PIERRE_AME) //Si es una piedra de º vacío
            return soulStoneCaptureWire()

        var stats = StringBuilder()
        var isFirst = true

        // Efecto de arma en primero en general
        if (World.uncheckedCast<Any?>(effects) != null) {
            for (SE in effects) {
                if (!isFirst)
                    stats.append(",")

                try {
                    when (SE.getEffectID()) {
                        //casilla EffectConstant.STATS_ADD_XPJOB: // Pk es el único caso diferente, a étudier
                        //    stats.append(Integer.toHexString(SE.getEffectID())).append("#").append(Integer.toHexString(SE.getArgs1())).append("#").append(Integer.toHexString(SE.getArgs2())).append("#").append(Integer.toHexString(SE.getArgs3()));

                        //   break;
                        else -> {
                            if (SE.jet !== "" && SE.jet != null) {
                                if (SE.args3 == 0)
                                    stats.append(Integer.toHexString(SE.getEffectID())).append("#").append(Integer.toHexString(SE.args1)).append("#").append(Integer.toHexString(SE.args2)).append("#").append(0).append("#").append(SE.jet)
                                else
                                    stats.append(Integer.toHexString(SE.getEffectID())).append("#").append(Integer.toHexString(SE.args1)).append("#").append(Integer.toHexString(SE.args2)).append("#").append(Integer.toHexString(SE.args3)).append("#").append(SE.jet)
                            } else {
                                stats.append(Integer.toHexString(SE.getEffectID())).append("#").append(Integer.toHexString(SE.args1)).append("#").append(Integer.toHexString(SE.args2)).append("#").append(Integer.toHexString(SE.args3))
                            }
                        }
                    }
                } catch (e: Exception) {
                    log.error("Error en parseNativeStatsString", e)
                    continue
                }
                isFirst = false
            }
        }

        // Stats de texto en second
        if (World.uncheckedCast<Any?>(txtStat) != null) {
            for (entry in txtStat.entries) {
                if (!isFirst)
                    stats.append(",")
                if (template.getType() == 77 || template.getType() == 90) {
                    if (entry.key == Constant.STATS_PETS_PDV)
                        stats.append(Integer.toHexString(entry.key)).append("#").append(entry.value).append("#0#").append(entry.value)
                    if (entry.key == Constant.STATS_PETS_EPO)
                        stats.append(Integer.toHexString(entry.key)).append("#").append(entry.value).append("#0#").append(entry.value)
                    if (entry.key == Constant.STATS_PETS_REPAS)
                        stats.append(Integer.toHexString(entry.key)).append("#").append(entry.value).append("#0#").append(entry.value)
                    if (entry.key == Constant.STATS_PETS_POIDS) {
                        var corpu = 0
                        var corpulence = 0
                        val c = entry.value
                        if (c != null && !c.equals("", ignoreCase = true)) {
                            try {
                                corpulence = Integer.parseInt(c)
                            } catch (e: Exception) {
                                log.error("Error en parseNativeStatsString", e)
                            }
                        }
                        if (corpulence != 0)
                            corpu = 7
                        stats.append(Integer.toHexString(entry.key)).append("#").append(Integer.toHexString(corpu)).append("#").append(if (corpulence > 0) corpu else 0).append("#").append(Integer.toHexString(corpu))
                    }
                    if (entry.key == Constant.STATS_PETS_DATE && template.getType() == 77) {
                        if (entry.value.contains("#"))
                            stats.append(Integer.toHexString(entry.key)).append(entry.value)
                        else {
                            stats.append(Integer.toHexString(entry.key)).append(Formulas.convertToDate(java.lang.Long.parseLong(entry.value)))
                            // System.out.println("date " + Formulas.convertToDate(Long.parseLong(entry.getValue())) + " " + Integer.toHexString(entry.getKey()));
                        }
                    }
                } else if (entry.key == Constant.APPARAT_ITEM) {
                    stats.append(Integer.toHexString(entry.key)).append("#0#0#").append(Integer.toHexString(Integer.parseInt(entry.value)))
                } else if (entry.key == Constant.APPARAT_NAME) {
                    stats.append(Integer.toHexString(entry.key)).append("#0#0#").append(entry.value)
                } else if (entry.key >= 970 && entry.key <= 975) {
                    val value = Integer.parseInt(entry.value)
                    val statid = entry.key
                    val livingValue = Integer.toHexString(value)
                    stats.append(Integer.toHexString(statid)).append("#0#0#").append(livingValue)
                    if (statid == 973) setObvijevanPos(value)
                    if (statid == 972) setObvijevanLook(value)
                    if (statid == 970) setObvijevanId(value)
                } else if (entry.key == Constant.STATS_CHANGE_BY || entry.key == Constant.STATS_NAME_TRAQUE || entry.key == Constant.STATS_OWNER_1) {
                    stats.append(Integer.toHexString(entry.key)).append("#0#0#0#").append(entry.value)
                } else if (entry.key == Constant.STATS_GRADE_TRAQUE || entry.key == Constant.STATS_ALIGNEMENT_TRAQUE || entry.key == Constant.STATS_NIVEAU_TRAQUE) {
                    stats.append(Integer.toHexString(entry.key)).append("#0#0#").append(entry.value).append("#0")
                } else if (entry.key == Constant.STATS_NAME_DJ) {
                    if (entry.value == "0d0+0")
                        continue
                    for (i in entry.value.javaSplit(",")) {
                        stats.append(",").append(Integer.toHexString(entry.key)).append("#0#0#").append(i)
                    }
                    continue
                } else if (entry.key == Constant.STATS_PETS_DATE && hasObvijevanStats()) {
                    if (entry.value.contains("#"))
                        stats.append(Integer.toHexString(entry.key)).append(entry.value)
                    else
                        stats.append(Integer.toHexString(entry.key)).append(Formulas.convertToDate(java.lang.Long.parseLong(entry.value)))
                } else if (entry.key == Constant.STATS_DATE) {
                    val item = entry.value
                    if (item.contains("#")) {
                        val date = item.javaSplit("#")[3]
                        if (date != null && !date.equals("", ignoreCase = true))
                            stats.append(Integer.toHexString(entry.key)).append(Formulas.convertToDate(java.lang.Long.parseLong(date)))
                    } else
                        stats.append(Integer.toHexString(entry.key)).append(Formulas.convertToDate(java.lang.Long.parseLong(item)))
                } else if (entry.key == Constant.CAPTURE_MONSTRE || entry.key == Constant.CAPTURE_MONSTRE1 || entry.key == Constant.CAPTURE_MONSTRE2) {
                    stats.append(Integer.toHexString(entry.key)).append("#0#0#").append(entry.value)
                } else if (entry.key == Constant.STATS_PETS_PDV
                        || entry.key == Constant.STATS_PETS_POIDS
                        || entry.key == Constant.STATS_PETS_DATE
                        || entry.key == Constant.STATS_PETS_REPAS) {
                    val p = World.world.getPetsEntry(this.getGuid())
                    if (World.uncheckedCast<Any?>(p) == null) {
                        if (entry.key == Constant.STATS_PETS_PDV)
                            stats.append(Integer.toHexString(entry.key)).append("#").append("a").append("#0#a")
                        if (entry.key == Constant.STATS_PETS_POIDS)
                            stats.append(Integer.toHexString(entry.key)).append("#").append("0").append("#0#0")
                        if (entry.key == Constant.STATS_PETS_DATE)
                            stats.append(Integer.toHexString(entry.key)).append("#").append("0").append("#0#0")
                        if (entry.key == Constant.STATS_PETS_REPAS)
                            stats.append(Integer.toHexString(entry.key)).append("#").append("0").append("#0#0")
                    } else {
                        if (entry.key == Constant.STATS_PETS_PDV)
                            stats.append(Integer.toHexString(entry.key)).append("#").append(Integer.toHexString(p!!.pdv)).append("#0#").append(Integer.toHexString(p.pdv))
                        if (entry.key == Constant.STATS_PETS_POIDS)
                            stats.append(Integer.toHexString(entry.key)).append("#").append(Integer.toString(p!!.parseCorpulence())).append("#").append(if (p.corpulence > 0) p.parseCorpulence() else 0).append("#").append(Integer.toString(p.parseCorpulence()))
                        if (entry.key == Constant.STATS_PETS_DATE) {
                            stats.append(Integer.toHexString(entry.key)).append(p!!.parseLastEatDate())
                        }
                        if (entry.key == Constant.STATS_PETS_REPAS)
                            stats.append(Integer.toHexString(entry.key)).append("#").append(entry.value).append("#0#").append(entry.value)
                        if (p!!.isEupeoh
                                && entry.key == Constant.STATS_PETS_EPO)
                            stats.append(Integer.toHexString(entry.key)).append("#").append(Integer.toHexString(if (p.isEupeoh) 1 else 0)).append("#0#").append(Integer.toHexString(if (p.isEupeoh) 1 else 0))
                    }
                } else if (entry.key == Constant.STATS_RESIST && getTemplate().getType() == 93) {
                    stats.append(Integer.toHexString(entry.key)).append("#").append(Integer.toHexString(getResistanceMax(getTemplate().getStrTemplate()))).append("#").append(entry.value).append("#").append(Integer.toHexString(getResistanceMax(getTemplate().getStrTemplate())))
                } else if (entry.key == Constant.STATS_RESIST) {
                    stats.append(Integer.toHexString(entry.key)).append("#").append(Integer.toHexString(getResistanceMax(getTemplate().getStrTemplate()))).append("#").append(entry.value).append("#").append(Integer.toHexString(getResistanceMax(getTemplate().getStrTemplate())))
                } else {
                    stats.append(Integer.toHexString(entry.key)).append("#0#0#0#").append(entry.value)
                }
                isFirst = false
            }
        }

        // Stats de Piedra de ames
        if (World.uncheckedCast<Any?>(txtStat) != null) {
            for (entry in soulStat.entries) {
                if (!isFirst)
                    stats.append(",")

                if (this.getTemplate().getType() == 18)
                    stats.append(Integer.toHexString(Constant.STATS_PETS_SOUL)).append("#").append(Integer.toHexString(entry.key)).append("#").append("0").append("#").append(Integer.toHexString(entry.value))
                if (entry.key == Constant.STATS_NIVEAU)
                    stats.append(Integer.toHexString(Constant.STATS_NIVEAU)).append("#").append(Integer.toHexString(entry.key)).append("#").append("0").append("#").append(Integer.toHexString(entry.value))
                isFirst = false
            }
        }

        // Stats todo género otro
        if (World.uncheckedCast<Any?>(txtStat) != null) {
            for (entry in this.stats.getMap().entries) {

                val statID = entry.key
                // En el caso de un efecto de hechizo
                if (EffectConstant.IS_SPELL_BOOST_EFFECT(statID)) {
                    val modificable = template.getStrTemplate().javaSplit(",")
                    val cantMod = modificable.size
                    for (j in 0 until cantMod) {
                        val mod = modificable[j].javaSplit("#")
                        try {
                            Integer.parseInt(mod[0], 16)
                        } catch (e: Exception) {
                            continue
                        }
                        if (Integer.parseInt(mod[0], 16) == statID) {
                            val jet = "0d0+" + Integer.parseInt(mod[1], 16)
                            if (!isFirst) {
                                stats.append(",")
                            } else {
                                if (stats.isNotEmpty()) {
                                    stats = StringBuilder()
                                }
                            }
                            stats.append(mod[0]).append("#").append(mod[1]).append("#0#").append(mod[3]).append("#").append(jet)
                            isFirst = false
                        }
                    }
                } else {

                    if (!isFirst)
                        stats.append(",")
                    if (statID == 615) {
                        stats.append(Integer.toHexString(statID)).append("#0#0#").append(Integer.toHexString(entry.value))
                    } else if (statID >= 970 && statID <= 975) {
                        val jet = entry.value
                        stats.append(Integer.toHexString(statID)).append("#0#0#").append(Integer.toHexString(jet))
                        if (statID == 973)
                            setObvijevanPos(jet)
                        if (statID == 972)
                            setObvijevanLook(jet)
                        if (statID == 970)
                            setObvijevanId(jet)
                    } else if (statID == Constant.STATS_TURN) {
                        val jet = "0d0+" + entry.value
                        stats.append(Integer.toHexString(statID)).append("#")
                        stats.append("0#0#").append(Integer.toHexString(entry.value)).append("#").append(jet)
                    } else {
                        val jet = "0d0+" + entry.value
                        stats.append(Integer.toHexString(statID)).append("#")
                        stats.append(Integer.toHexString(entry.value)).append("#0#0#").append(jet)
                        isFirst = false
                    }
                }
            }
        }

        return withCanonicalClassEffects164(stats.toString())
    }

    fun parseStatsStringSansUserObvi(): String {
        if (getTemplate().getType() == 83) //Si es una piedra de º vacío
            return getTemplate().getStrTemplate()

        val stats = StringBuilder()
        var isFirst = true

        if (this is Fragment) {
            val fragment = this as Fragment
            for (couple in fragment.getRunes()) {
                stats.append(if (stats.toString().isEmpty()) couple.first else ";"
                        + couple.first).append(":").append(couple.second)
            }
            return stats.toString()
        }

        for (entry in txtStat.entries) {
            if (!isFirst)
                stats.append(",")
            if (template.getType() == 77) {
                if (entry.key == Constant.STATS_PETS_PDV)
                    stats.append(Integer.toHexString(entry.key)).append("#").append(entry.value).append("#0#").append(entry.value)
                if (entry.key == Constant.STATS_PETS_POIDS)
                    stats.append(Integer.toHexString(entry.key)).append("#").append(entry.value).append("#").append(entry.value).append("#").append(entry.value)
                if (entry.key == Constant.STATS_PETS_DATE) {
                    if (entry.value.contains("#")) {
                        stats.append(Integer.toHexString(entry.key)).append(entry.value)
                    } else {
                        stats.append(Integer.toHexString(entry.key)).append(Formulas.convertToDate(java.lang.Long.parseLong(entry.value)))
                    }
                }
                //stats.append(Integer.toHexString(entry.getKey())).append(Formulas.convertToDate(Long.parseLong(entry.getValue())));
            } else if (entry.key == Constant.STATS_PETS_DATE) {
                if (entry.value.contains("#"))
                    stats.append(Integer.toHexString(entry.key)).append(entry.value)
                else
                    stats.append(Integer.toHexString(entry.key)).append(Formulas.convertToDate(java.lang.Long.parseLong(entry.value)))
            } else if (entry.key == Constant.STATS_DATE) {
                if (entry.value.contains("#"))
                    stats.append(Integer.toHexString(entry.key)).append(entry.value)
                else
                    stats.append(Integer.toHexString(entry.key)).append("#0#0#").append(java.lang.Long.parseLong(entry.value))
            } else if (entry.key == Constant.STATS_CHANGE_BY || entry.key == Constant.STATS_NAME_TRAQUE || entry.key == Constant.STATS_OWNER_1) {
                stats.append(Integer.toHexString(entry.key)).append("#0#0#0#").append(entry.value)
            } else if (entry.key == Constant.STATS_GRADE_TRAQUE || entry.key == Constant.STATS_ALIGNEMENT_TRAQUE || entry.key == Constant.STATS_NIVEAU_TRAQUE) {
                stats.append(Integer.toHexString(entry.key)).append("#0#0#").append(entry.value).append("#0")
            } else if (entry.key == Constant.STATS_NAME_DJ) {
                for (i in entry.value.javaSplit(","))
                    stats.append(",").append(Integer.toHexString(entry.key)).append("#0#0#").append(i)
            } else if (entry.key == Constant.CAPTURE_MONSTRE) {
                stats.append(Integer.toHexString(entry.key)).append("#0#0#").append(entry.value)
            } else if (entry.key == Constant.APPARAT_ITEM) {
                stats.append(Integer.toHexString(entry.key)).append("#0#0#").append(entry.value)
            } else if (entry.key == Constant.APPARAT_NAME) {
                stats.append(Integer.toHexString(entry.key)).append("#0#0#").append(entry.value)
            } else if (entry.key >= 970 && entry.key <= 975) {
                continue
            } else if (entry.key == Constant.STATS_PETS_PDV
                    || entry.key == Constant.STATS_PETS_POIDS
                    || entry.key == Constant.STATS_PETS_DATE) {



                val p = World.world.getPetsEntry(this.getGuid())
                if (World.uncheckedCast<Any?>(p) == null) {
                    if (entry.key == Constant.STATS_PETS_PDV)
                        stats.append(Integer.toHexString(entry.key)).append("#").append("a").append("#0#a")
                    if (entry.key == Constant.STATS_PETS_POIDS)
                        stats.append(Integer.toHexString(entry.key)).append("#").append("0").append("#0#0")
                    if (entry.key == Constant.STATS_PETS_DATE) {
                        stats.append(Integer.toHexString(entry.key)).append("#").append("0").append("#0#0")
                        //System.out.println(" el objeto " + this.getGuid() + " : " + this.getTemplate().getName() );
                    }
                } else {
                    if (entry.key == Constant.STATS_PETS_PDV)
                        stats.append(Integer.toHexString(entry.key)).append("#").append(Integer.toHexString(p!!.pdv)).append("#0#").append(Integer.toHexString(p.pdv))
                    if (entry.key == Constant.STATS_PETS_POIDS)
                        stats.append(Integer.toHexString(entry.key)).append("#").append(p!!.parseCorpulence()).append("#").append(if (p.corpulence > 0) p.parseCorpulence() else 0).append("#").append(p.parseCorpulence())
                    if (entry.key == Constant.STATS_PETS_DATE) {
                        stats.append(Integer.toHexString(entry.key)).append(p!!.parseLastEatDate())
                    }
                    if (p!!.isEupeoh
                            && entry.key == Constant.STATS_PETS_EPO)
                        stats.append(Integer.toHexString(entry.key)).append("#").append(Integer.toHexString(if (p.isEupeoh) 1 else 0)).append("#0#").append(Integer.toHexString(if (p.isEupeoh) 1 else 0))
                }
            } else {
                stats.append(Integer.toHexString(entry.key)).append("#0#0#0#").append(entry.value)
            }
            isFirst = false
        }
        /*
         * if(isCertif && !db) return stats.toString();
         */

        for (SE in effects) {
            if (!isFirst)
                stats.append(",")

            try {
                when (SE.getEffectID()) {
                    //casilla EffectConstant.STATS_ADD_XPJOB: // Pk es el único caso diferente, a étudier
                    //stats.append(Integer.toHexString(SE.getEffectID())).append("#0#0#").append(Integer.toHexString(SE.getArgs1())).append("#").append(SE.getJet());
                    //stats.append(Integer.toHexString(SE.getEffectID())).append("#0#0#").append(Integer.toHexString(SE.getArgs1())).append("#").append(SE.getJet());
                    //stats.append(Integer.toHexString(SE.getEffectID())).append("#0#0#").append(Integer.toHexString(SE.getArgs1())).append("#").append(SE.getJet());
                    //break;

                    else -> {
                        if (SE.jet !== "" && SE.jet != null) {
                            if (SE.args3 == 0)
                                stats.append(Integer.toHexString(SE.getEffectID())).append("#").append(Integer.toHexString(SE.args1)).append("#").append(Integer.toHexString(SE.args2)).append("#").append(0).append("#").append(SE.jet)
                            else
                                stats.append(Integer.toHexString(SE.getEffectID())).append("#").append(Integer.toHexString(SE.args1)).append("#").append(Integer.toHexString(SE.args2)).append("#").append(Integer.toHexString(SE.args3)).append("#").append(SE.jet)
                        } else {
                            stats.append(Integer.toHexString(SE.getEffectID())).append("#").append(Integer.toHexString(SE.args1)).append("#").append(Integer.toHexString(SE.args2)).append("#").append(Integer.toHexString(SE.args3))
                        }
                    }
                }
            } catch (e: Exception) {
                log.error("Error en parseStatsStringSansUserObvi", e)
                continue
            }
            isFirst = false
        }
        for (entry in soulStat.entries) {
            if (!isFirst)
                stats.append(",")
            stats.append(Integer.toHexString(Constant.STATS_PETS_SOUL)).append("#").append(Integer.toHexString(entry.key)).append("#").append("0").append("#").append(Integer.toHexString(entry.value))
            isFirst = false
        }
        for (entry in this.stats.getMap().entries) {
            if (!isFirst)
                stats.append(",")

            if (entry.key == 615) {
                stats.append(Integer.toHexString(entry.key)).append("#0#0#").append(Integer.toHexString(entry.value))
            } else if (entry.key >= 970 && entry.key <= 975) {
                val livingValue = Integer.toHexString(entry.value)
                stats.append(Integer.toHexString(entry.key)).append('#').append(livingValue).append("#0#").append(livingValue)
            } else {
                val jet = "0d0+" + entry.value
                stats.append(Integer.toHexString(entry.key)).append("#").append(Integer.toHexString(entry.value))
                stats.append("#0#0#").append(jet)
            }
            isFirst = false
        }
        return withCanonicalClassEffects164(stats.toString())
    }

    private fun withCanonicalClassEffects164(serialized: String): String {
        if (World.uncheckedCast<Any?>(template) == null) { log.error("NPE-DEBUG null template guid=" + guid + " tplId?") ; return serialized }
        if (template.getSpellStatsTemplate().isEmpty()) return serialized
        val result = StringBuilder()
        for (line in serialized.javaSplit(",")) {
            if (line.isEmpty()) continue
            val effect = line.javaSplit("#")[0]
            try {
                if (EffectConstant.IS_SPELL_BOOST_EFFECT(Integer.parseInt(effect, 16))) continue
            } catch (ignored: NumberFormatException) {
            }
            if (result.isNotEmpty()) result.append(',')
            result.append(line)
        }
        for (line in LinkedHashSet(template.getSpellStatsTemplate())) {
            val fields = line.javaSplit("#")
            if (fields.size < 4) continue
            if (result.isNotEmpty()) result.append(',')
            result.append(fields[0]).append('#').append(fields[1]).append("#0#").append(fields[3]).append("#0d0+").append(Integer.parseInt(fields[1], 16))
        }
        return result.toString()
    }

    open fun parseToSave(): String? {
        return parseStatsStringSansUserObvi()
    }

    private fun hasObvijevanStats(): Boolean {
        for (statID in 970..975) {
            if (this.stats.getMap().containsKey(statID) || txtStat.containsKey(statID)) {
                return true
            }
        }
        return false
    }

    fun obvijevanOCO_Packet(pos: Int): String {
        var strPos = pos.toString()
        if (pos == -1)
            strPos = ""
        var upPacket = "OCO"
        upPacket = upPacket + java.lang.Long.toHexString(getGuid()) + "~"
        upPacket = upPacket + Integer.toHexString(getTemplate().getId()) + "~"
        upPacket = upPacket + Integer.toHexString(getQuantity()) + "~"
        upPacket = upPacket + strPos + "~"
        upPacket = upPacket + parseStatsString()
        this.setModification()
        return upPacket
    }

    fun obvijevanNourir(obj: GameObject?): Boolean {
        if (obj == null || World.uncheckedCast<Any?>(obj.getTemplate()) == null || World.uncheckedCast<Any?>(getTemplate()) == null) {
            return false
        }

        // Un objeto vivant desatado ya no ha el efecto 970 que identifie el objeto support asociado.
        // La nourriture debe également ser del mismo tipo que el equipamiento support, como el filtre natif del cliente.
        if (getObvijevanId() <= 0 || obj.getTemplate().getType() != getTemplate().getType()) {
            return false
        }

        val currentXp = this.stats.getMap().getOrDefault(974, 0)
        if (currentXp >= 500) {
            return false
        }

        // El ganancia atribuido corresponde a un tercio del nivel de la nourriture.
        // Una nourriture dando zéro XP es rechazada a fin de nunca e la destruir sin progression.
        val gain = obj.getTemplate().getLevel() / 3
        if (gain <= 0) {
            return false
        }

        val newXp = Math.min(500, currentXp + gain)
        if (newXp <= currentXp) {
            return false
        }

        this.stats.getMap().put(974, newXp)
        txtStat.remove(974)
        txtStat.put(Constant.STATS_PETS_DATE, Formulas.convertToDate(System.currentTimeMillis()))
        this.setModification()
        return true
    }

    fun obvijevanChangeStat(statID: Int, `val`: Int) {
        if (statID >= 970 && statID <= 975) {
            this.stats.getMap().put(statID, `val`)
            txtStat.remove(statID)
        } else {
            txtStat.put(statID, `val`.toString())
        }
        this.setModification()
    }

    fun removeAllObvijevanStats() {
        setObvijevanPos(0)
        setObvijevanId(0)
        setObvijevanLook(0)
        val StatsSansObvi = Stats()
        for (entry in this.stats.getMap().entries) {
            val statID = entry.key
            if ((statID == 970) || (statID == 971) || (statID == 972)
                    || (statID == 973) || (statID == 974) || (statID == 975))
                continue
            StatsSansObvi.addOneStat(statID, entry.value)
        }
        val newTxtStats: MutableMap<Int, String> = HashMap()
        for (entry in txtStat.entries) {
            val statID = entry.key
            if ((statID == 970) || (statID == 971) || (statID == 972)
                    || (statID == 973) || (statID == 974) || (statID == 975) || statID == Constant.STATS_PETS_DATE) {
                continue
            }
            newTxtStats.put(entry.key, entry.value)
        }
        txtStat = newTxtStats
        stats = StatsSansObvi
        this.setModification()
    }

    fun removeAll_ExepteObvijevanStats() {
        setObvijevanPos(0)

        val statsObvijevan = Stats()
        for (entry in this.stats.getMap().entries) {
            val statID = entry.key
            if (statID == 971 || statID == 972 || statID == 973 || statID == 974 || statID == 975) {
                statsObvijevan.addOneStat(statID, entry.value)
            }
        }

        val textStatsObvijevan: MutableMap<Int, String> = HashMap()
        if (txtStat.containsKey(Constant.STATS_PETS_DATE)) {
            textStatsObvijevan.put(Constant.STATS_PETS_DATE, txtStat[Constant.STATS_PETS_DATE]!!)
        }

        stats = statsObvijevan
        txtStat = textStatsObvijevan
        this.setModification()
    }

    fun getObvijevanStatsOnly(): String {
        val obj = getCloneObjet(this, 1)
        obj.removeAll_ExepteObvijevanStats()
        this.setModification()
        return obj.parseStatsStringSansUserObvi()
    }

    /* *********FM SYSTEM********* */

    fun generateNewStatsFromTemplate(statsTemplate: String?,
                                     useMax: Boolean): Stats {
        val itemStats = Stats(false, null)
        //Si stats Vides
        if (statsTemplate == null || statsTemplate == "")
            return itemStats

        val splitted = statsTemplate.javaSplit(",")
        for (s in splitted) {
            val stats = s.javaSplit("#")
            val statID = Integer.parseInt(stats[0], 16)
            var follow = true

            for (a in Constant.ARMES_EFFECT_IDS)
                //Si es un Efecto Actif
                if (a == statID)
                    follow = false
            if (!follow)
                continue//Si era un efecto Actif de arma

            var jet = ""
            var value = 1
            try {
                jet = stats[4]
                value = Formulas.getRandomJet(jet)
                if (useMax) {
                    try {
                        //se toma el tirada máx
                        val min = Integer.parseInt(stats[1], 16)
                        val max = Integer.parseInt(stats[2], 16)
                        value = min
                        if (max != 0)
                            value = max
                    } catch (e: Exception) {
                        log.error("Error en generateNewStatsFromTemplate", e)
                        value = Formulas.getRandomJet(jet)
                    }
                }
            } catch (e: Exception) {
                log.error("Error en generateNewStatsFromTemplate", e)
            }
            if (value > 0) {
                itemStats.addOneStat(statID, value)
            }
        }
        return itemStats
    }

    open fun getEffects(): ArrayList<Effect> {
        return effects
    }

    open fun getCritEffects(): ArrayList<Effect> {

        val effets = ArrayList<Effect>()
        for (SE in effects) {
            try {
                var boost = true
                for (i in Constant.NO_BOOST_CC_IDS)
                    if (i == SE.getEffectID())
                        boost = false

                //String[] infos = SE.getArgs().javaSplit(";");
                if (!boost) {
                    effets.add(SE)
                    continue
                }

                val min = SE.args1 + (if (boost) template.getBonusCC() else 0)
                val max = SE.args2 + (if (boost) template.getBonusCC() else 0)

                val jet = "1d" + (max - min + 1) + "+" + (min - 1)
                //String newArgs = Integer.toHexString(min)+";"+Integer.toHexString(max)+";-1;-1;0;"+jet;
                effets.add(Effect(SE.getEffectID(), template.getId(), template.getType(), jet, min, max))
            } catch (e: Exception) {
                log.error("Error en getCritEffects", e)
            }
        }
        return effets
    }

    fun clearStats() {
        //Se vacío el objeto de todos estos efectos
        stats = Stats()
        effects.clear()
        txtStat.clear()
        sortStats.clear()
        soulStat.clear()
        this.setModification()
    }

    fun refreshStatsObjet(newsStats: String) {
        parseStringToStats(newsStats, true)
        this.setModification()
    }

    fun getResistance(statsTemplate: String): Int {
        var Resistance = 0

        val splitted = statsTemplate.javaSplit(",")
        for (s in splitted) {
            val stats = s.javaSplit("#")
            if (Integer.parseInt(stats[0], 16) == Constant.STATS_RESIST) {
                Resistance = Integer.parseInt(stats[2], 16)
            }
        }
        return Resistance
    }

    fun getResistanceMax(statsTemplate: String): Int {
        var ResistanceMax = 0

        val splitted = statsTemplate.javaSplit(",")
        for (s in splitted) {
            val stats = s.javaSplit("#")
            if (Integer.parseInt(stats[0], 16) == Constant.STATS_RESIST) {
                ResistanceMax = Integer.parseInt(stats[1], 16)
            }
        }
        return ResistanceMax
    }


    fun getRandomValue(statsTemplate: String, statsId: Int): Int {
        if (statsTemplate == "")
            return 0

        val splitted = statsTemplate.javaSplit(",")
        val value = 0
        for (s in splitted) {
            val stats = s.javaSplit("#")
            val statID = Integer.parseInt(stats[0], 16)
            if (statID != statsId)
                continue
            try {
                val min = Integer.parseInt(stats[1], 16)
                val max = Integer.parseInt(stats[2], 16)
                if (max == -1 || max == 0)
                    return min
                if (max <= min)
                    return min

                val random = Random()
                return random.nextInt(max - min) + min

                //value = Formulas.getRandomJet(jet);
            } catch (e: Exception) {
                log.error("Error en getRandomValue", e)
                return Integer.parseInt(stats[1])
            }
        }
        return value
    }

    fun parseFMStatsString(statsstr: String, add: Int, negatif: Boolean): String {
        var stats = ""
        var isFirst = true
        for (SE in this.effects) {
            if (!isFirst)
                stats += ","
            try {
                stats += Integer.toHexString(SE.getEffectID()) + "#" + Integer.toHexString(SE.args1) + "#" + Integer.toHexString(SE.args2) + "#0#" + SE.jet
            } catch (e: Exception) {
                log.error("Error en parseFMStatsString", e)
                continue
            }
            isFirst = false
        }
        for (entry in this.stats.getMap().entries) {
            if (!isFirst)
                stats += ","

            if (entry.key < 970 || entry.key > 975) {
                if (Integer.toHexString(entry.key).compareTo(statsstr) == 0) {
                    var newstats = 0
                    if (negatif) {
                        newstats = entry.value - add
                        if (add < 1)
                            continue
                    } else {
                        newstats = entry.value + add
                    }
                    val jet = "0d0+$newstats"
                    stats += (Integer.toHexString(entry.key) + "#"
                            + Integer.toHexString(newstats) + "#0#0#"
                            + jet)
                } else {
                    val jet = "0d0+" + entry.value
                    stats += (Integer.toHexString(entry.key) + "#"
                            + Integer.toHexString(entry.value) + "#0#0#" + jet)
                }
            } else {
                stats += Integer.toHexString(entry.key) + "#0#0#" + entry.value
            }
            isFirst = false
        }
        for (entry in this.txtStat.entries) {
            if (!isFirst)
                stats += ","
            if (entry.key < 970 || entry.key > 975) {
                if (entry.key == Constant.APPARAT_ITEM || entry.key == Constant.APPARAT_NAME) {
                    stats += Integer.toHexString(entry.key) + "#0#0#" + entry.value
                } else {
                    stats += (Integer.toHexString(entry.key) + "#0#0#0#"
                            + entry.value)
                }
            } else {
                stats += Integer.toHexString(entry.key) + "#0#0#" + entry.value
            }
            isFirst = false
        }
        return stats
    }

    fun setNewStats(statsObjectFm: String, statsAdd: Int) {
        var statsObjectFm = statsObjectFm
        val ItemCurrentStats = viewActualStatsItem(this, statsObjectFm)
        var statsStr = ""
        val statStringObj = this.parseStatsString()
        var negative = false
        if (ItemCurrentStats.toInt() == 2) {
            if (statsObjectFm.compareTo("7b") == 0) {
                statsObjectFm = "98"
                negative = true
            }
            if (statsObjectFm.compareTo("77") == 0) {
                statsObjectFm = "9a"
                negative = true
            }
            if (statsObjectFm.compareTo("7e") == 0) {
                statsObjectFm = "9b"
                negative = true
            }
            if (statsObjectFm.compareTo("76") == 0) {
                statsObjectFm = "9d"
                negative = true
            }
            if (statsObjectFm.compareTo("7c") == 0) {
                statsObjectFm = "9c"
                negative = true
            }
            if (statsObjectFm.compareTo("7d") == 0) {
                statsObjectFm = "99"
                negative = true
            }
        }
        if (ItemCurrentStats.toInt() == 1 || ItemCurrentStats.toInt() == 2) {
            if (statStringObj.isEmpty()) {
                statsStr = (statsObjectFm + "#"
                        + Integer.toHexString(statsAdd) + "#0#0#0d0+"
                        + statsAdd)
                this.clearStats()
                this.refreshStatsObjet(statsStr)

            } else {
                statsStr = this.parseFMStatsString(statsObjectFm, statsAdd, negative)
                this.clearStats()
                this.refreshStatsObjet(statsStr)
            }
        } else {
            if (statStringObj.isEmpty()) {
                statsStr = (statsObjectFm + "#"
                        + Integer.toHexString(statsAdd) + "#0#0#0d0+"
                        + statsAdd)
                this.clearStats()
                this.refreshStatsObjet(statsStr)
            } else {
                statsStr = (this.parseFMStatsString(statsObjectFm, statsAdd, negative)
                        + ","
                        + statsObjectFm
                        + "#"
                        + Integer.toHexString(statsAdd)
                        + "#0#0#0d0+"
                        + statsAdd)
                this.clearStats()
                this.refreshStatsObjet(statsStr)
            }
        }
        this.setModification()
    }

    fun parseStringStatsEC_FM(obj: GameObject, poid: Double, carac: Int, player: Player): String { // Eso no es mal pero puede ser vori el tirada perdido en sea
        var stats = ""
        var first = false
        var perte = 0.0

        // Degat de arma no se debería se en soucier
        for (EH in obj.effects) {
            if (first)
                stats += ","

            try {
                stats += Integer.toHexString(EH.getEffectID()) + "#" + Integer.toHexString(EH.args1) + "#" + Integer.toHexString(EH.args2) + "#0#" + EH.jet
            } catch (e: Exception) {
                log.error("Error en parseStringStatsEC_FM", e)
                continue
            }
            first = true
        }

        val statsObj = java.util.HashMap(obj.stats.getMap())
        val keys = ArrayList(obj.stats.getMap().keys)
        Collections.shuffle(keys)
        var p = 0
        var key = 0

        // Se trie los stats
        if (keys.size > 1) {
            for (i0 in keys) // Se busca un OverFM
            {
                var i = i0
                if (i == 121) {
                    i = 112
                }

                if (i < 970 || i > 975) {
                    val value = statsObj[i]!!
                    if (this.isOverFm(i, value)) {
                        key = i
                        //System.out.println(value + " On est over" + i);
                        break
                    }
                    p++
                }
            }

            if (key > 0) // Se posición el OverFm en cabeza de lista para ser niqué
            {
                keys.removeAt(p)
                keys.add(p, keys[0])
                keys.removeAt(0)
                keys.add(0, key)
            }
        }

        // Se bucle pero faudrait gestionado la pérdida différemment género aleatorio una vez haber taper los OverFm/Exo
        for (i0 in keys) {
            var i = i0
            if (i == 121) {
                i = 112
            }

            var newstats = 0
            val statID = i
            val value = statsObj[i]!!

            if (perte >= poid || statID == carac) {
                newstats = value
            } else if ((statID == 152) || (statID == 154) || (statID == 155) // GESTIÓN DE STATS NEGATIVE, faudrait los hacer perder más en el idea
                    || (statID == 157) || (statID == 116) || (statID == 153)) {

                var a = (value * poid / 100.0).toFloat()

                if (a < 1.0f)
                    a = 1.0f

                val chute = value + a
                newstats = Math.floor(chute.toDouble()).toInt()

                if (newstats > JobAction.getBaseMaxJet(obj.getTemplate().getId(), Integer.toHexString(i)))
                    newstats = JobAction.getBaseMaxJet(obj.getTemplate().getId(), Integer.toHexString(i))

            } else {
                if ((statID == 127) || (statID == 101)) // Se ignora los REM PA REM PM
                    continue

                var chute: Float

                if (this.isOverFm(statID, value)) { // Gran expulsa en la gueulle de el over FM
                    chute = (value - value
                            * (poid - Math.floor(perte).toInt()) * 2 / 100.0).toFloat()
                } else {
                    chute = (value - value
                            * (poid - Math.floor(perte).toInt()) / 100.0).toFloat()
                }

                if ((chute / value.toFloat()) < 0.75) {
                    chute = value.toFloat() * 0.75f // No se puede perder más de 25% de una stat de un coup
                }

                chute = Math.floor(chute.toDouble()).toFloat()
                val chute2 = (value - chute).toInt()

                SocketManager.GAME_SEND_MESSAGE(player, "- " + chute2 + " " + JobAction.getEffetName(statID), Constant.COULEUR_ECHEC)
                val chutePwr = (value - chute) * JobAction.getPwrPerEffet(statID)
                perte += chutePwr
                newstats = Math.floor(chute.toDouble()).toInt()
            }
            if (newstats < 1)
                continue
            val jet = "0d0+$newstats"
            if (first)
                stats += ","
            stats += (Integer.toHexString(statID) + "#"
                    + Integer.toHexString(newstats) + "#0#0#" + jet)
            first = true
        }

        var puitdelaperte = (perte - poid).toInt()
        if (puitdelaperte < 0) {
            puitdelaperte = 0
        }

        // Se pone el nuevo peso después de la pérdida
        val puitobj = obj.getPuit()
        if (puitobj + puitdelaperte > 0) {
            //SocketManager.GAME_SEND_MESSAGE(player, "+ "+(perte-poid)+" puit",Constant.COULEUR_SUCCES);
            obj.setPuit((obj.getPuit() + (perte - poid)).toInt())
        } else {
            obj.setPuit(0)
        }

        // Se ya los txtStats
        for (entry in obj.txtStat.entries) {
            if (first)
                stats += ","
            if (entry.key < 970 || entry.key > 975) {
                if (entry.key == Constant.APPARAT_ITEM || entry.key == Constant.APPARAT_NAME) {
                    stats += Integer.toHexString(entry.key) + "#0#0#" + entry.value
                } else {
                    stats += (Integer.toHexString(entry.key) + "#0#0#0#"
                            + entry.value)
                }
            } else {
                stats += Integer.toHexString(entry.key) + "#0#0#" + entry.value
            }
            first = true
        }

        return stats
    }

    fun isOverFm(stat: Int, `val`: Int): Boolean {
        var known = false
        for (row in this.template.getStrTemplate().javaSplit(",")) try {
            if (Integer.parseInt(row.javaSplit("#")[0], 16) == stat) {
                known = true; break
            }
        } catch (ignored: RuntimeException) {
        }
        if (known) return `val` > feature.rarity.ItemRarity.natural(this, stat, true)
        return true
    }

    /** Historical reference only; V1 does not use the old broad legendary multiplier. */
    private fun legacyIsOverFm(stat: Int, `val`: Int): Boolean {
        var trouve = false
        var statsTemplate: String? = ""
        statsTemplate = this.template.getStrTemplate()

        if (statsTemplate == null || statsTemplate.isEmpty())
            return false
        val split = statsTemplate.javaSplit(",")
        for (s in split) {
            val stats = s.javaSplit("#")

            var statID = Integer.parseInt(stats[0], 16)
            var PositiveStat = true
            if (ArrayUtils.contains(EffectConstant.STATS_NEGATIVE, statID)) {
                PositiveStat = false
            }
            if (statID == 121) {
                statID = 112
            }

            if (statID != stat)
                continue

            trouve = true
            var sig = true
            for (a in Constant.ARMES_EFFECT_IDS)
                if (a == statID)
                    sig = false
            if (!sig)
                continue
            var jet = ""
            var value = 1
            try {


                jet = stats[4]
                value = Formulas.getRandomJet(jet)

                if (rarity <= 3) {
                    try {
                        val min = Integer.parseInt(stats[1], 16)
                        val max = Integer.parseInt(stats[2], 16)
                        value = min
                        if (max != 0)
                            value = max
                    } catch (e: Exception) {
                        log.error("Error en legacyIsOverFm", e)
                        value = Formulas.getRandomJet(jet)
                    }
                } else {
                    try {
                        val min = Integer.parseInt(stats[1], 16)
                        val max = Integer.parseInt(stats[2], 16)

                        value = min
                        if (max != 0)
                            value = Formulas.getRandomJetWithRarity(min, max, 5, PositiveStat)
                    } catch (e: Exception) {
                        log.error("Error en legacyIsOverFm", e)
                        value = Formulas.getRandomJet(jet)
                    }
                }


            } catch (e: Exception) {
                log.error("Error en legacyIsOverFm", e)
            }
            if (`val` > value) {
                return true
            }

        }
        return !trouve
    }

    fun setRarity(rarity: Int) {
        require(!feature.runeshield.RuneShieldSystem.isRuneShield(template) || rarity == 0) { "Runic shield has independent rarity" }
        this.rarity = rarity
    }

    fun getRarity(): Int {
        return rarity
    }

    fun getSpellStats(): ArrayList<String> {
        return sortStats
    }

    fun isSameStats(other: GameObject?): Boolean {
        if (other == null || feature.runeshield.RuneShieldSystem.isRuneShield(template) || feature.runeshield.RuneShieldSystem.isRuneShield(other.getTemplate())) return false
        if (this.getEffects().size == 0 && other.getEffects().size == 0) {
            return true
        } else if (this.getEffects().size != other.getEffects().size) {
            return false
        } else {
            val test1 = ArrayList<Effect>()
            val test2 = ArrayList<Effect>()
            test1.addAll(this.getEffects())
            test2.addAll(other.getEffects())
            test1.sortBy { it.getEffectID() }
            test2.sortBy { it.getEffectID() }

            for (i in test1.indices) {
                if (test1[i].getEffectID() != test2[i].getEffectID()) {
                    return false
                }
                if ((test1[i].args1 != test2[i].args1)) {
                    return false
                }
                if ((test1[i].args2 != test2[i].args2)) {
                    return false
                }
                if ((test1[i].args3 != test2[i].args3)) {
                    return false
                }
                if ((test1[i].jet != null) && test2[i].jet != null)
                    if (!(test1[i].jet == test2[i].jet))
                        return false
            }
            return true
        }
    }

    fun isSametxtStats(other: GameObject): Boolean { //Compara uniquement los stats de el objeto sin los degat de el arma
        if (this.getTxtStat().size == 0 && other.getTxtStat().size == 0) {
            return true
        } else {
            for (entry in this.getTxtStat().entries) {
                //Si la stat no existe en el otro mapa
                if (other.getTxtStat()[entry.key] == null)
                    return false
                //Si la stat existe pero no ha la mismo valor
                if (other.getTxtStat()[entry.key]!!.compareTo(entry.value) != 0)
                    return false
            }
            for (entry in other.getTxtStat().entries) {
                //Si la stat no existe en el otro mapa
                if (this.getTxtStat()[entry.key] == null)
                    return false
                //Si la stat existe pero no ha la mismo valor
                if (this.getTxtStat()[entry.key]!!.compareTo(entry.value) != 0)
                    return false
            }
            return true
        }
    }

    fun getSortStats(): ArrayList<String> {
        return ArrayList(LinkedHashSet(this.sortStats))
    }

    companion object {

        @JvmStatic
        fun getCloneObjet(obj: GameObject, qua: Int): GameObject {
            require(!feature.runeshield.RuneShieldSystem.isRuneShield(obj.getTemplate()) || qua == 1) { "Runic shield is indivisible" }

            val maps: MutableMap<Int, Int> = HashMap()
            val statsCAC = ArrayList<Effect>()
            val statsTXT: MutableMap<Int, String> = HashMap()
            maps.putAll(obj.getStats().getMap())
            statsTXT.putAll(obj.getTxtStat())
            statsCAC.addAll(obj.CopyEffectStat())
            val newStats = Stats(maps)

            var ob: GameObject? = null

            when (obj.getTemplate().getType()) {
                Constant.ITEM_TYPE_PIERRE_AME_PLEINE_ARCHI,
                Constant.ITEM_TYPE_PIERRE_AME_PLEINE,
                Constant.ITEM_TYPE_PIERRE_AME_PLEINE_BOSS -> ob = SoulStone(Database.getStatics().objectData.getNextId(), qua, obj.getTemplate().getId(), Constant.ITEM_POS_NO_EQUIPED, obj.parseStatsString())
                else -> ob = GameObject(Database.getStatics().objectData.getNextId(), obj.getTemplate().getId(), qua, Constant.ITEM_POS_NO_EQUIPED, newStats, statsCAC, obj.getSoulStat(), statsTXT, obj.getPuit(), obj.getRarity(), obj.getMimibiote())
            }
            if (feature.runeshield.RuneShieldSystem.isRuneShield(obj.getTemplate())) ob.setRuneShieldState(obj.getRuneShieldState())
            ob.modification = 0
            return ob
        }

        fun whoGotObject(gameObject: GameObject): String? {

            val compte = World.world.getAccounts()
            var Owner: Player? = null
            var Origine: String? = null


            //Para todos las cuentas
            for (s in compte) {
                // Se prueba la banques del cuenta
                if (s.bank.contains(gameObject)) {
                    Owner = Account.getFirstPlayer(s)
                    Origine = "banco del jugador :" + s.id
                    continue
                }

                // Se prueba los hvds del cuenta
                val hdvs = World.world.getMyItems(s.id)
                for (iteminhdv in hdvs.entries) {
                    val items = iteminhdv.value
                    if (items.any { it.gameObject === gameObject }) {
                        Owner = Account.getFirstPlayer(s)
                        Origine = "En venta hdv :" + iteminhdv.key + " jugador " + Owner!!.getId()
                        continue
                    }
                }

                if (Origine != null) {
                    continue
                }
                // Se prueba los  jugadores del cuenta
                val players = s.players
                for (joueurs in players.entries) {
                    val joueur = joueurs.value

                    val objectsOfPlayer = joueur.getItems()
                    for (item in objectsOfPlayer.entries) {
                        if (item.value === gameObject) {
                            Owner = joueur
                            Origine = "inventario del jugador" + joueur.getId()
                            continue
                        }

                    }

                    val objectsventeofPlayer = joueur.getStoreItems()
                    for (itemenvente in objectsventeofPlayer.entries) {
                        if (itemenvente.value.toLong() == gameObject.getGuid()) {
                            Owner = joueur
                            Origine = "inventario de venta del jugador"
                            continue
                        }
                    }

                }

            }

            // Para todos los cofres
            if (Origine == null) {
                val alltrunks = World.world.getTrunks()
                for (trunks in alltrunks.entries) {
                    val idOwner = trunks.value.ownerId
                    val idcoffre = trunks.value.id

                    val ObjectinTrunks = trunks.value.getObject()

                    for (`object` in ObjectinTrunks.entries) {
                        if (`object`.value === gameObject) {
                            Owner = World.world.getPlayer(idOwner)
                            Origine = "En un cofre $idcoffre perteneciente a $idOwner"
                            continue
                        }
                    }
                }
            }
            //Para todos los recaudadores



            return Origine
        }

        @JvmStatic
        fun getunkownOriginObject(): Collection<GameObject> {
            val objCOll: MutableCollection<GameObject> = ArrayList()
            val allobjct = World.world.getGameObjects()

            for (`object` in allobjct) {
                val lol = whoGotObject(`object`)

                if (lol == null) {
                    //System.out.println( object.getGuid() +" - No encontrado" );
                    objCOll.add(`object`)
                } else {
                    //System.out.println( object.getGuid() +" - " +lol);
                }
            }

            return objCOll
        }

        @JvmStatic
        fun viewActualStatsItem(obj: GameObject, stats: String): Byte//vuelve verdadero si el stats es actualmente sobria el objeto
        {
            if (obj.parseStatsString().isNotEmpty()) { // si el obj no es vacío
                for (entry in obj.getStats().getMap().entries) { // Todas las entradas
                    if (Integer.toHexString(entry.key).compareTo(stats) > 0)//Efectos inutiles
                    {
                        if (Integer.toHexString(entry.key).compareTo("98") == 0 // Es un caso négatif
                                && stats.compareTo("7b") == 0) {
                            return 2
                        } else if (Integer.toHexString(entry.key).compareTo("9a") == 0
                                && stats.compareTo("77") == 0) {
                            return 2
                        } else if (Integer.toHexString(entry.key).compareTo("9b") == 0
                                && stats.compareTo("7e") == 0) {
                            return 2
                        } else if (Integer.toHexString(entry.key).compareTo("9d") == 0
                                && stats.compareTo("76") == 0) {
                            return 2
                        } else if (Integer.toHexString(entry.key).compareTo("74") == 0
                                && stats.compareTo("75") == 0) {
                            return 2
                        } else if (Integer.toHexString(entry.key).compareTo("99") == 0
                                && stats.compareTo("7d") == 0) {
                            return 2
                        }
                    } else if (Integer.toHexString(entry.key).compareTo(stats) == 0)//El efecto existe bien !
                    {
                        return 1
                    }
                }
                return 0
            } else {
                return 0
            }
        }

        @JvmStatic
        fun viewBaseStatsItem(obj: GameObject, ItemStats: String): Byte//vuelve verdadero si el stats existe de base sobria el objeto
        {

            val splitted = obj.getTemplate().getStrTemplate().javaSplit(",")
            for (s in splitted) {
                val stats = s.javaSplit("#")
                if (stats[0].compareTo(ItemStats) > 0)//Efectos no existe de base
                {
                    if (stats[0].compareTo("98") == 0
                            && ItemStats.compareTo("7b") == 0) {
                        return 2 //
                    } else if (stats[0].compareTo("9a") == 0
                            && ItemStats.compareTo("77") == 0) {
                        return 2
                    } else if (stats[0].compareTo("9b") == 0
                            && ItemStats.compareTo("7e") == 0) {
                        return 2
                    } else if (stats[0].compareTo("9d") == 0
                            && ItemStats.compareTo("76") == 0) {
                        return 2
                    } else if (stats[0].compareTo("74") == 0
                            && ItemStats.compareTo("75") == 0) {
                        return 2
                    } else if (stats[0].compareTo("99") == 0
                            && ItemStats.compareTo("7d") == 0) {
                        return 2
                    } else {
                    }
                } else if (stats[0].compareTo(ItemStats) == 0)//El efecto existe bien !
                {
                    return 1
                }
            }
            return 0
        }

        @JvmStatic
        fun getAleaRarity(): Int {
            var rarity = 1
            val seuil = 50
            var chance = 0

            for (i in 0..4) {
                chance = Formulas.getRandomValue(0, 100)
                if (chance > seuil) {
                    rarity++
                } else {
                    break
                }
            }

            if (rarity > 5) {
                rarity = 5
            }
            return rarity
        }

        @JvmStatic
        fun getRarityAlea(difficulty: Int): Int {
            var rarity = 1
            when (difficulty) {
                0 -> {
                }
                1 -> rarity = 2
                2 -> rarity = 3
                3, 4 -> rarity = 4
                else -> rarity = 1
            }

            val seuil = 66
            var chance = 0

            for (i in 0..4 - difficulty) {
                chance = Formulas.getRandomValue(0, 100)
                if (chance > seuil) {
                    rarity++
                } else {
                    break
                }
            }

            if (rarity > 5) {
                rarity = 5
            }
            return rarity
        }

        @JvmStatic
        fun getAleaRarity(chanceimpact: Long): Int {
            var rarity = 1
            val seuil = 50
            var chance = 0

            val perc = (chanceimpact * 0.01).toFloat()
            val seuilimpact = Math.floor(seuil * perc.toDouble()).toInt()
            for (i in 0..4) {
                chance = Formulas.getRandomValue(0, 100)
                if (chance < seuilimpact) {
                    rarity++
                } else {
                    break
                }
            }

            if (rarity > 5) {
                rarity = 5
            }
            return rarity
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

