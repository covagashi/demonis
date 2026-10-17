package feature.frigost

import java.io.IOException
import java.nio.ByteBuffer
import java.nio.channels.FileChannel
import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.nio.file.LinkOption
import java.nio.file.Path
import java.nio.file.StandardOpenOption
import java.util.Arrays

/** One durable, account-bound origin per character; no account or character SQL mutation.
 * Port de upstream 1.8.102 (feature/frigost/ExplorationReturnStore.java, sprint S07). */
class ExplorationReturnStore(root: Path) {
    private val root: Path = root.toAbsolutePath().normalize()

    private fun file(player: Int): Path {
        ioCheck(player <= 0, "Invalid actor")
        ioCheck(Files.isSymbolicLink(root), "Linked return directory")
        Files.createDirectories(root)
        val f = root.resolve("$player.return")
        ioCheck(Files.isSymbolicLink(f), "Linked return file")
        return f
    }

    @Synchronized
    fun read(player: Int, account: Int): IntArray? {
        val f = file(player)
        if (!Files.exists(f)) return null
        ioCheck(!Files.isRegularFile(f, LinkOption.NOFOLLOW_LINKS) || Files.size(f) > 128, "Invalid return")
        val text = Files.readString(f, StandardCharsets.US_ASCII)
        ioCheck(!RETURN_LINE.matches(text), "Invalid return")
        try {
            // trim de Java: solo caracteres <= ' '.
            val v = text.trim { it <= ' ' }.split(",")
            val owner = Integer.parseInt(v[0])
            val map = Integer.parseInt(v[1])
            val cell = Integer.parseInt(v[2])
            ioCheck(
                owner != account || map < Short.MIN_VALUE || map > Short.MAX_VALUE || cell < 0 || cell > 10000,
                "Invalid return owner or position"
            )
            return intArrayOf(map, cell)
        } catch (e: NumberFormatException) {
            throw IOException("Invalid return", e)
        }
    }

    @Synchronized
    fun remember(player: Int, account: Int, map: Int, cell: Int) {
        ioCheck(account <= 0 || map < Short.MIN_VALUE || map > Short.MAX_VALUE || cell < 0 || cell > 10000, "Invalid origin")
        if (read(player, account) != null) return
        val bytes = "$account,$map,$cell\n".toByteArray(StandardCharsets.US_ASCII)
        // CREATE_NEW prevents overwriting a prior return. Partial writes fail closed at read.
        FileChannel.open(file(player), StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE).use { ch ->
            val b = ByteBuffer.wrap(bytes)
            while (b.hasRemaining()) ch.write(b)
            ch.force(true)
        }
    }

    @Synchronized
    fun clear(player: Int, account: Int, expected: IntArray?) {
        ioCheck(!Arrays.equals(read(player, account), expected), "Return drift")
        Files.delete(file(player))
    }

    /** Un solo `throw` para las varias comprobaciones del Java, que lanzan `IOException(message)`. */
    private fun ioCheck(failed: Boolean, message: String) {
        if (failed) throw IOException(message)
    }

    private companion object {
        val RETURN_LINE = Regex("[0-9]+,-?[0-9]+,[0-9]+\\n")
    }
}
