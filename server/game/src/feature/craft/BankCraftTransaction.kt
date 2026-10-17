// Port de upstream 1.8.102 (feature/craft/BankCraftTransaction.java, sprint S07).
package feature.craft

import client.Player
import client.getMetierBySkill
import client.parseJobData
import client.parseObjetsToDB
import common.Formulas
import database.Database
import feature.frigost.quests.QuestPersistenceFence
import feature.maging.ModernFmStore
import game.world.World
import job.JobAction
import job.JobConstant
import job.JobStat
import kernel.Config
import kernel.Constant
import `object`.GameObject
import `object`.ObjectTemplate
import java.util.TreeMap
import java.util.TreeSet

/** Detached planning, SQL commit, then RAM publication through the explicit workshop runtime. */
object BankCraftTransaction {
    /** Buffers native progression packets until publication leaves the persistence lease. */
    interface PublicationGate {
        fun blockBank(account: Int)
        fun unblockBank(account: Int)
        fun beginPackets()
        fun endPackets()
    }

    // En Java el constructor es de paquete; Kotlin no tiene ese nivel y `internal` está prohibido.
    class Result(
        @JvmField val success: Boolean,
        @JvmField val count: Int,
        @JvmField val template: Int,
        @JvmField val xp: Long,
        @JvmField val receipt: String?,
        @JvmField val lastObject: GameObject?,
    )

    class Uncertain(cause: Throwable) : Exception("Résultat en attente de réconciliation ; ne pas relancer.", cause)

    /** Los indicadores locales del Java (`fenced`, `confirmed`...), compartidos con las funciones extraídas. */
    private class Flags {
        var fenced = false
        var confirmed = false
        var published = false
        var indeterminate = false
    }

    /** Caller owns player, account and native job monitors. IDs reserved before the exclusive lease. */
    @JvmStatic
    @Throws(Exception::class)
    @Suppress("TooGenericExceptionCaught")
    fun execute(p: Player, action: JobAction, store: ModernFmStore, gate: PublicationGate, key: String, template: Int, count: Int, signed: Boolean): Result {
        check(Thread.holdsLock(p) && Thread.holdsLock(p.getAccount()) && Thread.holdsLock(action)) { "Craft owner locks required" }
        require(count in 1..100) { "Quantité : de 1 à 100 par confirmation." }
        // getJobStat() se declara no nulo pero puede devolver null, como en Java.
        val job: JobStat? = action.getJobStat()
        require(job != null && job === p.getMetierBySkill(action.getId()) && !job.template.isMaging() && job.template.canCraft(action.getId(), template)) { "Recette étrangère au métier." }
        val output = World.world.getObjTemplate(template)
        require(NativeCraftPlan.supported(output)) { "Recette spéciale : craft classique." }
        val recipe = TreeMap<Int, Int>()
        // getCraft() se declara no nulo pero puede devolver null, como en Java.
        val lines: List<World.Couple<Int, Int>>? = World.world.getCraft(template)
        require(lines != null && lines.isNotEmpty()) { "Recette native indisponible." }
        for (line in lines) recipe.merge(line.first, line.second) { a, b -> Math.addExact(a, b) }
        if (signed) {
            require(job.get_lvl() == 100 && !recipe.containsKey(7508)) { "Signature : métier niveau 100 requis." }
            recipe.put(7508, 1)
        }
        val cases = recipe.size
        require(cases <= action.getMin() && cases <= JobConstant.getTotalCaseByJobLevel(job.get_lvl())) { "Nombre de cases supérieur au niveau du métier." }
        val needs = TreeMap<Int, Int>()
        for ((k, v) in recipe) needs.put(k, Math.multiplyExact(v, count))
        val newIds = LongArray(count) { Database.getStatics().objectData.getNextId() }
        require(store.resolve(key) == null) { "Tentative déjà enregistrée ; aucune répétition." }
        val flags = Flags()
        val ids = TreeSet<Long>()
        try {
            QuestPersistenceFence.exclusive().use {
                return publish(p, action, job, store, gate, key, template, count, signed, output, cases, needs, newIds, ids, flags)
            }
        } catch (e: Uncertain) {
            flags.indeterminate = true
            throw e
        } catch (e: Exception) {
            throw escalate(e, flags)
        } finally {
            if (flags.fenced && !flags.indeterminate && (!flags.confirmed || flags.published)) {
                QuestPersistenceFence.exclusive().use {
                    QuestPersistenceFence.end(p.getId(), ids)
                    gate.unblockBank(p.getAccID())
                }
            }
        }
    }

    /** Java: `catch(Exception e){if(confirmed){indeterminate=true;throw new Uncertain(e);}throw e;}`. */
    private fun escalate(e: Exception, flags: Flags): Exception {
        if (flags.confirmed) {
            flags.indeterminate = true
            return Uncertain(e)
        }
        return e
    }

    /** Cuerpo del try-with-resources del Java, bajo el lease exclusivo. */
    private fun publish(
        p: Player, action: JobAction, job: JobStat, store: ModernFmStore, gate: PublicationGate, key: String,
        template: Int, count: Int, signed: Boolean, output: ObjectTemplate?, cases: Int,
        needs: Map<Int, Int>, newIds: LongArray, ids: MutableSet<Long>, flags: Flags,
    ): Result {
        require(!QuestPersistenceFence.unsafe(p.getId())) { "Personnage en réconciliation." }
        val bag = TreeMap(p.getItems())
        val bank = TreeMap<Long, GameObject>()
        val old = TreeMap<Long, GameObject>()
        val changed = TreeMap<Long, GameObject>()
        for (o in p.getAccount().bank) require(bank.put(o.getGuid(), o) == null && !bag.containsKey(o.getGuid())) { "Stock incohérent." }
        val stocks = ArrayList<CraftIngredients.Stock>()
        for (location in 0 until 2) {
            for (o in (if (location == 0) bag else bank).values) {
                if (needs.containsKey(o.getTemplate().getId()) && o.getPosition() == -1 && !o.isAttach() && o.javaClass == GameObject::class.java && o.getQuantity() > 0) {
                    stocks.add(CraftIngredients.Stock(o.getGuid(), o.getTemplate().getId(), o.getQuantity(), location == 1))
                }
            }
        }
        val takes = CraftIngredients.allocate(needs, stocks)
        val change = ModernFmStore.Change()
        change.player = p.getId()
        change.account = p.getAccID()
        change.key = key
        change.beforeInventory = p.parseObjetsToDB()
        change.beforeBank = p.getAccount().parseBankObjectsToDB()
        change.beforeJobs = p.parseJobData()
        for (take in takes) {
            val source = if (take.stock.bank) bank else bag
            val original = source.getValue(take.stock.id)
            old.put(original.getGuid(), original)
            val left = original.getQuantity() - take.quantity
            source.remove(original.getGuid())
            if (left > 0) {
                val copy = NativeCraftPlan.copy(original, left)
                source.put(copy.getGuid(), copy)
                changed.put(copy.getGuid(), copy)
            }
        }
        val success = NativeCraftRules.success(action.getId(), job.get_lvl(), cases, Formulas.getRandomValue(1, 100))
        var totalXp = 0L
        var projectedXp = job.getXp()
        var projectedLevel = job.get_lvl()
        var lastObject: GameObject? = null
        for (i in 0 until count) {
            if (success) {
                var fresh = NativeCraftPlan.generate(output, job.get_lvl(), cases)
                // Native stacking choice precedes signature, as in JobAction.craft.
                val stack = NativeCraftPlan.matchingStack(bag.values, fresh)
                if (stack != null) {
                    if (!changed.containsKey(stack.getGuid())) old.put(stack.getGuid(), stack)
                    fresh = NativeCraftPlan.copy(stack, Math.addExact(stack.getQuantity(), 1))
                } else {
                    fresh.setGuid(newIds[i])
                }
                if (signed) fresh.addTxtStat(Constant.STATS_SIGNATURE, p.getName())
                bag.put(fresh.getGuid(), fresh)
                changed.put(fresh.getGuid(), fresh)
                lastObject = fresh
            }
            if (projectedLevel < 100) {
                val delta = NativeCraftRules.xp(projectedLevel, cases, Config.INSTANCE.RATE_JOB, success, false)
                totalXp = Math.addExact(totalXp, delta.toLong())
                projectedXp = Math.addExact(projectedXp, delta.toLong())
                while (projectedLevel < 100 && projectedXp >= jobXpFor(projectedLevel + 1)) projectedLevel++
            }
        }
        for (o in old.values) change.before.put(o.getGuid(), ModernFmStore.Row(o))
        for (o in changed.values) change.after.put(o.getGuid(), ModernFmStore.Row(o))
        change.afterInventory = serialize(bag.keys)
        change.afterBank = serialize(bank.keys)
        val jobs = StringBuilder()
        // Java salta las entradas nulas del mapa de oficios; se conserva la comprobación.
        for (j: JobStat? in p.getMetiers().values) {
            if (j != null) {
                if (jobs.isNotEmpty()) jobs.append(';')
                jobs.append(j.template.id).append(',').append(if (j === job) projectedXp else j.getXp())
            }
        }
        change.afterJobs = jobs.toString()
        change.payload = "craft-v1|" + p.getId() + "|" + p.getAccID() + "|" + template + "|" + count + "|" + success + "|" + totalXp + "|" + change.afterJobs
        ids.addAll(old.keys)
        ids.addAll(changed.keys)
        QuestPersistenceFence.begin(p.getId(), ids)
        flags.fenced = true
        gate.blockBank(p.getAccID())
        commit(store, change, key)
        flags.confirmed = true
        // Only RAM operations below. Durable state is NEVER restored after a confirmed commit.
        p.getItems().clear()
        p.getItems().putAll(bag)
        p.getAccount().bank.clear()
        p.getAccount().bank.addAll(bank.values)
        for (id in old.keys) World.world.forgetQuestObjectInMemory(id)
        for (o in changed.values) World.world.addGameObjectInWorld(o)
        for (o in old.values) QuestPersistenceFence.retire(o)
        gate.beginPackets()
        try {
            if (totalXp > 0) job.addXp(p, totalXp)
        } finally {
            gate.endPackets()
        }
        check(change.afterJobs == p.parseJobData() && sameIds(bag.keys, p.getItems().keys)) { "Publication craft incompatible." }
        flags.published = true
        return Result(success, count, template, totalXp, change.payload, lastObject)
    }

    /** Java: `try{store.commit(change);confirmed=true;}catch(Exception failure){...}`; el llamador marca `confirmed`. */
    @Suppress("TooGenericExceptionCaught")
    private fun commit(store: ModernFmStore, change: ModernFmStore.Change, key: String) {
        try {
            store.commit(change)
        } catch (failure: Exception) {
            val receipt = resolveAfterFailure(store, key)
            // Si el recibo coincide, la escritura sí se confirmó: la excepción se descarta a propósito.
            if (change.payload != receipt) {
                if (receipt == null) throw IllegalArgumentException("Écriture annulée ; ressources et XP conservées.", failure)
                throw Uncertain(failure)
            }
        }
    }

    @Suppress("TooGenericExceptionCaught")
    private fun resolveAfterFailure(store: ModernFmStore, key: String): String? {
        try {
            return store.resolve(key)
        } catch (unresolved: Exception) {
            throw Uncertain(unresolved)
        }
    }

    /** Java: `World.world.getExpLevel(level).metier` (NPE si falta el nivel). */
    private fun jobXpFor(level: Int): Int = checkNotNull(World.world.getExpLevel(level)) { "Niveau d'expérience absent : $level" }.metier

    private fun sameIds(a: Collection<Long>, b: Collection<Long>): Boolean = HashSet(a) == HashSet(b)

    private fun serialize(ids: Collection<Long>): String {
        val s = StringBuilder()
        for (id in ids) s.append(id).append('|')
        return s.toString()
    }
}
