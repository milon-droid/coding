package app.tarelka.diary

import android.os.Bundle
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity

/** Объяснение для Health Connect: зачем приложению шаги. */
class HealthWhyActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val p = (20 * resources.displayMetrics.density).toInt()
        setContentView(ScrollView(this).apply { fitsSystemWindows = true; addView(TextView(context).apply { setText(R.string.health_why); textSize = 18f; setPadding(p, p, p, p) }) })
    }
}
