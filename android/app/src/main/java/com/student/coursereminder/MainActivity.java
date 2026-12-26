package com.student.coursereminder;

import android.os.Bundle;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private long lastBackPressMillis = 0L;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(DeviceSettingsPlugin.class);
        registerPlugin(CourseOcrPlugin.class);
        registerPlugin(DynamicIslandPlugin.class);
        registerPlugin(NativeSyncPlugin.class);
        registerPlugin(AppUpdatePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // 统一拦截系统返回键 / 侧滑返回手势：先关弹窗、再退设置子页、再回「今日」首页，首页双击才退出
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView == null) {
                    handleDoubleBackExit();
                    return;
                }
                webView.evaluateJavascript(
                    "(window.__classlyHandleBack ? window.__classlyHandleBack() : false)",
                    result -> {
                        if ("true".equals(result)) {
                            return;
                        }
                        handleDoubleBackExit();
                    }
                );
            }
        });
    }

    private void handleDoubleBackExit() {
        long now = System.currentTimeMillis();
        if (now - lastBackPressMillis < 2000L) {
            finish();
        } else {
            lastBackPressMillis = now;
            Toast.makeText(this, "再按一次返回退出 classly", Toast.LENGTH_SHORT).show();
        }
    }
}
