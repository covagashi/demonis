package fight.ia.type

import area.map.GameCase
import common.Formulas
import common.PathFinding
import feature.league.GhostConfig
import feature.league.ghost.GhostBrain
import feature.league.ghost.GhostBrain.Kind
import feature.league.ghost.GhostBrain.Step
import feature.league.ghost.GhostFights
import fight.Fight
import fight.Fighter
import fight.canCastSpell1
import fight.ia.AbstractNeedSpell
import fight.onFighterDeplace
import fight.spells.EffectConstant
import fight.spells.SpellGrade
import fight.tryCastSpell
import game.action.GameAction
import game.world.World
import org.slf4j.LoggerFactory
import java.util.Random
import java.util.TreeMap

private val log = LoggerFactory.getLogger("fight.ia.type.IAGhost")

/**
 * IA del fantasma del Kolizeum puntuado (sprint 44, `docs/pvp-fantasma.md`, «IA del fantasma»).
 * Juega con los hechizos del clon (los del personaje en su instantánea), con el perfil y los
 * hechizos prioritarios que eligió su dueño. Las decisiones salen de [GhostBrain]; aquí solo se
 * lee el combate y se ejecuta. Cada llamada hace como mucho una acción y el turno acaba siempre:
 * al quedarse sin pasos del plan, sin acciones posibles o tras [MAX_ACTIONS] decisiones.
 */
class IAGhost(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IAGhost") {

    private val session = GhostFights.session(fight)
    private val random: Random = session?.random ?: Random(fighter.getId().toLong())
    private val config: GhostConfig = session?.config ?: GhostConfig()
    private val grades: Map<Int, SpellGrade> = TreeMap(spellsOf(fighter).associateBy { it.getSpellID() })
    private val views: List<GhostBrain.SpellView> = grades.values.map(::view)
    private val attackOrder = GhostBrain.attackOrder(views, config.prioritySpells)
    private val steps = ArrayDeque(GhostBrain.plan(config.profile, hpPercent(), views.any { it.kind == Kind.BUFF }, views.any { it.kind == Kind.HEAL }))
    private val supportCast = HashSet<Int>()

    @Suppress("TooGenericExceptionCaught")
    override fun apply() {
        if (isStop || !fighter.canPlay() || count <= 0) {
            isStop = true
            return
        }
        var time = 0
        try {
            while (time == 0 && steps.isNotEmpty()) {
                val step = steps.first()
                time = execute(step)
                if (time == 0 || !step.repeat) steps.removeFirst()
            }
        } catch (e: Exception) {
            // Un hechizo moderno o un efecto raro no puede dejar el turno colgado.
            log.warn("IAGhost: decisión abortada en el combate {}: {}", fight.getId(), e.toString())
            time = 0
        }
        if (time == 0) {
            isStop = true
            return
        }
        addNext(this::decrementCount, time)
    }

    private fun execute(step: Step): Int = when (step) {
        Step.BUFF -> support(Kind.BUFF)
        Step.HEAL -> if (hpPercent() < GhostBrain.LOW_LIFE_PERCENT) support(Kind.HEAL) else 0
        Step.ATTACK -> attack()
        else -> move(step)
    }

    private fun support(kind: Kind): Int {
        val cell = fighter.getCell() ?: return 0
        for (v in GhostBrain.supportOrder(views, kind)) {
            if (!supportWorth(v)) continue
            if (cast(v.id, cell)) {
                supportCast += v.id
                return waitFor(v.id)
            }
        }
        return 0
    }

    private fun attack(): Int {
        val self = fighter.getCell() ?: return 0
        val map = fight.getMap()
        for (enemy in enemiesInOrder()) {
            val cell = enemy.getCell() ?: continue
            val near = PathFinding.getDistanceBetween(map, self.getId(), cell.getId()) <= SELF_AREA
            for (v in attackOrder) {
                val support = v.kind == Kind.BUFF || v.kind == Kind.HEAL
                // Los de alcance 0 (Espada divina) pegan alrededor del lanzador: solo con el rival al lado.
                val aroundSelf = v.kind == Kind.ATTACK && v.maxPo == 0
                val usable = if (support) supportWorth(v) else !aroundSelf || near
                if (usable && cast(v.id, if (support || aroundSelf) self else cell)) {
                    if (support) supportCast += v.id
                    return waitFor(v.id)
                }
            }
        }
        return 0
    }

    private fun move(step: Step): Int {
        val pm = fighter.getCurPm(fight)
        if (pm <= 0) return 0
        val target = enemiesInOrder().firstOrNull()?.getCell() ?: return 0
        val reach = reachable(pm)
        val map = fight.getMap()
        val walk = walkFrom(target.getId())
        val cells = reach.keys.map { id ->
            GhostBrain.CellView(id, reach.getValue(id).size, PathFinding.getDistanceBetween(map, id, target.getId()), PathFinding.checkLoSBetween2Cells(map, id, target.getId()), walk[id] ?: UNREACHABLE)
        }
        val range = if (step == Step.APPROACH_CLOSE) null else GhostBrain.attackRange(attackOrder, fighter.getCurPa(fight))
        val dest = GhostBrain.chooseCell(step, cells, range, random) ?: return 0
        val path = reach[dest] ?: return 0
        return walk(path)
    }

    /**
     * Casillas andando desde [origin] (el rival) a cada casilla libre del mapa, rodeando obstáculos y
     * combatientes; así acercarse no se queda atascado detrás de un muro.
     */
    private fun walkFrom(origin: Int): Map<Int, Int> {
        val map = fight.getMap()
        val me = fighter.getCell()?.getId()
        val dist = HashMap<Int, Int>()
        dist[origin] = 0
        val queue = ArrayDeque(listOf(origin))
        while (queue.isNotEmpty()) {
            val from = queue.removeFirst()
            val d = dist.getValue(from) + 1
            val free = DIRS.map { PathFinding.GetCaseIDFromDirrection(from, it, map, true) }.filter { id ->
                val c: GameCase? = map.getCase(id)
                id !in dist && c != null && c.isWalkable(true, true, -1) && (c.getFighters().isEmpty() || id == me)
            }
            for (id in free) {
                dist[id] = d
                queue.addLast(id)
            }
        }
        return dist
    }

    /** Casillas a las que se llega con [pm] pasos (por las cuatro direcciones) y su camino, sin contar la de salida. */
    private fun reachable(pm: Int): Map<Int, List<Int>> {
        val map = fight.getMap()
        val start = fighter.getCell()?.getId() ?: return emptyMap()
        val paths = LinkedHashMap<Int, List<Int>>()
        paths[start] = emptyList()
        var frontier = listOf(start)
        repeat(pm) {
            val next = ArrayList<Int>()
            for (from in frontier) {
                val free = DIRS.map { PathFinding.GetCaseIDFromDirrection(from, it, map, true) }.filter { id ->
                    val c: GameCase? = map.getCase(id)
                    id !in paths && c != null && c.isWalkable(true, true, -1) && c.getFighters().isEmpty()
                }
                for (id in free) {
                    if (id in paths) continue
                    paths[id] = paths.getValue(from) + id
                    next += id
                }
            }
            frontier = next
        }
        return paths
    }

    /** Camino en el formato de `Function.moveNearIfPossible`: dirección y casilla por paso. */
    private fun walk(path: List<Int>): Int {
        if (path.isEmpty()) return 0
        val map = fight.getMap()
        val crypt = World.world.getCryptManager()
        val start = fighter.getCell()?.getId() ?: return 0
        val out = StringBuilder()
        var cur = start
        for ((i, id) in path.withIndex()) {
            val d = PathFinding.getDirBetweenTwoCase(cur, id, map, true)
            if (d.code == 0) return 0
            if (i != 0) out.append(crypt.cellID_To_Code(cur))
            out.append(d)
            cur = id
        }
        out.append(crypt.cellID_To_Code(cur))
        val ga = GameAction(0, 1, "")
        ga.args = out.toString()
        if (!fight.onFighterDeplace(fighter, ga)) return 0
        return maxOf(MIN_WAIT, path.size * STEP_WAIT)
    }

    /**
     * Un buff o una cura merece la pena si no se lanzó ya este turno, si no sigue activo (no se
     * relanza lo que ya tiene puesto) y si deja PA para atacar.
     */
    private fun supportWorth(v: GhostBrain.SpellView): Boolean {
        if (v.id in supportCast) return false
        if (v.kind == Kind.BUFF && fighter.getFightBuff().any { it.getSpell() == v.id && it.duration != 0 }) return false
        return GhostBrain.canAffordBuff(fighter.getCurPa(fight), v.paCost, views)
    }

    private fun cast(spellId: Int, cell: GameCase): Boolean {
        val grade = grades[spellId] ?: return false
        if (!fight.canCastSpell1(fighter, grade, cell, -1)) return false
        val r = fight.tryCastSpell(fighter, grade, cell.getId())
        return r == CAST_OK || r == CAST_FAILED_CRITICAL
    }

    private fun waitFor(spellId: Int): Int = maxOf(MIN_WAIT, grades[spellId]?.spell?.duration ?: 0)

    /** Rivales visibles: primero el que elige [GhostBrain.pickTarget], después por vida, distancia e id. */
    private fun enemiesInOrder(): List<Fighter> {
        val map = fight.getMap()
        val me = fighter.getCell()?.getId() ?: return emptyList()
        val alive = fight.getFighters(3).filter { !it.isDead() && it.getTeam() != fighter.getTeam() && !it.isHide() && it.getCell() != null }
        val viewsById = alive.associate { f ->
            f.getId() to GhostBrain.TargetView(f.getId(), f.getPdv(), PathFinding.getDistanceBetween(map, me, f.getCell()?.getId() ?: me))
        }
        val first = GhostBrain.pickTarget(viewsById.values.toList()) ?: return emptyList()
        val rest = viewsById.values.filter { it.id != first.id }.sortedWith(compareBy<GhostBrain.TargetView> { it.hp }.thenBy { it.distance }.thenBy { it.id })
        val byId = alive.associateBy { it.getId() }
        return (listOf(first) + rest).mapNotNull { byId[it.id] }
    }

    private fun hpPercent(): Int = fighter.getPdv() * PERCENT / maxOf(1, fighter.getPdvMax())

    private fun view(g: SpellGrade): GhostBrain.SpellView {
        val bonus = if (g.isModifPO) fighter.getTotalStats().getEffect(EffectConstant.STATS_ADD_PO) else 0
        val (kind, power) = GhostBrain.classify(g.effects.map { GhostBrain.EffectView(it.effectID, Formulas.getMiddleJet(it), it.turn) })
        val maxPo = if (g.maxPO == 0) 0 else maxOf(g.minPO, g.maxPO + bonus)
        return GhostBrain.SpellView(g.getSpellID(), kind, g.paCost, g.minPO, maxPo, power)
    }

    companion object {
        const val MAX_ACTIONS: Byte = 16
        private const val MIN_WAIT = 800
        private const val STEP_WAIT = 300
        private const val PERCENT = 100
        private const val SELF_AREA = 1
        private const val UNREACHABLE = 10_000
        private const val CAST_OK = 0
        private const val CAST_FAILED_CRITICAL = 5
        private val DIRS = charArrayOf('b', 'd', 'f', 'h')
    }
}
