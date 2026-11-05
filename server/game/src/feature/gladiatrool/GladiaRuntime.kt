package feature.gladiatrool

import client.Player
import client.other.Stats
import common.SocketManager
import database.Database
import feature.frigost.quests.QuestPersistenceFence
import fight.Fight
import fight.Fighter
import kernel.Config
import kernel.Constant
import game.world.World
import `object`.GameObject
import java.nio.file.Files
import java.nio.file.Path
import java.sql.Connection
import java.sql.SQLException
import java.util.*
import java.util.concurrent.ConcurrentHashMap
import org.slf4j.Logger
import org.slf4j.LoggerFactory
import feature.gladiatrool.GladiaState.*
import client.getGrade
import client.teleport
import client.applyGladia
import client.restoreGladia
import client.snapshotGladia
import client.addObject
import client.getItemTemplate
import client.getObjetByPos
import client.parseObjetsToDB

class GladiaRuntime private constructor(private val store: GladiaStore, policy: GladiaPolicy, private val spells: GladiaSpells, private val weapons: GladiaWeapons, outcomes: GladiaOutcomes) {
    private val engine: GladiaEngine = GladiaEngine(policy, GladiaShop(policy))
    private var summons: GladiaSummons? = null
    private var roster: GladiaRoster? = null
    private var enemies: GladiaEnemies? = null
    private var quests: GladiaQuests? = null
    private var rewardCatalog: GladiaRewardCatalog? = null
    private var walletShop: GladiaWalletShop? = null
    private val settlements: GladiaSettlement = GladiaSettlement(outcomes)
    private val pending = ConcurrentHashMap<Int, Pending>()
    private val fights: MutableMap<Fight, String> = Collections.synchronizedMap(WeakHashMap())
    private val hunts: MutableMap<Fight, MutableMap<Int, GladiaOutcomes.Outcome>> = Collections.synchronizedMap(WeakHashMap())

    private class Pending {
        var request: String? = null
        var payload: String? = null
        var delivery = "karnage"
        var objects: Set<Long>? = null
        var reward = false
    }

    companion object {
        private val LOG = LoggerFactory.getLogger("DemonisGladiatrool")

        @Volatile
        private var instance: GladiaRuntime? = null

        @Volatile
        private var requested = false

        private val CONTROLLED_TELEPORT = ThreadLocal<Int?>()

        @JvmStatic
        fun enabled(): Boolean = requested

        @JvmStatic
        fun ready(): Boolean = instance != null

        /** Contrôle de présentation uniquement ; enter revalide et débite le jeton atomiquement. */
        @JvmStatic
        fun hasEntryIncarnation(p: Player?): Boolean {
            val runtime = instance
            if (runtime == null || p == null || p.curMap == null || p.getCurMap().getId().toInt() != 12277
                    || p.fight != null || p.getLevel() < 50 || p.getMorphMode() || GladiaPolicy.modernRefused(p.getClasse())) return false
            synchronized(p) {
                try {
                    val state = runtime.read(p)
                    val selected = state.incarnations[p.getId()]
                    return selected != null && selected >= 1 && selected <= 12
                } catch (e: Exception) {
                    LOG.warn("Gladiatrool : elección de entrada no disponible, personaje " + p.getId(), e)
                    return false
                }
            }
        }

        @JvmStatic
        fun rewards(): List<Map<String, Any?>> = instance?.rewardCatalog?.view() ?: emptyList()

        @JvmStatic
        fun legacyRewards(): List<Map<String, Any?>> = instance?.walletShop?.view() ?: emptyList()

        @JvmStatic
        fun rewardShop(p: Player?): Boolean = instance != null && p != null && p.curMap != null && p.getCurMap().getId().toInt() == 3451 && dialogNpc(p) == 1453 && !p.isGladiaRun() && p.fight == null

        @JvmStatic
        fun boufteaCaster(caster: Fighter?): Boolean {
            val player = caster?.getPlayer()
            return player != null && player.isOnMount() && !player.isGladiaRun() && player.getMount()!!.getColor() == 92
        }

        @JvmStatic
        fun boufteaCharge(p: Player?): fight.spells.SpellGrade? {
            val runtime = instance
            return if (runtime != null && p != null && p.isOnMount() && !p.isGladiaRun() && p.getMount()!!.getColor() == 92) runtime.spells.spell(30165)!!.getStatsByLevel(1) else null
        }

        @JvmStatic
        fun actionValues(run: Run?): Map<String, Any?> {
            val runtime = instance ?: throw IllegalStateException("Gladiatrool indisponible")
            return runtime.engine.actionValues(run)
        }

        @JvmStatic
        fun challengeSpell(fighter: Fighter?, nativeId: Int): Int {
            val p = fighter?.getPlayer()
            return if (instance != null && p != null && p.isGladiaRun()) instance!!.spells.challengeSpell(p.getGladiaRun(), nativeId) else nativeId
        }

        @JvmStatic
        fun nativeSpell(dedicated: Int): Int = instance?.spells?.nativeSpell(dedicated) ?: dedicated

        @JvmStatic
        fun hasChallengeSpell(p: Player, nativeId: Int): Boolean =
            if (instance != null && p.isGladiaRun()) instance!!.spells.challengeSpell(p.getGladiaRun(), nativeId) > 0 else p.hasSpell(nativeId)

        private fun unavailable(p: Player) {
            p.sendMessage("Gladiatrool no disponible : ninguna entrada ni gasto realizado. Reintenta tras la intervención.")
        }

        @JvmStatic
        fun initialize(directory: Path) {
            if (!Files.isRegularFile(directory.resolve("enabled"))) return
            requested = true
            try {
                val policy = GladiaTonics.defaults(directory.resolve("tonics.json"))
                Files.newInputStream(directory.resolve("policy.properties")).use { `in` -> policy.load(`in`) }
                val store = GladiaStore(Database.getDynamics().dataSource)
                store.validateSchema()
                validateEntrySchema(Database.getDynamics().dataSource)
                val summons = GladiaSummons.read(directory.resolve("summons.json"))
                val spells = GladiaSpells.read(directory.resolve("spells.json"), summons.mapping())
                summons.prepare(spells)
                val configured = GladiaPolicy(policy)
                configured.validateEconomicProvenance()
                GladiaKarnage.configure(policy)
                val prepared = GladiaRuntime(store, configured, spells, GladiaWeapons.read(directory.resolve("weapons.json")), GladiaOutcomes(directory.resolve("outcomes")))
                prepared.summons = summons
                prepared.roster = GladiaRoster.read(directory.resolve("roster.json"))
                prepared.enemies = GladiaEnemies.read(directory.resolve("enemies.json"), spells, java.util.function.IntFunction { id -> World.world.getMonstre(id) })
                prepared.quests = GladiaQuests.read(directory.resolve("quests.json"), configured)
                prepared.quests!!.validateSacheurCatalog(java.util.function.IntFunction { id -> World.world.getMonstre(id) })
                prepared.rewardCatalog = GladiaRewardCatalog.read(directory.resolve("rewards.json"))
                prepared.rewardCatalog!!.validateNative()
                prepared.walletShop = GladiaWalletShop.read(directory.resolve("legacy-shop.json"))
                prepared.walletShop!!.validateNative()
                for (response in GladiaDialogs.VIEW..GladiaDialogs.CLAIM_SACHEUR)
                    if (World.world.getNpcAnswer(response) != null) throw IllegalStateException("Colisión de respuesta Gladiatrool : $response")
                spells.register()
                instance = prepared
                LOG.info("Gladiatrool : catálogo dedicado y almacenamiento transaccional disponibles")
            } catch (e: Exception) {
                instance = null
                LOG.error("Gladiatrool no disponible : ninguna entrada de pago autorizada ; otros servicios del juego conservados", e)
            }
        }

        private fun server(): Int = Config.INSTANCE.SERVER_ID

        @JvmStatic
        fun group(room: Int, catalog: Collection<entity.monster.Monster>): String? {
            val runtime = instance
            if (runtime != null) return runtime.roster!!.group(room, runtime.enemies!!.overlay(catalog), java.util.concurrent.ThreadLocalRandom.current())
            return if (requested) null else GladiaSpawn.group(room, catalog)
        }

        @JvmStatic
        fun enemy(id: Int): entity.monster.Monster =
            instance!!?.enemies?.resolve(id) { normal -> World.world.getMonstre(normal)!! } ?: World.world.getMonstre(id)!!

        @JvmStatic
        fun weapon(p: Player): GameObject? {
            if (p.isGladiaRun()) {
                val runtime = instance ?: throw IllegalStateException("Arme Gladiatrool indisponible")
                return runtime.weapons.weapon(p.getGladiaRun().incarnation)
            }
            return p.getObjetByPos(Constant.ITEM_POS_ARME)
        }

        @JvmStatic
        fun summon(fight: Fight?, spell: Int, id: Int): entity.monster.Monster {
            if (fight != null && fight.getType() == Constant.FIGHT_TYPE_GLADIATROOL && spell >= 30000 && spell <= 30399) {
                val runtime = instance ?: throw IllegalStateException("Invocación Gladiatrool no disponible")
                return runtime.summons!!.monster(id)
            }
            return World.world.getMonstre(id)!!
        }

        @JvmStatic
        fun summonGrade(fight: Fight?, spell: Int, monster: entity.monster.Monster?, level: Int): entity.monster.Monster.MobGrade? {
            if (monster == null) return null
            return if (fight != null && fight.getType() == Constant.FIGHT_TYPE_GLADIATROOL && spell >= 30000 && spell <= 30399) monster.getGrade(level) else monster.getGradeByLevel(level)
        }

        @JvmStatic
        fun enemyStartup(owner: Fighter?): List<fight.spells.SpellGrade> {
            val runtime = instance
            if (runtime == null || owner == null || owner.getMob() == null) return emptyList()
            val id = owner.getMob()!!.template.getId()
            val rank = owner.getMob()!!.getGrade()
            val grades = runtime.enemies!!.startup(id, rank)
            return if (grades.isEmpty()) runtime.summons!!.startup(id, rank) else grades
        }

        @JvmStatic
        fun weaponAllowed(fight: Fight?, caster: Fighter?, cell: Int): Boolean {
            val p = caster?.getPlayer()
            return p == null || !p.isGladiaRun() || (instance != null && instance!!.weapons.allowed(fight, caster, cell, p.getGladiaRun().incarnation))
        }

        private fun validateEntrySchema(source: javax.sql.DataSource) {
            source.connection.use { c ->
                c.prepareStatement("SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND ENGINE='InnoDB' AND TABLE_NAME IN ('players','world.entity.objects')").use { q ->
                    q.setString(1, Config.INSTANCE.loginNameDB)
                    q.executeQuery().use { r ->
                        if (!r.next() || r.getInt(1) != 2) throw SQLException("Entradas Gladiatrool desactivadas : jugadores y objetos deben ser transaccionales")
                    }
                }
            }
        }

        private fun schema(): String {
            val name = Config.INSTANCE.loginNameDB
            if (name == null || !name.matches("[A-Za-z0-9_]+".toRegex())) throw IllegalStateException("Esquema Login inválido")
            return "`$name`."
        }

        private fun rewardTables(): GladiaRewards.Tables = GladiaRewards.Tables.production(Config.INSTANCE.loginNameDB, Config.INSTANCE.nameDB)

        @JvmStatic
        fun awaitingConfirmation(p: Player?): Boolean = instance != null && p != null && instance!!.pending.containsKey(p.getId())

        @JvmStatic
        fun base(clazz: Int): Stats {
            val source = World.world.getFullMorph(100 + clazz) ?: throw IllegalStateException("Perfil nativo de encarnación ausente")
            val stats = Stats()
            val keys = arrayOf("vie", "pa", "pm", "sagesse", "terre", "feu", "eau", "air", "initiative", "do", "doper", "invo", "esPA", "esPM", "resiNeu", "resiTer", "resiFeu", "resiEau", "resiAir", "PO", "soin", "crit")
            val effects = intArrayOf(125, 111, 128, 124, 118, 126, 123, 119, 174, 112, 138, 182, 160, 161, 214, 210, 213, 211, 212, 117, 178, 115)
            for (i in keys.indices) {
                val value = source[keys[i]] ?: throw IllegalStateException("Perfil de encarnación incompleto : " + keys[i])
                stats.addOneStat(effects[i], Integer.parseInt(value))
            }
            return stats
        }

        private fun message(p: Player, e: Exception) {
            if (e is GladiaQuests.Refused) LOG.debug("Gladiatrool : rechazo de misión, personaje " + p.getId() + " : " + e.message)
            else LOG.warn("Gladiatrool : operación no publicada, personaje " + p.getId(), e)
            p.sendMessage("Gladiatrool : " + e.message)
        }

        /** Éligibilité UI uniquement : el entrada revalide todo bajo cerrojo, ficha entendido. */
        @JvmStatic
        fun canStart(p: Player?, state: GladiaState?): Boolean {
            if (instance == null || p == null || state == null || p.curMap == null || p.getCurMap().getId().toInt() != 12277
                    || p.fight != null || p.getLevel() < 50 || p.getMorphMode() || p.isGladiaRun()
                    || p.getExchangeAction() != null || GladiaPolicy.modernRefused(p.getClasse()) || awaitingConfirmation(p)) return false
            val selected = state.incarnations[p.getId()]
            val run = state.runs[p.getId()]
            return selected != null && selected >= 1 && selected <= 12 && (run == null || !run.active() && !run.restorePending)
        }

        @JvmStatic
        fun choose(p: Player, weapon: Int): Boolean {
            if (p.curMap == null || p.getCurMap().getId().toInt() != 12277 || weapon < 12782 || weapon > 12793) return false
            val runtime = instance
            if (runtime == null) {
                if (requested) {
                    unavailable(p)
                    return true
                }
                return false
            }
            synchronized(p) {
                try {
                    if (p.fight != null || p.getMorphMode() || GladiaPolicy.modernRefused(p.getClasse())) throw IllegalStateException("Elección reservada a las doce clases nativas, fuera de combate y transformación")
                    runtime.drainOutcomes(p)
                    val state = runtime.read(p)
                    val old = state.runs[p.getId()]
                    if (old != null && (old.active() || old.restorePending)) throw IllegalStateException("Partida ya en curso")
                    val clazz = weapon - 12781
                    runtime.mutate(p, "select-" + UUID.randomUUID(), "select|" + p.getId() + "|" + clazz, state.revision) { _, s -> s.incarnations[p.getId()] = clazz }
                    p.sendMessage("Encarnación Gladiatrool seleccionada. Tu equipo ordinario queda conservado.")
                    view(p)
                } catch (e: Exception) {
                    message(p, e)
                }
                return true
            }
        }

        @JvmStatic
        fun enter(p: Player, map: Short, cell: Int, token: Int, expectedMap: Int): Boolean = enter(p, map, cell, token, expectedMap, null, null, -1)

        private fun enter(p: Player, map: Short, cell: Int, token: Int, expectedMap: Int, uiRequest: String?, uiPayload: String?, uiRevision: Long): Boolean {
            if (expectedMap != 12277 || token != 12804 || map.toInt() != 15000) return false
            val runtime = instance
            if (runtime == null) {
                if (requested) {
                    unavailable(p)
                    return true
                }
                return false
            }
            synchronized(p) {
                try {
                    if (p.getCurMap().getId().toInt() != 12277 || p.fight != null || GladiaPolicy.modernRefused(p.getClasse())) throw IllegalStateException("Entrada Gladiatrool rechazada antes de cualquier pago")
                    runtime.drainOutcomes(p)
                    val before = runtime.read(p)
                    val old = before.runs[p.getId()]
                    if (uiRequest != null && (before.revision != uiRevision || !canStart(p, before))) throw IllegalStateException("Entrada no disponible o vista obsoleta : actualiza antes de reintentar")
                    if (old != null && old.active()) {
                        runtime.resume(p, old)
                        view(p)
                        return true
                    }
                    val clazz = before.incarnations[p.getId()] ?: throw IllegalStateException("Elige primero una encarnación sobre una losa")
                    requireDestination(map, cell)
                    base(clazz)
                    for (spell in runtime.spells.kit(clazz)) if (World.world.getSort(spell) == null || World.world.getSort(spell)!!.getStatsByLevel(1) == null) throw IllegalStateException("Kit de entrada incompleto")
                    val normal = p.snapshotGladia()
                    val request = uiRequest ?: "entry-" + UUID.randomUUID()
                    val payload = uiPayload ?: "entry|" + p.getId() + "|" + clazz
                    val `object` = p.getItemTemplate(token, 1)
                    val ids: Set<Long> = if (`object` == null) emptySet() else setOf(`object`.getGuid())
                    if (QuestPersistenceFence.unsafe(p.getId()) || !feature.achievements.AchievementRuntime.allowSave(p)) throw IllegalStateException("Personaje en curso de reconciliación")
                    var result: GladiaStore.Result? = null
                    QuestPersistenceFence.exclusive().use {
                        if (!Database.getStatics().playerData.update(p)) throw SQLException("Guardado previo del personaje no confirmado")
                        if (`object` != null && !Database.getStatics().objectData.update(`object`)) throw SQLException("Guardado previo de la ficha no confirmado")
                        QuestPersistenceFence.begin(p.getId(), ids)
                        try {
                            result = runtime.mutate(p, request, payload, before.revision) { c, s -> runtime.engine.enter(s, p.getId(), p.getClasse(), clazz, normal, runtime.spells.kit(clazz), request) { debitEntry(c, p, `object`, normal) } }
                        } catch (uncertain: GladiaStore.Uncertain) {
                            val blocked = Pending()
                            blocked.request = request
                            blocked.payload = payload
                            blocked.objects = ids
                            runtime.pending[p.getId()] = blocked
                            throw uncertain
                        } catch (refused: Exception) {
                            QuestPersistenceFence.end(p.getId(), ids)
                            throw refused
                        }
                        reconcileEntryRam(p, result!!.state!!.runs[p.getId()])
                        QuestPersistenceFence.end(p.getId(), ids)
                    }
                    runtime.apply(p, result!!.state!!.runs[p.getId()])
                    p.fullPDV()
                    p.teleport(map, cell)
                    refresh(p)
                    view(p)
                } catch (e: Exception) {
                    message(p, e)
                }
                return true
            }
        }

        private fun debitEntry(c: Connection, p: Player, `object`: GameObject?, normal: Snapshot) {
            if (`object` == null || `object`.getTemplate().getId() != 12804 || `object`.getPosition() != Constant.ITEM_POS_NO_EQUIPED || `object`.getQuantity() < 1) throw IllegalStateException("Ficha de entrada ausente")
            val inventory = p.parseObjetsToDB()
            val after = `object`.getQuantity() - 1
            c.prepareStatement("SELECT objets,account,server FROM " + schema() + "`players` WHERE id=? FOR UPDATE").use { q ->
                q.setInt(1, p.getId())
                q.executeQuery().use { r ->
                    if (!r.next() || r.getInt(2) != p.getAccID() || r.getInt(3) != server() || inventory != r.getString(1)) throw SQLException("Inventario de entrada divergente")
                }
            }
            c.prepareStatement("UPDATE " + schema() + "`world.entity.objects` SET quantity=? WHERE id=? AND template=12804 AND quantity=? AND position=? AND stats=?").use { q ->
                q.setInt(1, after)
                q.setLong(2, `object`.getGuid())
                q.setInt(3, `object`.getQuantity())
                q.setInt(4, `object`.getPosition())
                q.setString(5, `object`.parseToSave() ?: "")
                if (q.executeUpdate() != 1) throw SQLException("Ficha de entrada modificada concurrentemente")
            }
            if (after == 0) {
                val remaining = StringBuilder()
                for (item in p.getItems().values) if (item.getGuid() != `object`.getGuid()) remaining.append(item.getGuid()).append('|')
                c.prepareStatement("UPDATE " + schema() + "`players` SET objets=? WHERE id=? AND objets=?").use { q ->
                    q.setString(1, remaining.toString())
                    q.setInt(2, p.getId())
                    q.setString(3, inventory)
                    if (q.executeUpdate() != 1) throw SQLException("Inventario de entrada no confirmado")
                }
            }
            normal.extra["entryObject"] = java.lang.Long.toString(`object`.getGuid())
            normal.extra["entryRemaining"] = Integer.toString(after)
        }

        private fun reconcileEntryRam(p: Player, run: Run?) {
            val key = run!!.normal.extra["entryObject"] ?: return
            val id = java.lang.Long.parseLong(key)
            val remaining = Integer.parseInt(run.normal.extra["entryRemaining"])
            val old = p.getItems()[id]
            if (old == null || old.getQuantity() == remaining) return
            if (old.getTemplate().getId() != 12804) throw IllegalStateException("Reconciliación de entrada incoherente")
            QuestPersistenceFence.retire(old)
            if (remaining == 0) p.getItems().remove(id)
            else {
                val replacement = GameObject(id, old.getTemplate().getId(), remaining, old.getPosition(), Stats(false, null), ArrayList(), HashMap(), HashMap(), old.getPuit(), old.getRarity(), old.getMimibiote())
                replacement.parseStringToStats(old.parseToSave() ?: "", false)
                p.getItems()[id] = replacement
                World.world.addGameObjectInWorld(replacement)
            }
        }

        private fun refresh(p: Player) {
            SocketManager.GAME_SEND_SPELL_LIST(p)
            SocketManager.GAME_SEND_STATS_PACKET(p)
            SocketManager.GAME_SEND_ALTER_GM_PACKET(p.getCurMap(), p)
        }

        private fun requireDestination(map: Short, cell: Int) {
            val target = World.world.getMap(map)
            if (target == null || target.getCase(cell) == null) throw IllegalStateException("Destino Gladiatrool no disponible antes de la transacción")
        }

        private fun controlledTeleport(p: Player, map: Short, cell: Int) {
            requireDestination(map, cell)
            val prior = CONTROLLED_TELEPORT.get()
            CONTROLLED_TELEPORT.set(p.getId())
            try {
                p.teleport(map, cell)
            } finally {
                if (prior == null) CONTROLLED_TELEPORT.remove() else CONTROLLED_TELEPORT.set(prior)
            }
            if (p.getCurMap().getId() != map || p.getCurCell()!!.getId() != cell) throw IllegalStateException("Teletransporte no confirmado ; retomar la partida sin nuevo pago")
        }

        @JvmStatic
        fun spellPlace(p: Player, spell: Int, place: Char?): Boolean {
            val runtime = instance ?: return false
            synchronized(p) {
                try {
                    if (!p.isGladiaRun()) throw IllegalStateException("Partida ausente")
                    val cached = p.getGladiaRun()
                    val before = runtime.read(p)
                    val result = runtime.mutate(p, "bar-" + UUID.randomUUID(), "bar|" + cached.id + "|" + spell + "|" + place, before.revision) { _, s -> runtime.engine.spellPlace(GladiaEngine.run(s, p.getId(), cached.id!!), spell, place) }
                    runtime.apply(p, result.state!!.runs[p.getId()])
                    SocketManager.GAME_SEND_SPELL_LIST(p)
                    return true
                } catch (e: Exception) {
                    message(p, e)
                    return false
                }
            }
        }

        @JvmStatic
        fun canFight(p: Player): Boolean {
            val runtime = instance ?: return !requested
            val r = if (p.isGladiaRun()) p.getGladiaRun() else null
            return r != null && r.phase == Phase.READY && p.getCurMap().getId().toInt() == 15000 + 8 * (r.room - 1) && !runtime.pending.containsKey(p.getId())
        }

        @JvmStatic
        fun begin(fight: Fight, p: Player): Boolean {
            val runtime = instance ?: return !requested
            synchronized(p) {
                try {
                    if (!canFight(p)) return false
                    val cached = p.getGladiaRun()
                    val participants = ArrayList<Int>()
                    for (f in fight.getTeam0().values) if (f.getPlayer() != null && !f.isInvocation) {
                        val partnerPlayer = f.getPlayer()!!
                        val partner = if (partnerPlayer.isGladiaRun()) partnerPlayer.getGladiaRun() else null
                        if (partner == null || partner.room != cached.room || partner.phase != Phase.FIGHT) throw IllegalStateException("Pareja en otra sala o partida")
                        participants.add(partnerPlayer.getId())
                    }
                    if (!participants.contains(p.getId())) participants.add(p.getId())
                    if (participants.size > 2) throw IllegalStateException("Tercer participante rechazado")
                    val key = synchronized(runtime.fights) { runtime.fights.computeIfAbsent(fight) { cached.id + "-" + cached.room + "-" + fight.getId() } }
                    val s = runtime.read(p)
                    val result = runtime.mutate(p, "begin-" + cached.id + "-" + cached.room, "begin|" + key + "|" + p.getId(), s.revision) { _, state -> runtime.engine.beginFight(GladiaEngine.run(state, p.getId(), cached.id!!), key, participants) }
                    runtime.apply(p, result.state!!.runs[p.getId()])
                    return true
                } catch (e: Exception) {
                    message(p, e)
                    return false
                }
            }
        }

        @JvmStatic
        fun prepareCombat(fight: Fight): Boolean {
            if (fight.getType() != Constant.FIGHT_TYPE_GLADIATROOL) return true
            val runtime = instance ?: return !requested
            val participants = ArrayList<Int>()
            for (f in fight.getTeam0().values) if (f.getPlayer() != null && !f.isInvocation) participants.add(f.getPlayer()!!.getId())
            val key = runtime.fights[fight]
            for (f in fight.getTeam0().values) if (f.getPlayer() != null && !f.isInvocation) {
                val p = f.getPlayer()!!
                synchronized(p) {
                    try {
                        val cached = p.getGladiaRun()
                        val before = runtime.read(p)
                        val result = runtime.mutate(p, "members-" + cached.id + "-" + cached.room, "members|" + key + "|" + participants, before.revision) { _, s -> runtime.engine.fightParticipants(GladiaEngine.run(s, p.getId(), cached.id!!), key, participants) }
                        runtime.apply(p, result.state!!.runs[p.getId()])
                    } catch (e: Exception) {
                        message(p, e)
                        return false
                    }
                }
            }
            return true
        }

        @JvmStatic
        fun combatStart(fight: Fight) {
            captureHunts(fight)
            val runtime = instance
            if (runtime == null || fight.getType() != Constant.FIGHT_TYPE_GLADIATROOL) return
            for (f in fight.getTeam0().values) if (f.getPlayer() != null && !f.isInvocation)
                GladiaFightRules.attach(fight, f, f.getPlayer()!!.getGladiaRun())
            for (f in fight.getTeam1().values) GladiaFightRules.attachEnemy(fight, f)
        }

        private fun captureHunts(fight: Fight?) {
            val runtime = instance
            if (runtime == null || !runtime.quests!!.sacheurAvailable() || fight == null || fight.getType() != Constant.FIGHT_TYPE_PVM) return
            synchronized(runtime.hunts) {
                if (runtime.hunts.containsKey(fight)) return
                val captures = TreeMap<Int, GladiaOutcomes.Outcome>()
                val key = UUID.randomUUID().toString()
                val actors = ArrayList(fight.getTeam0().values)
                actors.sortBy { it.getId() }
                for (fighter in actors) {
                    val p = fighter.getPlayer()
                    if (p == null || fighter.isInvocation || fighter.isDouble || fighter.hasLeft() || captures.containsKey(p.getAccID())) continue
                    synchronized(p) {
                        try {
                            val q = runtime.read(p).quests["sacheur"]
                            if (q == null || !q.active) return@synchronized
                            val event = GladiaOutcomes.Outcome()
                            event.kind = "HUNT"
                            event.server = server()
                            event.account = p.getAccID()
                            event.owner = p.getId()
                            event.run = q.cycle
                            event.fight = key
                            event.won = true
                            event.occurredAt = System.currentTimeMillis()
                            captures[p.getAccID()] = event
                        } catch (e: Exception) {
                            message(p, e)
                        }
                    }
                }
                runtime.hunts[fight] = captures
            }
        }

        @JvmStatic
        fun huntVictory(fight: Fight?, winningTeam: Int) {
            val runtime = instance
            if (runtime == null || fight == null || winningTeam != 1 || fight.getType() != Constant.FIGHT_TYPE_PVM || fight.getTurnTotal() < 1) return
            val captures = runtime.hunts[fight]
            if (captures == null || captures.isEmpty()) return
            val killed = ArrayList<String>()
            for (enemy in ArrayList(fight.getTeam1().values)) if (enemy.getMob() != null && !enemy.isInvocation && !enemy.isDouble) {
                if (!enemy.isDead || enemy.hasLeft()) return
                killed.add(Integer.toString(enemy.getMob()!!.template.getId()))
            }
            if (killed.isEmpty()) return
            killed.sortBy { Integer.parseInt(it) }
            for (outcome in captures.values) {
                val actor = fight.getTeam0()[outcome.owner]
                val p = actor?.getPlayer()
                if (p == null || actor.hasLeft()) continue
                synchronized(p) {
                    try {
                        outcome.defeated = ArrayList(killed)
                        runtime.submitOutcome(p, outcome)
                    } catch (e: Exception) {
                        message(p, e)
                    }
                }
            }
        }

        @JvmStatic
        fun finished(fight: Fight, won: Boolean) {
            val runtime = instance
            if (runtime == null || fight.getType() != Constant.FIGHT_TYPE_GLADIATROOL) return
            val key = runtime.fights[fight] ?: return
            val challenges = fight.getAllChallenges().values.count { it != null && it.getWin() }
            val monsters = ArrayList<String>()
            for (f in fight.getTeam1().values) if (f.getMob() != null && !f.isInvocation && !f.isDouble && f.isDead && !f.hasLeft()) monsters.add(Integer.toString(f.getMob()!!.template.getId()))
            for (f in fight.getTeam0().values) if (f.getPlayer() != null && !f.isInvocation) {
                val p = f.getPlayer()!!
                synchronized(p) {
                    try {
                        if (!p.isGladiaRun()) return@synchronized
                        val cached = p.getGladiaRun()
                        val outcome = GladiaOutcomes.Outcome()
                        outcome.server = server()
                        outcome.account = p.getAccID()
                        outcome.owner = p.getId()
                        outcome.run = cached.id
                        outcome.room = cached.room
                        outcome.fight = key
                        outcome.won = won
                        outcome.challenges = challenges
                        outcome.defeated = ArrayList(monsters)
                        outcome.occurredAt = System.currentTimeMillis()
                        runtime.submitOutcome(p, outcome)
                    } catch (e: Exception) {
                        message(p, e)
                    }
                }
            }
            GladiaFightRules.clear(fight)
            runtime.fights.remove(fight)
        }

        @JvmStatic
        fun afterHuntFight(p: Player?) {
            val runtime = instance
            if (runtime == null || p == null || !runtime.quests!!.sacheurAvailable()) return
            synchronized(p) {
                try {
                    runtime.drainOutcomes(p)
                } catch (e: Exception) {
                    message(p, e)
                }
            }
        }

        @JvmStatic
        fun afterFight(p: Player) {
            val runtime = instance
            if (runtime == null || !p.isGladiaRun()) return
            synchronized(p) {
                try {
                    runtime.drainOutcomes(p)
                    val r = p.getGladiaRun()
                    if (r.phase == Phase.LOST) exit(p, true) else view(p)
                } catch (e: Exception) {
                    message(p, e)
                }
            }
        }

        @JvmStatic
        fun playerLeft(p: Player) {
            val runtime = instance
            if (runtime == null || p.fight != null || !p.isGladiaRun()) return
            synchronized(p) {
                try {
                    runtime.drainOutcomes(p)
                    val r = p.getGladiaRun()
                    if (r.phase == Phase.FIGHT) {
                        val outcome = GladiaOutcomes.Outcome()
                        outcome.server = server()
                        outcome.account = p.getAccID()
                        outcome.owner = p.getId()
                        outcome.run = r.id
                        outcome.room = r.room
                        outcome.fight = r.fightKey
                        outcome.won = false
                        runtime.submitOutcome(p, outcome)
                    }
                    exit(p, true)
                } catch (e: Exception) {
                    message(p, e)
                }
            }
        }

        @JvmStatic
        fun allowedTeleport(p: Player, map: Short): Boolean {
            val runtime = instance
            if (runtime == null) return !requested || (!p.isGladiaRun() && !Constant.isInGladiatorDonjon(map.toInt()) && (p.curMap == null || !Constant.isInGladiatorDonjon(p.getCurMap().getId().toInt())))
            if (CONTROLLED_TELEPORT.get() == p.getId()) return true
            val r = if (p.isGladiaRun()) p.getGladiaRun() else null
            if (r == null) return !Constant.isInGladiatorDonjon(map.toInt())
            return map.toInt() == 15000 + 8 * (r.room - 1) && r.active() && r.phase != Phase.FIGHT
        }

        @JvmStatic
        fun exit(p: Player, abandon: Boolean) {
            val runtime = instance
            if (runtime == null) {
                if (requested) unavailable(p)
                return
            }
            synchronized(p) {
                try {
                    if (p.fight != null) throw IllegalStateException("Sal primero del combate por el recorrido nativo")
                    runtime.drainOutcomes(p)
                    val before = runtime.read(p)
                    val r = before.runs[p.getId()] ?: return@synchronized
                    if (!r.active() && !r.restorePending) {
                        view(p)
                        return@synchronized
                    }
                    requireDestination(r.normal.map.toShort(), r.normal.cell)
                    val result = runtime.mutate(p, "exit-" + r.id, "exit|" + r.id, before.revision) { _, s -> runtime.engine.exit(s, GladiaEngine.run(s, p.getId(), r.id!!), abandon) }
                    runtime.apply(p, result.state!!.runs[p.getId()])
                    p.restoreGladia()
                    controlledTeleport(p, r.normal.map.toShort(), r.normal.cell)
                    refresh(p)
                    val current = runtime.read(p)
                    runtime.mutate(p, "restored-" + r.id, "restored|" + r.id, current.revision) { _, s -> runtime.engine.restored(GladiaEngine.run(s, p.getId(), r.id!!)) }
                    view(p)
                } catch (e: Exception) {
                    message(p, e)
                }
            }
        }

        @JvmStatic
        fun login(p: Player): Boolean {
            val runtime = instance
            if (runtime == null) {
                val allow = !requested || p.curMap == null || !Constant.isInGladiatorDonjon(p.getCurMap().getId().toInt())
                if (!allow) unavailable(p)
                return allow
            }
            synchronized(p) {
                try {
                    if (runtime.pending.containsKey(p.getId())) {
                        view(p)
                        if (runtime.pending.containsKey(p.getId())) return false
                    }
                    runtime.drainOutcomes(p)
                    var state = runtime.read(p)
                    var r = state.runs[p.getId()]
                    if (r == null) return true
                    if (r.phase == Phase.FIGHT && p.fight == null) {
                        val orphanId = r.id
                        runtime.mutate(p, "orphan-" + r.id + "-" + r.room, "orphan|" + r.id, state.revision) { _, s -> runtime.engine.exit(s, GladiaEngine.run(s, p.getId(), orphanId!!), true) }
                        state = runtime.read(p)
                        r = state.runs[p.getId()]
                    }
                    if (r!!.restorePending) {
                        runtime.apply(p, r)
                        exit(p, true)
                        return !p.isGladiaRun()
                    }
                    if (r.active()) {
                        runtime.resume(p, r)
                        view(p)
                    }
                    return true
                } catch (e: Exception) {
                    message(p, e)
                    return false
                }
            }
        }

        @JvmStatic
        fun view(p: Player) {
            val runtime = instance
            if (runtime == null) {
                if (requested) unavailable(p)
                return
            }
            try {
                val blocked = runtime.pending[p.getId()]
                if (blocked != null) {
                    synchronized(p) {
                        val result = runtime.store.confirm(server(), p.getAccID(), blocked.request, blocked.payload)
                        // confirm verrouille el agrégat : null signifie transacción resuelta
                        // sin recibido, y no un simple plazo red.
                        var reward: GameObject? = null
                        QuestPersistenceFence.exclusive().use {
                            if (result != null) {
                                if (blocked.reward) reward = runtime.reconcileRewardRam(p, result.state, blocked.delivery)
                                else {
                                    val r = GladiaEngine.run(result.state!!, p.getId(), blocked.request!!)
                                    reconcileEntryRam(p, r)
                                }
                            }
                            QuestPersistenceFence.end(p.getId(), blocked.objects!!)
                            runtime.pending.remove(p.getId())
                        }
                        if (reward != null) {
                            SocketManager.GAME_SEND_OAKO_PACKET(p, reward!!)
                            SocketManager.GAME_SEND_Ow_PACKET(p)
                        }
                        if (result != null && !blocked.reward) runtime.resume(p, result.state!!.runs[p.getId()]!!)
                        else if (result == null) p.sendMessage("Operación no aplicada, ningún débito efectuado. Puedes volver a hacer una petición.")
                    }
                }
                synchronized(p) {
                    runtime.drainOutcomes(p)
                    GladiaProtocol.send(p, runtime.read(p))
                }
            } catch (e: Exception) {
                message(p, e)
            }
        }

        private fun dialogNpc(p: Player?): Int {
            val action: game.action.ExchangeAction<*>? = p?.getExchangeAction()
            if (p == null || p.curMap == null || action == null || action.type != game.action.ExchangeAction.TALKING_WITH) return 0
            val value = action.value
            if (value !is Int) return 0
            val npc = p.getCurMap().getNpc(value)
            return if (npc == null) 0 else npc.template.id
        }

        @JvmStatic
        fun dialog(p: Player?, question: Int, original: String): String? {
            val runtime = instance
            if (runtime == null || p == null || p.fight != null) return original
            val npc = dialogNpc(p)
            if (npc == 0) return original
            return GladiaDialogs.extend(original, npc, p.getCurMap().getId().toInt(), question, p.getLevel(), !p.isGladiaRun() && runtime.quests!!.marathonAvailable(java.time.Instant.now()), !p.isGladiaRun() && runtime.quests!!.sacheurAvailable())
        }

        @JvmStatic
        fun legacyKarnageResponse(p: Player?, answer: entity.npc.NpcAnswer?): Boolean {
            if (!requested || p == null || answer == null || p.curMap == null || p.getCurMap().getId().toInt() != 3451 || dialogNpc(p) != 1453) return false
            var karnage = false
            for (action in answer.actions) if (action.id == 49 && action.args != null && action.args!!.javaSplit(",")[0] == "12827") karnage = true
            val legacy = GladiaLegacyShop.reserved(answer.id)
            if (!karnage && !legacy) return false
            synchronized(p) {
                try {
                    val runtime = instance
                    if (runtime == null) unavailable(p)
                    else {
                        if (p.getLevel() < 50) throw IllegalStateException("Nivel 50 requerido")
                        if (karnage) runtime.claimKarnage(p) else runtime.claimLegacy(p, answer)
                    }
                } catch (e: Exception) {
                    message(p, e)
                } finally {
                    p.setExchangeAction(null)
                    p.setIsOnDialogAction(-1)
                    SocketManager.GAME_SEND_END_DIALOG_PACKET(p.getGameClient())
                }
                view(p)
            }
            return true
        }

        @JvmStatic
        fun response(p: Player?, question: Int, answer: Int): Boolean {
            if (!GladiaDialogs.reserved(answer)) return false
            val runtime = instance
            if (runtime == null || p == null) return true
            synchronized(p) {
                try {
                    val npc = dialogNpc(p)
                    if (p.fight != null || p.getLevel() < 50 || !GladiaDialogs.context(npc, p.getCurMap().getId().toInt(), question)) throw IllegalStateException("Diálogo Gladiatrool no autorizado")
                    if (answer == GladiaDialogs.CLAIM_KARNAGE) {
                        if (npc != 1453 || p.getCurMap().getId().toInt() != 3451) throw IllegalStateException("Entrega Karnage reservada a Gladiatroc")
                        runtime.claimKarnage(p)
                    } else if (answer != GladiaDialogs.VIEW) {
                        val marathon = answer == GladiaDialogs.ACCEPT_MARATHON || answer == GladiaDialogs.CLAIM_MARATHON
                        if (p.isGladiaRun() || marathon && npc != 1455 || !marathon && (npc != 405 || p.getCurMap().getId().toInt() != 12277)) throw IllegalStateException("Recorrido de misión inaccesible aquí")
                        val before = runtime.read(p)
                        val now = java.time.Instant.now()
                        val operation = if (answer == GladiaDialogs.ACCEPT_MARATHON) "accept" else "claim"
                        runtime.mutate(p, "quest-" + UUID.randomUUID(), (if (marathon) "marathon" else "twelve") + "|" + operation + "|" + p.getId(), before.revision) { _, s ->
                            when (answer) {
                                GladiaDialogs.ACCEPT_MARATHON -> runtime.quests!!.acceptMarathon(s, now)
                                GladiaDialogs.CLAIM_MARATHON -> runtime.quests!!.claimMarathon(s, npc, now)
                                GladiaDialogs.ACCEPT_TWELVE -> runtime.quests!!.acceptTwelve(s, npc, now)
                                GladiaDialogs.ACCEPT_SACHEUR -> runtime.quests!!.acceptSacheur(s, "hunt-" + UUID.randomUUID(), runtime.quests!!.nextSacheurPool(java.util.concurrent.ThreadLocalRandom.current()), now)
                                GladiaDialogs.CLAIM_SACHEUR -> runtime.quests!!.claimSacheur(s, npc)
                                else -> runtime.quests!!.claimTwelve(s, npc)
                            }
                        }
                    }
                    // Le contrôle natif a consommé la réponse ; fermer son dialogue et
                    // abrir una consultation, sin guardar de autoridad de PNJ lado UI.
                    if (!(answer == GladiaDialogs.VIEW && npc == 1453 && p.getCurMap().getId().toInt() == 3451)) {
                        p.setExchangeAction(null)
                        p.setIsOnDialogAction(-1)
                        SocketManager.GAME_SEND_END_DIALOG_PACKET(p.getGameClient())
                    }
                    view(p)
                } catch (e: Exception) {
                    message(p, e)
                    p.setExchangeAction(null)
                    p.setIsOnDialogAction(-1)
                    SocketManager.GAME_SEND_END_DIALOG_PACKET(p.getGameClient())
                }
            }
            return true
        }

        @JvmStatic
        @Throws(Exception::class)
        fun action(p: Player, request: String, payload: String, revision: Long, action: String, argument: String, slot: Int) {
            val runtime = instance ?: throw IllegalStateException("Gladiatrool indisponible")
            if (action == "start") {
                if (argument.isNotEmpty() || slot != 0) throw IllegalArgumentException("Argumento de entrada inválido")
                enter(p, 15000.toShort(), 338, 12804, 12277, "entry-$request", payload, revision)
                view(p)
                return
            }
            if (action == "wallet") {
                synchronized(p) { runtime.claimWallet(p, request, payload, revision, argument) }
                view(p)
                return
            }
            if (action == "reward") {
                synchronized(p) { runtime.claimFinal(p, request, payload, revision, argument) }
                view(p)
                return
            }
            synchronized(p) {
                if (p.fight != null || !p.isGladiaRun()) throw IllegalStateException("Tienda inaccesible en combate o fuera de partida")
                runtime.drainOutcomes(p)
                val id = p.getGladiaRun().id
                val nextMap = (15000 + 8 * p.getGladiaRun().room).toShort()
                val nextCell: Int
                if (action == "next") {
                    val target = World.world.getMap(nextMap) ?: throw IllegalStateException("Sala siguiente no disponible")
                    nextCell = target.getRandomFreeCellId()
                    requireDestination(nextMap, nextCell)
                } else nextCell = -1
                val result = runtime.mutate(p, request, payload, revision) { _, s ->
                    val r = GladiaEngine.run(s, p.getId(), id!!)
                    runtime.engine.reconcileCoins(r)
                    when (action) {
                        "buy" -> runtime.engine.buy(r, argument, slot)
                        "replace" -> runtime.engine.replace(r, argument, slot)
                        "sell" -> runtime.engine.sell(r, slot)
                        "merge" -> runtime.engine.merge(r, slot, Integer.parseInt(argument))
                        "reroll" -> runtime.engine.reroll(r)
                        "next" -> runtime.engine.next(r)
                        else -> throw IllegalStateException("Acción desconocida")
                    }
                }
                val published = GladiaEngine.run(result.state!!, p.getId(), id!!)
                runtime.apply(p, published)
                if (action == "next" && !result.duplicate) {
                    if (nextMap.toInt() != 15000 + 8 * (published.room - 1)) throw IllegalStateException("El destino de la sala no coincide")
                    p.fullPDV()
                    controlledTeleport(p, nextMap, nextCell)
                }
                refresh(p)
                view(p)
            }
        }

        @JvmStatic
        fun openWalletShop(p: Player?, npcId: Int): Boolean {
            if (!requested || p == null || p.curMap == null || p.getCurMap().getId().toInt() != 3451) return false
            val npc = p.getCurMap().getNpc(npcId)
            if (npc == null || npc.template.id != 1453) return false
            synchronized(p) {
                try {
                    val runtime = instance
                    if (runtime == null) {
                        unavailable(p)
                        return true
                    }
                    if (p.fight != null || p.isGladiaRun() || p.getLevel() < 50 || p.getExchangeAction() != null) throw IllegalStateException("Tienda no disponible durante esta acción")
                    p.setExchangeAction(game.action.ExchangeAction(game.action.ExchangeAction.TALKING_WITH, npcId))
                    view(p)
                } catch (e: Exception) {
                    message(p, e)
                }
            }
            return true
        }
    }

    @Throws(Exception::class)
    private fun read(p: Player): GladiaState = store.read(server(), p.getAccID())

    @Throws(Exception::class)
    private fun mutate(p: Player, request: String, payload: String, revision: Long, mutation: GladiaStore.Mutation): GladiaStore.Result {
        if (pending.containsKey(p.getId())) throw IllegalStateException("Una transacción espera su confirmación ; consultar sin repetir la acción")
        return store.execute(server(), p.getAccID(), request, payload, revision, mutation)
    }

    private fun apply(p: Player, r: Run?) {
        if (r == null) return
        val stats = base(r.incarnation)
        for (bonus in r.permanentStats.entries) stats.addOneStat(bonus.key, bonus.value)
        for (t in r.slots) if (t != null) for (e in t.stats.entries) stats.addOneStat(e.key, e.value)
        p.applyGladia(r, stats)
    }

    private fun resume(p: Player, r: Run) {
        val map = (15000 + 8 * (r.room - 1)).toShort()
        val target = World.world.getMap(map) ?: throw IllegalStateException("Carta de continuación no disponible")
        apply(p, r)
        if (p.fight == null && p.getCurMap().getId() != map) controlledTeleport(p, map, target.getRandomFreeCellId())
        refresh(p)
    }

    @Throws(Exception::class)
    private fun settle(p: Player, outcome: GladiaOutcomes.Outcome) {
        if (outcome.server != server() || outcome.account != p.getAccID() || outcome.owner != p.getId()) throw IllegalStateException("Propietario del resultado divergente")
        val before = read(p)
        val result = mutate(p, outcome.request(), outcome.payload(), before.revision) { _, s ->
            if ("HUNT" == outcome.kind) {
                val killed = TreeMap<Int?, Int?>()
                for (monster in outcome.defeated) killed.merge(Integer.parseInt(monster), 1) { a, b -> Math.addExact(a, b) }
                quests!!.killsForCycle(s, outcome.run, outcome.request(), killed, outcome.won)
                return@mutate
            }
            val run = GladiaEngine.run(s, p.getId(), outcome.run!!)
            engine.finish(run, outcome.fight!!, outcome.won, outcome.challenges, outcome.defeated)
            // Los anciens diarios sin fecha quedan encaissables, pero 
            // valident jamás rétroactivement una misión cotidiana.
            if (outcome.won && outcome.occurredAt > 0) quests!!.victory(s, run, java.time.Instant.ofEpochMilli(outcome.occurredAt))
        }
        if ("HUNT" != outcome.kind) apply(p, result.state!!.runs[p.getId()])
    }

    @Throws(Exception::class)
    private fun submitOutcome(p: Player, outcome: GladiaOutcomes.Outcome) {
        settlements.submit(outcome) { o -> settle(p, o) }
    }

    @Throws(Exception::class)
    private fun drainOutcomes(p: Player) {
        settlements.drain(server(), p.getAccID(), p.getId()) { o -> settle(p, o) }
    }

    @Throws(Exception::class)
    private fun reconcileRewardRam(p: Player, state: GladiaState?): GameObject = reconcileRewardRam(p, state, "karnage")

    @Throws(Exception::class)
    private fun reconcileRewardRam(p: Player, state: GladiaState?, delivery: String): GameObject {
        if (delivery != "karnage" && delivery != "bouftea") {
            QuestPersistenceFence.assertExclusive()
            var `object`: GameObject? = null
            var pet: entity.pet.PetEntry? = null
            Database.getDynamics().dataSource.connection.use { c ->
                val d = state!!.deliveries[delivery]
                `object` = GladiaLegacyShop.committed(c, rewardTables(), d, p.getAccID(), server(), p.getId())
                if (d!!.template == 30402 || d.template == 11781) pet = GladiaLegacyShop.committedPet(c, rewardTables(), d)
            }
            val existing = World.world.getGameObject(`object`!!.getGuid())
            if (existing != null && (existing.getTemplate().getId() != `object`!!.getTemplate().getId() || existing.parseToSave() ?: "" != `object`!!.parseToSave() ?: "")) throw IllegalStateException("Objeto RAM divergente : reconciliación necesaria")
            World.world.addGameObjectInWorld(`object`!!)
            if (pet != null) World.world.addPetsEntry(pet!!)
            p.addObject(`object`!!, false)
            return `object`!!
        }
        QuestPersistenceFence.assertExclusive()
        var assets: GladiaRewards.Assets? = null
        Database.getDynamics().dataSource.connection.use { c ->
            assets = GladiaRewards.committed(c, rewardTables(), state!!.deliveries[delivery], p.getAccID(), server(), p.getId())
        }
        val old = World.world.getGameObject(assets!!.certificate.getGuid())
        if (old != null && (old.getTemplate().getId() != assets!!.certificate.getTemplate().getId() || old.parseToSave() ?: "" != assets!!.certificate.parseToSave() ?: "")) throw IllegalStateException("Certificado RAM divergente : reconciliación necesaria")
        World.world.addMount(assets!!.mount)
        World.world.addGameObjectInWorld(assets!!.certificate)
        p.addObject(assets!!.certificate, false)
        return assets!!.certificate
    }

    @Throws(Exception::class)
    private fun claimKarnage(p: Player) {
        if (p.isGladiaRun() || p.fight != null || QuestPersistenceFence.unsafe(p.getId()) || !feature.achievements.AchievementRuntime.allowSave(p) || pending.containsKey(p.getId())) throw IllegalStateException("Personaje ocupado o en reconciliación")
        Database.getDynamics().dataSource.connection.use { c -> GladiaRewards.validateStorage(c, rewardTables()) }
        if (World.world.getObjTemplate(12827) == null) throw IllegalStateException("Certificat Karnage natif absent")
        drainOutcomes(p)
        val before = read(p)
        if (before.karnageUnlocked || before.oldMedals < 80) throw IllegalStateException("Karnage ya desbloqueado o se requieren 80 antiguas Medallas")
        val `object` = Database.getStatics().worldEntityData.getNextObjectId()
        val mount = Database.getStatics().worldEntityData.getNextMountId()
        val prepared = GladiaRewards.prepareMount(mount, p.getId())
        val certificate = GladiaRewards.prepareCertificate(`object`, "", 0, 0, -1)
        certificate.setMountStats(p, prepared, false)
        val stats = certificate.parseToSave() ?: ""
        val request = "karnage-" + UUID.randomUUID()
        val payload = "karnage|" + p.getId()
        val blocked = Pending()
        blocked.request = request
        blocked.payload = payload
        blocked.objects = setOf(`object`)
        blocked.reward = true
        var published: GameObject? = null
        QuestPersistenceFence.exclusive().use {
            if (!Database.getStatics().playerData.update(p)) throw SQLException("Guardado previo de entrega no confirmado")
            val inventory = p.parseObjetsToDB()
            QuestPersistenceFence.begin(p.getId(), blocked.objects!!)
            var result: GladiaStore.Result? = null
            try {
                result = mutate(p, request, payload, before.revision) { c, s -> GladiaRewards.grantKarnage(c, s, engine, rewardTables(), p.getAccID(), server(), p.getId(), inventory, `object`, mount, stats) }
            } catch (uncertain: GladiaStore.Uncertain) {
                pending[p.getId()] = blocked
                throw uncertain
            } catch (rejected: Exception) {
                QuestPersistenceFence.end(p.getId(), blocked.objects!!)
                throw rejected
            }
            // La transacción es confirmada. Un fallo de publicación RAM guarda
            // la clôture et le reçu ; une consultation reprend sans redébit.
            pending[p.getId()] = blocked
            published = reconcileRewardRam(p, result.state)
            QuestPersistenceFence.end(p.getId(), blocked.objects!!)
            pending.remove(p.getId())
        }
        SocketManager.GAME_SEND_OAKO_PACKET(p, published!!)
        SocketManager.GAME_SEND_Ow_PACKET(p)
        p.sendMessage("Karnage entregado : 80 antiguas Medallas intercambiadas. La progresión Valerosa está desbloqueada.")
    }

    @Throws(Exception::class)
    private fun claimLegacy(p: Player, answer: entity.npc.NpcAnswer) {
        if (p.isGladiaRun() || p.fight != null || QuestPersistenceFence.unsafe(p.getId()) || !feature.achievements.AchievementRuntime.allowSave(p) || pending.containsKey(p.getId())) throw IllegalStateException("Personaje ocupado o en reconciliación")
        var nativeArgs: String? = null
        for (action in answer.actions) if (action.id == 49) {
            if (nativeArgs != null) throw IllegalStateException("Intercambio histórico múltiple")
            nativeArgs = action.args
        }
        val args = nativeArgs
        val offer = GladiaLegacyShop.offer(answer.id, args!!)
        val template = World.world.getObjTemplate(offer[0]) ?: throw IllegalStateException("Objeto histórico ausente del catálogo")
        drainOutcomes(p)
        val before = read(p)
        if (before.oldMedals < offer[1]) throw IllegalStateException("Antiguas Medallas compartidas insuficientes")
        val `object` = Database.getStatics().worldEntityData.getNextObjectId()
        val prepared = GladiaLegacyShop.prepareNative(`object`, offer[0])
        val stats = prepared.parseToSave() ?: ""
        val request = "legacy-" + UUID.randomUUID()
        val payload = "legacy|" + p.getId() + "|" + answer.id
        val blocked = Pending()
        blocked.request = request
        blocked.payload = payload
        blocked.objects = setOf(`object`)
        blocked.reward = true
        blocked.delivery = request
        var published: GameObject? = null
        QuestPersistenceFence.exclusive().use {
            if (!Database.getStatics().playerData.update(p)) throw SQLException("Guardado previo no confirmado")
            val inventory = p.parseObjetsToDB()
            QuestPersistenceFence.begin(p.getId(), blocked.objects!!)
            var result: GladiaStore.Result? = null
            try {
                result = mutate(p, request, payload, before.revision) { c, s -> GladiaLegacyShop.grant(c, s, rewardTables(), p.getAccID(), server(), p.getId(), inventory, request, answer.id, args, `object`, stats) }
            } catch (uncertain: GladiaStore.Uncertain) {
                pending[p.getId()] = blocked
                throw uncertain
            } catch (rejected: Exception) {
                QuestPersistenceFence.end(p.getId(), blocked.objects!!)
                throw rejected
            }
            pending[p.getId()] = blocked
            published = reconcileRewardRam(p, result.state, request)
            QuestPersistenceFence.end(p.getId(), blocked.objects!!)
            pending.remove(p.getId())
        }
        SocketManager.GAME_SEND_OAKO_PACKET(p, published!!)
        SocketManager.GAME_SEND_Ow_PACKET(p)
        p.sendMessage("Objeto entregado por " + offer[1] + " antiguas Medallas compartidas (tarifa histórica Demonis).")
    }

    @Throws(Exception::class)
    private fun claimWallet(p: Player, request: String, payload: String, revision: Long, key: String) {
        if (!rewardShop(p) || p.getLevel() < 50 || QuestPersistenceFence.unsafe(p.getId()) || !feature.achievements.AchievementRuntime.allowSave(p) || pending.containsKey(p.getId())) throw IllegalStateException("Compra reservada a Gladiatroc, fuera de partida")
        drainOutcomes(p)
        val before = read(p)
        if (before.revision != revision) throw IllegalStateException("Vista obsoleta : actualiza antes de comprar")
        val offer = walletShop!!.offer(key)
        if ((if (offer.currency == "GLADIATONS") before.gladiatons else before.oldMedals) < offer.price) throw IllegalStateException("Saldo compartido insuficiente")
        val `object` = Database.getStatics().worldEntityData.getNextObjectId()
        val prepared = GladiaLegacyShop.prepareNative(`object`, offer.template)
        val stats = prepared.parseToSave() ?: ""
        val operation = (if (offer.currency == "GLADIATONS") "wallet-" else "legacy-") + request
        val blocked = Pending()
        blocked.request = operation
        blocked.payload = payload
        blocked.objects = setOf(`object`)
        blocked.reward = true
        blocked.delivery = operation
        var published: GameObject? = null
        QuestPersistenceFence.exclusive().use {
            if (!Database.getStatics().playerData.update(p)) throw SQLException("Guardado previo no confirmado")
            val inventory = p.parseObjetsToDB()
            QuestPersistenceFence.begin(p.getId(), blocked.objects!!)
            var result: GladiaStore.Result? = null
            try {
                result = mutate(p, operation, payload, revision) { c, s -> walletShop!!.grant(c, s, rewardTables(), p.getAccID(), server(), p.getId(), inventory, operation, key, `object`, stats) }
            } catch (uncertain: GladiaStore.Uncertain) {
                pending[p.getId()] = blocked
                throw uncertain
            } catch (rejected: Exception) {
                QuestPersistenceFence.end(p.getId(), blocked.objects!!)
                throw rejected
            }
            pending[p.getId()] = blocked
            published = reconcileRewardRam(p, result.state, operation)
            QuestPersistenceFence.end(p.getId(), blocked.objects!!)
            pending.remove(p.getId())
        }
        SocketManager.GAME_SEND_OAKO_PACKET(p, published!!)
        SocketManager.GAME_SEND_Ow_PACKET(p)
        p.sendMessage(offer.name + " remis contre " + offer.price + " " + (if (offer.currency == "GLADIATONS") "Gladiatons" else "antiguas Medallas") + " compartidos.")
    }

    @Throws(Exception::class)
    private fun claimFinal(p: Player, request: String, payload: String, revision: Long, key: String) {
        if (!rewardShop(p) || p.getLevel() < 50 || QuestPersistenceFence.unsafe(p.getId()) || !feature.achievements.AchievementRuntime.allowSave(p) || pending.containsKey(p.getId())) throw IllegalStateException("Intercambio final reservado al diálogo de Gladiatroc, fuera de partida")
        drainOutcomes(p)
        val before = read(p)
        if (before.revision != revision) throw IllegalStateException("Vista obsoleta : actualiza antes de comprar")
        val offer = rewardCatalog!!.offer(key)
        if (!before.karnageUnlocked || before.valiantMedals < offer.price || offer.color == 92 && before.boufteaUnlocked) throw IllegalStateException("Recorrido Karnage requerido, medallas insuficientes o montura ya adquirida")
        val `object` = Database.getStatics().worldEntityData.getNextObjectId()
        val mount = if (offer.color == 92) Database.getStatics().worldEntityData.getNextMountId() else 0
        val prepared = if (offer.color == 92) GladiaRewards.prepareCertificate(`object`, 30403, "", 0, 0, -1) else GladiaLegacyShop.prepare(`object`, offer.template, "")
        if (mount != 0) prepared.setMountStats(p, GladiaRewards.prepareMount(mount, p.getId(), 92), false)
        val stats = prepared.parseToSave() ?: ""
        val operation = "final-$request"
        val blocked = Pending()
        blocked.request = operation
        blocked.payload = payload
        blocked.objects = setOf(`object`)
        blocked.reward = true
        blocked.delivery = if (mount == 0) operation else "bouftea"
        var published: GameObject? = null
        QuestPersistenceFence.exclusive().use {
            if (!Database.getStatics().playerData.update(p)) throw SQLException("Guardado previo no confirmado")
            val inventory = p.parseObjetsToDB()
            QuestPersistenceFence.begin(p.getId(), blocked.objects!!)
            var result: GladiaStore.Result? = null
            try {
                result = mutate(p, operation, payload, revision) { c, s ->
                    if (mount == 0) GladiaFinalShop.grantCosmetic(c, s, rewardTables(), rewardCatalog!!, p.getAccID(), server(), p.getId(), inventory, operation, key, `object`)
                    else GladiaRewards.grantBouftea(c, s, rewardTables(), rewardCatalog!!, p.getAccID(), server(), p.getId(), inventory, `object`, mount, stats)
                }
            } catch (uncertain: GladiaStore.Uncertain) {
                pending[p.getId()] = blocked
                throw uncertain
            } catch (rejected: Exception) {
                QuestPersistenceFence.end(p.getId(), blocked.objects!!)
                throw rejected
            }
            pending[p.getId()] = blocked
            published = reconcileRewardRam(p, result.state, blocked.delivery)
            QuestPersistenceFence.end(p.getId(), blocked.objects!!)
            pending.remove(p.getId())
        }
        SocketManager.GAME_SEND_OAKO_PACKET(p, published!!)
        SocketManager.GAME_SEND_Ow_PACKET(p)
        p.sendMessage(offer.name + " remis contre " + offer.price + " Médailles Valeureuses (tarif Demonis).")
    }

}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

