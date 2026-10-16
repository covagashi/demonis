package feature.modernclass.combat
import area.map.GameCase
import common.PathFinding
import common.SocketManager
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import fight.spells.LaunchedSpell
import feature.modernclass.ModernClassEffectRegistry
import java.util.*
import client.teleport

/** Primary Ouginak semantics, live temporary efectos and fuente-defined child reactions. */
object OuginakPortalRuntime {
    @JvmStatic
    fun apply(f: Fight, c: Fighter, center: GameCase, r: PortalRuntimeData.RankData, crit: Boolean) {
        val target = center.getFirstFighter()
        val hadTarget = target != null && !target.isDead()
        val hp = LinkedHashMap<Fighter, Int>()
        for (t in f.getFighters(3)) hp[t] = t.getPdv()
        if (OuginakPortalEffectData.rank(r.alias, r.grade, crit) != null) effects(f, c, center, r, crit)
        else when (r.alias) {
            26037 -> {
                if (enemy(c, target)) {
                    PortalMechanicStateManager.INSTANCE.setPrey(f, c, target, 15)
                    PortalModernRuntimeCatalog.applyState(f, c, target, r.alias, 516, -1)
                    // GA950 carries the state; GIE makes its permanent marker visible in the
                    // native efectos panel. No extra server buff or altered Rage requirement.
                    SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(f, 7, 950, target!!.getId(), "516", "", "516", "", -1, r.alias, c.getId())
                }
            }
            26026 -> {
                if (PortalModernRuntimeCatalog.findOwnedBusiness(f, c, OuginakRuntimeCatalog.BUSINESS_ROQUET) == null)
                    PortalModernRuntimeCatalog.spawnShell(f, c, center, "Roquet", OuginakRuntimeCatalog.ROQUET_GFX, OuginakRuntimeCatalog.BUSINESS_ROQUET, true, r.grade)
            }
            26034 -> {
                if (ally(c, target)) {
                    val v = if (r.grade == 1) 120 else if (r.grade == 2) 180 else 240
                    target!!.addDemonisShieldLevelPercent(v, 2, c, r.alias)
                    target.addDemonisShieldLevelPercent(v, 2, c, r.alias)
                    PortalModernRuntimeCatalog.applyState(f, c, target, r.alias, 4144, 2)
                    marker(target, c, r.alias, 3793, 1, 2, 4144, 1)
                    PortalMechanicStateManager.INSTANCE.markPelage(f, c, target)
                }
            }
            26006 -> {
                if (ally(c, target)) {
                    EliotropePortalEffects.rawHeal(f, c, target, r.alias, OuginakRuntimeCatalog.apaisementHeal(target!!.getPdvMax(), r.grade))
                    addRage(f, c, -1)
                    removeBestial(f, c)
                }
            }
            26002 -> {
                if (target != null && !target.isDead()) {
                    target.addBuff(128, 2, 1, 2, -1, -1, false, r.alias, c, true)
                    if (target.canPlay()) target.setCurPm(f, 2)
                    PortalModernRuntimeCatalog.applyState(f, c, target, r.alias, 157, 1)
                    PortalModernRuntimeCatalog.applyState(f, c, target, r.alias, 4145, 1)
                    target.addBuff(3793, 1, 1, 1, -1, 4145, false, r.alias, c, true)
                    PortalMechanicStateManager.INSTANCE.markAboiement(f, c, target)
                }
            }
            26022 -> {
                val destination = flair(f, PortalMechanicStateManager.INSTANCE.preyOf(f, c), center)
                if (destination != null && !c.haveState(6) && !c.haveState(7)) {
                    val old = c.getCell()!!.getId()
                    if (PortalModernRuntimeCatalog.teleport(f, c, destination)) {
                        feature.frigost.FrigostRuntime.INSTANCE.onForcedMoveResolved(f, c, c, old, destination.getId(), 4, r.alias)
                        fight.traps.Trap.doTraps(f, c)
                        addRage(f, c, -1)
                    }
                }
            }
            26007 -> {
                LaunchedSpell.reduceCooldown(c, 26026, 1, 0)
                val prey = enemy(c, target) && PortalMechanicStateManager.INSTANCE.isPrey(f, target)
                if (target === c || prey) {
                    if (prey) primitive(f, c, target!!, r, 776, 10, 10, 1, false, center)
                    val allies = ArrayList(f.getFighters(3))
                    allies.sortWith(Comparator.comparingInt<Fighter> { distance(f, center, it.getCell()) })
                    for (t in allies) if (t !== target && ally(c, t)) primitive(f, c, t, r, 6, if (prey) 4 else 2, if (prey) 4 else 2, 0, false, center)
                }
            }
            else -> throw IllegalStateException("Unmapped Ouginak alias " + r.alias)
        }
        if (r.alias == 26029 || r.alias == 26014) {
            if (hadTarget) addRage(f, c, 1)
        }
        if (r.alias == 26042) addRage(f, c, 1)
        if (r.alias == 26008) addRage(f, c, -1)
        if (hp.entries.any { e -> e.key !== c && e.key.getPdv() < e.value }) triggerRoquet(f, c)
    }

    private fun effects(f: Fight, c: Fighter, center: GameCase, r: PortalRuntimeData.RankData, crit: Boolean) {
        val entries = OuginakPortalEffectData.rank(r.alias, r.grade, crit)
        val origin = EliotropeSpellProjection.origin(c)
        val prey = PortalMechanicStateManager.INSTANCE.isPrey(f, center.getFirstFighter())
        val zones = HashMap<String, List<Fighter>>()
        val distances = HashMap<Fighter, Int>()
        for (e in entries!!) {
            val key = e.shape.toString() + ":" + e.radius + ":" + e.minimum
            val targets = EliotropePortalEffects.zone(f, origin, center, e.shape, e.radius, e.minimum)
            zones[key] = targets
            for (t in targets) distances[t] = distance(f, center, t.getCell())
        }
        // Each cast freezes its daño bonus and zonas before approach/pull/push.
        val bonus = baseBonus(c, r.alias)
        for (e in entries) {
            if (e.id == 293) {
                if (prey) marker(c, c, r.alias, 293, e.min, e.duration, r.alias, 4)
                continue
            }
            if (e.id == 128) {
                if (prey) primitive(f, c, c, r, e.id, e.min, e.max, e.duration, crit, c.getCell()!!)
                continue
            }
            if (e.id == 138) {
                primitive(f, c, c, r, e.id, e.min, e.max, e.duration, crit, c.getCell()!!)
                continue
            }
            if (e.id == 1163) {
                if (center.getFirstFighter() != null) marker(c, c, r.alias, 1163, e.min, e.duration, 0, 1)
                continue
            }
            // Limier's whole Q3 pull is conditional se the selected target, not every pulled entity.
            if (r.alias == 26027 && e.id == 6 && !prey) continue
            val targets = ArrayList(zones[e.shape.toString() + ":" + e.radius + ":" + e.minimum]!!)
            if (e.target.contains("C") && !targets.contains(c)) targets.add(c)
            if (e.id == 5) targets.sortWith(Comparator.comparingInt<Fighter> { distance(f, center, it.getCell()) }.reversed())
            if (e.id == 6) targets.sortWith(Comparator.comparingInt<Fighter> { distance(f, center, it.getCell()) })
            for (t in targets) {
                if (!matches(c, t, e.target)) continue
                if (e.id == 1042) {
                    approach(f, c, t.getCell()!!, e.min, r.alias, r.grade)
                    continue
                }
                if (e.id == 2803) {
                    marker(t, c, r.alias, 2803, e.min, e.duration, 0, e.stack)
                    continue
                }
                if (e.id == 754) {
                    marker(t, c, r.alias, ModernClassEffectRegistry.ZOBAL_FLEE, -e.min, e.duration, 0, e.stack)
                    continue
                }
                val id = if (e.id == 1080) 127 else e.id
                val add = if (id in 91..99) bonus else 0
                if (e.duration > 0 && e.stack > 0) trim(t, c, r.alias, id, 0, e.stack)
                ModernAreaDamage.scope(c, t, r.alias, distances.getOrDefault(t, 0), if (e.shape == 'P') 0 else e.decrease, e.cap).use { scope ->
                    primitive(f, c, t, r, id, e.min + add, e.max + add, e.duration, crit, if (id == 5 || id == 6) (if (e.shape == 'P') EliotropeSpellProjection.origin(c) else center) else origin)
                }
            }
        }
    }

    @JvmStatic
    fun matches(c: Fighter, t: Fighter, mask: String): Boolean {
        return t === c && mask.javaSplit(",").contains("C") || HuppermagePortalEffects.matches(c, t, mask)
    }

    @JvmStatic
    fun primitive(f: Fight, c: Fighter, t: Fighter, r: PortalRuntimeData.RankData, id: Int, min: Int, max: Int, dur: Int, crit: Boolean, origin: GameCase) {
        Effect.applyDemonisDirectEffect(f, c, t, origin, r.alias, r.grade, id, min, max, -1, dur, crit)
    }

    @JvmStatic
    fun marker(t: Fighter, c: Fighter, alias: Int, id: Int, value: Int, dur: Int, key: Int, max: Int) {
        trim(t, c, alias, id, key, max)
        t.addBuff(id, value, dur, value, -1, key, true, alias, c, true)
    }

    private fun trim(t: Fighter, c: Fighter, alias: Int, id: Int, key: Int, max: Int) {
        if (max <= 0) return
        val same = ArrayList<Effect>()
        for (e in t.getFightBuff()) if (e.getSpell() == alias && e.caster === c && e.effectID == id && e.args3 == key && e.duration != 0) same.add(e)
        while (same.size >= max) t.getFightBuff().remove(same.removeAt(0))
    }

    @JvmStatic
    fun baseBonus(c: Fighter, alias: Int): Int {
        var v = 0
        for (e in c.getFightBuff()) if (e.getSpell() == alias && e.effectID == 293 && e.duration != 0) v += e.fixvalue
        return v
    }

    @JvmStatic
    fun addRage(f: Fight?, c: Fighter?, delta: Int) {
        if (f == null || c == null || delta == 0 || c.isDead() || c.haveState(517)) return
        val next = PortalMechanicStateManager.INSTANCE.addRage(f, c, delta)
        for (s in intArrayOf(513, 514, 515)) ModernStateProtocol.remove(f, c, c, 23988, s)
        if (next > 0 && next < 3) {
            PortalModernRuntimeCatalog.applyState(f, c, c, 23988, if (next == 1) 513 else 514, -1)
            PortalModernRuntimeCatalog.applyState(f, c, c, 23988, 515, -1)
        }
        if (next < 3) return
        PortalMechanicStateManager.INSTANCE.clearRage(f, c)
        for (s in intArrayOf(517, 96, 42)) PortalModernRuntimeCatalog.applyState(f, c, c, 23988, s, 2)
        c.addBuff(128, 2, 2, 2, -1, -1, false, 23988, c, true)
        if (c.canPlay()) c.setCurPm(f, 2)
        c.addBuff(1171, 20, 2, 20, -1, 0, false, 23988, c, true)
    }

    @JvmStatic
    fun removeBestial(f: Fight, c: Fighter) {
        if (!c.haveState(517)) return
        removeTemporaryEffects(f, c, 23988)
        for (s in intArrayOf(517, 96, 42)) ModernStateProtocol.remove(f, c, c, 23988, s)
    }

    @JvmStatic
    fun removeTemporaryEffects(f: Fight, t: Fighter, alias: Int) {
        var pm = 0
        for (e in t.getFightBuff()) if (e.getSpell() == alias && e.effectID == 128 && e.duration != 0) pm += e.fixvalue
        t.debuff(alias)
        if (pm > 0) {
            if (t.canPlay()) t.setCurPm(f, -pm)
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(f, 7, 127, "" + t.getId(), t.getId().toString() + ",-" + pm)
        }
    }

    @JvmStatic
    fun flair(f: Fight?, prey: Fighter?, requested: GameCase?): GameCase? {
        if (f == null || prey == null || prey.isDead() || prey.getCell() == null || requested == null) return null
        if (contact(prey.getCell()!!, requested) && requested.isWalkable(true) && requested.getFighters().isEmpty()) return requested
        val contacts = ArrayList<GameCase>()
        for (cell in f.getMap().getCases()) if (contact(prey.getCell()!!, cell) && cell.isWalkable(true) && cell.getFighters().isEmpty()) contacts.add(cell)
        // Estable native casilla order is the Retro equivalent of the modern first libre contact.
        contacts.sortBy { it.getId() }
        return if (contacts.isEmpty()) null else contacts[0]
    }

    private fun contact(a: GameCase, b: GameCase): Boolean {
        return a !== b && Math.abs(a.getModernCoordX() - b.getModernCoordX()) + Math.abs(a.getModernCoordY() - b.getModernCoordY()) == 1
    }

    private fun approach(f: Fight, mover: Fighter, target: GameCase, requested: Int, alias: Int, rank: Int) {
        val steps = Math.min(requested, Math.max(0, distance(f, mover.getCell(), target) - 1))
        if (steps == 0 || mover.haveState(6) || mover.haveState(157)) return
        Effect.applyDemonisDirectEffect(f, mover, mover, target, alias, rank, 6, steps, steps, -1, 0, false)
    }

    @JvmStatic
    fun triggerRoquet(f: Fight, c: Fighter) {
        val roquet = PortalModernRuntimeCatalog.findOwnedBusiness(f, c, OuginakRuntimeCatalog.BUSINESS_ROQUET)
        val prey = PortalMechanicStateManager.INSTANCE.preyOf(f, c)
        if (roquet == null || roquet.isDead() || prey == null || prey.isDead()) return
        if (distance(f, roquet.getCell(), prey.getCell()) > 1) approach(f, roquet, prey.getCell()!!, 1, 26026, 1)
        if (Math.max(Math.abs(roquet.getCell()!!.getModernCoordX() - prey.getCell()!!.getModernCoordX()), Math.abs(roquet.getCell()!!.getModernCoordY() - prey.getCell()!!.getModernCoordY())) <= 1) RoquetSpellGrade.react(f, roquet, prey)
    }

    @JvmStatic
    fun liveFinal(target: Fighter, caster: Fighter?, amount: Int): Int {
        var value = amount.toDouble()
        if (caster != null) for (e in caster.getFightBuff()) if (e.getSpell() == 23988 && e.effectID == 1171 && e.duration != 0 && caster.haveState(517)) value *= 1 + e.fixvalue / 100.0
        for (e in target.getFightBuff()) if (OuginakRuntimeCatalog.isOuginakAlias(e.getSpell()) && e.duration != 0) {
            if (e.effectID == 1163) value *= e.fixvalue / 100.0
            else if (e.effectID == 2803 && caster != null && distance(target.getFight()!!, target.getCell(), caster.getCell()) <= 1) value *= 1 - e.fixvalue / 100.0
        }
        return Math.max(0, Math.round(value).toInt())
    }

    @JvmStatic
    fun onDeath(f: Fight, t: Fighter) {
        PortalMechanicStateManager.INSTANCE.clearRage(f, t)
        removeBestial(f, t)
        for (s in intArrayOf(513, 514, 515)) ModernStateProtocol.remove(f, t, t, 23988, s)
    }

    private fun distance(f: Fight, a: GameCase?, b: GameCase?): Int {
        return if (a == null || b == null) Integer.MAX_VALUE else PathFinding.getDistanceBetween(f.getMap(), a.getId(), b.getId())
    }

    private fun enemy(c: Fighter, t: Fighter?): Boolean {
        return t != null && !t.isDead() && c.getTeam() != t.getTeam()
    }

    private fun ally(c: Fighter, t: Fighter?): Boolean {
        return t != null && !t.isDead() && c.getTeam() == t.getTeam()
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

