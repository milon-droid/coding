package app.tarelka.diary

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import java.io.File
import org.json.JSONArray
import org.json.JSONObject
import org.vosk.Model
import org.vosk.Recognizer
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.zip.ZipInputStream

/**
 * Команды голосом во время тренировки. Всё распознаётся на телефоне, звук никуда не уходит и не хранится.
 * Слушают двое: первый знает только наши команды, второй — обычную речь. Команда засчитывается,
 * когда оба слышат одно короткое слово: так «дальше» внутри разговора тренировку не переключает.
 */
class Ears(private val context: Context, private val heard: (String) -> Unit, private val note: (String) -> Unit, private val broken: (String) -> Unit) {
    @Volatile private var on = true
    /** Пока говорит тренер, не слушаем: иначе он командует сам собой. */
    @Volatile var deafUntil = 0L
    private val thread = Thread({ run() }, "ears")

    fun start() = thread.start()
    fun stop() { on = false }

    @SuppressLint("MissingPermission") // разрешение спрашивает плагин
    private fun run() {
        var mic: AudioRecord? = null
        try {
            val fresh = !File(home(context), "ready").exists()
            if (fresh) note("Скачиваю распознавание речи, 45 МБ. Нужно один раз")
            val model = model(context)
            if (!on) return
            if (fresh) note("Голос готов. Скажите «дальше» или «пауза»")
            val need = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
            mic = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(need, RATE))
            if (mic.state != AudioRecord.STATE_INITIALIZED) { broken("Микрофон занят другим приложением"); return }
            Recognizer(model, RATE.toFloat(), JSONArray(WORDS.keys + "[unk]").toString()).use { strict ->
                Recognizer(model, RATE.toFloat()).use { free ->
                    mic.startRecording()
                    val buf = ShortArray(RATE / 10)
                    var said = ""; var saidAt = 0L
                    while (on) {
                        val n = mic.read(buf, 0, buf.size)
                        if (n <= 0) { if (on) broken("Микрофон отключился"); break }
                        val now = System.currentTimeMillis()
                        if (now < deafUntil) { strict.reset(); free.reset(); said = ""; continue }
                        if (free.acceptWaveForm(buf, n)) JSONObject(free.result).optString("text").let { if (it.isNotBlank()) { said = it; saidAt = now } }
                        if (strict.acceptWaveForm(buf, n)) {
                            val word = JSONObject(strict.result).optString("text").trim()
                            if (word in WORDS) {
                                command(word, if (now - saidAt < 1600) said else JSONObject(free.partialResult).optString("partial"))?.let(heard)
                                free.reset(); said = ""
                            }
                        }
                    }
                }
            }
        } catch (e: IOException) {
            if (on) broken("Распознавание речи не скачалось. Проверьте интернет и включите ещё раз")
        } catch (e: Throwable) {
            if (on) broken("Голосовые команды на этом телефоне не запустились")
        } finally {
            runCatching { mic?.stop() }; mic?.release()
        }
    }

    companion object {
        const val RATE = 16000
        val WORDS = mapOf(
            "дальше" to "next", "следующее" to "next", "пропустить" to "next", "пауза" to "pause", "стоп" to "pause", "подожди" to "pause",
            "продолжить" to "go", "продолжаем" to "go", "поехали" to "go", "сколько осталось" to "left", "сколько ещё" to "left",
            "повтори" to "again", "ещё раз" to "again", "закончить" to "end", "хватит" to "end",
        )
        private val gap = Regex("\\s+")

        /** word услышал тот, кто знает только команды, said — тот, кто знает всю речь. */
        fun command(word: String, said: String): String? {
            val n = said.trim().split(gap).count { it.isNotEmpty() }
            return if (n in 1..word.split(gap).size + 1) WORDS[word] else null
        }

        private var ready: Model? = null

        private const val FROM = "https://alphacephei.com/vosk/models/vosk-model-small-ru-0.22.zip"
        private const val SUM = "961d5ff98a17f4aa6de69864d0aa71fa5bac682301d2b5d17a3f24c5c99a46d4"
        private fun home(c: Context) = File(c.noBackupFilesDir, "vosk-ru")

        private fun download(to: File) {
            val net = URL(FROM).openConnection() as HttpURLConnection; net.connectTimeout = 20_000; net.readTimeout = 30_000
            try {
                if (net.responseCode != 200) throw IOException("ответ ${net.responseCode}")
                val sum = MessageDigest.getInstance("SHA-256")
                net.inputStream.use { i -> to.outputStream().use { o -> val b = ByteArray(1 shl 16); while (true) { val n = i.read(b); if (n < 0) break; sum.update(b, 0, n); o.write(b, 0, n) } } }
                if (sum.digest().joinToString("") { "%02x".format(it) } != SUM) throw IOException("файл повреждён")
            } finally { net.disconnect() }
        }

        /** Модель речи весит 45 МБ и нужна не всем: скачиваем её один раз, когда голос впервые включили. */
        @Synchronized fun model(c: Context): Model = ready ?: run {
            val dir = home(c); val done = File(dir, "ready")
            if (!done.exists()) {
                dir.deleteRecursively(); dir.mkdirs(); val root = dir.canonicalPath + File.separator
                val zip = File(c.cacheDir, "vosk-ru.zip")
                try {
                download(zip)
                ZipInputStream(zip.inputStream().buffered()).use { z ->
                    while (true) {
                        val e = z.nextEntry ?: break
                        val f = File(dir, e.name.substringAfter('/')); if (!f.canonicalPath.startsWith(root)) continue
                        if (e.isDirectory) f.mkdirs() else { f.parentFile?.mkdirs(); f.outputStream().use { z.copyTo(it) } }
                    }
                }
                } finally { zip.delete() }
                done.createNewFile()
            }
            Model(dir.path).also { ready = it }
        }
    }
}
