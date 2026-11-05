/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: GladiaOutcomes.java
Description: Journal des résultats avant reçu SQL ; archivage après confirmation.
Ejecutar como: Servidor Game Demonis
Context: Données privées compte/serveur ; aucune récompense calculée ici.
*/
package feature.gladiatrool

import com.fasterxml.jackson.databind.ObjectMapper
import java.nio.file.*
import java.nio.channels.FileChannel
import java.nio.ByteBuffer
import java.security.MessageDigest
import java.util.*
import java.io.IOException

class GladiaOutcomes(root: Path) : GladiaSettlement.Journal {
    private val root: Path = root.toAbsolutePath().normalize()

    init {
        Files.createDirectories(this.root)
        if (this.root.toRealPath() != this.root) throw IOException("Journal Gladiatrool redirigé")
    }

    class Outcome {
        @JvmField var schema = 1
        @JvmField var server = 0
        @JvmField var account = 0
        @JvmField var owner = 0
        @JvmField var room = 0
        @JvmField var challenges = 0
        @JvmField var run: String? = null
        @JvmField var fight: String? = null
        @JvmField var kind: String? = "RUN"
        @JvmField var won = false
        @JvmField var occurredAt: Long = 0
        @JvmField var defeated: MutableList<String> = ArrayList()

        fun request(): String = if ("HUNT" == kind) "hunt-" + UUID.nameUUIDFromBytes("$server|$account|$run|$fight".toByteArray(java.nio.charset.StandardCharsets.UTF_8)) else "finish-$run-$room"

        fun payload(): String = (if ("HUNT" == kind) "hunt|" else "finish|") + owner + "|" + run + "|" + room + "|" + fight + "|" + won + "|" + challenges + "|" + java.lang.String.join(",", defeated) + (if (occurredAt > 0) "|at=$occurredAt" else "")

        fun validate() {
            if (occurredAt < 0) throw IllegalStateException("Fecha de resultado inválida")
            val hunt = "HUNT" == kind
            if ((!hunt && "RUN" != kind) || schema != 1 || server < 1 || account < 1 || owner < 1 || (if (hunt) room != 0 || challenges != 0 || !won || occurredAt == 0L else room < 1 || room > 10) || challenges < 0 || challenges > 2 || run == null || !run!!.matches("[A-Za-z0-9_-]{1,60}".toRegex()) || fight == null || !fight!!.matches("[A-Za-z0-9_-]{1,100}".toRegex()) || defeated == null || defeated.size > 32) throw IllegalStateException("Resultado Gladiatrool inválido")
            for (id in defeated) if (id == null || !id.matches("[1-9][0-9]{0,8}".toRegex())) throw IllegalStateException("Monstruo de resultado inválido")
        }
    }

    @Throws(IOException::class)
    private fun folder(o: Outcome, state: String): Path {
        o.validate()
        val directory = root.resolve(o.server.toString() + "-" + o.account).resolve(state).normalize()
        if (!directory.startsWith(root)) throw IOException("Ruta de journal inválida")
        Files.createDirectories(directory)
        if (directory.toRealPath() != directory) throw IOException("Carpeta de diario redirigida")
        return directory
    }

    @Throws(Exception::class)
    private fun read(file: Path): Outcome {
        if (Files.size(file) > 32768) throw IOException("Resultado demasiado voluminoso")
        if (file.toRealPath() != file.toAbsolutePath().normalize()) throw IOException("Archivo de diario redirigido")
        val o = JSON.readValue(file.toFile(), Outcome::class.java)
        o.validate()
        if (file.fileName.toString() != filename(o)) throw IOException("Identidad de archivo divergente")
        return o
    }

    @Synchronized
    @Throws(Exception::class)
    override fun record(o: Outcome) {
        o.validate()
        val file = folder(o, "pending").resolve(filename(o))
        val archive = folder(o, "applied").resolve(filename(o))
        if (Files.exists(archive)) {
            same(read(archive), o)
            return
        }
        if (Files.exists(file)) {
            same(read(file), o)
            return
        }
        val temporary = Files.createTempFile(file.parent, "result-", ".tmp")
        try {
            val data = JSON.writeValueAsBytes(o)
            FileChannel.open(temporary, StandardOpenOption.WRITE).use { channel ->
                val buffer = ByteBuffer.wrap(data)
                while (buffer.hasRemaining()) channel.write(buffer)
                channel.force(true)
            }
            try {
                Files.move(temporary, file, StandardCopyOption.ATOMIC_MOVE)
            } catch (e: AtomicMoveNotSupportedException) {
                Files.move(temporary, file)
            }
        } finally {
            Files.deleteIfExists(temporary)
        }
    }

    @Synchronized
    @Throws(Exception::class)
    override fun pending(server: Int, account: Int, owner: Int): List<Outcome> {
        if (server < 1 || account < 1 || owner < 1) throw IllegalArgumentException("Identidad de diario inválida")
        val directory = root.resolve(server.toString() + "-" + account).resolve("pending")
        if (!Files.exists(directory)) return emptyList()
        if (directory.toRealPath() != directory) throw IOException("Carpeta de diario redirigida")
        val result = ArrayList<Outcome>()
        var files = 0
        Files.newDirectoryStream(directory, "*.json").use { stream ->
            for (file in stream) {
                if (++files > 1024) throw IOException("Registro pendiente demasiado grande, hace falta intervención")
                val o = read(file)
                if (o.server != server || o.account != account) throw IOException("Cuenta de resultado divergente")
                if (o.owner == owner) result.add(o)
            }
        }
        result.sortWith(Comparator.comparing<Outcome, String> { it.run!! }.thenComparingInt { it.room })
        return result
    }

    @Synchronized
    @Throws(Exception::class)
    override fun acknowledged(o: Outcome) {
        val file = folder(o, "pending").resolve(filename(o))
        val archive = folder(o, "applied").resolve(filename(o))
        if (Files.exists(archive)) {
            same(read(archive), o)
            return
        }
        if (!Files.isRegularFile(file)) throw IOException("Resultado no journalizado antes de la confirmación")
        same(read(file), o)
        try {
            Files.move(file, archive, StandardCopyOption.ATOMIC_MOVE)
        } catch (e: AtomicMoveNotSupportedException) {
            Files.move(file, archive)
        }
    }

    companion object {
        private val JSON = ObjectMapper()

        @Throws(Exception::class)
        private fun filename(o: Outcome): String {
            val digest = MessageDigest.getInstance("SHA-256").digest((o.owner.toString() + "|" + o.request()).toByteArray(java.nio.charset.StandardCharsets.UTF_8))
            val name = StringBuilder()
            for (b in digest) name.append(java.lang.String.format(Locale.ROOT, "%02x", b.toInt() and 255))
            return "$name.json"
        }

        private fun same(a: Outcome, b: Outcome) {
            if (a.server != b.server || a.account != b.account || a.payload() != b.payload()) throw IllegalStateException("Dos resultados contradictorios para el mismo combate")
        }
    }
}
