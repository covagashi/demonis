package feature.modernclass.combat

import area.map.GameCase
import fight.Fight
import fight.Fighter
import java.util.*

/** Geometry from the local official 2.68 zona clases, mapped onto Retro coordinates. */
object ModernZones {
    @JvmStatic
    fun targets(f: Fight, origin: GameCase, center: GameCase, shape: Char, radius: Int, minimum: Int, stop: Boolean): List<Fighter> {
        val out = ArrayList<Fighter>()
        for (t in f.getFighters(3)) if (!t.isDead() && t.getCell() != null && contains(origin, center, t.getCell()!!, shape, radius, minimum, stop)) out.add(t)
        return out
    }

    @JvmStatic
    fun contains(origin: GameCase, center: GameCase, cell: GameCase, shape: Char, radius: Int, minimum: Int, stop: Boolean): Boolean {
        val ox = center.getModernCoordX() - origin.getModernCoordX()
        val oy = center.getModernCoordY() - origin.getModernCoordY()
        val sx = Integer.signum(ox)
        val sy = Integer.signum(oy)
        val dx = cell.getModernCoordX() - center.getModernCoordX()
        val dy = cell.getModernCoordY() - center.getModernCoordY()
        val d = Math.abs(dx) + Math.abs(dy)
        val xAxis = Math.abs(ox) >= Math.abs(oy)
        var sign = if (xAxis) sx else sy
        if (sign == 0) sign = 1
        val forward = (if (xAxis) dx else dy) * sign
        val side = if (xAxis) dy else dx
        return when (shape) {
            'P' -> d == 0
            'C' -> d >= minimum && d <= radius
            'O' -> d == radius
            '+' -> Math.abs(dx) == Math.abs(dy) && Math.abs(dx) >= minimum && Math.abs(dx) <= radius
            '-' -> Math.abs(dx) == Math.abs(dy) && Math.abs(dx) >= minimum && Math.abs(dx) <= radius && (Math.abs(ox) != Math.abs(oy) || ox == 0 || dx * sx + dy * sy == 0)
            'T' -> (dx == 0 || dy == 0) && d >= minimum && d <= radius && (ox == 0 && oy == 0 || ox != 0 && oy != 0 || ox == 0 && dy == 0 || oy == 0 && dx == 0)
            'G' -> Math.max(Math.abs(dx), Math.abs(dy)) >= minimum && Math.max(Math.abs(dx), Math.abs(dy)) <= radius
            'X', 'Q' -> (dx == 0 || dy == 0) && d >= Math.max(minimum, if (shape == 'Q') 1 else 0) && d <= radius
            '*' -> (dx == 0 || dy == 0 || Math.abs(dx) == Math.abs(dy)) && Math.max(Math.abs(dx), Math.abs(dy)) >= minimum && Math.max(Math.abs(dx), Math.abs(dy)) <= radius
            'F' -> d == 0 && minimum == 0 || forward >= 1 && forward <= radius + 1 && (side == 0 || Math.abs(side) == forward)
            'U' -> d == 0 && minimum == 0 || forward <= -1 && forward >= -radius && Math.abs(side) == -forward
            'V' -> forward >= minimum && forward <= radius && Math.abs(side) <= forward
            'l' -> run {
                var limit = radius + minimum - 1
                if (stop) limit = Math.min(limit, Math.max(Math.abs(ox), Math.abs(oy)))
                var hit = false
                for (step in radius..limit) if (cell.getModernCoordX() == origin.getModernCoordX() + sx * step && cell.getModernCoordY() == origin.getModernCoordY() + sy * step) { hit = true; break }
                hit
            }
            else -> throw IllegalArgumentException("Unmapped zone " + shape)
        }
    }

    @JvmStatic
    fun at(f: Fight, x: Int, y: Int): GameCase? {
        for (c in f.getMap().getCases()) if (c.getModernCoordX() == x && c.getModernCoordY() == y) return c
        return null
    }

    @JvmStatic
    fun distance(a: GameCase, b: GameCase): Int = Math.abs(a.getModernCoordX() - b.getModernCoordX()) + Math.abs(a.getModernCoordY() - b.getModernCoordY())

    @JvmStatic
    fun falloffDistance(center: GameCase, cell: GameCase, shape: Char): Int {
        val dx = Math.abs(cell.getModernCoordX() - center.getModernCoordX())
        val dy = Math.abs(cell.getModernCoordY() - center.getModernCoordY())
        return if (shape == 'G' || shape == '*' || shape == '+' || shape == '-' || shape == 'F' || shape == 'U' || shape == 'V') Math.max(dx, dy) else dx + dy
    }
}
