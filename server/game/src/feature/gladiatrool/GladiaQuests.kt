/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: GladiaQuests.java
Descripción: Misiones partagées cuenta/servidor, ciclos configurés y réclamation único.
Ejecutar como: Servidor Game Demonis / mutation GladiaStore uniquement
Context: Pas de reset ni de quota arbitraire ; progression issue des résultats serveur.
*/
package feature.gladiatrool

import com.fasterxml.jackson.databind.*
import feature.gladiatrool.GladiaState.Phase
import feature.gladiatrool.GladiaState.Quest
import feature.gladiatrool.GladiaState.Run
import java.nio.file.*
import java.time.*
import java.time.temporal.ChronoUnit
import java.util.*

class GladiaQuests private constructor(private val policy: GladiaPolicy) {
    /** Refus oficio esperado, distinto de una error técnica o de catálogo. */
    class Refused(reason: String) : IllegalStateException(reason)

    private val rewards = LinkedHashMap<Int, LongArray>()
    private val sacheur = LinkedHashMap<Int, Map<Int, Int>>()
    private val banned = HashSet<Int>()
    private var firstGladiatons: Long = 0
    private var twelveMedals: Long = 0

    private fun value(key: String): String {
        val value = policy.values.getProperty("gladia.$key")
        require(value != null && !value.isEmpty() && !value.equals("UNKNOWN", ignoreCase = true), "Regla no confirmada : gladia.$key")
        return value
    }

    fun cycle(now: Instant): String {
        val zone = ZoneId.of(value("daily.zone"))
        val configuredHour = policy.amount("daily.hour")
        require(configuredHour <= 23, "Hora de reset inválida")
        val hour = configuredHour.toInt()
        val local = now.atZone(zone)
        var date = local.toLocalDate()
        if (local.hour < hour) date = date.minusDays(1)
        return date.toString()
    }

    fun marathonAvailable(now: Instant): Boolean {
        try {
            incarnation(now)
            return true
        } catch (e: RuntimeException) {
            return false
        }
    }

    fun incarnation(now: Instant): Int {
        val day = cycle(now)
        val key = "daily.incarnation.$day"
        if (policy.values.containsKey("gladia.$key")) {
            val selected = policy.amount(key)
            require(selected >= 1 && selected <= 12, "Encarnación diaria no confirmada")
            return selected.toInt()
        }
        require(policy.enabled("daily.rotation.enabled"), "Calendario diario no configurado")
        val first = policy.amount("daily.rotation.first")
        require(first >= 1 && first <= 12, "Primera encarnación fuera de límites")
        val epoch = LocalDate.parse(value("daily.rotation.epoch"))
        return 1 + Math.floorMod(ChronoUnit.DAYS.between(epoch, LocalDate.parse(day)) + first - 1, 12).toInt()
    }

    fun acceptMarathon(state: GladiaState, now: Instant) {
        val cycle = cycle(now)
        requireQuest(!state.questClaims.contains("marathon:$cycle"), "Maratón ya reclamado hoy")
        val prior = state.quests["marathon"]
        requireQuest(prior == null || !prior.active || cycle != prior.cycle, "Promesa de Timmy ya activa")
        val incarnation = incarnation(now)
        val reward = rewards[incarnation]
        val q = Quest()
        q.id = "marathon"; q.cycle = cycle; q.active = true; q.acceptedAt = now.toEpochMilli()
        // Figer la frontera a el acceptation : un rechargement de configuración
        // no transforma un antiguo resultado en victoria del lendemain.
        q.expiresAt = LocalDate.parse(cycle).plusDays(1).atTime(policy.amount("daily.hour").toInt(), 0).atZone(ZoneId.of(value("daily.zone"))).toInstant().toEpochMilli()
        q.incarnation = incarnation
        q.valiant = state.karnageUnlocked
        q.rewardGladiatons = reward!![0]
        q.rewardMedals = reward[if (q.valiant) 2 else 1]
        q.objectives.add("incarnation:$incarnation")
        state.quests[q.id!!] = q
    }

    fun victory(state: GladiaState, run: Run, now: Instant) {
        victoryTwelve(state, run, now)
        val q = state.quests["marathon"]
        if (q == null || !q.active || run.phase != Phase.COMPLETE || run.room != 10 || run.wonRooms != 10 || run.incarnation != q.incarnation) return
        // Un ejecuta empezado antes de la promesa no válido rétroactivement aquella-ci.
        if (run.createdAt < q.acceptedAt || now.toEpochMilli() < q.acceptedAt || q.expiresAt <= 0 || now.toEpochMilli() >= q.expiresAt) return
        q.completed.add("incarnation:" + q.incarnation)
    }

    fun acceptTwelve(state: GladiaState, npc: Int, now: Instant) {
        requireQuest(npc == 405, "Desafío de los Doce ante Notend requerido")
        requireQuest(!state.quests.containsKey("twelve") && !state.questClaims.contains("twelve:all"), "Desafío de los Doce ya aceptado o terminado")
        val q = Quest()
        q.id = "twelve"; q.cycle = "once"; q.active = true; q.acceptedAt = now.toEpochMilli()
        q.rewardGladiatons = firstGladiatons
        q.rewardMedals = twelveMedals
        for (incarnation in 1..12) q.objectives.add("incarnation:$incarnation")
        state.quests[q.id!!] = q
    }

    private fun victoryTwelve(state: GladiaState, run: Run, now: Instant) {
        val q = state.quests["twelve"]
        if (q == null || !q.active || run.phase != Phase.COMPLETE || run.room != 10 || run.wonRooms != 10 || run.incarnation < 1 || run.incarnation > 12 || run.createdAt < q.acceptedAt || now.toEpochMilli() < q.acceptedAt) return
        q.completed.add("incarnation:" + run.incarnation)
    }

    fun claimTwelve(state: GladiaState, npc: Int) {
        requireQuest(npc == 405, "Reclamación del desafío ante Notend requerida")
        val q = state.quests["twelve"]
        requireQuest(q != null && q.active && !q.completed.isEmpty(), "Desafío de los Doce sin victoria confirmada")
        val first = !state.questClaims.contains("twelve:first")
        val all = q!!.completed.containsAll(q.objectives) && q.objectives.size == 12 && !state.questClaims.contains("twelve:all")
        requireQuest(first || all, "Etapa siguiente del desafío no terminada")
        if (first) {
            state.questClaims.add("twelve:first")
            state.gladiatons = Math.addExact(state.gladiatons, q.rewardGladiatons)
        }
        // Esta misión queda rémunérée en médailles históricos (etapa 1104),
        // a diferencia del Marathon cuya variante Valeureuse es certificada.
        if (all) {
            state.questClaims.add("twelve:all")
            state.oldMedals = Math.addExact(state.oldMedals, q.rewardMedals)
            q.active = false
            q.claimedCycle = q.cycle
        }
    }

    fun claimMarathon(state: GladiaState, npc: Int, now: Instant) {
        requireQuest(npc == 1455, "Reclamación ante Timmy requerida")
        val q = state.quests["marathon"]
        requireQuest(q != null && q.active && now.toEpochMilli() >= q.acceptedAt && q.expiresAt > now.toEpochMilli() && q.completed.containsAll(q.objectives) && !q.objectives.isEmpty(), "Maratón incompleto o ciclo caducado")
        requireQuest(state.questClaims.add("marathon:" + q!!.cycle), "Maratón ya pagado")
        state.gladiatons = Math.addExact(state.gladiatons, q.rewardGladiatons)
        if (q.valiant) state.valiantMedals = Math.addExact(state.valiantMedals, q.rewardMedals) else state.oldMedals = Math.addExact(state.oldMedals, q.rewardMedals)
        q.active = false
        q.claimedCycle = q.cycle
    }

    fun acceptSacheur(state: GladiaState, request: String?, pool: Int, now: Instant) {
        require(request != null && request.matches("[A-Za-z0-9_-]{8,80}".toRegex()), "Ciclo de Notend inválido")
        val quotas = sacheur[pool]
        require(quotas != null, "Lista final de Notend no confirmada")
        val prior = state.quests["sacheur"]
        requireQuest(prior == null || !prior.active, "Lista de Notend ya activa")
        requireQuest(!state.questClaims.contains("sacheur:$request"), "Ciclo ya reclamado")
        val q = Quest()
        q.id = "sacheur"; q.cycle = request; q.active = true; q.acceptedAt = now.toEpochMilli()
        q.quotas.putAll(quotas!!)
        for (monster in quotas.keys) q.objectives.add("monster:$monster")
        state.quests[q.id!!] = q
    }

    fun sacheurAvailable(): Boolean = sacheur.isNotEmpty()

    fun validateSacheurCatalog(catalog: java.util.function.IntFunction<entity.monster.Monster>) {
        for (pool in sacheur.values) for (id in pool.keys) {
            val monster = catalog.apply(id)
            require(monster != null && !monster.getGrades().isEmpty(), "Monstruo de caza ausente del catálogo actual : $id")
        }
    }

    fun nextSacheurPool(random: java.util.Random): Int {
        require(sacheurAvailable(), "Listas finales de Notend no confirmadas")
        val keys = ArrayList(sacheur.keys)
        return keys[random.nextInt(keys.size)]
    }

    fun killsForCycle(state: GladiaState, cycle: String?, event: String?, killed: Map<Int?, Int?>?, won: Boolean) {
        val q = state.quests["sacheur"]
        if (q == null || !q.active || q.cycle != cycle) return
        kills(state, event, killed, won)
    }

    fun kills(state: GladiaState, event: String?, killed: Map<Int?, Int?>?, won: Boolean) {
        val q = state.quests["sacheur"]
        if (q == null || !q.active || !won || event != null && q.events.contains(event)) return
        require(event != null && !event.isEmpty() && event.length <= 160, "Resultado de caza inválido")
        require(killed != null && killed.size <= 32, "Resultado de caza demasiado voluminoso")
        for (kill in killed!!.entries) {
            val key = kill.key
            val value = kill.value
            require(key != null && key > 0 && value != null && value >= 0 && value <= 10000, "Número de monstruos inválido")
        }
        for (kill in killed.entries) {
            val quota = q.quotas[kill.key!!] ?: continue
            val count = Math.min(quota, Math.addExact(q.counts.getOrDefault(kill.key!!, 0), kill.value!!))
            q.counts[kill.key!!] = count
            if (count == quota) q.completed.add("monster:" + kill.key)
        }
        q.events.add(event!!)
    }

    fun claimSacheur(state: GladiaState, npc: Int) {
        requireQuest(npc == 405, "Validación final ante Notend requerida")
        val q = state.quests["sacheur"]
        requireQuest(q != null && q.active && !q.objectives.isEmpty() && q.completed.containsAll(q.objectives), "Lista de Notend incompleta")
        requireQuest(state.questClaims.add("sacheur:" + q!!.cycle), "Ciclo de Notend ya pagado")
        state.freeEntries = Math.addExact(state.freeEntries, 1)
        q.active = false
        q.claimedCycle = q.cycle
    }

    companion object {
        private fun require(ok: Boolean, reason: String) {
            if (!ok) throw IllegalStateException(reason)
        }

        private fun requireQuest(ok: Boolean, reason: String) {
            if (!ok) throw Refused(reason)
        }

        @JvmStatic
        @Throws(Exception::class)
        fun read(file: Path, policy: GladiaPolicy): GladiaQuests {
            val root = ObjectMapper().readTree(file.toFile())
            if (root.path("schema").asInt() != 1) throw IllegalStateException("Misiones incompatibles")
            val result = GladiaQuests(policy)
            for (variant in root.path("marathonVariants")) {
                val clazz = variant.path("incarnation").asInt()
                val gladiatons = variant.path("gladiatons").asLong(-1)
                val old = variant.path("oldMedals").asLong(-1)
                val valiant = variant.path("valiantMedals").asLong(-1)
                if (clazz < 1 || clazz > 12 || gladiatons != 1000L || old != 1L || valiant != 1L || result.rewards.put(clazz, longArrayOf(gladiatons, old, valiant)) != null) throw IllegalStateException("Recompensa de Maratón divergente")
            }
            if (result.rewards.size != 12) throw IllegalStateException("Douze variantes de Marathon requises")
            var twelve: JsonNode? = null
            for (quest in root.path("quests")) if (quest.path("sourceQuest").asInt() == 530) {
                if (twelve != null) throw IllegalStateException("Misión de los Doce duplicada")
                twelve = quest
            }
            if (twelve == null || twelve.path("stages").size() != 2) throw IllegalStateException("Recorrido de los Doce ausente")
            val first = twelve.path("stages").get(0)
            val all = twelve.path("stages").get(1)
            val firstReward = first.path("r").path(2)
            val allReward = all.path("r").path(2)
            if (first.path("sourceStage").asInt() != 1103 || all.path("sourceStage").asInt() != 1104 || firstReward.size() != 1 || allReward.size() != 1 || firstReward.path(0).path(0).asInt() != 16000 || firstReward.path(0).path(1).asLong() != 1250L || allReward.path(0).path(0).asInt() != 16001 || allReward.path(0).path(1).asLong() != 10L) throw IllegalStateException("Recompensas de los Doce divergentes del catálogo certificado")
            result.firstGladiatons = 1250
            result.twelveMedals = 10
            for (id in root.path("sacheur").path("bannedMonsters")) result.banned.add(id.asInt())
            if (root.path("sacheur").path("enabled").asBoolean()) for (pool in root.path("sacheur").path("pools")) {
                val id = pool.path("id").asInt()
                val quotas = LinkedHashMap<Int, Int>()
                if (id < 1 || pool.path("provenance").asText().isEmpty() || result.sacheur.containsKey(id)) throw IllegalStateException("Lista de Notend sin procedencia")
                for (objective in pool.path("objectives")) {
                    val monster = objective.path("monster").asInt()
                    val quota = objective.path("quota").asInt()
                    val name = objective.path("name").asText()
                    if (monster < 1 || quota < 1 || quota > 10000 || name.isEmpty() || name.lowercase(Locale.ROOT).contains("sakai") || name.lowercase(Locale.ROOT).contains("sakaï") || result.banned.contains(monster) || quotas.put(monster, quota) != null) throw IllegalStateException("Objectif de Notend interdit/incomplet")
                }
                if (quotas.isEmpty()) throw IllegalStateException("Liste vide")
                result.sacheur[id] = quotas
            }
            return result
        }
    }
}
