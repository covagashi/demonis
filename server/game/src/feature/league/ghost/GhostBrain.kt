package feature.league.ghost

import java.util.Random

/**
 * Decisiones del fantasma sin tocar el combate (`docs/pvp-fantasma.md`, «IA del fantasma»). `IAGhost`
 * traduce el estado del combate a estas vistas, pregunta aquí qué hacer y lo ejecuta. Lo aleatorio
 * usa solo el [Random] que le pasan (el de la semilla del combate), así que con la misma situación y
 * la misma semilla salen las mismas decisiones.
 */
object GhostBrain {

    /** Clase de hechizo según `SpellGrade.typeSwitchSpellEffects` (la de `AbstractNeedSpell`). */
    enum class Kind { ATTACK, BUFF, INVOCATION, HEAL, TRAP, MOVE, OTHER }

    fun kindOf(typeSwitch: Int): Kind = when (typeSwitch) {
        TYPE_ATTACK -> Kind.ATTACK
        TYPE_BUFF -> Kind.BUFF
        TYPE_INVOCATION -> Kind.INVOCATION
        TYPE_HEAL -> Kind.HEAL
        TYPE_TRAP -> Kind.TRAP
        TYPE_MOVE -> Kind.MOVE
        else -> Kind.OTHER
    }

    /** Un hechizo del clon: `power` es la influencia de `Function.getInfl` (más alto, más daño). */
    data class SpellView(val id: Int, val kind: Kind, val paCost: Int, val minPo: Int, val maxPo: Int, val power: Int)

    /** Un rival visible: vida actual y distancia en casillas. */
    data class TargetView(val id: Int, val hp: Int, val distance: Int)

    /** Una casilla a la que se puede llegar este turno: pasos, distancia al objetivo y línea de visión. */
    data class CellView(val id: Int, val steps: Int, val distance: Int, val los: Boolean)

    enum class Step(val repeat: Boolean) {
        BUFF(true),
        HEAL(true),
        APPROACH_RANGE(false),
        ATTACK(true),
        APPROACH_CLOSE(false),
        KEEP_MAX_RANGE(false),
        HIDE(false),
        FLEE(false),
    }

    const val LOW_LIFE_PERCENT = 50

    /** Plan del turno según el perfil; [hpPercent] es la vida del fantasma al empezar el turno. */
    fun plan(profile: Char, hpPercent: Int, hasBuffs: Boolean, hasHeals: Boolean): List<Step> = when (profile) {
        'd' -> {
            val low = hpPercent < LOW_LIFE_PERCENT
            listOfNotNull(Step.HEAL.takeIf { low && hasHeals }, Step.BUFF.takeIf { low && hasBuffs }, Step.ATTACK, Step.HIDE)
        }
        'r' -> listOf(Step.KEEP_MAX_RANGE, Step.ATTACK, Step.FLEE)
        else -> listOfNotNull(Step.BUFF.takeIf { hasBuffs }, Step.APPROACH_RANGE, Step.ATTACK, Step.APPROACH_CLOSE, Step.ATTACK)
    }

    /**
     * Orden en que se prueban los hechizos en una decisión de ataque: primero los prioritarios que
     * tenga, en su orden; después los de ataque de más a menos daño (empate por id).
     */
    fun attackOrder(spells: List<SpellView>, priority: List<Int>): List<SpellView> {
        val byId = spells.associateBy { it.id }
        val first = priority.distinct().mapNotNull { byId[it] }
        val firstIds = first.map { it.id }.toSet()
        val rest = spells.filter { it.kind == Kind.ATTACK && it.id !in firstIds }.sortedWith(compareByDescending<SpellView> { it.power }.thenBy { it.id })
        return first + rest
    }

    /** Buffs o curas de más a menos influencia (empate por id). */
    fun supportOrder(spells: List<SpellView>, kind: Kind): List<SpellView> =
        spells.filter { it.kind == kind }.sortedWith(compareByDescending<SpellView> { it.power }.thenBy { it.id })

    /** Alcance de ataque: el del primer hechizo del orden de ataque que se pueda pagar con [pa]. */
    fun attackRange(order: List<SpellView>, pa: Int): IntRange? =
        order.firstOrNull { it.kind == Kind.ATTACK && it.paCost <= pa }?.let { it.minPo..maxOf(it.minPo, it.maxPo) }

    /** El rival más débil (menos vida); empate por el más cercano y después por id. */
    fun pickTarget(targets: List<TargetView>): TargetView? =
        targets.minWithOrNull(compareBy<TargetView> { it.hp }.thenBy { it.distance }.thenBy { it.id })

    /**
     * Casilla a la que moverse para [step], o `null` si lo mejor es quedarse. [cells] incluye la casilla
     * actual con 0 pasos. Los empates se deshacen con [random] sobre la lista ordenada por id.
     */
    fun chooseCell(step: Step, cells: List<CellView>, range: IntRange?, random: Random): Int? {
        if (cells.isEmpty()) return null
        val current = cells.firstOrNull { it.steps == 0 }
        val inRange = if (range == null) emptyList() else cells.filter { it.los && it.distance in range }
        val best: List<CellView> = when (step) {
            Step.APPROACH_RANGE -> if (inRange.isNotEmpty()) minBy(inRange) { it.steps } else closest(cells)
            Step.APPROACH_CLOSE -> closest(cells)
            Step.KEEP_MAX_RANGE -> if (inRange.isNotEmpty()) farthest(inRange) else closest(cells)
            Step.HIDE -> cells.filter { !it.los }.let { hidden -> if (hidden.isNotEmpty()) farthest(hidden) else farthest(cells) }
            Step.FLEE -> farthest(cells)
            else -> emptyList()
        }
        if (best.isEmpty() || (current != null && best.any { it.id == current.id })) return null
        val sorted = best.sortedBy { it.id }
        return sorted[random.nextInt(sorted.size)].id
    }

    /** Menos distancia; empate, menos pasos. */
    private fun closest(cells: List<CellView>): List<CellView> = minBy(minBy(cells) { it.distance }) { it.steps }

    /** Más distancia; empate, menos pasos. */
    private fun farthest(cells: List<CellView>): List<CellView> = minBy(minBy(cells) { -it.distance }) { it.steps }

    private fun minBy(cells: List<CellView>, key: (CellView) -> Int): List<CellView> {
        val m = cells.minOfOrNull(key) ?: return emptyList()
        return cells.filter { key(it) == m }
    }

    private const val TYPE_ATTACK = 0
    private const val TYPE_BUFF = 1
    private const val TYPE_INVOCATION = 2
    private const val TYPE_HEAL = 3
    private const val TYPE_TRAP = 4
    private const val TYPE_MOVE = 5
}
