package app.tarelka.diary

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.SoundPool
import android.Manifest
import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.os.Build
import android.speech.RecognizerIntent
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Base64
import android.view.WindowManager
import androidx.activity.result.ActivityResult
import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import com.getcapacitor.PermissionState
import com.google.ar.core.ArCoreApk
import androidx.health.connect.client.records.HeartRateRecord
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.time.Instant
import java.util.Locale
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/** Всё, чего нет у веб-страницы: виджет, голос, шаги, измерение камерой. */
@CapacitorPlugin(
    name = "Tarelochnik",
    permissions = [Permission(strings = [Manifest.permission.RECORD_AUDIO], alias = "mic"), Permission(strings = [Manifest.permission.ACTIVITY_RECOGNITION], alias = "walk"), Permission(strings = [Manifest.permission.POST_NOTIFICATIONS], alias = "notes")],
)
class TarelochnikPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val wanted = setOf(HealthPermission.getReadPermission(StepsRecord::class), HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class), HealthPermission.getReadPermission(HeartRateRecord::class), HealthPermission.getReadPermission(ExerciseSessionRecord::class), HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class))
    private var ask: ActivityResultLauncher<Set<String>>? = null
    private var asking: PluginCall? = null

    override fun load() {
        alive = this
        ask = bridge.registerForActivityResult(PermissionController.createRequestPermissionResultContract()) { got ->
            asking?.resolve(JSObject().put("granted", got.any { it in wanted }).put("fits", HealthPermission.getReadPermission(ExerciseSessionRecord::class) in got))
            asking = null
        }
    }

    override fun handleOnDestroy() { box?.release(); box = null; sounds.clear(); if (front === this) front = null; if (alive === this) alive = null; ears?.stop(); ears = null; WorkoutService.end(context); tts?.shutdown(); tts = null; scope.cancel() }

    // Страница не всегда узнаёт, что приложение снова на экране, поэтому сообщаем ей сами.
    override fun handleOnResume() { front = this; notifyListeners("wake", JSObject()) }

    override fun handleOnPause() { if (front === this) front = null }

    companion object {
        @Volatile private var front: TarelochnikPlugin? = null
        @Volatile private var alive: TarelochnikPlugin? = null // жив и тогда, когда экран погас

        fun tick() { alive?.notifyListeners("tick", JSObject()) }
        fun act(what: String) { alive?.notifyListeners("act", JSObject().put("do", what)) }

        /** На виджете отметили воду, а приложение уже открыто. */
        fun drunk() { front?.notifyListeners("wake", JSObject()) }
    }

    /** Куда нажали на виджете или ярлыке и сколько воды отметили, пока приложение было закрыто. */
    @PluginMethod
    fun start(call: PluginCall) {
        val out = JSObject()
        activity.intent?.let {
            val go = it.getStringExtra("go")
            if (go != null && it.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY == 0) out.put("go", go)
            it.removeExtra("go")
        }
        val water = JSArray()
        for ((date, ml) in WidgetData.drain(context)) water.put(JSObject().put("date", date).put("ml", ml))
        call.resolve(out.put("water", water))
    }

    @PluginMethod
    fun widget(call: PluginCall) {
        WidgetData.save(context, call.data)
        Board.refresh(context)
        call.resolve()
    }

    @PluginMethod
    fun pin(call: PluginCall) {
        val m = AppWidgetManager.getInstance(context)
        val ok = m.isRequestPinAppWidgetSupported && m.requestPinAppWidget(ComponentName(context, Board.ALL[call.getString("which")] ?: WidgetProvider::class.java), null, null)
        call.resolve(JSObject().put("ok", ok))
    }

    @PluginMethod
    fun listen(call: PluginCall) {
        val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ru-RU")
            .putExtra(RecognizerIntent.EXTRA_PROMPT, "Что вы съели?")
        try {
            startActivityForResult(call, i, "heard")
        } catch (e: ActivityNotFoundException) {
            call.reject("На телефоне нет голосового ввода. Установите приложение Google или напишите текстом")
        }
    }

    @ActivityCallback
    private fun heard(call: PluginCall?, r: ActivityResult) {
        val t = if (r.resultCode == Activity.RESULT_OK) r.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull() else null
        call?.resolve(JSObject().put("text", t ?: ""))
    }

    private var tts: TextToSpeech? = null
    private var voice: Boolean? = null // null — ещё не знаем
    private val queue = mutableListOf<PluginCall>()

    /** Голос тренера: системный синтез речи, встроенный в телефон. */
    @PluginMethod
    fun speak(call: PluginCall) {
        activity.runOnUiThread {
            when (voice) {
                true -> say(call)
                false -> call.resolve(JSObject().put("ok", false))
                null -> {
                    queue.add(call)
                    if (tts == null) tts = TextToSpeech(context) { st -> activity?.runOnUiThread { ready(st) } }
                }
            }
        }
    }

    private fun ready(status: Int) {
        tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(id: String?) { ears?.deafUntil = Long.MAX_VALUE }
            override fun onDone(id: String?) { ears?.deafUntil = System.currentTimeMillis() + 300 }
            override fun onStop(id: String?, cut: Boolean) = onDone(id)
            @Deprecated("Deprecated in Java") override fun onError(id: String?) = onDone(id)
        })
        voice = status == TextToSpeech.SUCCESS && (tts?.setLanguage(Locale.forLanguageTag("ru-RU")) ?: -2) >= TextToSpeech.LANG_AVAILABLE
        // Пока голос просыпался, могло накопиться несколько фраз: нужна только последняя.
        queue.dropLast(1).forEach { it.resolve(JSObject().put("ok", voice)) }
        queue.lastOrNull()?.let { if (voice == true) say(it) else it.resolve(JSObject().put("ok", false)) }
        queue.clear()
        if (voice == false) { tts?.shutdown(); tts = null; voice = null }
    }

    private fun say(call: PluginCall) {
        val r = tts?.speak(call.getString("text") ?: "", TextToSpeech.QUEUE_FLUSH, null, "coach")
        call.resolve(JSObject().put("ok", r == TextToSpeech.SUCCESS))
    }

    // ---- тренировка: таймер на блокировке и команды голосом ----
    @PluginMethod
    fun work(call: PluginCall) {
        val d = call.data; val left = d.optLong("left")
        WorkoutService.show(context, WorkoutService.Now(d.optString("title"), d.optString("next"), WorkoutService.color(d.optString("color")), System.currentTimeMillis() + left, left, d.optLong("full", 1), d.optInt("n"), d.optInt("of"), d.optBoolean("paused"), d.optBoolean("rest")))
        // Спрашиваем один раз и не мешаем: без разрешения тренировка идёт как обычно, просто без таймера на блокировке.
        val p = context.getSharedPreferences("asked", 0)
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notes") != PermissionState.GRANTED && !p.getBoolean("work", false)) { p.edit().putBoolean("work", true).apply(); requestPermissionForAlias("notes", call, "noted") } else call.resolve()
    }

    @PermissionCallback
    private fun noted(call: PluginCall) { WorkoutService.now?.let { WorkoutService.show(context, it) }; call.resolve() }

    @PluginMethod
    fun workEnd(call: PluginCall) { WorkoutService.end(context); call.resolve() }

    private var ears: Ears? = null

    @PluginMethod
    fun ears(call: PluginCall) {
        if (call.getBoolean("on", false) != true) { ears?.stop(); ears = null; WorkoutService.ears = false; call.resolve(JSObject().put("ok", true)); return }
        if (getPermissionState("mic") != PermissionState.GRANTED) requestPermissionForAlias("mic", call, "miked") else hear(call)
    }

    @PermissionCallback
    private fun miked(call: PluginCall) { if (getPermissionState("mic") == PermissionState.GRANTED) hear(call) else call.resolve(JSObject().put("ok", false).put("why", "Нет доступа к микрофону. Разрешите его в настройках телефона")) }

    private fun hear(call: PluginCall) {
        ears?.stop(); var answered = false
        fun answer(o: JSObject) { if (!answered) { answered = true; call.resolve(o) } }
        ears = Ears(context.applicationContext, { act(it) }, { t -> activity?.runOnUiThread { notifyListeners("ears", JSObject().put("text", t)) } }, { why -> activity?.runOnUiThread {
            if (answered) notifyListeners("ears", JSObject().put("text", why).put("off", true)) else answer(JSObject().put("ok", false).put("why", why))
        } }).also { it.start() }
        WorkoutService.ears = true; WorkoutService.now?.let { WorkoutService.show(context, it) }
        bridge.webView.postDelayed({ answer(JSObject().put("ok", true)) }, 15_000)
    }

    // ---- звуки ----
    private var box: SoundPool? = null
    private val sounds = HashMap<String, Int>()

    /** Короткий звук: тихо в беззвучном режиме и не перебивает музыку. */
    @PluginMethod
    fun sound(call: PluginCall) {
        val name = call.getString("name") ?: ""
        if (name !in setOf("water", "saved", "win")) { call.reject("нет такого звука"); return }
        val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        if (am.ringerMode != AudioManager.RINGER_MODE_NORMAL) { call.resolve(); return }
        val b = box ?: SoundPool.Builder().setMaxStreams(2).setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build().also { p ->
            p.setOnLoadCompleteListener { s, id, st -> if (st == 0) s.play(id, .7f, .7f, 1, 0, 1f) }; box = p
        }
        try { sounds[name]?.let { b.play(it, .7f, .7f, 1, 0, 1f) } ?: context.assets.openFd("public/snd/$name.ogg").use { sounds[name] = b.load(it, 1) }; call.resolve() } catch (e: Exception) { call.reject(e.toString()) }
    }

    // ---- разминка вовремя ----
    @PluginMethod
    fun desk(call: PluginCall) {
        val on = call.getBoolean("on", false) == true
        if (on && !Desk.can(context)) { call.resolve(JSObject().put("ok", false).put("why", "Нужны сервисы Google Play")); return }
        if (on && !Desk.allowed(context)) { requestPermissionForAlias("walk", call, "walked"); return }
        sit(call)
    }

    @PermissionCallback
    private fun walked(call: PluginCall) { if (Desk.allowed(context)) sit(call) else call.resolve(JSObject().put("ok", false).put("why", "Без доступа к физической активности телефон не узнает, что вы засиделись")) }

    private fun sit(call: PluginCall) { Desk.set(context, call.getBoolean("on", false) == true, call.getString("wake") ?: "07:00", call.getString("bed") ?: "23:00", call.data.optLong("moved")); call.resolve(JSObject().put("ok", true)) }

    // ---- Барсик в комнате ----
    @PluginMethod
    fun roomCan(call: PluginCall) {
        fun look(n: Int) {
            val a = runCatching { ArCoreApk.getInstance().checkAvailability(context) }.getOrNull()
            if (a?.isTransient == true && n < 10) bridge.webView.postDelayed({ look(n + 1) }, 200) else call.resolve(JSObject().put("ok", a?.isSupported == true))
        }
        activity.runOnUiThread { look(0) }
    }

    /** Движения весят мегабайты. Вызов, открывающий экран, система сохраняет целиком и при таком весе закрывает приложение, поэтому их передаём заранее. */
    @PluginMethod
    fun roomKit(call: PluginCall) {
        val d = call.data; val f = d.getJSONArray("frames")
        val moves = List(f.length()) { i -> Base64.decode(f.getString(i), Base64.DEFAULT).let { b -> FloatArray(b.size / 4).also { ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN).asFloatBuffer().get(it) } } }
        RoomActivity.kit = RoomActivity.Scene(d.optString("vert"), d.optString("frag"), d.optString("sv"), d.optString("sf"), d.getInt("bones"), d.getInt("fps"), moves)
        call.resolve()
    }

    @PluginMethod
    fun room(call: PluginCall) {
        if (RoomActivity.kit == null) { call.reject("Барсик не загрузился"); return }
        startActivityForResult(call, Intent(context, RoomActivity::class.java), "roomed")
    }

    @ActivityCallback
    private fun roomed(call: PluginCall?, r: ActivityResult) {
        RoomActivity.kit = null; val why = r.data?.getStringExtra("error")
        if (why != null && why != "simple") call?.reject(why) else call?.resolve(JSObject().put("ok", why == null))
    }

    @PluginMethod
    fun heart(call: PluginCall) {
        scope.launch {
            try {
                val c = HealthConnectClient.getOrCreate(context)
                if (HealthPermission.getReadPermission(HeartRateRecord::class) !in c.permissionController.getGrantedPermissions()) { call.resolve(JSObject().put("avg", 0).put("max", 0)); return@launch }
                val r = c.aggregate(AggregateRequest(setOf(HeartRateRecord.BPM_AVG, HeartRateRecord.BPM_MAX), TimeRangeFilter.between(Instant.ofEpochMilli(call.data.optLong("from")), Instant.ofEpochMilli(call.data.optLong("to")))))
                call.resolve(JSObject().put("avg", r[HeartRateRecord.BPM_AVG] ?: 0L).put("max", r[HeartRateRecord.BPM_MAX] ?: 0L))
            } catch (e: Exception) { call.reject("Не получилось прочитать пульс") }
        }
    }

    @PluginMethod
    fun hush(call: PluginCall) {
        activity.runOnUiThread { tts?.stop() }
        call.resolve()
    }

    @PluginMethod
    fun shown(call: PluginCall) { MainActivity.shown = true; call.resolve() }

    /** Светлый, тёмный или как в телефоне. С Android 12 система сама рисует заставку в выбранном виде. */
    @PluginMethod
    fun theme(call: PluginCall) {
        val mode = call.getString("mode") ?: "auto"; val kept = context.getSharedPreferences("look", 0)
        if (kept.getString("theme", "auto") != mode) {
            kept.edit().putString("theme", mode).apply()
            if (Build.VERSION.SDK_INT >= 31) (context.getSystemService(android.content.Context.UI_MODE_SERVICE) as android.app.UiModeManager).setApplicationNightMode(when (mode) { "dark" -> android.app.UiModeManager.MODE_NIGHT_YES; "light" -> android.app.UiModeManager.MODE_NIGHT_NO; else -> android.app.UiModeManager.MODE_NIGHT_AUTO })
            activity.runOnUiThread { (activity as? MainActivity)?.tint() }
        }
        call.resolve()
    }

    @PluginMethod
    fun awake(call: PluginCall) {
        val on = call.getBoolean("on", false) == true
        activity.runOnUiThread { if (on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }
        call.resolve()
    }

    @PluginMethod
    fun measure(call: PluginCall) = startActivityForResult(call, Intent(context, MeasureActivity::class.java).putExtra("title", call.getString("title")), "measured")

    @ActivityCallback
    private fun measured(call: PluginCall?, r: ActivityResult) {
        val why = r.data?.getStringExtra("error")
        if (why != null) { call?.reject(why); return }
        val out = JSObject()
        if (r.resultCode == Activity.RESULT_OK) r.data?.getIntExtra("ml", 0)?.takeIf { it > 0 }?.let { out.put("ml", it) }
        call?.resolve(out)
    }

    @PluginMethod
    fun healthState(call: PluginCall) {
        scope.launch {
            val s = HealthConnectClient.getSdkStatus(context)
            val out = JSObject().put("state", when (s) {
                HealthConnectClient.SDK_AVAILABLE -> "ok"
                HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update"
                else -> "none"
            })
            val granted = s == HealthConnectClient.SDK_AVAILABLE && runCatching { HealthConnectClient.getOrCreate(context).permissionController.getGrantedPermissions().any { it in wanted } }.getOrDefault(false)
            val all = granted && runCatching { HealthConnectClient.getOrCreate(context).permissionController.getGrantedPermissions().containsAll(wanted) }.getOrDefault(false)
            call.resolve(out.put("granted", granted).put("all", all))
        }
    }

    @PluginMethod
    fun healthAsk(call: PluginCall) {
        if (HealthConnectClient.getSdkStatus(context) != HealthConnectClient.SDK_AVAILABLE) { call.reject("Сначала установите или обновите Health Connect"); return }
        asking?.resolve(JSObject().put("granted", false))
        asking = call
        try { ask!!.launch(wanted) } catch (e: Exception) { asking = null; call.reject("Health Connect не открылся") }
    }

    private suspend inline fun <reified T : Record> records(c: HealthConnectClient, range: TimeRangeFilter): List<T> {
        val out = ArrayList<T>(); var page: String? = null
        do { val r = c.readRecords(ReadRecordsRequest(T::class, range, pageToken = page)); out += r.records; page = r.pageToken } while (page != null)
        return out
    }

    /** Тренировки с часов и из Samsung Health. Калории берём из той же программы, что записала тренировку, и только за её время. */
    @PluginMethod
    fun healthFits(call: PluginCall) {
        scope.launch {
            try {
                val c = HealthConnectClient.getOrCreate(context); val may = c.permissionController.getGrantedPermissions()
                if (HealthPermission.getReadPermission(ExerciseSessionRecord::class) !in may) { call.resolve(JSObject().put("may", false).put("fits", JSArray())); return@launch }
                val range = TimeRangeFilter.between(Instant.ofEpochMilli(call.data.optLong("from")), Instant.ofEpochMilli(call.data.optLong("to")))
                val own = records<ExerciseSessionRecord>(c, range)
                val total = if (own.isNotEmpty() && HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class) in may) records<TotalCaloriesBurnedRecord>(c, range) else emptyList()
                val active = if (own.isNotEmpty() && HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class) in may) records<ActiveCaloriesBurnedRecord>(c, range) else emptyList()
                val fits = JSArray()
                for (s in own) {
                    val a = s.startTime.minusSeconds(60); val b = s.endTime.plusSeconds(60); val from = s.metadata.dataOrigin
                    fits.put(JSObject().put("id", s.metadata.id).put("name", fitName(s.exerciseType)).put("app", appName(from.packageName)).put("from", s.startTime.toEpochMilli()).put("to", s.endTime.toEpochMilli())
                        .put("total", total.filter { it.metadata.dataOrigin == from && it.startTime >= a && it.endTime <= b }.sumOf { it.energy.inKilocalories })
                        .put("active", active.filter { it.metadata.dataOrigin == from && it.startTime >= a && it.endTime <= b }.sumOf { it.energy.inKilocalories }))
                }
                call.resolve(JSObject().put("may", true).put("fits", fits))
            } catch (e: Exception) {
                call.reject("Не получилось прочитать тренировки")
            }
        }
    }

    /** Приложения, которые умеют писать в Health Connect, и те, что у владельцев часов есть, но данные не отдают. */
    private val watches = listOf("com.sec.android.app.shealth", "com.xiaomi.wearable", "com.mi.health", "com.huami.watch.hmwatchmanager", "com.xiaomi.hm.health", "com.vivo.health", "com.huawei.health", "com.heytap.health", "com.heytap.health.international", "com.garmin.android.apps.connectmobile", "com.google.android.apps.fitness", "com.fitbit.FitbitMobile", "com.strava")
    private val writes = listOf("android.permission.health.WRITE_EXERCISE", "android.permission.health.WRITE_STEPS")
    private fun appName(pkg: String) = runCatching { context.packageManager.run { getApplicationLabel(getApplicationInfo(pkg, 0)).toString() } }.getOrDefault("Health Connect")

    @PluginMethod
    fun healthApps(call: PluginCall) {
        scope.launch {
            try {
                val pm = context.packageManager
                val found = listOf(Intent("android.intent.action.VIEW_PERMISSION_USAGE").addCategory("android.intent.category.HEALTH_PERMISSIONS"), Intent("androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE")).flatMap { i -> pm.queryIntentActivities(i, 0).map { it.activityInfo.packageName } }
                // До Android 14 чужое разрешение не видно, поэтому смотрим, кто на самом деле присылал данные.
                val sent = if (Build.VERSION.SDK_INT >= 34) emptySet() else runCatching {
                    val c = HealthConnectClient.getOrCreate(context); val may = c.permissionController.getGrantedPermissions(); val now = Instant.now(); val week = TimeRangeFilter.between(now.minusSeconds(7 * 86400L), now)
                    (if (HealthPermission.getReadPermission(StepsRecord::class) in may) c.aggregate(AggregateRequest(setOf(StepsRecord.COUNT_TOTAL), week)).dataOrigins.map { it.packageName } else emptyList()) +
                        (if (HealthPermission.getReadPermission(ExerciseSessionRecord::class) in may) records<ExerciseSessionRecord>(c, week).map { it.metadata.dataOrigin.packageName } else emptyList())
                }.getOrDefault(emptyList()).toSet()
                val apps = JSArray()
                for (pkg in (watches + found).distinct()) {
                    if (pkg == context.packageName || pm.getLaunchIntentForPackage(pkg) == null) continue
                    val asks = runCatching { pm.getPackageInfo(pkg, android.content.pm.PackageManager.GET_PERMISSIONS).requestedPermissions?.toList() }.getOrNull() ?: emptyList()
                    val gives = writes.any { it in asks }; if (!gives && pkg !in watches) continue
                    val on = if (Build.VERSION.SDK_INT >= 34) writes.any { pm.checkPermission(it, pkg) == android.content.pm.PackageManager.PERMISSION_GRANTED } else pkg in sent
                    apps.put(JSObject().put("pkg", pkg).put("name", appName(pkg)).put("gives", gives).put("on", on))
                }
                call.resolve(JSObject().put("apps", apps))
            } catch (e: Exception) { call.reject("Не получилось найти приложения") }
        }
    }

    /** Открывает чужое приложение; подсказка остаётся поверх него. */
    @PluginMethod
    fun healthOpen(call: PluginCall) {
        val go = context.packageManager.getLaunchIntentForPackage(call.getString("pkg") ?: "") ?: return call.reject("Приложение не открылось")
        try { activity.startActivity(go); call.getString("hint")?.let { android.widget.Toast.makeText(context.applicationContext, it, android.widget.Toast.LENGTH_LONG).show() }; call.resolve() } catch (e: Exception) { call.reject("Приложение не открылось") }
    }

    @PluginMethod
    fun healthStore(call: PluginCall) {
        val id = "com.google.android.apps.healthdata"
        for (url in listOf("market://details?id=$id", "https://play.google.com/store/apps/details?id=$id")) try { activity.startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url))); call.resolve(); return } catch (_: ActivityNotFoundException) {}
        call.reject("Google Play не открылся")
    }

    /** Есть ли новая версия; небольшую разницу скачивает сразу. */
    @PluginMethod
    fun updateCheck(call: PluginCall) {
        scope.launch {
            try {
                val w = kotlinx.coroutines.withContext(Dispatchers.IO) { Updater.check(context, call.getString("from")) }
                val out = JSObject().put("ai", Updater.ai)
                call.resolve(if (w == null) out else out.put("version", w.version).put("text", w.text).put("size", w.size).put("ready", Updater.ready(context, w)))
            } catch (e: Exception) { call.reject("Не получилось проверить обновление. Попробуйте позже", "${e.javaClass.simpleName}: ${e.message}") }
        }
    }

    @PluginMethod
    fun updateGo(call: PluginCall) {
        if (context.packageManager.canRequestPackageInstalls()) return put(call)
        try { startActivityForResult(call, Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, android.net.Uri.parse("package:" + context.packageName)), "allowed") } catch (e: ActivityNotFoundException) { call.reject("Телефон не даёт ставить обновления из приложения") }
    }

    @ActivityCallback
    private fun allowed(call: PluginCall?, r: ActivityResult) { if (call == null) return; if (context.packageManager.canRequestPackageInstalls()) put(call) else call.resolve(JSObject().put("ok", false)) }

    private fun put(call: PluginCall) {
        val w = Updater.way ?: return call.reject("Обновление уже не нужно"); Updater.screen = activity
        Updater.failed = { why -> Updater.failed = null; if (why.isEmpty()) call.resolve(JSObject().put("ok", true)) else call.reject(why) }
        scope.launch {
            try { kotlinx.coroutines.withContext(Dispatchers.IO) { Updater.fetch(context, w); Updater.install(context, w) } }
            catch (e: Exception) { Updater.failed = null; call.reject(if (context.filesDir.usableSpace < w.full * 2) "Мало места на телефоне" else "Обновление не скачалось. Попробуйте ещё раз") }
        }
    }

    private fun fitName(type: Int) = when (type) {
        ExerciseSessionRecord.EXERCISE_TYPE_WALKING -> "Ходьба"
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING, ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL -> "Бег"
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING, ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "Велосипед"
        ExerciseSessionRecord.EXERCISE_TYPE_DANCING -> "Танцы"
        ExerciseSessionRecord.EXERCISE_TYPE_SOCCER -> "Футбол"
        ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "Поход"
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL, ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER -> "Плавание"
        ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING, ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING -> "Силовая"
        ExerciseSessionRecord.EXERCISE_TYPE_YOGA, ExerciseSessionRecord.EXERCISE_TYPE_STRETCHING, ExerciseSessionRecord.EXERCISE_TYPE_PILATES -> "Растяжка и йога"
        ExerciseSessionRecord.EXERCISE_TYPE_SKIING, ExerciseSessionRecord.EXERCISE_TYPE_SNOWBOARDING -> "Лыжи и сноуборд"
        ExerciseSessionRecord.EXERCISE_TYPE_ICE_SKATING -> "Коньки"
        ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING, ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING_MACHINE -> "Лестница"
        ExerciseSessionRecord.EXERCISE_TYPE_BASKETBALL, ExerciseSessionRecord.EXERCISE_TYPE_VOLLEYBALL, ExerciseSessionRecord.EXERCISE_TYPE_TENNIS, ExerciseSessionRecord.EXERCISE_TYPE_BADMINTON, ExerciseSessionRecord.EXERCISE_TYPE_TABLE_TENNIS -> "Игра с мячом"
        ExerciseSessionRecord.EXERCISE_TYPE_OTHER_WORKOUT -> "Другая активность"
        else -> "Тренировка"
    }

    @PluginMethod
    fun healthRead(call: PluginCall) {
        scope.launch {
            try {
                val c = HealthConnectClient.getOrCreate(context)
                val may = c.permissionController.getGrantedPermissions()
                val metrics = buildSet {
                    if (HealthPermission.getReadPermission(StepsRecord::class) in may) add(StepsRecord.COUNT_TOTAL)
                    if (HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class) in may) add(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL)
                }
                if (metrics.isEmpty()) { call.reject("Нет доступа к шагам"); return@launch }
                val range = TimeRangeFilter.between(Instant.ofEpochMilli(call.data.optLong("from")), Instant.ofEpochMilli(call.data.optLong("to")))
                val r = c.aggregate(AggregateRequest(metrics, range))
                call.resolve(JSObject().put("steps", r[StepsRecord.COUNT_TOTAL] ?: 0L).put("kcal", r[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.inKilocalories ?: 0.0))
            } catch (e: Exception) {
                call.reject("Не получилось прочитать шаги")
            }
        }
    }
}
