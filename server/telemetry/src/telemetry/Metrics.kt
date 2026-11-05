package telemetry

import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.atomic.DoubleAdder

/**
 * Registro mínimo de métricas en el formato de texto de Prometheus (sprint 41, T3). Contadores y
 * histogramas con etiquetas, y medidores que se leen al pedir `/metrics`. Sin dependencias: el
 * servidor solo necesita unas pocas series y el formato es estable
 * (https://prometheus.io/docs/instrumenting/exposition_formats/).
 */
class Metrics {

    private val families = CopyOnWriteArrayList<Family>()

    /** Contador que solo sube. El nombre acaba en `_total`; [labels] son los nombres de las etiquetas. */
    fun counter(name: String, help: String, vararg labels: String): Counter =
        Counter(name, help, labels.toList()).also(::register)

    /** Medidor sin etiquetas que se lee en cada petición. */
    fun gauge(name: String, help: String, read: () -> Number) {
        register(Gauge(name, help, null) { mapOf("" to read().toDouble()) })
    }

    /** Medidor con una etiqueta: [read] da el valor de cada valor de la etiqueta. */
    fun gauge(name: String, help: String, label: String, read: () -> Map<String, Number>) {
        register(Gauge(name, help, label) { read().mapValues { it.value.toDouble() } })
    }

    /** Contador que ya lleva otro (por ejemplo, [LogEventCounter]); [read] da el total de cada valor de [label]. */
    fun counter(name: String, help: String, label: String, read: () -> Map<String, Number>) {
        register(Gauge(name, help, label, "counter") { read().mapValues { it.value.toDouble() } })
    }

    /** Histograma en segundos (o la unidad que diga el nombre), con los límites superiores [buckets]. */
    fun histogram(name: String, help: String, buckets: List<Double>, vararg labels: String): Histogram =
        Histogram(name, help, buckets.sorted(), labels.toList()).also(::register)

    private fun register(family: Family) {
        require(families.none { it.name == family.name }) { "métrica repetida: ${family.name}" }
        families += family
    }

    /** Todas las series en el formato de texto 0.0.4. */
    fun render(): String = buildString {
        for (family in families) {
            append("# HELP ").append(family.name).append(' ').append(escapeHelp(family.help)).append('\n')
            append("# TYPE ").append(family.name).append(' ').append(family.type).append('\n')
            family.write(this)
        }
    }

    sealed class Family(val name: String, val help: String, val type: String) {
        abstract fun write(out: StringBuilder)
    }

    class Counter constructor(name: String, help: String, private val labels: List<String>) :
        Family(name, help, "counter") {

        private val values = ConcurrentHashMap<List<String>, DoubleAdder>()

        fun inc(vararg labelValues: String) = add(1.0, *labelValues)

        fun add(amount: Double, vararg labelValues: String) {
            require(labelValues.size == labels.size) { "$name: ${labels.size} etiquetas, ${labelValues.size} valores" }
            values.computeIfAbsent(labelValues.toList()) { DoubleAdder() }.add(amount)
        }

        /** Valor actual (tests y diagnósticos). */
        fun get(vararg labelValues: String): Double = values[labelValues.toList()]?.sum() ?: 0.0

        override fun write(out: StringBuilder) {
            if (labels.isEmpty() && values.isEmpty()) {
                out.append(name).append(" 0\n")
                return
            }
            for ((key, v) in values.entries.sortedBy { it.key.joinToString("\u0000") }) {
                out.append(name).append(labelSet(labels, key)).append(' ').append(format(v.sum())).append('\n')
            }
        }
    }

    private class Gauge(
        name: String,
        help: String,
        private val label: String?,
        type: String = "gauge",
        private val read: () -> Map<String, Double>,
    ) : Family(name, help, type) {

        override fun write(out: StringBuilder) {
            val values = runCatching(read).getOrElse { return }
            for ((key, v) in values.entries.sortedBy { it.key }) {
                val labels = if (label == null) "" else labelSet(listOf(label), listOf(key))
                out.append(name).append(labels).append(' ').append(format(v)).append('\n')
            }
        }
    }

    class Histogram constructor(
        name: String,
        help: String,
        private val buckets: List<Double>,
        private val labels: List<String>,
    ) : Family(name, help, "histogram") {

        private class Series(size: Int) {
            val counts = Array(size) { AtomicLong() }
            val count = AtomicLong()
            val sum = DoubleAdder()
        }

        private val series = ConcurrentHashMap<List<String>, Series>()

        fun observe(value: Double, vararg labelValues: String) {
            require(labelValues.size == labels.size) { "$name: ${labels.size} etiquetas, ${labelValues.size} valores" }
            val s = series.computeIfAbsent(labelValues.toList()) { Series(buckets.size) }
            val i = buckets.indexOfFirst { value <= it }
            if (i >= 0) s.counts[i].incrementAndGet()
            s.count.incrementAndGet()
            s.sum.add(value)
        }

        fun count(vararg labelValues: String): Long = series[labelValues.toList()]?.count?.get() ?: 0

        override fun write(out: StringBuilder) {
            for ((key, s) in series.entries.sortedBy { it.key.joinToString("\u0000") }) {
                var cumulative = 0L
                for ((i, le) in buckets.withIndex()) {
                    cumulative += s.counts[i].get()
                    out.append(name).append("_bucket")
                        .append(labelSet(labels + "le", key + format(le))).append(' ').append(cumulative).append('\n')
                }
                out.append(name).append("_bucket").append(labelSet(labels + "le", key + "+Inf"))
                    .append(' ').append(s.count.get()).append('\n')
                out.append(name).append("_sum").append(labelSet(labels, key)).append(' ').append(format(s.sum.sum())).append('\n')
                out.append(name).append("_count").append(labelSet(labels, key)).append(' ').append(s.count.get()).append('\n')
            }
        }
    }

    companion object {
        /** Límites para latencias de red y de servidor, en segundos. */
        val LATENCY_BUCKETS = listOf(0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0)

        fun labelSet(names: List<String>, values: List<String>): String {
            if (names.isEmpty()) return ""
            return names.indices.joinToString(",", "{", "}") { "${names[it]}=\"${escapeLabel(values[it])}\"" }
        }

        fun escapeLabel(s: String) = s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n")

        private fun escapeHelp(s: String) = s.replace("\\", "\\\\").replace("\n", "\\n")

        fun format(v: Double): String = when {
            v.isNaN() -> "NaN"
            v == Double.POSITIVE_INFINITY -> "+Inf"
            v == Double.NEGATIVE_INFINITY -> "-Inf"
            v == Math.rint(v) && kotlin.math.abs(v) < 1e15 -> v.toLong().toString()
            else -> v.toString()
        }
    }
}
