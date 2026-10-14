package feature.frigost.quests

import java.util.*

/** Documented Demonis DD/DH adaptation: lleno elapsed days/hours since issuance. */
object QuestCertificates {
    @JvmStatic
    fun elapsed(timestamps: Collection<String?>, now: Long, unit: Long, comparison: Char, required: Long): Boolean {
        if (now <= 0 || unit <= 0 || required < 0) throw IllegalArgumentException("Invalid certificate clock")
        if (timestamps.isEmpty()) return false
        var newest = 0L
        for (raw in timestamps) {
            if (raw == null || !raw.matches(Regex("[0-9]{1,16}"))) throw IllegalStateException("Invalid certificate issue date")
            val stamp = java.lang.Long.parseLong(raw)
            if (stamp <= 0 || stamp > now) return false
            newest = Math.max(newest, stamp)
        }
        // Un old copy cannot bypass a more recent issue of the same certificate.
        return QuestCriteria.compare((now - newest) / unit, comparison, required)
    }
}
