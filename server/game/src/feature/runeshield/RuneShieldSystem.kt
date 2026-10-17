// Port de upstream 1.8.102 (feature/runeshield/RuneShieldSystem.java, sprint S07).
package feature.runeshield

import client.Player
import client.addObjet
import client.other.Stats
import client.refreshStats
import client.removeItem
import common.SocketManager
import database.Database
import feature.frigost.quests.QuestPersistenceFence
import game.world.World
import job.maging.Rune
import kernel.Constant
import `object`.GameObject
import `object`.ObjectTemplate
import java.math.BigDecimal
import java.util.Collections
import java.util.Locale
import java.util.UUID
import java.util.concurrent.ThreadLocalRandom
import java.util.regex.Pattern

private val log = org.slf4j.LoggerFactory.getLogger("feature.runeshield.RuneShieldSystem")

/** All special identification, issuance and progression enters through this class. */
object RuneShieldSystem {
    private val SKINS = intArrayOf(6986, 7074, 7077, 7081, 7084, 7087, 7090, 7091, 7234, 8855, 10073, 10158, 10159, 10160, 10161, 10162, 10163, 10164, 10165, 10166, 10167, 10169, 10182, 10555, 10556, 10906, 10922, 10923, 10924, 10925, 10926, 10927, 10928, 10929, 10930, 10931, 10932, 10933, 10934, 10935, 10936, 10937, 10938, 10939, 10940, 10941, 10942, 10943, 10944, 10945, 10946, 10947, 10948, 10949, 10950, 10951, 10952, 10953, 10954, 11472, 11556, 11621, 11710, 11714, 11724, 11732, 11733, 11734, 11735, 11749, 11750, 11751, 11754, 11756, 11757, 11760, 11771, 11774, 11812, 12150, 12734, 12746, 12755, 12756, 12757, 12758, 12766, 12781, 12794, 12795, 12798, 12801, 12811, 12812, 12816, 12835, 12838, 12846, 12852, 12855, 12858, 12861, 12864, 12867, 12870, 12872, 12875, 12878, 12881, 12941, 12944, 12947, 12950, 12953, 12957, 12960, 12963, 13017, 13021, 13025, 13029, 13033, 13037, 7069, 7070, 7071, 7072, 7073, 7075, 7076, 7078, 7079, 7080, 7082, 7083, 7085, 7086, 7088, 7089, 7092, 7093, 7094, 7235, 7236, 7237, 9481, 9482, 9483, 9484, 9566)
    private val SPACES: Pattern = Pattern.compile("\\s+")

    @JvmStatic
    fun appearanceTemplate(`object`: GameObject): Int = SKINS[RuneShieldState.decode(`object`.getRuneShieldState()).skin]

    @JvmStatic
    fun appearanceChoice(`object`: GameObject): Int = RuneShieldState.decode(`object`.getRuneShieldState()).skin

    /** Native Os packet, owned singleton shield, no changes to numeric effects. */
    @JvmStatic
    fun chooseSkin(player: Player, shield: GameObject, choice: Int) {
        synchronized(player) {
            synchronized(player.getAccount()) {
                require(
                    choice >= 1 && choice <= SKINS.size && player.getItems()[shield.getGuid()] === shield &&
                        player.isOnline() && player.fight == null && player.exchangeAction == null &&
                        !player.getDoAction() && !player.isBusyForJob() && player.isDead().toInt() == 0 && player.gladiaRun == null &&
                        !QuestPersistenceFence.unsafe(player.getId()),
                ) { "Apparence indisponible pendant cette activité." }
                validateFeedShield(shield)
                val before = RuneShieldState.decode(shield.getRuneShieldState())
                if (before.skin != choice - 1) {
                    val next = RuneShieldState(before.rarity, before.usedUnits, before.progress, choice - 1).encode()
                    QuestPersistenceFence.exclusive().use {
                        try {
                            val outcome = Database.getStatics().objectData.commitRuneShieldSkin(UUID.randomUUID(), snapshot(shield), next)
                            if (outcome == RuneShieldTransaction.Outcome.UNCERTAIN) throw RuneShieldCommitUncertainException("Cosmetic commit unconfirmed", null)
                            require(outcome != RuneShieldTransaction.Outcome.REFUSED) { "Apparence non enregistrée : sauvegardez l’inventaire avant de réessayer." }
                            publishSkin(shield, next)
                        } catch (uncertain: RuneShieldCommitUncertainException) {
                            QuestPersistenceFence.begin(player.getId(), Collections.singleton(shield.getGuid()))
                            throw uncertain
                        }
                    }
                }
                SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, shield)
                if (shield.getPosition() == Constant.ITEM_POS_BOUCLIER) SocketManager.GAME_SEND_ON_EQUIP_ITEM(player.getCurMap(), player)
            }
        }
    }

    /** Publicación en memoria del cambio cosmético ya confirmado (bloque try interno del Java). */
    @Suppress("TooGenericExceptionCaught")
    private fun publishSkin(shield: GameObject, next: String) {
        try {
            shield.setRuneShieldState(next)
            shield.setModification()
        } catch (error: RuntimeException) {
            throw RuneShieldCommitUncertainException("Cosmetic memory reconciliation required", error)
        }
    }

    // Holder perezoso como en Java: la configuración se carga en el primer acceso.
    private object Holder {
        val CONFIG: RuneShieldConfig = RuneShieldConfig.load()
    }

    @JvmStatic
    fun config(): RuneShieldConfig {
        return Holder.CONFIG
    }

    @JvmStatic
    fun isRuneShield(id: Int): Boolean {
        return id == RuneShieldConfig.TEMPLATE_ID
    }

    /** Visual stages are independent of rarity and never alter persistent identity. */
    @JvmStatic
    fun appearanceStage(`object`: GameObject?): Int {
        if (`object` == null || !isRuneShield(`object`.getTemplate())) return 0
        val state = RuneShieldState.decode(`object`.getRuneShieldState())
        val max = config().capacityUnits[state.rarity.ordinal].toLong()
        if (max <= 0) return 0
        return java.math.BigInteger.valueOf(Math.min(state.usedUnits, max))
            .multiply(java.math.BigInteger.valueOf(4)).divide(java.math.BigInteger.valueOf(max)).toInt()
    }

    @JvmStatic
    fun isRuneShield(template: ObjectTemplate?): Boolean {
        return template != null && isRuneShield(template.getId())
    }

    @JvmStatic
    fun permitsTwoHanded(shieldId: Int): Boolean {
        if (isRuneShield(shieldId)) return true
        for (allowed in Constant.SHIELD_HANDLING_EXCEPTIONS) {
            if (allowed == shieldId) return true
        }
        return false
    }

    /** Eligibility is the explicit native drops row for template 19000, not a Java ID list. */
    @JvmStatic
    fun isBoss(id: Int): Boolean {
        val monster = World.world.getMonstre(id)
        // getDrops() no es nullable en Kotlin: el `!= null` del Java sobra.
        return monster != null && monster.getDrops().any { drop -> isRuneShield(drop.getObjectId()) }
    }

    /** Base rate for explicit eligible SQL rows; native probability bonuses remain. */
    @JvmStatic
    fun nativeDropPercent(): Double {
        return config().defaultDropPercent
    }

    @JvmStatic
    fun createDrop(template: ObjectTemplate?): GameObject {
        check(config().enabled && config().dropEnabled) { "Rune Shield boss drops disabled" }
        return create(
            template,
            RuneShieldRarity.roll(
                ThreadLocalRandom.current().nextInt(10000), config().chances,
            ),
        )
    }

    @JvmStatic
    fun createStaff(template: ObjectTemplate?, administrator: Player?, quantity: Int, tier: Int): GameObject {
        require(
            administrator != null && administrator.getGroupe()?.haveCommand("ITEM") == true &&
                administrator.fight == null && administrator.exchangeAction == null &&
                quantity == 1 && tier >= 0 && tier < RuneShieldRarity.entries.size,
        ) { "Création runique : staff autorisé, un exemplaire, rareté 0 à 3." }
        return create(template, RuneShieldRarity.entries[tier])
    }

    /** Character-creation issuance is always Common and never rolls global or shield drop rarity. */
    @JvmStatic
    fun createStarter(template: ObjectTemplate?): GameObject {
        check(config().enabled && config().starterEnabled) { "Runic starter issuance disabled" }
        return create(template, RuneShieldRarity.COMMON)
    }

    @JvmStatic
    fun validateStarterTemplate(template: ObjectTemplate?) {
        validateTemplate(template)
    }

    /** En Kotlin devuelve la plantilla ya validada (no nula), así create() no fuerza la nulabilidad. */
    private fun validateTemplate(template: ObjectTemplate?): ObjectTemplate {
        check(
            template != null && isRuneShield(template) &&
                template.getType() == Constant.ITEM_TYPE_BOUCLIER &&
                template.getStrTemplate().isEmpty(),
        ) { "Rune Shield template not blank/enabled" }
        return template
    }

    private fun create(template: ObjectTemplate?, rarity: RuneShieldRarity): GameObject {
        check(config().enabled) { "Runic issuance disabled" }
        val valid = validateTemplate(template)
        val `object` = GameObject(
            Database.getStatics().objectData.getNextId(),
            valid.getId(),
            1,
            Constant.ITEM_POS_NO_EQUIPED,
            Stats(),
            ArrayList(),
            HashMap(),
            HashMap(),
            0,
            0,
            -1,
        )
        `object`.setRuneShieldState(RuneShieldState.blank(rarity).encode())
        return `object`
    }

    @JvmStatic
    fun describe(`object`: GameObject): String {
        val state = RuneShieldState.decode(`object`.getRuneShieldState())
        val cfg = config()
        val text = StringBuilder("Bouclier Runique #")
            .append(`object`.getGuid())
            .append(" — ")
            .append(state.rarity.label)
            .append(" — capacité ")
            .append(points(state.usedUnits))
            .append('/')
            .append(points(cfg.capacityUnits[state.rarity.ordinal].toLong()))
        for ((key, value) in state.progress) {
            text.append(" ; ")
                .append(cfg.label(key))
                .append(" : ")
                .append(value)
                .append('/')
                .append(cfg.cost[key])
        }
        return text.toString()
    }

    private fun points(units: Long): String {
        return BigDecimal.valueOf(units)
            .divide(BigDecimal.valueOf(RuneShieldConfig.UNIT.toLong()))
            .stripTrailingZeros()
            .toPlainString()
    }

    /** Optional seventh object field; legacy clients ignore it. No gameplay effect is used. */
    @JvmStatic
    fun clientMetadata(`object`: GameObject?): String {
        if (`object` == null || !isRuneShield(`object`.getTemplate())) return ""
        val state = RuneShieldState.decode(`object`.getRuneShieldState())
        val metadata = StringBuilder("~RUI1:")
            .append(state.rarity.ordinal).append(':')
            .append(state.usedUnits).append(':')
            .append(config().capacityUnits[state.rarity.ordinal]).append(':')
            .append(RuneShieldConfig.UNIT).append(':')
        // V5 fields are OPTIONAL to old clients; RUI1 prefix remains unchanged.
        // Each entry: stat,current,cap,pendingRuneCredits,costPerStatPoint,weightInUnits.
        // No '~' or colon characters in extended fields.
        var first = true
        for (stat in RuneShieldConfig.STATS) {
            val current = `object`.getStats().getMap().getOrDefault(stat, 0)
            val pending = state.progress.getOrDefault(stat, 0L)
            // All eligible stats are included to bound selection even before
            // the first rune. The UI hides zero/zero stats in its summary.
            if (!first) metadata.append('!')
            first = false
            metadata.append(stat).append(',').append(current).append(',')
                .append(config().caps.getValue(stat)[state.rarity.ordinal]).append(',')
                .append(pending).append(',').append(config().cost[stat]).append(',')
                .append(config().weightUnits[stat])
        }
        metadata.append(':')
        // Rune template id, characteristic and effective rune-credit power.
        first = true
        for (rune in Rune.runes) {
            val stat = rune.getCharacteristic()
            if (!config().caps.containsKey(stat) || rune.bonus <= 0) continue
            if (!first) metadata.append('!')
            first = false
            metadata.append(rune.id).append(',').append(stat).append(',')
                .append(if (RuneShieldConfig.special(stat)) 1 else rune.bonus.toInt())
        }
        metadata.append(':').append(state.skin)
        return metadata.toString()
    }

    @JvmStatic
    fun validateFeedShield(shield: GameObject?) {
        require(config().enabled) { "L’amélioration runique est désactivée par l’administrateur." }
        require(shield != null && isRuneShield(shield.getTemplate())) { "Bouclier Runique absent." }
        require(
            shield.getPosition() == Constant.ITEM_POS_NO_EQUIPED ||
                shield.getPosition() == Constant.ITEM_POS_BOUCLIER,
        ) { "Le Bouclier Runique doit être dans l’inventaire ou équipé en bouclier." }
        require(shield.getQuantity() == 1) { "Sélectionnez un seul Bouclier Runique." }
        require(shield.getMimibiote() == -1 && shield.getObvijevanPos() == 0) { "Retirez l’apparat du Bouclier Runique avant de l’améliorer." }
        require(!shield.isAttach()) { "Ce Bouclier Runique est lié et ne peut pas être amélioré." }
        // Historic signature annotations (for example STATS_CHANGE_BY=985)
        // are not enchanted effects: keep the inscription on the shield.
        // Continue rejecting every other textual enhancement/binding.
        require(!hasProhibitedTextEnhancement(shield.getTxtStat())) { "L’enchantement de ce bouclier empêche son amélioration." }
    }

    @JvmStatic
    fun hasProhibitedTextEnhancement(text: Map<Int, String>?): Boolean {
        if (text == null || text.isEmpty()) return false
        // Las claves Int de Kotlin no pueden ser nulas: el `key == null` del Java sobra.
        for (key in text.keys) {
            if (key != Constant.STATS_CHANGE_BY && key != Constant.STATS_SIGNATURE) return true
        }
        return false
    }

    @JvmStatic
    fun validateFeedRune(component: GameObject?, quantity: Int): Rune {
        require(
            component != null &&
                component.getPosition() == Constant.ITEM_POS_NO_EQUIPED &&
                !component.isAttach() &&
                component.getMimibiote() == -1 &&
                component.getObvijevanPos() == 0 &&
                quantity >= 1 &&
                quantity <= 100000 &&
                component.getQuantity() >= quantity,
        ) { "Rune/quantité non prise en charge." }
        val rune = Rune.getRuneById(component.getTemplate().getId())
        require(rune != null && config().caps.containsKey(rune.getCharacteristic())) { "Rune/quantité non prise en charge." }
        return rune
    }

    /**
     * Single transactional feeding primitive shared by command/debug and inventory UI.
     * It never enters the classic FM algorithm.
     */
    @JvmStatic
    fun feed(player: Player?, shield: GameObject?, selection: Map<Long, Int>?, session: RuneShieldFeedingSession?, operation: UUID?): String {
        require(player != null && player.account != null && session != null && operation != null) { "Session runique absente." }
        synchronized(player) {
            synchronized(player.getAccount()) {
                require(!QuestPersistenceFence.unsafe(player.getId())) {
                    "Persistance en attente de réconciliation : contactez le staff."
                }
                require(
                    player.fight == null && player.gladiaRun == null && !player.getDoAction() &&
                        player.isDead().toInt() == 0 && player.isOnline() && session.current(),
                ) {
                    "Bouclier : terminez le combat avant cette action."
                }
                validateFeedShield(shield)
                // `shield != null` ya lo garantiza validateFeedShield; se repite para el smart cast.
                require(shield != null && player.getItems()[shield.getGuid()] === shield && selection != null && selection.isNotEmpty() && selection.size <= 8) {
                    "Objet absent de votre inventaire."
                }

                // Plan all selected piles in their acknowledged insertion order
                // against detached state. One invalid pile refuses the WHOLE lot.
                var next = RuneShieldState.decode(shield.getRuneShieldState())
                var stats: MutableMap<Int, Int> = LinkedHashMap(shield.getStats().getMap())
                val debits = ArrayList<RuneShieldTransaction.Debit>()
                val components = ArrayList<GameObject>()
                val fenced = ArrayList<Long>()
                fenced.add(shield.getGuid())
                val gains = StringBuilder()
                for ((key, quantity) in selection) {
                    val component = player.getItems()[key]
                    require(component != null && component.getGuid() != shield.getGuid()) { "Rune absente de votre inventaire." }
                    val rune = validateFeedRune(component, quantity)
                    val plan = RuneShieldState.plan(config(), next, stats, rune.getCharacteristic(), rune.bonus.toInt(), quantity)
                    require(plan.accepted) { "Lot refusé, aucune rune consommée : " + plan.reason }
                    require(plan.consumedQuantity > 0 && plan.consumedQuantity <= quantity) { "Quantité runique calculée invalide." }
                    debits.add(RuneShieldTransaction.Debit(snapshot(component), plan.consumedQuantity))
                    components.add(component)
                    fenced.add(component.getGuid())
                    // Un plan aceptado siempre lleva estado (Plan.reject es el único sin él).
                    next = checkNotNull(plan.state)
                    stats = LinkedHashMap(plan.stats)
                    if (gains.isNotEmpty()) gains.append(" ; ")
                    gains.append(config().label(rune.getCharacteristic())).append(" +").append(plan.gain).append(" (").append(plan.consumedQuantity).append(" rune(s))")
                }
                // Detached serializer keeps valid native text, soul and weapon fields;
                // it allocates no ID and never mutates or flushes the live shield.
                val planned = GameObject(
                    shield.getGuid(), shield.getTemplate().getId(),
                    1, shield.getPosition(), Stats(LinkedHashMap(stats)),
                    ArrayList(shield.CopyEffectStat()), HashMap(shield.getSoulStat()),
                    HashMap(shield.getTxtStat()), shield.getPuit(), 0, shield.getMimibiote(),
                )
                val nextState = next.encode()
                val nextStats = planned.parseToSave()
                val request = RuneShieldTransaction.Request(
                    operation,
                    snapshot(shield), debits, nextStats, nextState,
                )
                QuestPersistenceFence.exclusive().use {
                    try {
                        val outcome = Database.getStatics().objectData.commitRuneShield(request)
                        if (outcome == RuneShieldTransaction.Outcome.UNCERTAIN)
                            throw RuneShieldCommitUncertainException("Atomic feed not confirmed", null)
                        require(outcome != RuneShieldTransaction.Outcome.REFUSED) {
                            "Écriture refusée : aucune rune consommée. Réessayez après sauvegarde."
                        }
                        publishFeed(player, shield, stats, nextState, components, debits)
                    } catch (uncertain: RuneShieldCommitUncertainException) {
                        QuestPersistenceFence.begin(
                            player.getId(), fenced,
                        )
                        throw uncertain
                    }
                }

                for (index in components.indices) {
                    val component = components[index]
                    val debit = debits[index]
                    if (debit.rune.quantity == debit.consumed) {
                        SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(player, component.getGuid())
                    } else {
                        SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(player, component)
                    }
                }
                SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, shield)
                SocketManager.GAME_SEND_STATS_PACKET(player)
                if (shield.getPosition() == Constant.ITEM_POS_BOUCLIER)
                    SocketManager.GAME_SEND_ON_EQUIP_ITEM(player.getCurMap(), player)
                SocketManager.GAME_SEND_Ow_PACKET(player)
                return "Bouclier Runique : " + gains + " — " + points(next.usedUnits).replace('.', ',') + " / " + points(config().capacityUnits[next.rarity.ordinal].toLong())
            }
        }
    }

    /** Publicación en memoria del lote ya confirmado en SQL (bloque try interno del Java). */
    @Suppress("TooGenericExceptionCaught")
    private fun publishFeed(
        player: Player, shield: GameObject, stats: Map<Int, Int>, nextState: String,
        components: List<GameObject>, debits: List<RuneShieldTransaction.Debit>,
    ) {
        try {
            shield.getStats().getMap().clear()
            shield.getStats().getMap().putAll(stats)
            shield.setRuneShieldState(nextState)
            shield.setModification()
            if (shield.getPosition() == Constant.ITEM_POS_BOUCLIER) player.refreshStats()
            for (index in components.indices) {
                val component = components[index]
                val debit = debits[index]
                component.publishRunicDebit(debit.rune.quantity, debit.consumed)
                if (debit.rune.quantity == debit.consumed) {
                    player.removeItem(component.getGuid())
                    // SQL quantity=0 is the committed tombstone. Never
                    // perform a second, non-transactional DELETE here.
                    World.world.forgetQuestObjectInMemory(component.getGuid())
                }
            }
        } catch (publication: RuntimeException) {
            throw RuneShieldCommitUncertainException(
                "Confirmed feed requires memory reconciliation", publication,
            )
        }
    }

    private fun snapshot(`object`: GameObject): RuneShieldTransaction.Row {
        return RuneShieldTransaction.Row(
            `object`.getGuid(), `object`.getTemplate().getId(),
            `object`.getQuantity(), `object`.getPosition(), `object`.parseToSave(), `object`.getRuneShieldState(),
            `object`.getPuit(), `object`.getRarity(), `object`.getMimibiote(),
        )
    }

    @JvmStatic
    fun command(player: Player, msg: String?): Boolean {
        if (msg == null || !(
                msg.equals(".bouclier", ignoreCase = true) ||
                    msg.lowercase(Locale.ROOT).startsWith(".bouclier ")
                )
        ) {
            return false
        }

        synchronized(player) {
            synchronized(player.getAccount()) {
                if (QuestPersistenceFence.unsafe(player.getId())) {
                    player.sendMessage("Persistance en attente de réconciliation : contactez le staff.")
                    return true
                }
                if (player.fight != null ||
                    player.exchangeAction != null ||
                    player.gladiaRun != null
                ) {
                    player.sendMessage("Bouclier : terminez le combat ou l'échange avant cette action.")
                    return true
                }

                val args = SPACES.split(msg.trim())
                try {
                    commandBody(player, args)
                } catch (error: IllegalArgumentException) {
                    player.sendMessage(error.message.orEmpty())
                } catch (error: SecurityException) {
                    player.sendMessage(error.message.orEmpty())
                } catch (uncertain: RuneShieldCommitUncertainException) {
                    log.error("Commit uncertain, player " + player.getId(), uncertain)
                    player.sendMessage(
                        "Résultat SQL non confirmé. Ne relancez pas : objets et sauvegarde " +
                            "protégés jusqu’à réconciliation/rechargement par le staff.",
                    )
                }
            }
        }
        return true
    }

    /** Cuerpo del try de command() en Java; el llamador ya tiene los monitores. */
    private fun commandBody(player: Player, args: Array<String>) {
        if (args.size == 1) {
            for (`object` in player.getItems().values) {
                if (isRuneShield(`object`.getTemplate())) {
                    player.sendMessage(describe(`object`))
                }
            }
            player.sendMessage(
                ".bouclier runes ; .bouclier info <ID objet> ; " +
                    ".bouclier ajouter <ID bouclier> <ID rune> <quantité>. " +
                    "Le bouclier doit être déséquipé.",
            )
            return
        }

        if (args.size == 2 && args[1].equals("runes", ignoreCase = true)) {
            for (`object` in player.getItems().values) {
                val rune = Rune.getRuneById(`object`.getTemplate().getId())
                if (rune != null && config().caps.containsKey(rune.getCharacteristic())) {
                    player.sendMessage(
                        `object`.getTemplate().getName() +
                            " : rune " + `object`.getTemplate().getId() +
                            ", quantité " + `object`.getQuantity(),
                    )
                }
            }
            return
        }

        if (args.size == 3 && args[1].equals("debug", ignoreCase = true)) {
            if (!java.lang.Boolean.getBoolean("demonis.runeShield.debug") ||
                player.getGroupe()?.haveCommand("ITEM") != true
            ) {
                throw SecurityException("Debug staff désactivé.")
            }
            val rarity = RuneShieldRarity.values()[args[2].toInt()]
            val `object` = create(
                World.world.getObjTemplate(RuneShieldConfig.TEMPLATE_ID), rarity,
            )
            if (player.addObjet(`object`, false)) {
                World.world.addGameObject(`object`, true)
            }
            player.sendMessage(describe(`object`))
            return
        }

        if (args.size == 3 && args[1].equals("info", ignoreCase = true)) {
            val `object` = player.getItems()[args[2].toLong()]
            require(`object` != null && isRuneShield(`object`.getTemplate())) {
                "Bouclier absent de votre inventaire."
            }
            player.sendMessage(describe(`object`))
            return
        }

        require(args.size == 5 && args[1].equals("ajouter", ignoreCase = true)) {
            "Utilisation : .bouclier ajouter <ID bouclier> <ID rune> <quantité>."
        }

        val shield = player.getItems()[args[2].toLong()]
        val runeTemplateId = args[3].toInt()
        val quantity = args[4].toInt()
        val component = player.getItems().values.firstOrNull { `object` ->
            `object`.getTemplate().getId() == runeTemplateId &&
                `object`.getPosition() == Constant.ITEM_POS_NO_EQUIPED &&
                `object`.getQuantity() >= quantity
        }
        requireNotNull(component) {
            "Quantité de runes indisponible dans une pile de l'inventaire."
        }
        // Commands use the same single-selection exchange, never a second
        // stateless write path that repeated chat packets could re-consume.
        if (RuneShieldFeedingSession.open(player, shield)) {
            val value = player.exchangeAction?.value
            if (value is RuneShieldFeedingSession) value.move(component.getGuid(), quantity)
        }
    }
}
