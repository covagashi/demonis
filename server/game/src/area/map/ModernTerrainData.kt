package area.map

import java.io.BufferedReader
import java.io.InputStreamReader
import java.nio.charset.StandardCharsets
import java.util.zip.GZIPInputStream

/** Port de upstream 1.8.102 (area/map/ModernTerrainData.java, sprint S07). El Java lleva los datos como
 * literales de 12 MB; aquí viven en el recurso `modern-terrain-1.8.102.tsv.gz` (mapa, revisión y, por
 * celda, `suelo:flags`) y se reconstruyen las mismas cadenas: dos caracteres por celda, suelo + 2048 y
 * flags + 256, que es lo que lee `ModernTerrainCells`. */
object ModernTerrainData {
    @JvmField val DATA: Map<Int, String>
    @JvmField val REVISION: Map<Int, String>

    init {
        val m = HashMap<Int, String>()
        val revisions = HashMap<Int, String>()
        val stream = checkNotNull(ModernTerrainData::class.java.getResourceAsStream("/modern-terrain-1.8.102.tsv.gz")) {
            "Recurso modern-terrain-1.8.102.tsv.gz ausente"
        }
        BufferedReader(InputStreamReader(GZIPInputStream(stream), StandardCharsets.UTF_8)).use { reader ->
            for (line in reader.lineSequence()) {
                if (line.isEmpty() || line.startsWith("#")) continue
                val fields = line.split('\t')
                check(fields.size == 3) { "Línea de terreno moderno inválida" }
                val id = fields[0].toInt()
                val encoded = StringBuilder()
                for (cell in fields[2].split(',')) {
                    val colon = cell.indexOf(':')
                    encoded.append((cell.substring(0, colon).toInt() + 2048).toChar())
                    encoded.append((cell.substring(colon + 1).toInt() + 256).toChar())
                }
                m[id] = encoded.toString()
                revisions[id] = fields[1]
            }
        }
        DATA = java.util.Collections.unmodifiableMap(m)
        REVISION = java.util.Collections.unmodifiableMap(revisions)
    }
}
