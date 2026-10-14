package feature.frigost.quests

import client.Player
import entity.monster.Monster
import game.world.World
import kernel.Config
import fight.Fight
import fight.Fighter
import common.SocketManager
import fight.spells.LaunchedSpell
import fight.spells.Effect
import java.util.*

/** Ephemeral grupos launched only after un authenticated, current misión respuesta. */
object QuestCombats {
    private val EPHEMERAL: MutableMap<Monster.MobGroup, QuestCatalog.Encounter> = Collections.synchronizedMap(WeakHashMap())
    private val ACTIVE: MutableMap<Fight, QuestCatalog.Encounter> = Collections.synchronizedMap(WeakHashMap())
    private val STARTED: MutableMap<Fighter, Boolean> = Collections.synchronizedMap(WeakHashMap())

    @JvmStatic
    fun ephemeral(group: Monster.MobGroup?): Boolean = group != null && EPHEMERAL.containsKey(group)

    @JvmStatic
    fun identity(group: Monster.MobGroup?): Int { val e = if (group == null) null else EPHEMERAL[group]; return if (e == null) 0 else e.id }

    @JvmStatic
    fun captureAllowed(group: Monster.MobGroup?): Boolean { val e = if (group == null) null else EPHEMERAL[group]; return e == null || e.soulCapture }

    /** Source startup states, restricted to the exact quest group; never its players or ordinary spawns. */
    @JvmStatic
    fun onFightStart(fight: Fight?, encounter: QuestCatalog.Encounter?) {
        if (fight == null || encounter == null || fight.getFrigostEncounterId() != encounter.id) return
        ACTIVE.put(fight, encounter)
        QuestAllies.start(fight, encounter)
        for (fighter in fight.getFighters(2)) {
            if (fighter.mob == null || encounter.enemies.none { e -> e.monster == fighter.mob!!.template.getId() }) continue
            for (state in encounter.initialStates!!) if (!fighter.haveState(state)) {
                fighter.setState(state, -1)
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 950, fighter.getId().toString(), fighter.getId().toString() + "," + state + ",1", state)
            }
            if (STARTED.put(fighter, java.lang.Boolean.TRUE) == null) {
                cast(fight, fighter, encounter.startupSpell)
                for (entry in encounter.initialCooldowns!!.entries) {
                    val spell = fighter.mob!!.spells[entry.key]
                    // Mixed grupos: a startup cooldown belongs only to luchadores
                    // whose fuente kit contains that hechizo (validated below).
                    if (spell == null) continue
                    fighter.addLaunchedSort(null, spell, fighter)
                    // Native turno arranque decrements once before the monstruo may act.
                    LaunchedSpell.forceCooldown(fighter, entry.key, entry.value!! + 1)
                }
            }
        }
    }

    private fun rules(fight: Fight?, target: Fighter?): QuestCatalog.Encounter? {
        val e = ACTIVE[fight]
        return if (e != null && fight!!.getFrigostEncounterId() == e.id && target != null && target.fight === fight && target.mob != null && fight.getFighters(2).contains(target) && e.enemies.any { m -> m.monster == target.mob!!.template.getId() }) e else null
    }

    /** Misión enemigo rolls use disjoint [arranque,fin) buckets. Preserve legacy rolls elsewhere. */
    @JvmStatic
    fun randomEffectExcluded(fight: Fight, caster: Fighter, roll: Int, start: Int, chance: Int): Boolean {
        return (if (rules(fight, caster) == null) roll <= start else roll < start) || roll >= start + chance
    }

    private fun cast(fight: Fight, caster: Fighter, spell: Int) {
        if (spell == 0) return
        if (caster.cell == null) throw IllegalStateException("Encounter passive has no native cell")
        World.world.getSort(spell)!!.getSpellGrade(1)!!.applySpellEffectToFight(fight, caster, caster.cell!!, false, false)
    }

    @JvmStatic
    fun mpAttempt(fight: Fight, target: Fighter, requested: Int) {
        val e = rules(fight, target)
        if (e != null && !target.isDead() && requested > 0) cast(fight, target, e.mpAttemptSpell)
    }

    @JvmStatic
    fun forcedMove(fight: Fight, target: Fighter, from: Int, to: Int) {
        val e = rules(fight, target)
        if (e != null && !target.isDead() && from != to) cast(fight, target, e.forcedMoveSpell)
    }

    /** Native 131 lifecycle, pero the explicitly mapped modern fire school (1133). */
    @JvmStatic
    fun fireApPoison(fight: Fight, target: Fighter, effect: Effect): Boolean {
        val e = rules(fight, effect.caster)
        if (e == null || e.fireApPoisonSpell == 0 || e.fireApPoisonSpell != effect.getSpell()) return false
        if (effect.args1 <= 0 || effect.args2 < 0) throw IllegalStateException("Ratio de veneno PA inválido")
        val used = Math.max(0, fight.getCurFighterUsedPa())
        val damage = Math.toIntExact(effect.args2.toLong() * used / effect.args1)
        if (damage > 0 && !target.isDead()) Effect.applyDemonisDirectElementalDamage(fight, effect.caster, target, effect.getSpell(), 99, damage, damage)
        return true
    }

    @JvmStatic
    fun reflection(target: Fighter?, ordinary: Int): Int {
        val e = if (target == null) null else rules(target.fight, target)
        if (e == null || e.startupSpell == 0) return ordinary
        val extra = World.world.getSort(e.startupSpell)!!.getSpellGrade(1)!!.effects.filter { s -> s.effectID == 107 }.sumOf { it.args1 }
        return Math.addExact(ordinary, extra)
    }

    @JvmStatic
    fun initialReflection(target: Fighter?, buff: Effect): Boolean {
        val e = if (target == null) null else rules(target.fight, target)
        return e != null && e.startupSpell != 0 && buff.effectID == 107 && buff.getSpell() == e.startupSpell
    }

    @JvmStatic
    fun erosionLoss(target: Fighter, damage: Double, ordinary: Int): Int {
        val e = ACTIVE[target.fight]
        if (e == null || target.fight!!.getFrigostEncounterId() != e.id) return ordinary
        val bonus = target.getBuffsByEffectID(776).filter { b ->
            val caster = b.caster; if (rules(target.fight, caster) !== e) return@filter false
            if (e.startupSpell > 0 && b.getSpell() == e.startupSpell) return@filter true
            val spell = caster!!.mob!!.spells[b.getSpell()]
            spell != null && spell.effects.any { effect -> effect.effectID == 776 }
        }.sumOf { it.args1 }
        // Fuente erosion is additive to 10%, capped at 50%, not the legacy divisor.
        return if (bonus <= 0) ordinary else Math.floor(Math.max(0.0, damage) * Math.min(50.0, (10 + bonus).toDouble()) / 100.0).toInt()
    }

    @JvmStatic
    fun groupData(encounter: QuestCatalog.Encounter): String {
        QuestAllies.validate(encounter)
        for (spell in intArrayOf(encounter.startupSpell, encounter.mpAttemptSpell, encounter.forcedMoveSpell, encounter.fireApPoisonSpell)) if (spell > 0 && (World.world.getSort(spell) == null || World.world.getSort(spell)!!.getSpellGrade(1) == null)) throw IllegalStateException("Encounter rule spell missing")
        val entries = ArrayList<String>()
        val cooldownOwners = HashSet<Int>()
        for (enemy in encounter.enemies) {
            val monster = World.world.getMonstre(enemy.monster)
            if (monster == null || monster.getGrades() == null || monster.getGrades().values.none { g -> g != null && g.level == enemy.level }) throw IllegalStateException("Mapped quest enemy grade missing: encounter=" + encounter.id + ", monster=" + enemy.monster + ", level=" + enemy.level)
            if (encounter.soulCapture && !monster.isCapturable()) throw IllegalStateException("El encuentro de almas no es capturable")
            for (g in monster.getGrades().values) if (g.level == enemy.level && g.spells != null) cooldownOwners.addAll(g.spells.keys)
            if (monster.getGrades().values.filter { g -> g.level == enemy.level }.any { g -> (g.spells == null || g.spells.isEmpty()) && !(encounter.soulCapture && g.pa == 0 && g.pm == 0) }) throw IllegalStateException("Mapped quest enemy has no native spell kit")
            for (n in 0 until enemy.quantity) entries.add(enemy.monster.toString() + "," + enemy.level + "," + enemy.level)
        }
        if (!cooldownOwners.containsAll(encounter.initialCooldowns!!.keys)) throw IllegalStateException("Encounter initial cooldown is outside all enemy spell kits")
        if (entries.isEmpty() || entries.size > 8) throw IllegalStateException("Invalid quest group size")
        return entries.joinToString(";")
    }

    @JvmStatic
    fun start(player: Player, encounter: QuestCatalog.Encounter) {
        val map = player.getCurMap()
        if (map == null || map.id.toInt() != encounter.map || player.fight != null || player.isDead().toInt() == 1 || player.getCurCell() == null || Config.INSTANCE.HEROIC) throw IllegalStateException("Quest fight context unavailable")
        if (map.places.isEmpty() || map.places == "|") throw IllegalStateException("Quest map has no native preparation cells")
        val data = groupData(encounter)
        synchronized(map) {
            while (map.mobGroups.containsKey(map.nextObjectId) || map.getNpc(map.nextObjectId) != null) map.nextObjectId--
            if (map.nextObjectId >= 0 || map.nextObjectId == Integer.MIN_VALUE) throw IllegalStateException("Map entity IDs exhausted")
            val group = Monster.MobGroup(map.nextObjectId--, player.getCurCell()!!.id, data)
            if (group.getMobs().size != encounter.enemies.sumOf { e -> e.quantity }) throw IllegalStateException("Incomplete native quest group")
            group.setIsFix(false); EPHEMERAL.put(group, encounter)
            // Native combate constructor, preparation, HE and same-mapa Héroes joining.
            // Not inserted into mundo spawns and never schedules un ordinary respawn.
            map.startFightVersusMonstres(player, group)
            if (player.fight == null) throw IllegalStateException("Combate de misión nativo rechazado")
        }
    }
}
