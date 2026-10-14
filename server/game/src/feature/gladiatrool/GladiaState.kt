/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: GladiaState.java
Descripción: Agrégat durable cuenta/servidor, salidas y portefeuille de el arena.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / MariaDB InnoDB / isolation de inventarios y hechizos ordinarios.
*/
package feature.gladiatrool

import java.util.*

class GladiaState {
    @JvmField var schema = 1
    @JvmField var revision: Long = 0
    @JvmField var gladiatons: Long = 0
    @JvmField var oldMedals: Long = 0
    @JvmField var valiantMedals: Long = 0
    @JvmField var freeEntries: Long = 0
    @JvmField var updatedAt: Long = 0
    @JvmField var karnageUnlocked = false
    @JvmField var runs: MutableMap<Int, Run> = LinkedHashMap()
    @JvmField var incarnations: MutableMap<Int, Int> = LinkedHashMap()
    @JvmField var quests: MutableMap<String, Quest> = LinkedHashMap()
    @JvmField var deliveries: MutableMap<String, Delivery> = LinkedHashMap()
    @JvmField var boufteaUnlocked = false
    @JvmField var migratedAssets: MutableSet<String> = LinkedHashSet()
    @JvmField var questClaims: MutableSet<String> = LinkedHashSet()
    @JvmField var assetMigrations: MutableMap<String, GladiaAssetMigration.Receipt> = LinkedHashMap()
    @JvmField var historicalKarnages: MutableMap<Int, GladiaKarnageMigration.Receipt> = LinkedHashMap()

    enum class Phase { READY, FIGHT, SHOP, COMPLETE, LOST, ABANDONED, EXITED }
    enum class Kind { STAT, SPELL, PASSIVE }
    enum class Grade { SIMPLE, MAGNUS, PERFECTUM, DIVINUS }

    class Snapshot {
        @JvmField var primaryClass = 0
        @JvmField var secondaryClass = 0
        @JvmField var spellPoints = 0
        @JvmField var morph = 0
        @JvmField var gfx = 0
        @JvmField var hp = 0
        @JvmField var map = 0
        @JvmField var cell = 0
        @JvmField var spells = ""
        @JvmField var spellBars = ""
        @JvmField var itemBars = ""
        @JvmField var modernPlaces = ""
        @JvmField var equippedWeapon: Long = 0
        @JvmField var mounted = false
        @JvmField var extra: MutableMap<String, String> = LinkedHashMap()
    }

    class Run {
        @JvmField var id: String? = null
        @JvmField var fightKey: String? = null
        @JvmField var owner = 0
        @JvmField var incarnation = 0
        @JvmField var room = 1
        @JvmField var wonRooms = 0
        @JvmField var rerolls = 0
        @JvmField var phase = Phase.READY
        @JvmField var coins: Long = 0
        @JvmField var revision: Long = 0
        @JvmField var createdAt: Long = 0
        @JvmField var updatedAt: Long = 0
        @JvmField var normal = Snapshot()
        @JvmField var participants: MutableList<Int> = ArrayList()
        @JvmField var shop: MutableList<Offer> = ArrayList()
        @JvmField var spells: MutableMap<Int, SpellLevel> = LinkedHashMap()
        @JvmField var spellPlaces: MutableMap<Int, Char> = LinkedHashMap()
        @JvmField var slots: Array<Tonic?> = arrayOfNulls(4)
        @JvmField var passive: Tonic? = null
        @JvmField var events: MutableSet<String> = LinkedHashSet()
        @JvmField var defeated: MutableSet<String> = LinkedHashSet()
        @JvmField var pendingCoins: MutableMap<String, PendingCoins> = LinkedHashMap()
        @JvmField var permanentStats: MutableMap<Int, Int> = LinkedHashMap()
        @JvmField var restorePending = false
        @JvmField var entryPaid = false
        @JvmField var permanentRewardPaid = false
        fun active(): Boolean = phase == Phase.READY || phase == Phase.FIGHT || phase == Phase.SHOP || phase == Phase.COMPLETE
    }

    class SpellLevel {
        @JvmField var tier = 1
        @JvmField var bestElement = false
        fun rank(): Int = tier + (if (bestElement) 3 else 0)
    }

    class PendingCoins {
        @JvmField var room = 0
        @JvmField var challenges = 0
        @JvmField var favor = 0
    }

    class Tonic {
        @JvmField var family: String? = null
        @JvmField var kind: Kind? = null
        @JvmField var grade: Grade? = null
        @JvmField var tier = 1
        @JvmField var spell = 0
        @JvmField var resale: Long = 0
        @JvmField var stats: MutableMap<Int, Int> = LinkedHashMap()
        @JvmField var triggers: MutableList<Trigger> = ArrayList()

        constructor()
        constructor(family: String?, kind: Kind?, grade: Grade?, tier: Int) {
            this.family = family
            this.kind = kind
            this.grade = grade
            this.tier = tier
        }

        fun same(b: Tonic?): Boolean = b != null && kind == Kind.STAT && b.kind == Kind.STAT && family == b.family && grade == b.grade && tier == b.tier
    }

    class Trigger {
        @JvmField var effect = 0
        @JvmField var attribute = 0
        @JvmField var value = 0
        @JvmField var threshold = 0
        @JvmField var counter = 0
    }

    class Offer {
        @JvmField var id: String? = null
        @JvmField var tonic: Tonic? = null
        @JvmField var price: Long = 0
        @JvmField var bought = false
        @JvmField var available = true
        @JvmField var unavailableReason = ""
    }

    class Quest {
        @JvmField var id: String? = null
        @JvmField var cycle: String? = null
        @JvmField var claimedCycle: String? = null
        @JvmField var active = false
        @JvmField var incarnation = 0
        @JvmField var valiant = false
        @JvmField var acceptedAt: Long = 0
        @JvmField var expiresAt: Long = 0
        @JvmField var rewardGladiatons: Long = 0
        @JvmField var rewardMedals: Long = 0
        @JvmField var objectives: MutableSet<String> = LinkedHashSet()
        @JvmField var completed: MutableSet<String> = LinkedHashSet()
        @JvmField var quotas: MutableMap<Int, Int> = LinkedHashMap()
        @JvmField var counts: MutableMap<Int, Int> = LinkedHashMap()
        @JvmField var events: MutableSet<String> = LinkedHashSet()
    }

    class Delivery {
        @JvmField var key: String? = null
        @JvmField var type: String? = null
        @JvmField var template = 0
        @JvmField var quantity = 0
        @JvmField var owner = 0
        @JvmField var mount = 0
        @JvmField var `object`: Long = 0
        @JvmField var delivered = false
    }

    @Suppress("SENSELESS_COMPARISON")
    fun validate() {
        if (historicalKarnages == null) throw IllegalStateException("Historique Karnage absent")
        for (e in historicalKarnages.entries) {
            val r = e.value
            if (r == null || e.key != r.mount || r.mount >= 0 || r.owner < 1 || r.account < 1 || r.server < 1 || r.revision < 1 || !r.rolledBack && !karnageUnlocked) throw IllegalStateException("Reconciliación Karnage incoherente")
        }
        if (schema != 1 || revision < 0 || gladiatons < 0 || oldMedals < 0 || valiantMedals < 0 || freeEntries < 0 || runs == null || quests == null || deliveries == null || migratedAssets == null || incarnations == null || questClaims == null || assetMigrations == null) throw IllegalStateException("Agregado Gladiatrool inválido")
        for (entry in assetMigrations.entries) {
            val receipt = entry.value
            val src = receipt?.source
            if (receipt == null || src == null || entry.key != src.key() || receipt.beforeBalance < 0 || receipt.afterBalance < receipt.beforeBalance || receipt.appliedRevision < 1) throw IllegalStateException("Guardado de migración inválido")
            src.validate()
        }
        for (entry in deliveries.entries) {
            val d = entry.value
            if (d == null || entry.key != d.key || d.type == null || d.template < 1 || d.quantity < 1 || d.delivered && (d.owner < 1 || d.`object` < 1 || (if ("OLD_SHOP" == d.type || "VALIANT_SHOP" == d.type || "GLADIATON_SHOP" == d.type) d.mount != 0 else d.mount >= 0))) throw IllegalStateException("Trazado de entrega inválido")
            if (!setOf("certificate", "OLD_SHOP", "VALIANT_SHOP", "GLADIATON_SHOP", "BOUFTEA").contains(d.type) || "GLADIATON_SHOP" == d.type && (!GladiaWalletShop.templates().contains(d.template) || d.quantity != 1) || "VALIANT_SHOP" == d.type && (d.template < 30400 || d.template > 30402 || d.quantity != 1) || "BOUFTEA" == d.type && (d.key != "bouftea" || d.template != 30403 || d.quantity != 1 || !d.delivered || !boufteaUnlocked)) throw IllegalStateException("Naturaleza de recompensa inválida")
        }
        if (boufteaUnlocked && !deliveries.containsKey("bouftea")) throw IllegalStateException("Desbloqueo Bouftea sin recibo")
        for (entry in quests.entries) {
            val q = entry.value
            if (q == null || entry.key != q.id || q.cycle == null || q.objectives == null || q.completed == null || !q.objectives.containsAll(q.completed) || q.quotas == null || q.counts == null || q.events == null || q.rewardGladiatons < 0 || q.rewardMedals < 0 || q.incarnation < 0 || q.incarnation > 12) throw IllegalStateException("Misión compartida inválida")
            if (q.acceptedAt < 0 || q.expiresAt < 0 || q.expiresAt > 0 && q.expiresAt <= q.acceptedAt) throw IllegalStateException("Ciclo temporal inválido")
            for (quota in q.quotas.entries) if (quota.key < 1 || quota.value < 1 || quota.value > 10000) throw IllegalStateException("Cuota de misión inválida")
            for (count in q.counts.entries) if (!q.quotas.containsKey(count.key) || count.value < 0 || count.value > q.quotas[count.key]!!) throw IllegalStateException("Progresión de misión inválida")
        }
        for (e in incarnations.entries) if (e.key == null || e.key < 1 || e.value == null || e.value < 1 || e.value > 12) throw IllegalStateException("Encarnación seleccionada inválida")
        for (e in runs.entries) {
            val r = e.value
            if (e.key == null || r == null || r.id == null || r.id!!.isEmpty() || r.owner < 1 || r.owner != e.key || r.incarnation < 1 || r.incarnation > 12 || r.room < 1 || r.room > 10 || r.wonRooms < 0 || r.wonRooms > r.room || r.coins < 0 || r.revision < 0 || r.rerolls < 0 || r.normal == null || r.slots == null || r.slots.size != 4 || r.phase == null || r.participants == null || r.shop == null || r.spells == null || r.events == null || r.defeated == null) throw IllegalStateException("Run Gladiatrool inválido")
            if (r.participants.size < 1 || r.participants.size > 2 || !r.participants.contains(r.owner) || HashSet(r.participants).size != r.participants.size) throw IllegalStateException("Participants invalides")
            if (r.pendingCoins == null || r.normal.extra == null || r.spellPlaces == null || r.permanentStats == null) throw IllegalStateException("Continuación Gladiatrool inválida")
            for (bonus in r.permanentStats.entries) if (!listOf(118, 119, 123, 126).contains(bonus.key) || bonus.value == null || bonus.value < 0 || bonus.value > 100000) throw IllegalStateException("Bonus permanente de arena inválido")
            val places = HashSet<Char>()
            for (place in r.spellPlaces.entries) if (!r.spells.containsKey(place.key) || place.value == null || !places.add(place.value) || String(common.CryptManager.HASH).indexOf(place.value) < 0) throw IllegalStateException("Barra de arena inválida")
            for (pending in r.pendingCoins.entries) {
                val p = pending.value
                if (pending.key == null || pending.key.isEmpty() || p == null || p.room < 1 || p.room > r.wonRooms || p.challenges < 0 || p.challenges > 2 || p.favor < 0 || p.favor > 10000) throw IllegalStateException("Ganancia diferida inválida")
            }
            if (r.phase == Phase.SHOP && !GladiaEngine.validShop(r.shop)) throw IllegalStateException("Tienda inválida")
            for (t in r.slots) if (t != null && (t.kind != Kind.STAT || t.tier < 1 || t.tier > 3 || t.grade == null || t.grade == Grade.DIVINUS || t.family == null || t.stats == null)) throw IllegalStateException("Emplazamiento inválido")
            for (t in r.slots) if (t != null) {
                if (t.triggers == null) throw IllegalStateException("Disparadores ausentes")
                for (trigger in t.triggers) if (trigger == null || trigger.value < 1 || trigger.value > 1000 || !listOf(2161, 2163, 2164, 2165, 2166).contains(trigger.effect) || listOf(2165, 2166).contains(trigger.effect) && !listOf(10, 13, 14, 15).contains(trigger.attribute) || trigger.counter < 0 || trigger.counter > 10000 || (trigger.effect == 2163 || trigger.effect == 2164) && (trigger.threshold < 1 || trigger.threshold > 100)) throw IllegalStateException("Disparador inválido")
            }
            if (r.passive != null && r.passive!!.kind != Kind.PASSIVE) throw IllegalStateException("Pasiva inválida")
            for (s in r.spells.values) if (s == null || s.tier < 1 || s.tier > 3) throw IllegalStateException("Rango inválido")
        }
    }
}
