/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: GladiaPolicy.java
Descripción: Registre de valores certifiées o configurées, sin baremo implicite.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / parámetros Gladiatrool uniquement / valores absentes refusées explícitamente.
*/
package feature.gladiatrool

import java.util.*

class GladiaPolicy(values: Properties) {
    @JvmField val values = Properties()

    init {
        this.values.putAll(values)
        // catálogo y correctivo officiels : solos estos muy montants su établis.
        this.values.putIfAbsent("gladia.price.EVOLUTIO.SIMPLE.1", "3")
        this.values.putIfAbsent("gladia.passiveCoinBonus.ENUTROF.SIMPLE", "2")
        this.values.putIfAbsent("gladia.passiveCoinBonus.ENUTROF.DIVINUS", "5")
        for (key in arrayOf("price.EVOLUTIO.SIMPLE.1", "passiveCoinBonus.ENUTROF.SIMPLE", "passiveCoinBonus.ENUTROF.DIVINUS")) {
            this.values.putIfAbsent("gladia.$key.status", "OFFICIAL")
            this.values.putIfAbsent("gladia.$key.source", if (key.startsWith("price.")) "PDF-page-18-correctif-final" else "PDF-page-14-et-catalogue-Ankama-612")
        }
        // Baremo patrimonial ya presente en Demonis, distinto de pièces del
        // ejecuta. Este repli conserva el comportement, sin el declarar oficial 1.45.
        val cashout = intArrayOf(0, 10, 30, 70, 130, 220, 340, 500, 700, 950, 1250)
        for (room in cashout.indices) {
            val key = "gladia.cashout.room.$room"
            if (!this.values.containsKey(key)) {
                this.values.setProperty(key, Integer.toString(cashout[room]))
                this.values.putIfAbsent("$key.status", "LOCAL_COMPATIBILITY")
                this.values.putIfAbsent("$key.source", "Demonis-checkpoint-1.8.53-h1-actions-9602-a-9621")
            }
        }
        if (amount("price.EVOLUTIO.SIMPLE.1") != 3L) throw IllegalStateException("Evolutio debe costar 3 monedas según el ajuste final")
        if (amount("passiveCoinBonus.ENUTROF.SIMPLE") != 2L || amount("passiveCoinBonus.ENUTROF.DIVINUS") != 5L)
            throw IllegalStateException("Bonus Favor Enutrof incompatible con la referencia +2/+5")
    }

    fun amount(key: String): Long {
        val s = values.getProperty("gladia.$key")
        if (s == null || s.trim().isEmpty() || "UNKNOWN".equals(s.trim(), ignoreCase = true)) throw IllegalStateException("Baremo no confirmado : gladia.$key")
        val n: Long
        try {
            n = java.lang.Long.parseLong(s.trim())
        } catch (e: NumberFormatException) {
            throw IllegalStateException("Baremo mal formado : gladia.$key")
        }
        if (n < 0 || n > Int.MAX_VALUE) throw IllegalStateException("Baremo fuera de límites : $key")
        return n
    }

    fun enabled(key: String): Boolean = "true".equals(values.getProperty("gladia.$key"), ignoreCase = true)

    fun confirmed(key: String): Boolean {
        try {
            amount(key)
            return true
        } catch (e: IllegalStateException) {
            return false
        }
    }

    fun validateEconomicProvenance() {
        // Validación de la configuración explotable, separada de fixtures del
        // modelo. Ninguna valor chiffrée livrée  puede perder su procedencia.
        for (full in values.stringPropertyNames()) {
            if (!full.startsWith("gladia.") || full.endsWith(".status") || full.endsWith(".source")) continue
            val key = full.substring(7)
            if (!economic(key)) continue
            val raw = values.getProperty(full).trim()
            if ("UNKNOWN".equals(raw, ignoreCase = true)) continue
            amount(key)
            val status = values.getProperty(full + ".status", "")
            val source = values.getProperty(full + ".source", "").trim()
            if (!listOf("OFFICIAL", "LOCAL_PROVISIONAL", "LOCAL_COMPATIBILITY").contains(status) || source.isEmpty() || source.equals("UNKNOWN", ignoreCase = true) || source.length > 500)
                throw IllegalStateException("Procedencia económica ausente : $full")
            if ("LOCAL_COMPATIBILITY" == status && !key.startsWith("cashout.")) throw IllegalStateException("El baremo patrimonial no certifica las piezas de la run : $full")
        }
    }

    fun cashout(roomsWon: Int): Long {
        if (roomsWon < 0 || roomsWon > 10) throw IllegalStateException("Victoires hors limites")
        return amount("cashout.room.$roomsWon")
    }

    fun minimumRoom(key: String): Int {
        val n = amount(key)
        if (n < 1 || n > 10) throw IllegalStateException("Sala fuera de rango: $key")
        return n.toInt()
    }

    fun victoryCoins(room: Int): Long = amount("coins.room.$room")

    fun challengeCoins(room: Int, succeeded: Int): Long = Math.multiplyExact(amount("challenge.room.$room"), succeeded.toLong())

    fun rerollPrice(room: Int, count: Int): Long {
        if (count < 0) throw IllegalStateException("Número de relanzamientos inválido")
        val successive = "reroll.room.$room.count.$count"
        if (values.containsKey("gladia.$successive")) return amount(successive)
        val base = amount("reroll.room.$room")
        // Adaptation Demonis configurable ; les anciennes fixtures constantes
        // quedan constantes en el absence de incrément explícitamente renseigné.
        if (!values.containsKey("gladia.reroll.increment")) return base
        val maximum = amount("reroll.maximum")
        if (maximum < base) throw IllegalStateException("Techo de recarga inferior al coste inicial")
        return Math.min(maximum, Math.addExact(base, Math.multiplyExact(amount("reroll.increment"), count.toLong())))
    }

    fun passiveCoinBonus(tonic: GladiaState.Tonic?): Int {
        if (tonic == null || tonic.kind != GladiaState.Kind.PASSIVE || "ENUTROF" != tonic.family) return 0
        return amount("passiveCoinBonus." + tonic.family + "." + tonic.grade).toInt()
    }

    fun price(tonic: GladiaState.Tonic): Long = amount("price." + tonic.family + "." + tonic.grade + "." + tonic.tier)

    fun resale(tonic: GladiaState.Tonic): Long {
        if (tonic.kind == GladiaState.Kind.SPELL) throw IllegalStateException("Tónica de hechizo no revendible")
        val n = amount("resale." + tonic.family + "." + tonic.grade + "." + tonic.tier)
        if ("UDO" == tonic.family && tonic.grade == GladiaState.Grade.MAGNUS && tonic.tier <= 2 && n == 3L) throw IllegalStateException("Reventa de Udo Magnus I/II a 3 prohibida por el ajuste final")
        return n
    }

    companion object {
        private fun economic(key: String): Boolean {
            return key.startsWith("coins.") || key.startsWith("challenge.") || key.startsWith("reroll.") || key.startsWith("price.") || key.startsWith("resale.") || key.startsWith("passiveCoinBonus.") || key.startsWith("cashout.") || key.startsWith("baseGain.") || key.endsWith(".minimumRoom") || key == "daily.hour" || key == "daily.rotation.first"
        }

        @JvmStatic
        fun pushingLevel(gladiatrool: Boolean, normalLevel: Int): Int = if (gladiatrool) 200 else normalLevel

        @JvmStatic
        fun modernRefused(primaryClass: Int): Boolean = primaryClass < 1 || primaryClass > 12

        @JvmStatic
        fun chargeAllowed(states: Set<Int>): Boolean = !states.contains(7) && !states.contains(6) && !states.contains(8)
    }
}
