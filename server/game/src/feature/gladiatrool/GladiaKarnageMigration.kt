/* Versión 1.8.54 / Author Demonis contributor.
 * File GladiaKarnageMigration.java. Réconciliation froide d'un Karnage historique
 * equipado sin certificado actif.  crea/destruye/desplaza ni montura ni objeto.
 * Los certificados, cercado y propietarios ambigus quedan en examen manual. */
package feature.gladiatrool

import java.sql.*
import java.util.*

object GladiaKarnageMigration {
    class Receipt {
        @JvmField var account: Int = 0
        @JvmField var server: Int = 0
        @JvmField var owner: Int = 0
        @JvmField var mount: Int = 0
        @JvmField var revision: Long = 0
        @JvmField var before: Boolean = false
        @JvmField var rolledBack: Boolean = false
    }

    @JvmStatic
    @Throws(Exception::class)
    fun apply(c: Connection, state: GladiaState, t: GladiaRewards.Tables, account: Int, server: Int, owner: Int, mount: Int) {
        require(!c.autoCommit && account > 0 && server > 0 && owner > 0 && mount < 0 && mount != Integer.MIN_VALUE, "Identidad Karnage inválida")
        for (run in state.runs.values) require(!run.active() && !run.restorePending, "Reconciliación durante una partida prohibida")
        val old = state.historicalKarnages.get(mount)
        if (old != null) {
            require(old.account == account && old.server == server && old.owner == owner && !old.rolledBack, "Réconciliation historique divergente")
            return
        }
        GladiaRewards.validateStorage(c, t)
        c.prepareStatement("SELECT id,account,server FROM " + t.players + " WHERE mount=? ORDER BY id FOR UPDATE").use { q ->
            q.setInt(1, mount)
            q.executeQuery().use { r -> require(r.next() && r.getInt(1) == owner && r.getInt(2) == account && r.getInt(3) == server && !r.next(), "Karnage equipado no unívoco en esta cuenta/servidor") }
        }
        c.prepareStatement("SELECT color,owner FROM " + t.mounts + " WHERE id=? FOR UPDATE").use { q ->
            q.setInt(1, mount)
            q.executeQuery().use { r -> require(r.next() && r.getInt(1) == 91 && r.getInt(2) == owner, "Monture historique divergente") }
        }
        // Un certificado encore actif enlazado a esta mismo montura rend la propiedad
        // équivoque, aunque el certificado es fuera de inventario o sobria un otro cuenta.
        c.prepareStatement("SELECT stats FROM " + t.objects + " WHERE template=12827 AND quantity>0 ORDER BY id FOR UPDATE").use { q ->
            q.executeQuery().use { r ->
                while (r.next()) for (effect in Objects.toString(r.getString(1), "").javaSplit(",")) {
                    val parts = effect.javaSplit("#")
                    if (parts.size > 1 && parts[0].equals("3e3", ignoreCase = true)) require(java.lang.Long.parseLong(parts[1], 16) != -mount.toLong(), "Certificado activo : propiedad Karnage a reconciliar manualmente")
                }
            }
        }
        val receipt = Receipt()
        receipt.account = account; receipt.server = server; receipt.owner = owner; receipt.mount = mount; receipt.before = state.karnageUnlocked; receipt.revision = Math.addExact(state.revision, 1L); state.historicalKarnages.put(mount, receipt); state.karnageUnlocked = true
    }

    @JvmStatic
    fun rollback(c: Connection, state: GladiaState, mount: Int) {
        require(!autoCommit(c), "Retour hors transaction")
        val r = state.historicalKarnages.get(mount)
        require(r != null && !r.rolledBack && r.revision == state.revision, "Retorno Karnage imposible tras la progresión")
        require(state.historicalKarnages.values.stream().filter { x -> !x.rolledBack }.count() == 1L && !state.deliveries.containsKey("karnage") && !state.boufteaUnlocked, "Otro desbloqueo tras la reconciliación")
        for (run in state.runs.values) require(!run.active() && !run.restorePending, "Retorno durante una partida prohibido")
        state.karnageUnlocked = r!!.before
        r!!.rolledBack = true
    }

    private fun autoCommit(c: Connection): Boolean {
        try {
            return c.autoCommit
        } catch (e: SQLException) {
            throw IllegalStateException(e)
        }
    }

    private fun require(ok: Boolean, message: String) {
        if (!ok) throw IllegalStateException(message)
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

