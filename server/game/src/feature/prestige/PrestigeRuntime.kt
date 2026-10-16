package feature.prestige

import client.Player
import client.other.Stats
import fight.spells.EffectConstant
import game.world.World
import java.nio.file.*
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.util.concurrent.ConcurrentHashMap
import client.refreshStats

/** Lee-only protocol. The native jugador fila and existing persistence fences own durable estado. */
object PrestigeRuntime {
    @Volatile
    private var policy: PrestigePolicy? = null
    private val REQUESTS = ConcurrentHashMap<Int, Long>()

    @JvmStatic
    fun policy(): PrestigePolicy {
        var result = policy
        if (result == null) synchronized(PrestigeRuntime::class.java) {
            result = policy
            if (result == null) try {
                result = PrestigePolicy.load(Paths.get("prestige/config.json")); policy = result
            } catch (e: Exception) {
                throw IllegalStateException("Prestige configuration unavailable; refuse unsafe progression", e)
            }
        }
        return result!!
    }

    @JvmStatic
    fun reconcile(p: Player) {
        val model = policy()
        if (World.world.getExpLevelSize() != 200 || World.world.getPersoXpMin(200) != model.config.nativeCapXp || World.world.getPersoXpMin(200) - World.world.getPersoXpMin(199) != model.config.referenceXp) throw IllegalStateException("Native XP reference changed; Prestige requires an audited migration")
        val old = p.getPrestigeProgress()
        val next = model.advance(old, p.getLevel(), p.getExp())
        p.restorePrestige(next.rank, next.xp, next.accountedXp)
        if (next.rank != old.rank) {
            p.refreshStats(); if (p.isOnline()) p.sendMessage("Alcanzas el Prestigio " + roman(next.rank) + " !")
        }
    }

    @JvmStatic
    fun stats(p: Player): Stats {
        val b = policy().bonus(if (p.isPrestigeStatContext()) p.getLevel() else 0, p.getPrestigeProgress().rank)
        val result = Stats(false, null)
        result.addOneStat(EffectConstant.STATS_ADD_VITA, b.vitality)
        for (id in intArrayOf(EffectConstant.STATS_ADD_FORC, EffectConstant.STATS_ADD_INTE, EffectConstant.STATS_ADD_CHAN, EffectConstant.STATS_ADD_AGIL)) result.addOneStat(id, b.attributes)
        result.addOneStat(EffectConstant.STATS_ADD_DOMA, b.damage); result.addOneStat(EffectConstant.STATS_ADD_PERDOM, b.percentDamage)
        for (id in intArrayOf(210, 211, 212, 213, 214)) result.addOneStat(id, b.resistancePercent)
        result.addOneStat(EffectConstant.STATS_ADD_PO, b.range); return result
    }

    @JvmStatic
    fun send(p: Player?, catalog: Boolean) {
        if (p == null || !p.isOnline()) return
        synchronized(p) {
            val model = policy()
            val state = p.getPrestigeProgress()
            val needed = model.required(state.rank)
            val remaining = if (needed == 0L) 0L else Math.max(0L, needed - state.xp)
            val percent = if (needed == 0L) 10000L else java.math.BigInteger.valueOf(state.xp).multiply(java.math.BigInteger.valueOf(10000)).divide(java.math.BigInteger.valueOf(needed)).longValueExact()
            val bonus = model.bonus(if (p.isPrestigeStatContext()) p.getLevel() else 0, state.rank).wire()
            val next = model.bonus(200, Math.min(state.rank + 1, model.config.maximum)).wire()
            p.send("ZPR|S|" + p.getId() + "|" + enc(p.getName()) + "|" + p.getLevel() + "|" + state.rank + "|" + model.config.maximum + "|" + state.xp + "|" + needed + "|" + remaining + "|" + percent + "|" + (if (model.config.enabled) 1 else 0) + "|" + bonus + "|" + next)
            if (catalog) {
                val packet = StringBuilder("ZPR|C|").append(p.getId())
                for (tier in model.config.tiers) packet.append('|').append(tier.rank).append(';').append(tier.required(model.config.referenceXp)).append(';').append(tier.wire()).append(';').append(enc(tier.cosmeticKey))
                p.send(packet.toString())
            }
        }
    }

    @JvmStatic
    fun receive(p: Player?, packet: String?) {
        if (p == null || !p.isOnline() || !("YPR|OPEN" == packet || "YPR|STATE" == packet)) return
        val now = System.currentTimeMillis()
        val last = REQUESTS.put(p.getId(), now)
        if (last != null && now - last < 300) return
        send(p, "YPR|OPEN" == packet)
    }

    private fun enc(value: String?): String = URLEncoder.encode(value!!, StandardCharsets.UTF_8)

    @JvmStatic
    fun roman(rank: Int): String {
        val labels = arrayOf("0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X")
        return if (rank < labels.size) labels[rank] else rank.toString()
    }
}
