/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: GladiaSettlement.java
Descripción: Confirmación de resultados, diario durable y repli SQL idempotent.
Ejecutar como: Servidor Game Demonis
Contexto: Una correa simultanée disque/SQL conserva un resultado RAM bloqueando, no durable.
*/
package feature.gladiatrool

import java.io.IOException
import java.util.*

class GladiaSettlement(private val journal: Journal) {
    interface Journal {
        @Throws(Exception::class)
        fun record(o: GladiaOutcomes.Outcome)
        @Throws(Exception::class)
        fun pending(server: Int, account: Int, owner: Int): List<GladiaOutcomes.Outcome>
        @Throws(Exception::class)
        fun acknowledged(o: GladiaOutcomes.Outcome)
    }

    fun interface Confirm {
        @Throws(Exception::class)
        fun apply(o: GladiaOutcomes.Outcome)
    }

    private val retry = LinkedHashMap<String, GladiaOutcomes.Outcome>()

    init {
        Objects.requireNonNull(journal)
    }

    @Synchronized
    fun waiting(server: Int, account: Int, owner: Int): Boolean {
        return retry.values.stream().anyMatch { o -> o.server == server && o.account == account && o.owner == owner }
    }

    @Synchronized
    @Throws(Exception::class)
    fun submit(o: GladiaOutcomes.Outcome, confirm: Confirm) {
        var o = o
        o.validate()
        val key = key(o)
        val previous = retry[key]
        if (previous != null) same(previous, o)
        else {
            // Copia inmutable para la continuación : no e guardar la lista modificable del combate.
            val copy = GladiaOutcomes.Outcome()
            copy.kind = o.kind; copy.server = o.server; copy.account = o.account; copy.owner = o.owner; copy.run = o.run; copy.room = o.room; copy.fight = o.fight; copy.won = o.won; copy.challenges = o.challenges; copy.occurredAt = o.occurredAt; copy.defeated = ArrayList(o.defeated)
            retry[key] = copy
        }
        o = retry[key]!!
        var recorded = false
        var diskFailure: IOException? = null
        try {
            journal.record(o)
            recorded = true
        } catch (e: IOException) {
            diskFailure = e
        }
        // Los contradictions / identités invalides no su una indisponibilité
        // y nunca deben ser contournées por el repli SQL.
        try {
            confirm.apply(o)
        } catch (e: Exception) {
            if (diskFailure != null) e.addSuppressed(diskFailure)
            throw e
        }
        if (recorded) journal.acknowledged(o)
        retry.remove(key)
    }

    @Synchronized
    @Throws(Exception::class)
    fun drain(server: Int, account: Int, owner: Int, confirm: Confirm) {
        val queue = ArrayList<GladiaOutcomes.Outcome>()
        for (o in retry.values) if (o.server == server && o.account == account && o.owner == owner) queue.add(o)
        // Primero el resultado RAM : si el disque es no disponible, el recibido SQL
        // puede encore sécuriser la salida. Una error SQL ya este resultado bloqueando.
        for (o in queue) submit(o, confirm)
        for (o in journal.pending(server, account, owner)) submit(o, confirm)
    }

    companion object {
        private fun key(o: GladiaOutcomes.Outcome): String = o.server.toString() + "|" + o.account + "|" + o.owner + "|" + o.request()

        private fun same(a: GladiaOutcomes.Outcome, b: GladiaOutcomes.Outcome) {
            if (a.payload() != b.payload()) throw IllegalStateException("Resultados contradictorios, ninguna confirmación suplementaria")
        }
    }
}
