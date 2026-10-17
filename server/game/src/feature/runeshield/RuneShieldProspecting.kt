// Port de upstream 1.8.102 (feature/runeshield/RuneShieldProspecting.java, sprint S07).
package feature.runeshield

/** PP group threshold applies ONLY to Bouclier Runique ID 19000. */
object RuneShieldProspecting {
    @JvmStatic
    fun eligible(objectId: Int, groupProspecting: Int, minPP: Int): Boolean {
        return objectId != RuneShieldConfig.TEMPLATE_ID ||
            groupProspecting >= Math.max(0, minPP)
    }
}
