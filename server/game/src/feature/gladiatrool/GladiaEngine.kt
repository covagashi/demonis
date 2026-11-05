/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: GladiaEngine.java
Descripción: Machine a estados del ejecuta y transacciones de tienda, independiente de interfaces.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / ejecutada exclusivement en GladiaStore.Mutation / ninguna mutation de inventario fictive.
*/
package feature.gladiatrool

import feature.gladiatrool.GladiaState.Delivery
import feature.gladiatrool.GladiaState.Grade
import feature.gladiatrool.GladiaState.Kind
import feature.gladiatrool.GladiaState.Offer
import feature.gladiatrool.GladiaState.PendingCoins
import feature.gladiatrool.GladiaState.Phase
import feature.gladiatrool.GladiaState.Run
import feature.gladiatrool.GladiaState.Snapshot
import feature.gladiatrool.GladiaState.SpellLevel
import feature.gladiatrool.GladiaState.Tonic
import feature.gladiatrool.GladiaState.Trigger
import java.util.*

class GladiaEngine(private val policy: GladiaPolicy, private val shops: ShopFactory) {
    interface ShopFactory {
        @Throws(Exception::class)
        fun create(run: Run, generation: Int): List<Offer>
    }

    fun interface EntryPayment {
        @Throws(Exception::class)
        fun pay()
    }

    fun actionValues(r: Run?): Map<String, Any?> {
        val result = LinkedHashMap<String, Any?>()
        var reroll: Long? = null
        val resale = arrayOfNulls<Long>(5)
        if (r != null && r.phase == Phase.SHOP) {
            try {
                reroll = policy.rerollPrice(r.room, r.rerolls)
            } catch (ignored: IllegalStateException) {
            }
            for (slot in -1..3) {
                val t = if (slot == -1) r.passive else r.slots[slot]
                if (t != null) try {
                    resale[slot + 1] = policy.resale(t)
                } catch (ignored: IllegalStateException) {
                }
            }
        }
        result["reroll"] = reroll
        result["resale"] = resale
        return result
    }

    @Throws(Exception::class)
    fun enter(s: GladiaState, owner: Int, primaryClass: Int, incarnation: Int, snapshot: Snapshot?, spells: Collection<Int>, entryKey: String, payment: EntryPayment): Run {
        require(!GladiaPolicy.modernRefused(primaryClass), "Gladiatrool reservado a las doce clases nativas Retro")
        require(owner > 0 && incarnation >= 1 && incarnation <= 12 && snapshot != null && snapshot.primaryClass == primaryClass, "Encarnación o snapshot inválido")
        val old = s.runs[owner]
        require(old == null || (!old.active() && !old.restorePending), "Una partida debe ser retomada o restaurada antes de una nueva entrada")
        require(HashSet(spells).size == 15 && spells.size == 15, "Kit de quince hechizos requerido")
        val r = Run()
        r.id = entryKey; r.owner = owner; r.incarnation = incarnation; r.normal = snapshot!!; r.participants.add(owner)
        var place = 1
        for (spell in spells) {
            r.spells[spell] = SpellLevel()
            r.spellPlaces[spell] = common.CryptManager.HASH[place++]
        }
        if (s.freeEntries > 0) s.freeEntries-- else payment.pay()
        r.entryPaid = true
        r.createdAt = System.currentTimeMillis()
        touch(r)
        s.runs[owner] = r
        return r
    }

    fun beginFight(r: Run, key: String?, participants: List<Int>) {
        if (r.phase == Phase.FIGHT && key == r.fightKey) return
        require(r.phase == Phase.READY, "La tienda o la partida debe estar terminada antes del combate")
        require(key != null && !key.isEmpty() && participants.size >= 1 && participants.size <= 2 && participants.contains(r.owner) && HashSet(participants).size == participants.size, "Combate o dúo inválido")
        r.participants = ArrayList(participants)
        r.phase = Phase.FIGHT
        r.fightKey = key
        r.shop.clear()
        r.rerolls = 0
        touch(r)
    }

    fun spellPlace(r: Run, spell: Int, place: Char?) {
        require(r.active(), "Barra de arena fuera de partida")
        require(r.spells.containsKey(spell), "Hechizo ajeno al kit")
        require(place == null || String(common.CryptManager.HASH).indexOf(place) >= 0, "Emplazamiento inválido")
        if (place != null) r.spellPlaces.values.removeIf { it == place }
        r.spellPlaces.remove(spell)
        if (place != null) r.spellPlaces[spell] = place
        touch(r)
    }

    fun fightParticipants(r: Run, key: String?, participants: List<Int>) {
        require(r.phase == Phase.FIGHT && r.fightKey == key, "Combate ajeno a la run")
        require(participants.size >= 1 && participants.size <= 2 && participants.contains(r.owner) && HashSet(participants).size == participants.size, "Dúo inválido")
        r.participants = ArrayList(participants)
        touch(r)
    }

    @Throws(Exception::class)
    fun finish(r: Run, key: String, won: Boolean, challenges: Int, defeated: Collection<String>) {
        val event = "fight:$key"
        if (r.events.contains(event)) return
        require(r.phase == Phase.FIGHT && r.fightKey == key, "Resultado ajeno a la partida")
        require(challenges in 0..2, "Resultado de desafíos inválido")
        if (!won) {
            r.phase = Phase.LOST
            r.restorePending = true
            r.shop.clear()
            r.events.add(event)
            touch(r)
            return
        }
        var favor = policy.passiveCoinBonus(r.passive)
        if (r.passive != null && "SRAM" == r.passive!!.family) favor = Math.addExact(favor, Math.multiplyExact(defeated.size, if (r.passive!!.grade == Grade.DIVINUS) 2 else 1))
        val additions = LinkedHashMap<Int, Int>()
        val multipliers = LinkedHashMap<Int, Int>()
        for (effect in intArrayOf(118, 119, 123, 126)) if (policy.confirmed("baseGain.$effect")) additions[effect] = policy.amount("baseGain.$effect").toInt()
        for (tonic in r.slots) if (tonic != null) for (t in tonic.triggers) {
            if (t.effect == 2161) favor = Math.addExact(favor, t.value)
            else if (t.effect == 2163 || t.effect == 2164) {
                require(t.threshold > 0, "Seuil de compteur absent")
                favor = Math.addExact(favor, Math.multiplyExact(t.counter / t.threshold, t.value))
            } else if (t.effect == 2165) {
                val effect = if (t.attribute == 10) 118 else if (t.attribute == 13) 123 else if (t.attribute == 14) 119 else if (t.attribute == 15) 126 else 0
                require(effect != 0, "Atributo permanente desconocido")
                additions.merge(effect, t.value) { a, b -> Math.addExact(a, b) }
            } else if (t.effect == 2166) {
                val effect = if (t.attribute == 10) 118 else if (t.attribute == 13) 123 else if (t.attribute == 14) 119 else if (t.attribute == 15) 126 else 0
                require(effect != 0, "Atributo Magnus desconocido")
                multipliers.merge(effect, t.value) { a, b -> Math.addExact(a, b) }
            } else throw IllegalStateException("Disparador no adaptado")
        }
        for (multiplier in multipliers.entries) {
            val effect = multiplier.key
            val base = if (policy.confirmed("baseGain.$effect")) policy.amount("baseGain.$effect").toInt() else 0
            additions.merge(effect, Math.toIntExact(Math.multiplyExact(base.toLong(), multiplier.value.toLong()) / 100)) { a, b -> Math.addExact(a, b) }
        }
        var gain: Long = 0
        if (policy.confirmed("coins.room." + r.room) && policy.confirmed("challenge.room." + r.room)) gain = Math.addExact(Math.addExact(policy.victoryCoins(r.room), policy.challengeCoins(r.room, challenges)), favor.toLong())
        else {
            val pending = PendingCoins()
            pending.room = r.room; pending.challenges = challenges; pending.favor = favor
            r.pendingCoins[key] = pending
        }
        val offers = if (r.room < 10) shops.create(r, 0) else emptyList()
        require(r.room == 10 || validShop(offers), "Tienda incompleta : resultado no publicado")
        r.coins = Math.addExact(r.coins, gain)
        r.wonRooms = r.room
        r.defeated.addAll(defeated)
        r.events.add(event)
        r.shop = ArrayList(offers)
        for (addition in additions.entries) r.permanentStats.merge(addition.key, addition.value) { a, b -> Math.addExact(a, b) }
        for (tonic in r.slots) if (tonic != null) for (t in tonic.triggers) if (t.effect == 2163 || t.effect == 2164) t.counter %= t.threshold
        r.phase = if (r.room == 10) Phase.COMPLETE else Phase.SHOP
        touch(r)
    }

    fun next(r: Run) {
        require(r.phase == Phase.SHOP && r.wonRooms == r.room && r.room < 10, "No puedes pasar de sala ahora")
        r.room++
        r.phase = Phase.READY
        r.shop.clear()
        r.fightKey = null
        touch(r)
    }

    fun reconcileCoins(r: Run) {
        require(r.active() && r.phase != Phase.FIGHT, "Reconciliación de piezas fuera de partida activa")
        val iterator = r.pendingCoins.entries.iterator()
        while (iterator.hasNext()) {
            val p = iterator.next().value
            if (!policy.confirmed("coins.room." + p.room) || !policy.confirmed("challenge.room." + p.room)) continue
            r.coins = Math.addExact(r.coins, Math.addExact(Math.addExact(policy.victoryCoins(p.room), policy.challengeCoins(p.room, p.challenges)), p.favor.toLong()))
            iterator.remove()
            touch(r)
        }
    }

    @Throws(Exception::class)
    fun buy(r: Run, offerId: String?, slot: Int) {
        buy(r, offerId, slot, true)
    }

    @Throws(Exception::class)
    private fun buy(r: Run, offerId: String?, slot: Int, autoFuse: Boolean) {
        var slot = slot
        require(r.phase == Phase.SHOP, "Tienda cerrada")
        val o = r.shop.stream().filter { x -> x.id == offerId }.findFirst().orElseThrow { IllegalStateException("Oferta ausente") }
        require(o.available && !o.bought, "Oferta no disponible o ya comprada")
        require(r.coins >= o.price, "Monedas insuficientes")
        val t = copy(o.tonic!!)
        if (t.kind == Kind.SPELL) {
            val l = r.spells[t.spell]
            require(l != null, "Hechizo fuera del kit")
            if ("EVOLUTIO" == t.family) {
                require(l!!.tier < 3, "Hechizo ya nivel III")
                l.tier++
            } else if ("MUTATIO" == t.family) {
                require(!l!!.bestElement, "Mejor elemento ya activo")
                l.bestElement = true
            } else throw IllegalStateException("Tónica de hechizo no reconocida")
            count(r, 2163)
        } else if (t.kind == Kind.PASSIVE) {
            require(slot == -1, "Se requiere la casilla de pasivo")
            require(r.passive == null, "Vende o sustituye explícitamente el pasivo actual")
            r.passive = t
        } else {
            require(slot >= -2 && slot < 4 && slot != -1, "Ubicación de característica inválida")
            // Fusion automatique prioritaire ; pas de doublon dispersé quand un
            // tonique strictement idéntico I/II es ya possédé.
            var matching = -1
            if (autoFuse) for (i in 0..3) if (t.tier < 3 && t.same(r.slots[i])) {
                matching = i
                break
            }
            if (matching >= 0) slot = matching
            else if (slot == -2) {
                for (i in 0..3) if (r.slots[i] == null) {
                    slot = i
                    break
                }
            }
            require(slot >= 0, "Cuatro emplazamientos ocupados : reemplazo explícito requerido")
            val previous = r.slots[slot]
            if (previous == null) r.slots[slot] = t
            else {
                require(previous.same(t) && t.tier < 3, "Casilla ocupada o fusión incompatible")
                r.slots[slot] = upgraded(previous, t)
            }
        }
        r.coins -= o.price
        o.bought = true
        touch(r)
    }

    @Throws(Exception::class)
    fun replace(r: Run, offerId: String?, slot: Int) {
        require(r.phase == Phase.SHOP, "Tienda cerrada")
        val prior = if (slot == -1) r.passive else if (slot >= 0 && slot < 4) r.slots[slot] else null
        require(prior != null, "Emplacement vide")
        val o = r.shop.stream().filter { x -> x.id == offerId }.findFirst().orElseThrow { IllegalStateException("Oferta ausente") }
        require(o.available && (slot == -1 && o.tonic!!.kind == Kind.PASSIVE || slot >= 0 && o.tonic!!.kind == Kind.STAT), "Sustitución incompatible o no disponible")
        val proceeds = policy.resale(prior!!)
        require(!o.bought && Math.addExact(r.coins, proceeds) >= o.price, "Oferta no disponible o fondos insuficientes")
        if (slot == -1) r.passive = null else r.slots[slot] = null
        r.coins = Math.addExact(r.coins, proceeds)
        buy(r, offerId, slot, false)
    }

    fun sell(r: Run, slot: Int) {
        require(r.phase == Phase.SHOP, "Tienda cerrada")
        require(slot >= -1 && slot < 4, "Emplazamiento inválido")
        val t = if (slot == -1) r.passive else r.slots[slot]
        require(t != null, "Emplacement vide")
        val gain = policy.resale(t!!)
        r.coins = Math.addExact(r.coins, gain)
        if (slot == -1) r.passive = null else r.slots[slot] = null
        touch(r)
    }

    @Throws(Exception::class)
    fun merge(r: Run, first: Int, second: Int) {
        require(r.phase == Phase.SHOP && first >= 0 && first < 4 && second >= 0 && second < 4 && first != second, "Fusión inválida")
        val a = r.slots[first]
        val b = r.slots[second]
        require(a != null && a.same(b) && a.tier < 3, "Se requieren dos tónicas idénticas de nivel I o II")
        r.slots[first] = upgraded(a!!, b)
        r.slots[second] = null
        touch(r)
    }

    @Throws(Exception::class)
    private fun upgraded(tonic: Tonic, second: Tonic?): Tonic {
        val upgraded = copy(tonic)
        upgraded.tier++
        if (second != null) for (t in upgraded.triggers) for (other in second.triggers) if (t.effect == other.effect && t.attribute == other.attribute) t.counter = Math.addExact(t.counter, other.counter)
        // Les valeurs du palier sont explícitamente fournies ; ne jamais multiplier les bonus au hasard.
        GladiaTonics.configure(policy, upgraded)
        return upgraded
    }

    @Throws(Exception::class)
    fun reroll(r: Run) {
        require(r.phase == Phase.SHOP, "Tienda cerrada")
        val cost = policy.rerollPrice(r.room, r.rerolls)
        require(r.coins >= cost, "Monedas insuficientes")
        val offers = shops.create(r, Math.addExact(r.rerolls, 1))
        require(validShop(offers), "Tienda incompleta")
        r.coins -= cost
        r.rerolls++
        r.shop = ArrayList(offers)
        count(r, 2164)
        touch(r)
    }

    fun exit(s: GladiaState, r: Run, abandon: Boolean) {
        if (r.phase == Phase.EXITED || r.phase == Phase.ABANDONED) return
        require(abandon || r.phase != Phase.FIGHT, "Abandona el combate antes de salir")
        if (!r.permanentRewardPaid) {
            // El diálogo oficial distingue encaisser voluntariamente y perder
            // una sesión : una desmontada o un combate interrompu no verse nada.
            val cashout = r.phase != Phase.LOST && r.phase != Phase.FIGHT
            if (cashout) s.gladiatons = Math.addExact(s.gladiatons, policy.cashout(r.wonRooms))
            if (cashout && r.wonRooms == 10) {
                if (s.karnageUnlocked) s.valiantMedals = Math.addExact(s.valiantMedals, 1)
                else s.oldMedals = Math.addExact(s.oldMedals, 1)
            }
            r.permanentRewardPaid = true
        }
        r.phase = if (abandon) Phase.ABANDONED else Phase.EXITED
        r.restorePending = true
        r.shop.clear()
        r.coins = 0
        touch(r)
    }

    fun restored(r: Run) {
        require(!r.active() && r.restorePending, "Restauration non attendue")
        r.restorePending = false
        touch(r)
    }

    fun unlockKarnage(s: GladiaState) {
        require(!s.karnageUnlocked && s.oldMedals >= 80, "Karnage ya desbloqueado o medallas insuficientes")
        s.oldMedals -= 80
        s.karnageUnlocked = true
        val d = Delivery()
        d.key = "karnage"; d.type = "certificate"; d.template = 12827; d.quantity = 1
        s.deliveries[d.key!!] = d
    }

    companion object {
        private fun require(test: Boolean, reason: String) {
            if (!test) throw IllegalStateException(reason)
        }

        @JvmStatic
        fun run(s: GladiaState, owner: Int, id: String): Run {
            val r = s.runs[owner]
            require(r != null && r.id == id, "Partida ausente o reemplazada")
            return r!!
        }

        private fun touch(r: Run) {
            r.revision = Math.addExact(r.revision, 1)
            r.updatedAt = System.currentTimeMillis()
        }

        @JvmStatic
        fun validShop(offers: List<Offer>?): Boolean {
            if (offers == null || offers.size != 6) return false
            val ids = HashSet<String?>()
            var stats = 0
            var spells = 0
            var passives = 0
            for (o in offers) {
                if (o == null || o.id == null || !ids.add(o.id) || o.tonic == null || o.price < 0 || o.tonic!!.family == null || o.tonic!!.grade == null || o.tonic!!.tier < 1 || o.tonic!!.tier > 3) return false
                when (o.tonic!!.kind) {
                    Kind.STAT -> stats++
                    Kind.SPELL -> spells++
                    Kind.PASSIVE -> passives++
                    else -> return false
                }
            }
            return stats == 3 && spells == 2 && passives == 1
        }

        private fun count(run: Run, effect: Int) {
            for (tonic in run.slots) if (tonic != null) for (t in tonic.triggers) if (t.effect == effect) {
                require(t.counter < 10000, "Compteur de tonique hors limites")
                t.counter++
            }
        }

        @JvmStatic
        @Throws(Exception::class)
        fun copy(t: Tonic): Tonic {
            val wrapper = GladiaState()
            val r = Run()
            r.id = "copy"; r.owner = 1; r.incarnation = 1; r.participants.add(1)
            r.passive = if (t.kind == Kind.PASSIVE) t else null
            if (t.kind == Kind.STAT) r.slots[0] = t
            val o = Offer()
            o.tonic = t
            r.shop.add(o)
            wrapper.runs[1] = r
            return GladiaStore.copy(wrapper).runs[1]!!.shop[0].tonic!!
        }
    }
}
