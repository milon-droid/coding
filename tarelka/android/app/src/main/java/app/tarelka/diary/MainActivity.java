package app.tarelka.diary;

import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.drawable.ColorDrawable;
import android.os.Bundle;
import android.os.SystemClock;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** Страница уже нарисовала такую же заставку: системную можно плавно убрать. */
    static volatile boolean shown;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        shown = false;
        final long start = SystemClock.uptimeMillis();
        // Системную заставку не держим: она лежит поверх и тает, когда под ней готова наша. Рисовать страницу это не мешает.
        SplashScreen.installSplashScreen(this).setOnExitAnimationListener(v -> v.getView().post(new Runnable() {
            @Override public void run() {
                if (!shown && SystemClock.uptimeMillis() - start < 3000) { v.getView().postDelayed(this, 30); return; }
                v.getView().animate().alpha(0f).setDuration(200).withEndAction(v::remove).start();
            }
        }));
        registerPlugin(TarelochnikPlugin.class);
        registerPlugin(EyesPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        tint();
    }

    /** Фон под страницей того же цвета, что и сама страница: при запуске ничего не мигает. */
    void tint() {
        String mode = getSharedPreferences("look", 0).getString("theme", "auto");
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        int color = "dark".equals(mode) || ("auto".equals(mode) && night) ? 0xFF0E181B : 0xFFF6FAFB;
        getWindow().setBackgroundDrawable(new ColorDrawable(color));
        if (getBridge() != null) getBridge().getWebView().setBackgroundColor(color);
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        tint();
        // Размер шрифта меняем на ходу: экран не пересоздаётся, и тренировка продолжается.
        if (getBridge() != null) getBridge().getWebView().getSettings().setTextZoom(Math.round(c.fontScale * 100));
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent); // куда нажали на виджете или ярлыке, прочтёт плагин
    }
}
