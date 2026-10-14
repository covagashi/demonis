package feature.frigost.quests

import com.fasterxml.jackson.databind.ObjectMapper
import java.io.IOException
import java.nio.ByteBuffer
import java.nio.channels.FileChannel
import java.nio.file.*
import java.util.*
import java.util.regex.*

/** Durable server-owned eventos. A receipt, not a socket paquete, permits deletion. */
class QuestOutbox @Throws(IOException::class) constructor(directory: Path) {
    private val root: Path
    private var sequence: Long = 0

    class Pending {
        @JvmField var player = 0
        @JvmField var account = 0
        @JvmField var quest = 0
        @JvmField var cycle = 0
        @JvmField var step = 0
        @JvmField var sequence: Long = 0
        @JvmField var event: QuestFlow.Event? = null
    }

    init {
        root = directory.toAbsolutePath().normalize(); Files.createDirectories(root); recoverTemporary()
        Files.newDirectoryStream(root, "*.json").use { files -> for (f in files) sequence = Math.max(sequence, read(f).sequence) }
    }

    @Throws(IOException::class)
    private fun recoverTemporary() {
        Files.newDirectoryStream(root, "*.tmp").use { files ->
            for (temp in files) {
                // Directorio enumeration can still yield a nombre removed by a
                // completed rename/deletion. Absence is the only skip allowed;
                // un unreadable or partial archivo remains un error, not lost loot.
                if (Files.notExists(temp, LinkOption.NOFOLLOW_LINKS)) continue
                val name = temp.fileName.toString()
                if (!name.matches("(?i).*\\.json(?:\\.[a-f0-9-]{36})?\\.tmp".toRegex())) throw IOException("Unrecognized Frigost temporary event: " + name)
                val file = temp.resolveSibling(name.replaceFirst("(?i)(?:\\.[a-f0-9-]{36})?\\.tmp$".toRegex(), ""))
                val pending = readTemporary(temp, file.fileName.toString()) ?: continue
                if (Files.exists(file)) { if (!same(pending, read(file))) throw IOException("Conflicting Frigost temporary event: " + temp.fileName); Files.delete(temp) }
                else Files.move(temp, file, StandardCopyOption.ATOMIC_MOVE)
            }
        }
        // A partial/corrupt archivo is deliberately retained and initialization
        // fails cerrado with its filename: never silently discard earned loot.
    }

    @Throws(IOException::class)
    private fun readTemporary(file: Path, name: String): Pending? {
        var attempt = 0
        while (true) try {
            return readAs(file, name)
        } catch (error: IOException) {
            // NTFS directorio iteration can retain a elimina-pending nombre whose
            // lee fails with a sharing violation before it disappears. Retry
            // only filesystem failures, never invalid JSON/identity; skip only
            // verified absence, never un extant unreadable earned evento.
            var cause: Throwable = error; while (cause.cause != null) cause = cause.cause!!
            if (cause !is FileSystemException) throw error
            if (Files.notExists(file, LinkOption.NOFOLLOW_LINKS)) return null
            if (attempt >= 4) throw error
            attempt++
            try { Thread.sleep(25) } catch (interrupted: InterruptedException) { Thread.currentThread().interrupt(); throw IOException("Frigost temporary read interrupted; evidence retained", interrupted) }
        }
    }

    @Synchronized
    @Throws(IOException::class)
    fun put(pending: Pending) {
        val name = pending.player.toString() + "-" + pending.quest + "-" + (if (pending.event == null) "" else pending.event!!.key) + ".json"; validate(pending, name)
        val file = root.resolve(name)
        recoverTemporary()
        if (Files.exists(file)) { if (!same(pending, read(file))) throw IOException("Conflicting Frigost event identity"); return }
        // NTFS can retain the formar temporary nombre briefly after atomic rename
        // and deletion. Never reuse it, truncate it, or perder a pending evento.
        val temp = root.resolve(name + "." + UUID.randomUUID() + ".tmp")
        pending.sequence = Math.incrementExact(sequence); sequence = pending.sequence
        val data = JSON.writeValueAsBytes(pending)
        FileChannel.open(temp, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE).use { c -> val b = ByteBuffer.wrap(data); while (b.hasRemaining()) c.write(b); c.force(true) }
        Files.move(temp, file, StandardCopyOption.ATOMIC_MOVE)
    }

    @Synchronized
    @Throws(IOException::class)
    fun files(player: Int): List<Path> {
        if (player <= 0) throw IllegalArgumentException("Jugador inválido")
        val result = ArrayList<Path>(); val order = HashMap<Path, Long>()
        Files.newDirectoryStream(root, player.toString() + "-*.json").use { files -> for (file in files) { val event = read(file); result.add(file); order.put(file, event.sequence) } }
        result.sortWith(compareBy<Path> { f -> order[f] }.thenBy { f -> f.fileName.toString() }); return result
    }

    @Throws(IOException::class)
    fun read(file: Path): Pending = readAs(file, file.fileName.toString())

    @Synchronized
    @Throws(IOException::class)
    fun acknowledge(file: Path) { read(file); Files.delete(file) }

    @Throws(IOException::class)
    private fun readAs(file: Path, name: String): Pending {
        if (file.toAbsolutePath().normalize().parent != root || Files.isSymbolicLink(file) || Files.size(file) > 65536) throw IOException("Invalid Frigost event path/size")
        val p: Pending; try { p = JSON.readValue(Files.readAllBytes(file), Pending::class.java); validate(p, name) } catch (bad: Exception) { throw IOException("Invalid Frigost event retained: " + file.fileName, bad) }
        return p
    }

    companion object {
        private val JSON = ObjectMapper()
        private val NAME: Pattern = Pattern.compile("([1-9][0-9]*)-([1-9][0-9]*)-([A-Za-z0-9-]{1,150})\\.json", Pattern.CASE_INSENSITIVE)

        @Throws(IOException::class)
        private fun validate(p: Pending?, name: String) {
            val m = NAME.matcher(name)
            if (!m.matches() || p == null || p.player <= 0 || p.account <= 0 || p.quest <= 0 || p.cycle < 0 || p.step < 0 || p.sequence < 0 || p.event == null || p.event!!.kind == null || p.event!!.quantity < 1 || p.event!!.target <= 0 || m.group(1) != p.player.toString() || m.group(2) != p.quest.toString() || !m.group(3).equals(p.event!!.key, ignoreCase = true)) throw IOException("Invalid Frigost event identity")
        }

        private fun same(a: Pending, b: Pending): Boolean = a.player == b.player && a.account == b.account && a.quest == b.quest && a.cycle == b.cycle && a.step == b.step && JSON.valueToTree<com.fasterxml.jackson.databind.JsonNode>(a.event) == JSON.valueToTree<com.fasterxml.jackson.databind.JsonNode>(b.event)
    }
}
