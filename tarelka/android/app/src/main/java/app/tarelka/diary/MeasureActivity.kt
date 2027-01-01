package app.tarelka.diary

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.opengl.GLES11Ext
import android.opengl.GLES20
import android.opengl.GLSurfaceView
import android.opengl.Matrix
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.SeekBar
import android.widget.TextView
import com.google.ar.core.Anchor
import com.google.ar.core.ArCoreApk
import com.google.ar.core.Config
import com.google.ar.core.Coordinates2d
import com.google.ar.core.Plane
import com.google.ar.core.Session
import com.google.ar.core.TrackingState
import com.google.ar.core.exceptions.UnavailableException
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * Объём порции, бета. ARCore находит стол, человек ставит рамку вокруг еды и подгоняет длину, ширину и высоту.
 * Горка еды занимает примерно 60% рамки, поэтому объём рамки умножается на FILL.
 */
class MeasureActivity : Activity(), GLSurfaceView.Renderer {
    private lateinit var gl: GLSurfaceView
    private lateinit var hint: TextView
    private lateinit var total: TextView
    private lateinit var sliders: View
    private lateinit var main: Button
    private var session: Session? = null
    private var asked = false
    private var textureSet = false
    private var aspect = 0 to 0

    /** Метры: длина, ширина, высота. Меняет экран, читает поток рисования. */
    @Volatile private var size = floatArrayOf(0.16f, 0.16f, 0.05f)
    @Volatile private var place = false
    @Volatile private var again = false
    private var anchor: Anchor? = null
    private var yaw = 0f
    private var state = -1

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val d = resources.displayMetrics.density
        fun dp(x: Int) = (x * d).roundToInt()
        gl = GLSurfaceView(this).apply {
            preserveEGLContextOnPause = true
            setEGLContextClientVersion(2)
            setEGLConfigChooser(8, 8, 8, 8, 16, 0)
            setRenderer(this@MeasureActivity)
            renderMode = GLSurfaceView.RENDERMODE_CONTINUOUSLY
        }
        fun round(c: Int, r: Int) = GradientDrawable().apply { setColor(c); cornerRadius = dp(r).toFloat() }
        fun text(size: Float) = TextView(this).apply { setTextColor(Color.WHITE); textSize = size }
        hint = text(17f).apply { gravity = Gravity.CENTER; setPadding(dp(18), dp(12), dp(18), dp(12)); background = round(0xB0101010.toInt(), 20) }
        total = text(26f).apply { gravity = Gravity.CENTER; visibility = View.GONE }
        sliders = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; visibility = View.GONE
            listOf("Длина" to 40, "Ширина" to 40, "Высота" to 20).forEachIndexed { n, (name, most) ->
                val label = text(15f)
                val show = { label.text = "$name ${(size[n] * 100).roundToInt()} см" }
                addView(label)
                addView(SeekBar(context).apply {
                    contentDescription = name; max = most - 1; progress = (size[n] * 100).roundToInt() - 1
                    setPadding(dp(16), dp(10), dp(16), dp(10))
                    setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                        override fun onProgressChanged(s: SeekBar?, v: Int, user: Boolean) { size = size.copyOf().also { it[n] = (v + 1) / 100f }; show(); count() }
                        override fun onStartTrackingTouch(s: SeekBar?) {}
                        override fun onStopTrackingTouch(s: SeekBar?) {}
                    })
                })
                show()
            }
        }
        fun button(t: String, c: Int, on: () -> Unit) = Button(this).apply { text = t; isAllCaps = false; textSize = 17f; setTextColor(Color.WHITE); background = round(c, 24); stateListAnimator = null; setOnClickListener { on() } }
        main = button("Поставить рамку", 0xFF146A70.toInt()) { if (state == PLACED) done() else place = true }
        main.isEnabled = false
        val row = LinearLayout(this).apply {
            addView(button("Закрыть", 0x60FFFFFF) { finish() }, LinearLayout.LayoutParams(0, dp(52), 1f).apply { marginEnd = dp(10) })
            addView(main, LinearLayout.LayoutParams(0, dp(52), 2f))
        }
        val panel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; setPadding(dp(18), dp(14), dp(18), dp(18)); background = round(0xB0101010.toInt(), 24)
            addView(total); addView(sliders); addView(row, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(8) })
        }
        val over = FrameLayout(this).apply {
            fitsSystemWindows = true
            addView(hint, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.TOP or Gravity.CENTER_HORIZONTAL).apply { setMargins(dp(16), dp(16), dp(16), 0) })
            addView(panel, FrameLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, Gravity.BOTTOM).apply { setMargins(dp(12), 0, dp(12), dp(12)) })
        }
        setContentView(FrameLayout(this).apply { setBackgroundColor(Color.BLACK); addView(gl); addView(over, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT)) })
        show(SEARCH)
    }

    private fun ml() = (size[0] * size[1] * size[2] * FILL * 1e6f).roundToInt()
    private fun count() { total.text = "Примерно ${ml()} мл" }

    private fun done() { setResult(RESULT_OK, Intent().putExtra("ml", ml())); finish() }
    private fun fail(why: String) { setResult(RESULT_CANCELED, Intent().putExtra("error", why)); finish() }

    private fun show(s: Int) {
        if (s == state || isFinishing) return
        state = s
        main.isEnabled = s != SEARCH; main.alpha = if (s == SEARCH) 0.5f else 1f
        main.text = if (s == PLACED) "Готово" else "Поставить рамку"
        hint.text = when (s) {
            SEARCH -> "Медленно поводите камерой над столом"
            FOUND -> "Наведите круг на середину еды"
            else -> "Подгоните рамку под еду"
        }
        val v = if (s == PLACED) View.VISIBLE else View.GONE
        sliders.visibility = v; total.visibility = v; count()
    }

    override fun onResume() {
        super.onResume()
        if (isFinishing) return
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) { requestPermissions(arrayOf(Manifest.permission.CAMERA), 1); return }
        try {
            if (session == null) {
                if (ArCoreApk.getInstance().checkAvailability(this) == ArCoreApk.Availability.UNSUPPORTED_DEVICE_NOT_CAPABLE) return fail("Этот телефон не умеет измерять камерой. Укажите граммы сами")
                if (ArCoreApk.getInstance().requestInstall(this, !asked) == ArCoreApk.InstallStatus.INSTALL_REQUESTED) { asked = true; return }
                session = Session(this).also { s -> s.configure(Config(s).apply { planeFindingMode = Config.PlaneFindingMode.HORIZONTAL; updateMode = Config.UpdateMode.LATEST_CAMERA_IMAGE; focusMode = Config.FocusMode.AUTO; lightEstimationMode = Config.LightEstimationMode.DISABLED }) }
            }
            session!!.resume()
            gl.onResume()
        } catch (e: UnavailableException) {
            fail("Измерение камерой здесь не работает: нужны «Сервисы Google Play для AR»")
        } catch (e: Exception) {
            fail("Камера занята или недоступна")
        }
    }

    override fun onPause() {
        super.onPause()
        gl.onPause(); session?.pause()
    }

    override fun onDestroy() { super.onDestroy(); session?.close(); session = null }

    override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, got: IntArray) {
        if (got.firstOrNull() == PackageManager.PERMISSION_DENIED) fail("Без камеры измерить не получится")
    }

    // ---- рисование ----
    private var texture = 0
    private var back = 0
    private var solid = 0
    private val quad = floats(floatArrayOf(-1f, -1f, 1f, -1f, -1f, 1f, 1f, 1f))
    private val uv = floats(FloatArray(8))
    private val view = FloatArray(16)
    private val proj = FloatArray(16)
    private val model = FloatArray(16)
    private val mvp = FloatArray(16)

    private fun floats(a: FloatArray): FloatBuffer = ByteBuffer.allocateDirect(a.size * 4).order(ByteOrder.nativeOrder()).asFloatBuffer().apply { put(a); position(0) }

    private fun program(v: String, f: String): Int {
        val p = GLES20.glCreateProgram()
        for ((kind, src) in listOf(GLES20.GL_VERTEX_SHADER to v, GLES20.GL_FRAGMENT_SHADER to f)) { val s = GLES20.glCreateShader(kind); GLES20.glShaderSource(s, src); GLES20.glCompileShader(s); GLES20.glAttachShader(p, s) }
        GLES20.glLinkProgram(p)
        return p
    }

    override fun onSurfaceCreated(g: GL10?, c: EGLConfig?) {
        texture = IntArray(1).also { GLES20.glGenTextures(1, it, 0) }[0]
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, texture)
        for (k in listOf(GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_TEXTURE_MAG_FILTER)) GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, k, GLES20.GL_LINEAR)
        for (k in listOf(GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_TEXTURE_WRAP_T)) GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, k, GLES20.GL_CLAMP_TO_EDGE)
        back = program("attribute vec4 p;attribute vec2 t;varying vec2 v;void main(){gl_Position=p;v=t;}", "#extension GL_OES_EGL_image_external:require\nprecision mediump float;varying vec2 v;uniform samplerExternalOES s;void main(){gl_FragColor=texture2D(s,v);}")
        solid = program("uniform mat4 m;attribute vec4 p;void main(){gl_Position=m*p;}", "precision mediump float;uniform vec4 c;void main(){gl_FragColor=c;}")
        textureSet = false
    }

    override fun onSurfaceChanged(g: GL10?, w: Int, h: Int) { GLES20.glViewport(0, 0, w, h); aspect = w to h; textureSet = false }

    override fun onDrawFrame(g: GL10?) {
        GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT or GLES20.GL_DEPTH_BUFFER_BIT)
        val s = session ?: return
        try {
            if (!textureSet) { s.setCameraTextureName(texture); s.setDisplayGeometry(0, aspect.first, aspect.second); textureSet = true }
            val frame = s.update()
            if (frame.timestamp == 0L) return
            quad.position(0); uv.position(0)
            frame.transformCoordinates2d(Coordinates2d.OPENGL_NORMALIZED_DEVICE_COORDINATES, quad, Coordinates2d.TEXTURE_NORMALIZED, uv)
            camera()
            if (frame.camera.trackingState != TrackingState.TRACKING) return
            frame.camera.getViewMatrix(view, 0); frame.camera.getProjectionMatrix(proj, 0, 0.05f, 20f)
            val a = anchor
            if (a != null) { if (a.trackingState == TrackingState.TRACKING) box(a); return }
            val hit = frame.hitTest(aspect.first / 2f, aspect.second / 2f).firstOrNull { h -> (h.trackable as? Plane)?.let { it.type == Plane.Type.HORIZONTAL_UPWARD_FACING && it.isPoseInPolygon(h.hitPose) } == true }
            if (hit == null) { place = false; runOnUiThread { show(SEARCH) }; return }
            val t = hit.hitPose
            if (place) {
                // Рамка встаёт ровно к человеку: поворот берём у камеры.
                val z = frame.camera.pose.zAxis
                yaw = (atan2(z[0], z[2]) * 180 / PI).toFloat()
                anchor = hit.createAnchor(); place = false
                runOnUiThread { show(PLACED) }
                return
            }
            Matrix.setIdentityM(model, 0); Matrix.translateM(model, 0, t.tx(), t.ty(), t.tz())
            val ring = FloatArray(3 * 49) { i -> val k = (i / 3) * 2 * PI / 48; when (i % 3) { 0 -> (cos(k) * 0.07).toFloat(); 1 -> 0.002f; else -> (sin(k) * 0.07).toFloat() } }
            draw(ring, GLES20.GL_LINE_STRIP, 1f, 0.85f, 0.25f, 1f)
            runOnUiThread { show(FOUND) }
        } catch (e: Exception) { /* кадр пропущен, следующий придёт через мгновение */ }
    }

    private fun camera() {
        GLES20.glDisable(GLES20.GL_DEPTH_TEST); GLES20.glDepthMask(false)
        GLES20.glUseProgram(back)
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0); GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, texture)
        GLES20.glUniform1i(GLES20.glGetUniformLocation(back, "s"), 0)
        quad.position(0); uv.position(0)
        for ((n, b) in listOf("p" to quad, "t" to uv)) { val l = GLES20.glGetAttribLocation(back, n); GLES20.glEnableVertexAttribArray(l); GLES20.glVertexAttribPointer(l, 2, GLES20.GL_FLOAT, false, 0, b) }
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
        GLES20.glDisableVertexAttribArray(0); GLES20.glDisableVertexAttribArray(1)
        GLES20.glDepthMask(true)
    }

    private fun draw(v: FloatArray, kind: Int, r: Float, g: Float, b: Float, a: Float) {
        Matrix.multiplyMM(mvp, 0, view, 0, model, 0)
        val full = FloatArray(16); Matrix.multiplyMM(full, 0, proj, 0, mvp, 0)
        GLES20.glUseProgram(solid); GLES20.glEnable(GLES20.GL_BLEND); GLES20.glBlendFunc(GLES20.GL_SRC_ALPHA, GLES20.GL_ONE_MINUS_SRC_ALPHA)
        GLES20.glUniformMatrix4fv(GLES20.glGetUniformLocation(solid, "m"), 1, false, full, 0)
        GLES20.glUniform4f(GLES20.glGetUniformLocation(solid, "c"), r, g, b, a)
        val l = GLES20.glGetAttribLocation(solid, "p")
        GLES20.glEnableVertexAttribArray(l); GLES20.glVertexAttribPointer(l, 3, GLES20.GL_FLOAT, false, 0, floats(v))
        GLES20.glLineWidth(8f); GLES20.glDrawArrays(kind, 0, v.size / 3)
        GLES20.glDisableVertexAttribArray(l); GLES20.glDisable(GLES20.GL_BLEND)
    }

    private fun box(a: Anchor) {
        val (x, z, y) = size.let { Triple(it[0] / 2, it[1] / 2, it[2]) }
        Matrix.setIdentityM(model, 0); Matrix.translateM(model, 0, a.pose.tx(), a.pose.ty(), a.pose.tz()); Matrix.rotateM(model, 0, yaw, 0f, 1f, 0f)
        val c = Array(8) { i -> floatArrayOf(if (i and 1 == 0) -x else x, if (i and 4 == 0) 0f else y, if (i and 2 == 0) -z else z) }
        fun of(vararg i: Int) = FloatArray(i.size * 3) { k -> c[i[k / 3]][k % 3] }
        draw(of(0, 1, 2, 1, 2, 3, 4, 5, 6, 5, 6, 7, 0, 1, 4, 1, 4, 5, 2, 3, 6, 3, 6, 7, 0, 2, 4, 2, 4, 6, 1, 3, 5, 3, 5, 7), GLES20.GL_TRIANGLES, 1f, 0.55f, 0.15f, 0.16f)
        draw(of(0, 1, 1, 3, 3, 2, 2, 0, 4, 5, 5, 7, 7, 6, 6, 4, 0, 4, 1, 5, 2, 6, 3, 7), GLES20.GL_LINES, 1f, 0.9f, 0.3f, 1f)
    }

    private companion object { const val SEARCH = 0; const val FOUND = 1; const val PLACED = 2; const val FILL = 0.6f }
}
