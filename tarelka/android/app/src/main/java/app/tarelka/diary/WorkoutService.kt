package app.tarelka.diary

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

/**
 * Идёт тренировка: таймер и кнопки видно в уведомлении и на заблокированном экране, а страница
 * продолжает считать время, когда экран погас. Живёт ровно столько, сколько тренировка.
 */
class WorkoutService : Service() {
    data class Now(val title: String, val next: String, val color: Int, val endAt: Long, val left: Long, val full: Long, val n: Int, val of: Int, val paused: Boolean, val rest: Boolean)

    private val beat = Handler(Looper.getMainLooper())
    private var lock: PowerManager.WakeLock? = null
    private var shown = 0L
    private val tick = object : Runnable {
        override fun run() {
            TarelochnikPlugin.tick()
            // Полоску двигаем раз в две секунды: чаще система считает это спамом.
            val t = SystemClock.elapsedRealtime(); if (t - shown > 2000 && now?.paused == false) { shown = t; post() }
            beat.postDelayed(this, 250)
        }
    }

    override fun onBind(i: Intent?): IBinder? = null

    override fun onStartCommand(i: Intent?, flags: Int, id: Int): Int {
        val act = i?.getStringExtra("do")
        if (act != null) { TarelochnikPlugin.act(act); return START_NOT_STICKY }
        if (now == null) { stopSelf(); return START_NOT_STICKY }
        self = this
        if (!front()) { stopSelf(); return START_NOT_STICKY } // запретили — тренировка идёт и без уведомления
        beat.removeCallbacks(tick); beat.post(tick); hold()
        return START_NOT_STICKY
    }

    private fun mic() = ears && Build.VERSION.SDK_INT >= 30 && checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
    private var withMic = false
    private fun front(): Boolean = try {
        val mic = mic(); val m = if (mic) ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE else 0
        ServiceCompat.startForeground(this, ID, build(this, now!!), if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH or m else m); withMic = mic; true
    } catch (e: Exception) { false }

    /** Экран может быть погашен, а из фона службу заново не запускают, поэтому меняем только уведомление. */
    private fun update() { beat.post { if (now != null) { if (mic() != withMic) front() else post(); shown = SystemClock.elapsedRealtime(); hold() } } }

    private fun hold() {
        val l = lock ?: getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "tarelka:workout").apply { setReferenceCounted(false) }.also { lock = it }
        if (now?.paused == true) { if (l.isHeld) l.release() } else l.acquire(30 * 60_000L)
    }

    private fun post() { now?.let { getSystemService(NotificationManager::class.java).notify(ID, build(this, it)) } }

    override fun onTaskRemoved(i: Intent?) { now = null; stopSelf() }

    override fun onDestroy() { if (self === this) self = null; beat.removeCallbacksAndMessages(null); lock?.let { if (it.isHeld) it.release() }; lock = null; super.onDestroy() }

    companion object {
        const val ID = 7001
        @Volatile var now: Now? = null
        @Volatile var ears = false
        @Volatile private var self: WorkoutService? = null

        fun show(c: Context, s: Now) { now = s; val run = self; if (run != null) run.update() else runCatching { c.startForegroundService(Intent(c, WorkoutService::class.java)) } }
        /** Служба уже могла не успеть подняться, поэтому останавливаем и её, и уведомление. */
        fun end(c: Context) { now = null; c.stopService(Intent(c, WorkoutService::class.java)); c.getSystemService(NotificationManager::class.java).cancel(ID) }

        fun build(c: Context, s: Now): Notification {
            c.getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel("workout", "Тренировка", NotificationManager.IMPORTANCE_DEFAULT).apply { setSound(null, null); enableVibration(false); setShowBadge(false); lockscreenVisibility = Notification.VISIBILITY_PUBLIC })
            val fl = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            fun press(act: String, n: Int) = PendingIntent.getService(c, n, Intent(c, WorkoutService::class.java).putExtra("do", act), fl)
            val open = PendingIntent.getActivity(c, 7100, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), fl)
            val left = if (s.paused) s.left else (s.endAt - System.currentTimeMillis()).coerceAtLeast(0)
            val b = NotificationCompat.Builder(c, "workout").setSmallIcon(R.drawable.ic_note).setColor(s.color)
                .setContentTitle(s.title).setContentText(if (s.paused) "Пауза" else s.next).setSubText("${s.n} из ${s.of}")
                .setContentIntent(open).setOngoing(true).setOnlyAlertOnce(true).setSilent(true).setCategory(NotificationCompat.CATEGORY_WORKOUT)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC).setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
                .setRequestPromotedOngoing(true)
                .addAction(0, if (s.paused) "Продолжить" else "Пауза", press(if (s.paused) "go" else "pause", if (s.paused) 1 else 2))
                .addAction(0, "Дальше", press("next", 3))
                .setStyle(NotificationCompat.ProgressStyle().setStyledByProgress(true).setProgressSegments(listOf(NotificationCompat.ProgressStyle.Segment(1000).setColor(s.color))).setProgress(((s.full - left).coerceIn(0, s.full) * 1000 / s.full.coerceAtLeast(1)).toInt()))
            if (s.paused) b.setShowWhen(false) else b.setWhen(s.endAt).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true)
            return b.build()
        }

        fun color(s: String?) = runCatching { Color.parseColor(s) }.getOrDefault(0xFFC42836.toInt())
    }
}
