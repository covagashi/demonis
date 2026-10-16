/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: GladiaFightRules.java
Descripción: Eventos de Favor, liés al combate corriente y jamás a las clases del mundo.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / hechizos dedicados / ningún cambio de inventario o de progression normal.
*/
package feature.gladiatrool

import feature.gladiatrool.GladiaState.Grade
import feature.gladiatrool.GladiaState.Run
import feature.gladiatrool.GladiaState.Tonic
import fight.*
import fight.spells.*
import kernel.Constant
import game.world.World
import java.util.*
import client.revive

object GladiaFightRules {
    private val CONTEXTS = Collections.synchronizedMap(WeakHashMap<Fight, Context>())
    private val TRIGGERING = ThreadLocal.withInitial { false }

    private class Context {
        val links = HashMap<Int, MutableList<Link>>()
        val passives = HashMap<Int, Tonic>()
        val initialized = HashSet<Int>()
        val enemies = Once()
    }

    class Once {
        private val owners = HashSet<Int>()

        @Synchronized
        fun enter(owner: Int): Boolean = owners.add(owner)
    }

    private class Link(val origin: Int, val spell: Int, val rank: Int) {
        override fun equals(v: Any?): Boolean {
            if (v !is Link) return false
            return origin == v.origin && spell == v.spell && rank == v.rank
        }

        override fun hashCode(): Int = Objects.hash(origin, spell, rank)
    }

    private fun context(fight: Fight?): Context? {
        if (fight == null || fight.getType() != Constant.FIGHT_TYPE_GLADIATROOL) return null
        synchronized(CONTEXTS) { return CONTEXTS.computeIfAbsent(fight) { Context() } }
    }

    @JvmStatic
    fun register(fight: Fight?, owner: Fighter?, origin: Int, spell: Int, rank: Int) {
        val c = context(fight)
        if (c == null || owner == null) return
        if (spell < 30000 || spell > 30399 || rank < 1 || rank > 6) throw IllegalStateException("Vínculo de Favor inválido")
        synchronized(c) {
            val links = c.links.computeIfAbsent(owner.getId()) { ArrayList() }
            val link = Link(origin, spell, rank)
            if (!links.contains(link)) links.add(link)
        }
    }

    @JvmStatic
    fun attach(fight: Fight, owner: Fighter?, run: Run?) {
        val c = context(fight)
        if (c == null || owner == null || run == null || owner.getId() != run.owner) return
        synchronized(c) {
            if (!c.initialized.add(owner.getId())) return
            if (run.passive != null) c.passives[owner.getId()] = run.passive!!
        }
        val p = run.passive ?: return
        val source: Int
        when (p.family) {
            "OSAMODAS" -> source = 4000
            "IOP" -> source = 4002
            "CRA" -> source = 4003
            "ECAFLIP" -> source = 4005
            "PANDAWA" -> source = 4008
            "ENIRIPSA" -> source = 4009
            "SADIDA" -> source = 4010
            "XELOR" -> source = 4012
            "FECA" -> source = 4015
            // Enutrof est réglé au crédit de victoire ; Sacrieur au coup reçu.
            "ENUTROF", "SACRIEUR", "SRAM" -> return
            else -> throw IllegalStateException("Favor no adaptado : " + p.family)
        }
        cast(fight, owner, owner, 30000 + source - 4000, if (p.grade == Grade.DIVINUS) 2 else 1)
    }

    private fun links(fight: Fight?, owner: Fighter?): List<Link> {
        val c = context(fight)
        if (c == null || owner == null) return emptyList()
        synchronized(c) { return ArrayList(c.links.getOrDefault(owner.getId(), mutableListOf())) }
    }

    private fun cast(fight: Fight, owner: Fighter?, target: Fighter?, spell: Int, rank: Int) {
        if (owner == null || owner.isDead || target == null || target.isDead || target.getCell() == null) return
        val definition = World.world.getSort(spell)
        val grade = if (definition == null) null else definition.getStatsByLevel(rank)
        if (grade == null) throw IllegalStateException("Hechizo de Favor dedicado ausente : " + spell + "/" + rank)
        val prior = TRIGGERING.get()
        TRIGGERING.set(true)
        try {
            grade.applySpellEffectToFight(fight, owner, target.getCell()!!, false, false)
        } finally {
            TRIGGERING.set(prior)
        }
    }

    @JvmStatic
    fun enemyPassive(id: Int): Int {
        if (id == 1072 || id == 1085 || id == 1086 || id == 1087) return 30163
        return if (id == 1159) 30167 else if (id == 1195) 30168 else if (id == 929) 30303 else 0
    }

    @JvmStatic
    fun attachEnemy(fight: Fight, owner: Fighter?) {
        val c = context(fight)
        if (c == null || owner == null || owner.getMob() == null || owner.isDead || owner.getCell() == null) return
        val passive = enemyPassive(owner.getMob()!!.template.getId())
        if (!c.enemies.enter(owner.getId())) return
        if (passive != 0 && !owner.isInvocation) cast(fight, owner, owner, passive, 1)
        for (grade in GladiaRuntime.enemyStartup(owner)) cast(fight, owner, owner, grade.spellID, grade.level)
    }

    @JvmStatic
    fun turnStart(fight: Fight, owner: Fighter) {
        GladiaRaval.revive(fight)
        GladiaRoyalmouth.turnStart(fight, owner)
        for (l in links(fight, owner)) if (l.origin == 30003 || l.origin == 30012 || l.origin == 30015 && l.spell == 30014) cast(fight, owner, owner, l.spell, l.rank)
    }

    @JvmStatic
    fun royalOpened(fight: Fight, owner: Fighter) {
        for (link in links(fight, owner)) {
            val spell = World.world.getSort(link.spell)
            val grade = if (spell == null) null else spell.getStatsByLevel(link.rank)
            if (grade != null && grade.effects.any { e -> e.effectID == 951 && e.args3 == 56 }) cast(fight, owner, owner, link.spell, link.rank)
        }
    }

    @JvmStatic
    fun incomingDamage(fight: Fight?, target: Fighter?, damage: Int): Int {
        if (fight == null || fight.getType() != Constant.FIGHT_TYPE_GLADIATROOL || target == null || damage <= 0) return damage
        if (target.haveState(56)) return 0
        var bonus = 0L
        for (buff in target.getBuffsByEffectID(2157)) bonus += Math.max(0, buff.fixvalue)
        return Math.min(Int.MAX_VALUE.toLong(), damage.toLong() * (100 + Math.min(bonus, 10000)) / 100).toInt()
    }

    @JvmStatic
    fun pointsRemoved(fight: Fight, target: Fighter?, actual: Int) {
        // Acuité canine mémorise ses liens une fois ; une esquive totale,
        // un déplacement o la simple intento de retirada no es una pérdida.
        if (context(fight) == null || target == null || target.isDead || actual <= 0 || TRIGGERING.get()) return
        for (l in links(fight, target)) if (l.origin == 30303 && l.spell == 30302) cast(fight, target, target, l.spell, l.rank)
    }

    @JvmStatic
    fun action(fight: Fight, owner: Fighter?, target: Fighter?, critical: Boolean, failed: Boolean) {
        if (TRIGGERING.get()) return
        for (l in links(fight, owner)) if (l.origin == 30005 && (critical && !failed && l.spell == 30006 || failed && l.spell == 30007)) cast(fight, owner, owner, l.spell, l.rank)
    }

    @JvmStatic
    fun damage(target: Fighter?, caster: Fighter?, actual: Int) {
        if (target == null || actual <= 0 || TRIGGERING.get()) return
        val fight = target.getFight()
        val c = context(fight) ?: return
        var p: Tonic?
        synchronized(c) { p = c.passives[target.getId()] }
        if (p != null && "SACRIEUR" == p!!.family && target !== caster && !target.isDead && target.pdv > 0) {
            val amount = if (p!!.grade == Grade.DIVINUS) 5 else 3
            // Espalda turnos según la consigna final del lote, y no los muy de el antiguo catálogo.
            target.addBuff(2008, amount, 2, amount, 0, 0, false, 30011, target, true)
        }
        if (caster == null || caster === target || target.pdv <= 0) return
        for (l in links(fight, caster)) if (l.origin == 30008) cast(fight!!, caster, target, l.spell, l.rank)
    }

    @JvmStatic
    fun clear(fight: Fight) {
        CONTEXTS.remove(fight)
        GladiaRaval.clear(fight)
        GladiaRoyalmouth.clear(fight)
    }
}
