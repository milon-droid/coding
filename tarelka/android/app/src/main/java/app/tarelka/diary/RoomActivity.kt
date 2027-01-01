package app.tarelka.diary

import android.Manifest
import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.opengl.GLES11Ext
import android.opengl.GLES20
import android.opengl.GLES30
import android.opengl.GLSurfaceView
import android.opengl.Matrix
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.provider.MediaStore
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.core.content.FileProvider
import com.google.ar.core.Anchor
import com.google.ar.core.ArCoreApk
import com.google.ar.core.Config
import com.google.ar.core.Coordinates2d
import com.google.ar.core.Frame
import com.google.ar.core.HitResult
import com.google.ar.core.Plane
import com.google.ar.core.Session
import com.google.ar.core.TrackingState
import com.google.ar.core.exceptions.UnavailableException
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.hypot
import kotlin.math.roundToInt
import org.json.JSONObject

/** Барсик в комнате. Та же модель и те же шейдеры, что на странице; движения тоже посчитала она. */
class RoomActivity : Activity(), GLSurfaceView.Renderer {
    /** Шейдеры и кадры: в каждом кадре кости, затем 15 чисел для тени. */
    class Scene(val vert: String, val frag: String, val sv: String, val sf: String, val bones: Int, val fps: Int, val moves: List<FloatArray>)

    private lateinit var gl: GLSurfaceView
    private lateinit var hint: TextView
    private lateinit var shoot: Button
    private var session: Session? = null
    private var asked = false
    private var textureSet = false
    private var aspect = 0 to 0
    private lateinit var scene: Scene

    @Volatile private var tap: Pair<Float, Float>? = null
    @Volatile private var photo = false
    @Volatile private var size = 0.3f // рост в метрах
    @Volatile private var yaw = 0f
    @Volatile private var move = 0
    private var since = 0L
    private var anchor: Anchor? = null
    private var placed = false

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        scene = kit ?: run { fail("simple"); return }
        val d = resources.displayMetrics.density
        fun dp(x: Int) = (x * d).roundToInt()
        fun round(c: Int, r: Int) = GradientDrawable().apply { setColor(c); cornerRadius = dp(r).toFloat() }
        gl = GLSurfaceView(this).apply {
            preserveEGLContextOnPause = true; setEGLContextClientVersion(3); setEGLConfigChooser(8, 8, 8, 8, 16, 0); setRenderer(this@RoomActivity); contentDescription = "Барсик в комнате"
        }
        gl.setOnTouchListener { v, e -> touch(e); if (e.action == MotionEvent.ACTION_UP) v.performClick(); true }
        hint = TextView(this).apply { text = "Медленно поводите телефоном над полом или столом"; setTextColor(Color.WHITE); textSize = 17f; gravity = Gravity.CENTER; setPadding(dp(18), dp(12), dp(18), dp(12)); background = round(0xB0101010.toInt(), 20) }
        fun button(t: String, c: Int, on: () -> Unit) = Button(this).apply { text = t; isAllCaps = false; textSize = 17f; setTextColor(Color.WHITE); background = round(c, 26); stateListAnimator = null; setOnClickListener { on() } }
        shoot = button("Снять", 0xFF146A70.toInt()) { photo = true }.apply { visibility = View.GONE }
        val row = LinearLayout(this).apply {
            addView(button("Закрыть", 0x90101010.toInt()) { finish() }, LinearLayout.LayoutParams(0, dp(54), 1f).apply { marginEnd = dp(10) })
            addView(shoot, LinearLayout.LayoutParams(0, dp(54), 2f))
        }
        val over = FrameLayout(this).apply {
            fitsSystemWindows = true
            addView(hint, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.TOP or Gravity.CENTER_HORIZONTAL).apply { setMargins(dp(16), dp(16), dp(16), 0) })
            addView(row, FrameLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, Gravity.BOTTOM).apply { setMargins(dp(16), 0, dp(16), dp(16)) })
        }
        setContentView(FrameLayout(this).apply { setBackgroundColor(Color.BLACK); addView(gl); addView(over, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT)) })
    }

    // ---- пальцы: одним ведём, двумя меняем рост и поворачиваем, касание — новое движение ----
    private var down = 0f to 0f
    private var moved = false
    private var span = 0f
    private var turn = 0f
    private fun touch(e: MotionEvent) {
        if (e.pointerCount > 1) {
            moved = true
            val dx = e.getX(1) - e.getX(0); val dy = e.getY(1) - e.getY(0); val s = hypot(dx, dy); val a = (atan2(dy, dx) * 180 / PI).toFloat()
            if (e.actionMasked == MotionEvent.ACTION_MOVE && span > 0) { size = (size * s / span).coerceIn(0.08f, 1.6f); yaw -= (a - turn + 540) % 360 - 180 }
            span = s; turn = a; return
        }
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> { down = e.x to e.y; moved = false; span = 0f }
            MotionEvent.ACTION_MOVE -> if (span == 0f && (moved || hypot(e.x - down.first, e.y - down.second) > 24 * resources.displayMetrics.density / 2)) { moved = true; if (placed) tap = e.x to e.y }
            MotionEvent.ACTION_UP -> if (!moved) { if (placed) { move = (move + 1) % scene.moves.size; since = SystemClock.elapsedRealtime() } else tap = e.x to e.y }
        }
    }

    private fun fail(why: String) { setResult(RESULT_CANCELED, Intent().putExtra("error", why)); finish() }

    override fun onResume() {
        super.onResume()
        if (isFinishing) return
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) { requestPermissions(arrayOf(Manifest.permission.CAMERA), 1); return }
        try {
            if (session == null) {
                if (ArCoreApk.getInstance().requestInstall(this, !asked) == ArCoreApk.InstallStatus.INSTALL_REQUESTED) { asked = true; return }
                session = Session(this).also { s -> s.configure(Config(s).apply { planeFindingMode = Config.PlaneFindingMode.HORIZONTAL; updateMode = Config.UpdateMode.LATEST_CAMERA_IMAGE; focusMode = Config.FocusMode.AUTO; lightEstimationMode = Config.LightEstimationMode.DISABLED }) }
            }
            session!!.resume(); gl.onResume()
        } catch (e: UnavailableException) { fail("simple") } catch (e: Exception) { fail("simple") } // страница покажет Барсика поверх обычной камеры
    }

    override fun onPause() { super.onPause(); if (::gl.isInitialized) gl.onPause(); session?.pause() }
    override fun onDestroy() { super.onDestroy(); session?.close(); session = null }
    override fun onRequestPermissionsResult(code: Int, p: Array<out String>, got: IntArray) { if (got.firstOrNull() == PackageManager.PERMISSION_DENIED) fail("Без камеры Барсик в комнату не попадёт") }

    // ---- рисование ----
    private var texture = 0
    private var back = 0
    private var fur = 0
    private var shade = 0
    private var body = 0
    private var flat = 0
    private var total = 0
    private var furry = 0
    private val quad = floats(floatArrayOf(-1f, -1f, 1f, -1f, -1f, 1f, 1f, 1f))
    private val uv = floats(FloatArray(8))
    private val view = FloatArray(16)
    private val proj = FloatArray(16)
    private val model = FloatArray(16)
    private val tmp = FloatArray(16)
    private val mvp = FloatArray(16)
    private fun floats(a: FloatArray): FloatBuffer = ByteBuffer.allocateDirect(a.size * 4).order(ByteOrder.nativeOrder()).asFloatBuffer().apply { put(a); position(0) }

    override fun onSurfaceCreated(g: GL10?, c: EGLConfig?) {
        texture = IntArray(1).also { GLES20.glGenTextures(1, it, 0) }[0]
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, texture)
        for (k in listOf(GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_TEXTURE_MAG_FILTER)) GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, k, GLES20.GL_LINEAR)
        for (k in listOf(GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_TEXTURE_WRAP_T)) GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, k, GLES20.GL_CLAMP_TO_EDGE)
        textureSet = false
        try {
            back = program("attribute vec4 p;attribute vec2 t;varying vec2 v;void main(){gl_Position=p;v=t;}", "#extension GL_OES_EGL_image_external:require\nprecision mediump float;varying vec2 v;uniform samplerExternalOES s;void main(){gl_FragColor=texture2D(s,v);}")
            fur = program(scene.vert, scene.frag); shade = program(scene.sv, scene.sf); load()
        } catch (e: Exception) { runOnUiThread { fail("simple") } }
    }

    private fun program(v: String, f: String): Int {
        val p = GLES20.glCreateProgram()
        for ((kind, src) in listOf(GLES20.GL_VERTEX_SHADER to v, GLES20.GL_FRAGMENT_SHADER to f)) { val s = GLES20.glCreateShader(kind); GLES20.glShaderSource(s, src); GLES20.glCompileShader(s); GLES20.glAttachShader(p, s) }
        GLES20.glLinkProgram(p)
        val ok = IntArray(1); GLES20.glGetProgramiv(p, GLES20.GL_LINK_STATUS, ok, 0)
        check(ok[0] != 0) { GLES20.glGetProgramInfoLog(p) }
        return p
    }

    private fun load() {
        val m = Mesh.read(assets.open("public/irbis/cub.bin").use { it.readBytes() })
        total = m.count; furry = m.fur
        val b = IntArray(3); val a = IntArray(2)
        GLES30.glGenBuffers(3, b, 0); GLES30.glGenVertexArrays(2, a, 0); body = a[0]; flat = a[1]
        GLES30.glBindVertexArray(body)
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, b[0]); GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, m.verts.remaining(), m.verts, GLES30.GL_STATIC_DRAW)
        GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, b[1]); GLES30.glBufferData(GLES30.GL_ELEMENT_ARRAY_BUFFER, m.index.remaining(), m.index, GLES30.GL_STATIC_DRAW)
        attr(0, 3, GLES30.GL_SHORT, false, 20, 0); attr(1, 1, GLES30.GL_UNSIGNED_SHORT, false, 20, 6); attr(2, 3, GLES30.GL_BYTE, true, 20, 8); attr(3, 4, GLES30.GL_UNSIGNED_BYTE, true, 20, 12)
        GLES30.glBindVertexArray(flat)
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, b[2]); quad.position(0); GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, 32, quad, GLES30.GL_STATIC_DRAW); attr(0, 2, GLES30.GL_FLOAT, false, 0, 0)
        GLES30.glBindVertexArray(0); GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, 0)
    }
    private fun attr(i: Int, n: Int, t: Int, norm: Boolean, stride: Int, off: Int) { GLES30.glEnableVertexAttribArray(i); GLES30.glVertexAttribPointer(i, n, t, norm, stride, off) }

    override fun onSurfaceChanged(g: GL10?, w: Int, h: Int) { GLES20.glViewport(0, 0, w, h); aspect = w to h; textureSet = false }

    private fun find(f: Frame, x: Float, y: Float): HitResult? = f.hitTest(x, y).firstOrNull { h -> (h.trackable as? Plane)?.let { it.type == Plane.Type.HORIZONTAL_UPWARD_FACING && it.isPoseInPolygon(h.hitPose) } == true }

    override fun onDrawFrame(g: GL10?) {
        GLES20.glClearColor(0f, 0f, 0f, 1f); GLES20.glDepthMask(true); GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT or GLES20.GL_DEPTH_BUFFER_BIT)
        val s = session ?: return
        try {
            if (!textureSet) { s.setCameraTextureName(texture); @Suppress("DEPRECATION") s.setDisplayGeometry(windowManager.defaultDisplay.rotation, aspect.first, aspect.second); textureSet = true }
            val frame = s.update(); if (frame.timestamp == 0L) return
            quad.position(0); uv.position(0); frame.transformCoordinates2d(Coordinates2d.OPENGL_NORMALIZED_DEVICE_COORDINATES, quad, Coordinates2d.TEXTURE_NORMALIZED, uv)
            camera()
            if (frame.camera.trackingState == TrackingState.TRACKING) {
                // Первый раз Барсик приходит сам, как только нашёлся пол; дальше его ведут пальцем.
                val t = tap; val hit = if (t != null) find(frame, t.first, t.second) else if (!placed) find(frame, aspect.first / 2f, aspect.second * 0.6f) else null
                tap = null
                if (hit != null) {
                    if (!placed) { val z = frame.camera.pose; yaw = (atan2(z.tx() - hit.hitPose.tx(), z.tz() - hit.hitPose.tz()) * 180 / PI).toFloat(); placed = true; since = SystemClock.elapsedRealtime(); runOnUiThread { hint.text = "Ведите пальцем. Двумя меняйте рост. Коснитесь, и он станцует"; shoot.visibility = View.VISIBLE; hint.postDelayed({ hint.visibility = View.GONE }, 6000) } }
                    val old = anchor; anchor = hit.createAnchor(); old?.detach()
                }
                anchor?.takeIf { it.trackingState == TrackingState.TRACKING }?.let { frame.camera.getViewMatrix(view, 0); frame.camera.getProjectionMatrix(proj, 0, 0.05f, 20f); cub(it, frame) }
            }
            if (photo) { photo = false; snap() }
        } catch (e: Exception) { /* кадр пропущен, следующий придёт через мгновение */ }
    }

    private fun camera() {
        GLES30.glBindVertexArray(0); GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, 0)
        GLES20.glDisable(GLES20.GL_DEPTH_TEST); GLES20.glDepthMask(false); GLES20.glUseProgram(back)
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0); GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, texture); GLES20.glUniform1i(GLES20.glGetUniformLocation(back, "s"), 0)
        quad.position(0); uv.position(0)
        for ((n, b) in listOf("p" to quad, "t" to uv)) { val l = GLES20.glGetAttribLocation(back, n); GLES20.glEnableVertexAttribArray(l); GLES20.glVertexAttribPointer(l, 2, GLES20.GL_FLOAT, false, 0, b) }
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4); GLES20.glDepthMask(true)
    }

    private fun cub(a: Anchor, f: Frame) {
        val k = size / TALL
        Matrix.setIdentityM(model, 0); Matrix.translateM(model, 0, a.pose.tx(), a.pose.ty(), a.pose.tz()); Matrix.rotateM(model, 0, yaw, 0f, 1f, 0f); Matrix.scaleM(model, 0, k, k, k)
        Matrix.multiplyMM(tmp, 0, view, 0, model, 0); Matrix.multiplyMM(mvp, 0, proj, 0, tmp, 0)
        // Глаз камеры в мерках игрушки: свет на краю шерсти зависит от взгляда.
        val eye = FloatArray(4); Matrix.invertM(tmp, 0, model, 0); val c = f.camera.pose; Matrix.multiplyMV(eye, 0, tmp, 0, floatArrayOf(c.tx(), c.ty(), c.tz(), 1f), 0)
        val m = scene.moves[move]; val step = scene.bones * 16 + 15; val n = m.size / step
        val at = (((SystemClock.elapsedRealtime() - since) * scene.fps / 1000) % n).toInt() * step
        fun u(p: Int, name: String) = GLES20.glGetUniformLocation(p, name)
        GLES20.glDisable(GLES20.GL_DEPTH_TEST); GLES20.glEnable(GLES20.GL_BLEND); GLES20.glBlendFunc(GLES20.GL_ONE, GLES20.GL_ONE_MINUS_SRC_ALPHA)
        GLES20.glUseProgram(shade); GLES20.glUniformMatrix4fv(u(shade, "V"), 1, false, mvp, 0); GLES20.glUniform3fv(u(shade, "F"), 5, m, at + scene.bones * 16); GLES30.glBindVertexArray(flat); GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
        GLES20.glDisable(GLES20.GL_BLEND); GLES20.glEnable(GLES20.GL_DEPTH_TEST)
        GLES20.glUseProgram(fur); GLES30.glBindVertexArray(body)
        GLES20.glUniformMatrix4fv(u(fur, "V"), 1, false, mvp, 0); GLES20.glUniform3f(u(fur, "eye"), eye[0], eye[1], eye[2]); GLES20.glUniformMatrix4fv(u(fur, "B"), scene.bones, false, m, at)
        GLES20.glUniform1f(u(fur, "A"), 1f); GLES20.glUniform1f(u(fur, "S"), SHELLS.toFloat()); GLES30.glDrawElementsInstanced(GLES20.GL_TRIANGLES, furry, GLES20.GL_UNSIGNED_SHORT, 0, SHELLS)
        GLES20.glUniform1f(u(fur, "S"), 1f); GLES30.glDrawElementsInstanced(GLES20.GL_TRIANGLES, total - furry, GLES20.GL_UNSIGNED_SHORT, furry * 2, 1)
        GLES30.glBindVertexArray(0)
    }

    private fun snap() {
        val (w, h) = aspect; val b = ByteBuffer.allocateDirect(w * h * 4).order(ByteOrder.nativeOrder()); GLES20.glReadPixels(0, 0, w, h, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, b); b.rewind()
        Thread {
            val raw = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).apply { copyPixelsFromBuffer(b); setHasAlpha(false) }
            val pic = Bitmap.createBitmap(raw, 0, 0, w, h, android.graphics.Matrix().apply { postScale(1f, -1f) }, false); val name = "barsik-${System.currentTimeMillis()}.jpg"
            val ok = runCatching {
                if (Build.VERSION.SDK_INT >= 29) {
                    val to = contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, ContentValues().apply { put(MediaStore.Images.Media.DISPLAY_NAME, name); put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg"); put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/Tarelochnik") })!!
                    contentResolver.openOutputStream(to)!!.use { pic.compress(Bitmap.CompressFormat.JPEG, 92, it) }
                } else {
                    val f = File(cacheDir, name); f.outputStream().use { pic.compress(Bitmap.CompressFormat.JPEG, 92, it) }
                    val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", f)
                    runOnUiThread { startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("image/jpeg").putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), null)) }
                }
            }.isSuccess
            runOnUiThread { if (!ok) Toast.makeText(this, "Снимок не сохранился", Toast.LENGTH_SHORT).show() else if (Build.VERSION.SDK_INT >= 29) Toast.makeText(this, "Снимок в галерее", Toast.LENGTH_SHORT).show() }
        }.start()
    }

    companion object {
        const val SHELLS = 14
        const val TALL = 66f
        @Volatile var kit: Scene? = null
    }
}

/** Файл модели: длина заголовка, заголовок JSON, вершины по 20 байт, индексы по 2. */
class Mesh(val verts: ByteBuffer, val index: ByteBuffer, val count: Int, val fur: Int) {
    companion object {
        fun read(b: ByteArray): Mesh {
            val n = ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN).getInt(0); val h = JSONObject(String(b, 4, n)); val v = h.getInt("verts") * 20; val i = h.getInt("index")
            fun part(from: Int, size: Int) = ByteBuffer.allocateDirect(size).order(ByteOrder.nativeOrder()).apply { put(b, from, size); position(0) }
            return Mesh(part(4 + n, v), part(4 + n + v, i * 2), i, h.getInt("fur"))
        }
    }
}
