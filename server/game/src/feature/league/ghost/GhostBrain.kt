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

    /** Un efecto de un hechizo: id, tirada media y turnos que dura (0, inmediato). */
    data class EffectView(val id: Int, val average: Int, val turns: Int = 0)

    /**
     * Clase y fuerza de un hechizo por sus efectos (no por `typeSwitchSpellEffects`, que para los
     * hechizos de personaje confunde buffs y ataques): con daño directo es de ataque y su fuerza es
     * el daño medio; si cura, cura; si sube características, buff; si invoca o mueve, lo suyo.
     */
    fun classify(effects: List<EffectView>): Pair<Kind, Int> {
        val damage = effects.filter { it.id in DAMAGE_IDS }.sumOf { maxOf(1, it.average) }
        return when {
            damage > 0 -> Kind.ATTACK to damage
            effects.any { it.id in HEAL_IDS } -> Kind.HEAL to effects.filter { it.id in HEAL_IDS }.sumOf { maxOf(1, it.average) }
            effects.any { it.id in INVOCATION_IDS } -> Kind.INVOCATION to 0
            effects.any { it.id in BUFF_IDS } -> Kind.BUFF to effects.filter { it.id in BUFF_IDS }.sumOf { maxOf(1, it.average) * maxOf(1, it.turns) }
            effects.any { it.id in MOVE_IDS } -> Kind.MOVE to 0
            else -> Kind.OTHER to 0
        }
    }

    /**
     * Se lanza un buff solo si después quedan PA para el ataque más barato (o si no hay ataques):
     * los PA son para pegar.
     */
    fun canAffordBuff(pa: Int, buffCost: Int, spells: List<SpellView>): Boolean {
        val cheapest = spells.filter { it.kind == Kind.ATTACK }.minOfOrNull { it.paCost } ?: return buffCost <= pa
        return pa - buffCost >= cheapest
    }

    /** Un hechizo del clon: `power` es su daño medio (ataques) o su valor (buffs y curas). */
    data class SpellView(val id: Int, val kind: Kind, val paCost: Int, val minPo: Int, val maxPo: Int, val power: Int)

    /** Un rival visible: vida actual y distancia en casillas. */
    data class TargetView(val id: Int, val hp: Int, val distance: Int)

    /**
     * Una casilla a la que se puede llegar este turno: pasos, distancia al objetivo, línea de visión y
     * casillas que quedarían andando hasta él ([walk]; con obstáculos no es la distancia en línea recta).
     */
    data class CellView(val id: Int, val steps: Int, val distance: Int, val los: Boolean, val walk: Int = distance)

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
        order.firstOrNull { it.kind == Kind.ATTACK && it.paCost <= pa && it.maxPo > 0 }?.let { maxOf(1, it.minPo)..maxOf(1, it.minPo, it.maxPo) }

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

    /** Menos camino andando hasta el objetivo; empate, menos distancia y después menos pasos. */
    private fun closest(cells: List<CellView>): List<CellView> = minBy(minBy(minBy(cells) { it.walk }) { it.distance }) { it.steps }

    /** Más distancia; empate, menos pasos. */
    private fun farthest(cells: List<CellView>): List<CellView> = minBy(minBy(cells) { -it.distance }) { it.steps }

    private fun minBy(cells: List<CellView>, key: (CellView) -> Int): List<CellView> {
        val m = cells.minOfOrNull(key) ?: return emptyList()
        return cells.filter { key(it) == m }
    }

    /** Daño directo: robo de vida 91-95, daño 96-100, % de vida 85-89 y 82, según la vida perdida 275-279. */
    val DAMAGE_IDS = setOf(82, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 275, 276, 277, 278, 279)
    val HEAL_IDS = setOf(81, 108, 143)
    val INVOCATION_IDS = setOf(180, 181, 185, 405)
    val MOVE_IDS = setOf(4, 5, 6, 8, 783)

    /** Suben características o protegen: daños, %, PA, PM, alcance, resistencias, reducciones. */
    val BUFF_IDS = setOf(78, 105, 106, 107, 110, 111, 112, 114, 115, 117, 118, 119, 121, 122, 123, 124, 125, 126, 128, 138, 142, 144, 160, 161, 165, 178, 182, 210, 211, 212, 213, 214, 220, 265)

    private const val TYPE_ATTACK = 0
    private const val TYPE_BUFF = 1
    private const val TYPE_INVOCATION = 2
    private const val TYPE_HEAL = 3
    private const val TYPE_TRAP = 4
    private const val TYPE_MOVE = 5
}
