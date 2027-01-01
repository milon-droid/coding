package app.tarelka.diary

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.PowerManager
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.location.ActivityRecognition
import com.google.android.gms.location.ActivityTransition
import com.google.android.gms.location.ActivityTransitionRequest
import com.google.android.gms.location.ActivityTransitionResult
import com.google.android.gms.location.DetectedActivity
import java.time.LocalDate
import java.time.LocalTime

/**
 * «Разминка вовремя». Телефон сам сообщает, когда человек пошёл или сел в машину.
 * Раз в полчаса смотрим: сидит больше двух часов и держит телефон в руках — предлагаем три минуты для шеи и спины.
 */
class Desk : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val p = c.getSharedPreferences("desk", Context.MODE_PRIVATE)
        if (!p.getBoolean("on", false)) return
        if (i.action == Intent.ACTION_BOOT_COMPLETED || i.action == Intent.ACTION_MY_PACKAGE_REPLACED) { p.edit().putLong("moved", System.currentTimeMillis()).putBoolean("car", false).apply(); arm(c); return }
        if (ActivityTransitionResult.hasResult(i)) {
            val e = p.edit()
            for (x in ActivityTransitionResult.extractResult(i)!!.transitionEvents) {
                val at = System.currentTimeMillis() - (SystemClock.elapsedRealtimeNanos() - x.elapsedRealTimeNanos) / 1_000_000
                if (x.activityType == DetectedActivity.IN_VEHICLE) { e.putBoolean("car", x.transitionType == ActivityTransition.ACTIVITY_TRANSITION_ENTER); e.putLong("moved", at) } else { e.putLong("moved", at); e.putBoolean("walk", x.transitionType == ActivityTransition.ACTIVITY_TRANSITION_ENTER) }
            }
            e.apply(); return
        }
        if (i.action != CHECK) return
        val t = LocalTime.now(); val today = LocalDate.now().toString(); val sent = if (p.getString("day", "") == today) p.getInt("sent", 0) else 0
        val now = System.currentTimeMillis()
        if (!due(now, p.getLong("moved", now), p.getLong("last", 0), sent, p.getBoolean("car", false) || p.getBoolean("walk", false), c.getSystemService(PowerManager::class.java).isInteractive, t.hour * 60 + t.minute, mins(p.getString("wake", "07:00")!!), mins(p.getString("bed", "23:00")!!))) return
        if (note(c)) p.edit().putString("day", today).putInt("sent", sent + 1).putLong("last", now).apply()
    }

    companion object {
        const val CHECK = "app.tarelka.diary.DESK"
        private const val HOUR = 3_600_000L
        private val TYPES = listOf(DetectedActivity.WALKING, DetectedActivity.RUNNING, DetectedActivity.ON_BICYCLE, DetectedActivity.IN_VEHICLE)
        fun mins(s: String) = s.split(':').let { (it.getOrNull(0)?.toIntOrNull() ?: 0) * 60 + (it.getOrNull(1)?.toIntOrNull() ?: 0) }

        /** Не чаще раза в два часа и трёх раз в день; молчим ночью, на ходу и в машине. */
        fun due(now: Long, moved: Long, last: Long, sent: Int, busy: Boolean, inHand: Boolean, clock: Int, wake: Int, bed: Int): Boolean {
            val day = (bed - wake + 1440) % 1440; val since = (clock - wake + 1440) % 1440
            val awake = day == 0 || since in 60..day - 60 // час после подъёма и час до сна не трогаем
            return !busy && inHand && awake && sent < 3 && now - moved >= 2 * HOUR && now - last >= 2 * HOUR
        }

        private fun alarm(c: Context) = PendingIntent.getBroadcast(c, 7200, Intent(c, Desk::class.java).setAction(CHECK), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        // Сюда Google Play дописывает, что случилось, поэтому намерение изменяемое, но адресовано только нам.
        private fun moves(c: Context) = PendingIntent.getBroadcast(c, 7201, Intent(c, Desk::class.java).setPackage(c.packageName), PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0))

        fun can(c: Context) = GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(c) == ConnectionResult.SUCCESS
        fun allowed(c: Context) = Build.VERSION.SDK_INT < 29 || c.checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED

        /** Будильник не будит телефон: проверяем, только когда им и так пользуются. */
        @SuppressLint("MissingPermission")
        fun arm(c: Context) {
            if (!allowed(c)) return
            c.getSystemService(AlarmManager::class.java).setInexactRepeating(AlarmManager.ELAPSED_REALTIME, SystemClock.elapsedRealtime() + AlarmManager.INTERVAL_HALF_HOUR, AlarmManager.INTERVAL_HALF_HOUR, alarm(c))
            val list = TYPES.flatMap { t -> listOf(ActivityTransition.ACTIVITY_TRANSITION_ENTER, ActivityTransition.ACTIVITY_TRANSITION_EXIT).map { ActivityTransition.Builder().setActivityType(t).setActivityTransition(it).build() } }
            runCatching { ActivityRecognition.getClient(c).requestActivityTransitionUpdates(ActivityTransitionRequest(list), moves(c)) }
        }

        @SuppressLint("MissingPermission")
        fun set(c: Context, on: Boolean, wake: String, bed: String, moved: Long) {
            val p = c.getSharedPreferences("desk", Context.MODE_PRIVATE); val was = p.getBoolean("on", false)
            val e = p.edit().putBoolean("on", on).putString("wake", wake).putString("bed", bed)
            if (on && !was) e.putLong("moved", System.currentTimeMillis()) else if (moved > p.getLong("moved", 0)) e.putLong("moved", moved)
            e.apply()
            if (on && !was) arm(c)
            if (!on && was) { c.getSystemService(AlarmManager::class.java).cancel(alarm(c)); if (allowed(c)) runCatching { ActivityRecognition.getClient(c).removeActivityTransitionUpdates(moves(c)) } }
        }

        private fun note(c: Context): Boolean {
            val m = c.getSystemService(NotificationManager::class.java); if (!m.areNotificationsEnabled()) return false
            m.createNotificationChannel(NotificationChannel("desk", "Разминка вовремя", NotificationManager.IMPORTANCE_LOW))
            val open = PendingIntent.getActivity(c, 7202, Intent(c, MainActivity::class.java).putExtra("go", "desk").addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            m.notify(7200, NotificationCompat.Builder(c, "desk").setSmallIcon(R.drawable.ic_note).setContentTitle("Барсик засиделся").setContentText("Три минуты для шеи и спины?").setContentIntent(open).setAutoCancel(true).setTimeoutAfter(45 * 60_000L).build())
            return true
        }
    }
}
