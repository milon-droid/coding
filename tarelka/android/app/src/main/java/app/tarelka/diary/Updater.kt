package app.tarelka.diary

import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.ConnectivityManager
import android.os.Build
import androidx.core.app.NotificationCompat
import org.json.JSONObject
import java.io.DataInputStream
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.RandomAccessFile
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.zip.GZIPInputStream

/**
 * Обновление по частям: скачиваем только разницу и собираем новую версию из уже установленной.
 * Подделать обновление нельзя: Android ставит поверх только то, что подписано тем же ключом.
 */
object Updater {
    /** Номер вместо имени: так адрес не сломается, если хранилище переименуют. */
    private const val HOME = "https://api.github.com/repositories/1451292653"
    private const val REF = "claude/great-allen-v40053"
    private const val SMALL = 15_000_000L // столько не жалко и по мобильной сети

    class Way(val code: Long, val version: String, val text: String, val file: String, val size: Long, val sha: String, val apk: String, val full: Long)
    @Volatile var way: Way? = null; private set
    @Volatile private var from: String? = null
    /** Адрес общего ИИ, если он включён. */
    @Volatile var ai = ""; private set
    @Volatile var screen: Activity? = null
    @Volatile var failed: ((String) -> Unit)? = null

    private fun prefs(c: Context) = c.getSharedPreferences("update", Context.MODE_PRIVATE)
    private fun folder(c: Context) = File(c.filesDir, "update").apply { mkdirs() }
    private fun box(c: Context, w: Way) = File(folder(c), w.sha)
    private fun hex(d: MessageDigest) = d.digest().joinToString("") { "%02x".format(it) }
    private fun sha(f: File): String { val d = MessageDigest.getInstance("SHA-256"); f.inputStream().use { i -> val b = ByteArray(1 shl 17); while (true) { val n = i.read(b); if (n < 0) break; d.update(b, 0, n) } }; return hex(d) }

    private fun get(url: String): InputStream {
        val h = URL(url).openConnection() as HttpURLConnection
        h.connectTimeout = 15_000; h.readTimeout = 30_000; h.setRequestProperty("User-Agent", "Mozilla/5.0")
        if (h.responseCode != 200) { val n = h.responseCode; h.disconnect(); throw IOException("ответ $n от ${URL(url).host}") }
        return h.inputStream
    }
    /** Справочная служба отвечает лишь 60 раз в час на один адрес, а у мобильного оператора он один на многих. Спрашиваем её один раз, дальше берём файлы напрямую. */
    private fun open(c: Context, name: String): InputStream {
        from?.let { return File(it, name).inputStream() }
        val p = prefs(c); val old = p.getString("place", null)
        fun file(place: String) = get("https://raw.githubusercontent.com/$place/$REF/updates/$name")
        if (old != null) try { return file(old) } catch (e: IOException) { if (e.message?.startsWith("ответ 404") != true) throw e }
        val place = JSONObject(get(HOME).use { it.readBytes().decodeToString() }).getString("full_name")
        if (!Regex("[\\w.-]+/[\\w.-]+").matches(place)) throw IOException("непонятный адрес")
        p.edit().putString("place", place).apply(); return file(place)
    }

    /** Отпечаток установленного приложения. Считаем один раз после каждой установки. */
    private fun mine(c: Context): String {
        val at = c.packageManager.getPackageInfo(c.packageName, 0).lastUpdateTime; val p = prefs(c)
        if (p.getLong("at", 0) == at) p.getString("sha", null)?.let { return it }
        return sha(File(c.applicationInfo.sourceDir)).also { p.edit().putLong("at", at).putString("sha", it).apply() }
    }

    /** Ищет новую версию. Маленькую разницу скачивает сразу. null — обновлять нечего. */
    fun check(c: Context, source: String?): Way? {
        from = source
        val j = JSONObject(open(c, "latest.json").use { it.readBytes().decodeToString() }); val info = c.packageManager.getPackageInfo(c.packageName, 0)
        val now = if (Build.VERSION.SDK_INT >= 28) info.longVersionCode else @Suppress("DEPRECATION") info.versionCode.toLong()
        way = null; ai = j.optString("ai")
        if (j.getLong("code") <= now) { folder(c).listFiles()?.forEach { it.delete() }; return null }
        val x = j.getJSONObject("from").optJSONObject(mine(c)) ?: return null; val file = x.getString("file"); val sum = x.getString("sha")
        if (!Regex("[\\w.-]+").matches(file) || !Regex("[0-9a-f]{64}").matches(sum)) return null
        val w = Way(j.getLong("code"), j.getString("version"), j.optString("text"), file, x.getLong("size"), sum, x.getString("apk"), x.getLong("full")); way = w
        val free = !c.getSystemService(ConnectivityManager::class.java).isActiveNetworkMetered
        if (w.size <= SMALL || free) fetch(c, w)
        return w
    }

    fun ready(c: Context, w: Way) = box(c, w).exists()

    @Synchronized fun fetch(c: Context, w: Way) {
        val to = box(c, w); if (to.exists()) return
        folder(c).listFiles()?.forEach { it.delete() }
        val part = File(folder(c), "part"); val d = MessageDigest.getInstance("SHA-256"); var all = 0L
        open(c, w.file).use { i -> part.outputStream().use { o -> val b = ByteArray(1 shl 16); while (true) { val n = i.read(b); if (n < 0) break; all += n; if (all > w.size) throw IOException("лишнее"); d.update(b, 0, n); o.write(b, 0, n) } } }
        if (hex(d) != w.sha) { part.delete(); throw IOException("обрыв") }
        if (!part.renameTo(to)) throw IOException("не сохранилось")
    }

    /** Собирает новую версию прямо в установщик, не занимая место второй раз. */
    @Synchronized fun install(c: Context, w: Way) {
        val p = c.packageManager.packageInstaller; val o = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        o.setAppPackageName(c.packageName); o.setSize(w.full); if (Build.VERSION.SDK_INT >= 31) o.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        p.mySessions.forEach { runCatching { p.abandonSession(it.sessionId) } }
        val id = p.createSession(o)
        try {
            p.openSession(id).use { s ->
                s.openWrite("base.apk", 0, w.full).use { out ->
                    val d = MessageDigest.getInstance("SHA-256"); val b = ByteArray(1 shl 17); var all = 0L
                    fun put(n: Int) { all += n; if (all > w.full) throw IOException("лишнее"); d.update(b, 0, n); out.write(b, 0, n) }
                    RandomAccessFile(c.applicationInfo.sourceDir, "r").use { old -> DataInputStream(GZIPInputStream(box(c, w).inputStream().buffered(1 shl 16), 1 shl 16)).use { i ->
                        if (i.readInt() != 0x54524C31) throw IOException("не то")
                        while (true) when (i.readByte().toInt()) {
                            0 -> { old.seek(i.readLong()); var n = i.readLong(); while (n > 0) { val k = old.read(b, 0, minOf(n, b.size.toLong()).toInt()); if (k < 0) throw IOException("коротко"); put(k); n -= k } }
                            1 -> { var n = i.readInt(); while (n > 0) { val k = i.read(b, 0, minOf(n, b.size)); if (k < 0) throw IOException("коротко"); put(k); n -= k } }
                            2 -> break
                            else -> throw IOException("не то")
                        }
                    } }
                    if (all != w.full || hex(d) != w.apk) throw IOException("не сошлось")
                    s.fsync(out)
                }
                prefs(c).edit().putString("went", w.version).apply()
                val back = Intent(c, UpdateReceiver::class.java).setAction("app.tarelka.diary.UPDATE")
                s.commit(PendingIntent.getBroadcast(c, 77, back, PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)).intentSender)
            }
        } catch (e: Exception) { runCatching { p.abandonSession(id) }; throw e }
    }

    /** Новая версия встала: убираем скачанное и зовём обратно, ведь Android закрыл приложение. */
    fun done(c: Context) {
        folder(c).listFiles()?.forEach { it.delete() }; val v = prefs(c).getString("went", null) ?: return; prefs(c).edit().remove("went").apply()
        val m = c.getSystemService(NotificationManager::class.java); m.createNotificationChannel(NotificationChannel("update", "Обновление", NotificationManager.IMPORTANCE_DEFAULT).apply { setSound(null, null) })
        val go = PendingIntent.getActivity(c, 78, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        runCatching { m.notify(7078, NotificationCompat.Builder(c, "update").setSmallIcon(R.drawable.ic_note).setColor(0xFF1F6F75.toInt()).setContentTitle("Тарелочник обновлён").setContentText("Нажмите, чтобы открыть").setContentIntent(go).setAutoCancel(true).build()) }
    }
}

class UpdateReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        if (i.action == Intent.ACTION_MY_PACKAGE_REPLACED) return Updater.done(c)
        when (val s = i.getIntExtra(PackageInstaller.EXTRA_STATUS, -1)) {
            PackageInstaller.STATUS_SUCCESS -> {}
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                val ask = if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java) else @Suppress("DEPRECATION") i.getParcelableExtra(Intent.EXTRA_INTENT)
                try { Updater.screen!!.startActivity(ask!!); Updater.failed?.invoke("") } catch (e: Exception) { Updater.failed?.invoke("Не получилось открыть установку") }
            }
            PackageInstaller.STATUS_FAILURE_ABORTED -> Updater.failed?.invoke("Обновление отменено")
            PackageInstaller.STATUS_FAILURE_STORAGE -> Updater.failed?.invoke("Мало места на телефоне")
            else -> Updater.failed?.invoke("Не установилось, код $s")
        }
    }
}
