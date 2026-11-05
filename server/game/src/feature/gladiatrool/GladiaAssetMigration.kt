package feature.gladiatrool

import java.sql.*
import java.util.*

object GladiaAssetMigration {
    class Source {
        @JvmField var objectTable: String? = null
        @JvmField var holderTable: String? = null
        @JvmField var holderColumn: String? = null
        @JvmField var before: String? = null
        @JvmField var after: String? = null
        @JvmField var stats: String? = ""
        @JvmField var `object`: Long = 0
        @JvmField var holder: Int = 0
        @JvmField var account: Int = 0
        @JvmField var server: Int = 0
        @JvmField var template: Int = 0
        @JvmField var quantity: Int = 0
        @JvmField var position: Int = -1

        fun key(): String = objectTable + ":" + `object`

        fun validate() {
            val production = "`demonis_login`.`world.entity.objects`" == objectTable && ("`demonis_login`.`players`" == holderTable && "objets" == holderColumn || "`demonis_game`.`banks`" == holderTable && "items" == holderColumn)
            val fixture = objectTable != null && objectTable!!.matches(Regex("demonis_test_gladia1854_[0-9]+_objects")) && holderTable != null && (holderTable == objectTable!!.replace("_objects", "_holders") && "objets" == holderColumn || holderTable == objectTable!!.replace("_objects", "_banks") && "items" == holderColumn)
            require(production || fixture, "Tablas de migración no autorizadas")
            require(`object` > 0 && holder > 0 && account > 0 && server > 0 && quantity > 0 && position == -1 && stats != null && stats!!.isEmpty(), "Haber no estándar")
            require(Arrays.asList(16000, 16001, 13217, 13223).contains(template), "Misión, entrada ordinaria o Karnage no convertible en saldo")
            require(before != null && after != null && before!!.length <= 1000000, "Referencia de almacenamiento ausente")
            val expected = remove(before, `object`)
            require(expected == after, "Retirada de referencia no exacta")
            if ("items" == holderColumn) require(holder == account, "Banco de otra cuenta")
        }
    }

    class Receipt {
        @JvmField var source: Source? = null
        @JvmField var beforeBalance: Long = 0
        @JvmField var afterBalance: Long = 0
        @JvmField var appliedRevision: Long = 0
        @JvmField var rolledBack: Boolean = false
    }

    private fun require(ok: Boolean, reason: String) {
        if (!ok) throw IllegalStateException(reason)
    }

    @JvmStatic
    fun remove(refs: String?, `object`: Long): String {
        val needle = java.lang.Long.toString(`object`)
        val result = StringBuilder()
        var matches = 0
        for (ref in refs!!.javaSplit("|")) {
            if (ref.isEmpty()) continue
            require(ref.matches(Regex("[1-9][0-9]*")), "Referencia de almacenamiento no nativa")
            if (ref == needle) matches++ else result.append(ref).append('|')
        }
        require(matches == 1, "Identidad ausente o duplicada en el almacenamiento")
        return result.toString()
    }

    private fun balance(s: GladiaState, template: Int): Long = when (template) {
        16000 -> s.gladiatons
        16001 -> s.oldMedals
        13217 -> s.valiantMedals
        13223 -> s.freeEntries
        else -> throw IllegalStateException("Monnaie inconnue")
    }

    private fun balance(s: GladiaState, template: Int, value: Long) {
        when (template) {
            16000 -> s.gladiatons = value
            16001 -> s.oldMedals = value
            13217 -> s.valiantMedals = value
            13223 -> s.freeEntries = value
            else -> throw IllegalStateException("Monnaie inconnue")
        }
    }

    private fun idle(s: GladiaState) {
        for (r in s.runs.values) require(!r.active() && !r.restorePending, "Migración rechazada durante una partida o restauración")
    }

    private fun same(a: Source?, b: Source?): Boolean = a!!.`object` == b!!.`object` && a.holder == b.holder && a.account == b.account && a.server == b.server && a.template == b.template && a.quantity == b.quantity && a.position == b.position && a.objectTable == b.objectTable && a.holderTable == b.holderTable && a.holderColumn == b.holderColumn && a.before == b.before && a.after == b.after && a.stats == b.stats

    private fun copy(a: Source): Source {
        val b = Source()
        b.objectTable = a.objectTable; b.holderTable = a.holderTable; b.holderColumn = a.holderColumn
        b.before = a.before; b.after = a.after; b.stats = a.stats; b.`object` = a.`object`
        b.holder = a.holder; b.account = a.account; b.server = a.server; b.template = a.template
        b.quantity = a.quantity; b.position = a.position
        return b
    }

    /** Dry-ejecuta pur : cada línea debe ya ser qualifiée por el inventario global.
     * Les références originales restent inchangées ; seul le plan dérivé est chaîné. */
    @JvmStatic
    fun plan(sources: List<Source>?, account: Int, server: Int): List<Source> {
        require(sources != null && sources.isNotEmpty() && sources.size <= 10000, "Lote vacío o demasiado grande")
        val identities = HashSet<String>()
        val original = HashMap<String, String?>()
        val current = HashMap<String, String?>()
        val result = ArrayList<Source>()
        for (input in sources!!) {
            require(input != null, "Fuente ausente"); input.validate(); require(input.account == account && input.server == server, "Cuenta/servidor del lote divergente"); require(identities.add(input.key()), "Identidad repetida en el lote")
            val holder = input.holderTable + ":" + input.holderColumn + ":" + input.holder
            require(!original.containsKey(holder) || original.get(holder) == input.before, "Inventarios iniciales divergentes en el lote")
            original.put(holder, input.before)
            val a = copy(input); a.before = current.getOrDefault(holder, input.before); a.after = remove(a.before, a.`object`); a.validate(); current.put(holder, a.after); result.add(a)
        }
        return Collections.unmodifiableList(result)
    }

    /** Un llamada único desde GladiaStore.Mutation : objetos, portefeuilles y
     * recibidos su validés en la mismo transacción, jamás cuenta por cuenta en RAM. */
    @JvmStatic
    @Throws(Exception::class)
    fun applyBatch(c: Connection, state: GladiaState, sources: List<Source>, account: Int, server: Int) {
        require(!c.autoCommit, "Lot hors transaction interdit"); idle(state); val plan = plan(sources, account, server); var existing = 0
        for (a in plan) {
            val r = state.assetMigrations.get(a.key())
            if (r != null) {
                require(same(r.source, a) && !r.rolledBack, "Recibo del lote divergente o ya devuelto"); existing++
            } else require(!state.migratedAssets.contains(a.key()), "Identidad sin guardado coherente")
        }
        require(existing == 0 || existing == plan.size, "Lote parcialmente presente : reconciliación manual requerida"); if (existing == plan.size) return
        // Verificar todos los techos antes del primero transfert, sin modificar los soldes.
        val balances = HashMap<Int, Long>(); for (a in plan) balances.put(a.template, Math.addExact(balances.getOrDefault(a.template, balance(state, a.template)), a.quantity.toLong()))
        for (a in plan) apply(c, state, a, account, server)
    }

    @JvmStatic
    @Throws(Exception::class)
    fun rollbackBatch(c: Connection, state: GladiaState, sources: List<Source>, account: Int, server: Int) {
        require(!c.autoCommit, "Retour hors transaction interdit"); idle(state); val plan = plan(sources, account, server)
        for (a in plan) {
            val r = state.assetMigrations.get(a.key()); require(r != null && same(r.source, a) && !r.rolledBack && state.revision == r.appliedRevision, "Lote no reversible o progresión posterior")
        }
        for (i in plan.indices.reversed()) rollback(c, state, plan[i].key())
    }

    @Throws(Exception::class)
    private fun lock(c: Connection, a: Source, rollback: Boolean) {
        require(!c.autoCommit, "Migration hors transaction interdite")
        for (qualified in arrayOf(a.objectTable, a.holderTable)) {
            val table = qualified!!.replace("`", "").javaSplit("."); var schema = if (table.size == 1) c.catalog else table[0]; var name = table[table.size - 1]
            // world.entity.objects contient des points dans son nom quoté.
            if (qualified.startsWith("`")) {
                val boundary = qualified.indexOf("`.`"); schema = qualified.substring(1, boundary); name = qualified.substring(boundary + 3, qualified.length - 1)
            }
            c.prepareStatement("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME=?").use { p ->
                p.setString(1, schema); p.setString(2, name); p.executeQuery().use { r -> require(r.next() && "InnoDB".equals(r.getString(1), ignoreCase = true), "Almacenamiento fuente no transaccional : conversión rechazada") }
            }
        }
        c.prepareStatement("SELECT template,quantity,position,stats FROM " + a.objectTable + " WHERE id=? FOR UPDATE").use { p ->
            p.setLong(1, a.`object`); p.executeQuery().use { r -> require(r.next() && r.getInt(1) == a.template && r.getInt(2) == (if (rollback) 0 else a.quantity) && r.getInt(3) == a.position && Objects.equals(r.getString(4), a.stats), "Haber modificado desde el inventario ; ninguna transferencia") }
        }
        val bank = a.holderColumn == "items"
        c.prepareStatement("SELECT " + a.holderColumn + (if (bank) "" else ",account,server") + " FROM " + a.holderTable + " WHERE id=? FOR UPDATE").use { p ->
            p.setInt(1, a.holder); p.executeQuery().use { r -> require(r.next() && Objects.equals(r.getString(1), if (rollback) a.after else a.before) && (bank || r.getInt(2) == a.account && r.getInt(3) == a.server), "Almacenamiento o propietario modificado desde el inventario") }
        }
    }

    @Throws(Exception::class)
    private fun transfer(c: Connection, a: Source, rollback: Boolean) {
        lock(c, a, rollback)
        c.prepareStatement("UPDATE " + a.holderTable + " SET " + a.holderColumn + "=? WHERE id=? AND " + a.holderColumn + "=?").use { p ->
            p.setString(1, if (rollback) a.before else a.after); p.setInt(2, a.holder); p.setString(3, if (rollback) a.after else a.before); require(p.executeUpdate() == 1, "Referencia no confirmada")
        }
        // Quarantaine quantity=0, jamás ELIMINA : el recibido conserva todos los campos
        // concernés y la referencia entera de origen para un regreso a frío.
        c.prepareStatement("UPDATE " + a.objectTable + " SET quantity=? WHERE id=? AND quantity=?").use { p ->
            p.setInt(1, if (rollback) a.quantity else 0); p.setLong(2, a.`object`); p.setInt(3, if (rollback) 0 else a.quantity); require(p.executeUpdate() == 1, "Cuarentena no confirmada")
        }
    }

    @JvmStatic
    @Throws(Exception::class)
    fun apply(c: Connection, state: GladiaState, a: Source, account: Int, server: Int) {
        a.validate(); require(a.account == account && a.server == server, "Cuenta/servidor de migración divergente"); idle(state)
        val previous = state.assetMigrations.get(a.key()); if (previous != null) {
            require(same(previous.source, a) && !previous.rolledBack, "Identidad ya migrada o devuelta, intervención requerida"); return
        }
        require(!state.migratedAssets.contains(a.key()), "Identidad migrada sin guardado coherente")
        val before = balance(state, a.template); val after = Math.addExact(before, a.quantity.toLong())
        transfer(c, a, false)
        val receipt = Receipt(); receipt.source = copy(a); receipt.beforeBalance = before; receipt.afterBalance = after; receipt.appliedRevision = Math.addExact(state.revision, 1)
        state.assetMigrations.put(a.key(), receipt); state.migratedAssets.add(a.key()); balance(state, a.template, after)
    }

    @JvmStatic
    @Throws(Exception::class)
    fun rollback(c: Connection, state: GladiaState, key: String) {
        val r = state.assetMigrations.get(key); require(r != null && !r.rolledBack, "Guardado ausente o retorno ya aplicado"); idle(state)
        require(state.revision == r!!.appliedRevision && balance(state, r.source!!.template) == r.afterBalance, "Progresión posterior : retorno automático rechazado")
        transfer(c, r.source!!, true); balance(state, r.source!!.template, r.beforeBalance); state.migratedAssets.remove(key); r.rolledBack = true
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

