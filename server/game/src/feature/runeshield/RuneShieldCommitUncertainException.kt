// Port de upstream 1.8.102 (feature/runeshield/RuneShieldCommitUncertainException.java, sprint S07).
package feature.runeshield

/** A DB outcome that cannot be proved must never be advertised as no consumption. */
class RuneShieldCommitUncertainException(message: String?, cause: Throwable?) : RuntimeException(message, cause)
