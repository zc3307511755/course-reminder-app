package com.student.coursereminder;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import org.json.JSONObject;

/**
 * 原生持久化双写与桌面小组件同步插件：
 * 1. 将 Web 层的课程、设置与调休数据同步保存到 Android SharedPreferences，防止清缓存丢失
 * 2. 自动剥离设置中的背景图 base64，改为独立本地文件保存（bg_image.jpg），大幅瘦身
 * 3. 数据变化时立即刷新桌面 4x2 今日课程小组件
 */
@CapacitorPlugin(name = "NativeSync")
public class NativeSyncPlugin extends Plugin {

    public static final String PREFS_NAME = "course_reminder_native_v1";
    public static final String KEY_COURSES = "courses_json";
    public static final String KEY_SETTINGS = "settings_json";
    public static final String KEY_ADJUSTMENTS = "adjustments_json";
    private static final String BG_FILE_NAME = "bg_image.jpg";

    private File getBgFile() {
        return new File(getContext().getFilesDir(), BG_FILE_NAME);
    }

    private String stripBgImageFromSettings(String settingsJson) {
        if (settingsJson == null || settingsJson.isEmpty()) return settingsJson;
        try {
            JSONObject obj = new JSONObject(settingsJson);
            if (obj.has("bgImage")) {
                obj.remove("bgImage");
                return obj.toString();
            }
        } catch (Exception ignored) {
        }
        return settingsJson;
    }

    @PluginMethod
    public void syncData(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit();

        String coursesJson = call.getString("coursesJson");
        String settingsJson = call.getString("settingsJson");
        String adjustmentsJson = call.getString("adjustmentsJson");

        if (coursesJson != null) editor.putString(KEY_COURSES, coursesJson);
        if (settingsJson != null) editor.putString(KEY_SETTINGS, stripBgImageFromSettings(settingsJson));
        if (adjustmentsJson != null) editor.putString(KEY_ADJUSTMENTS, adjustmentsJson);
        editor.apply();

        TodayWidgetProvider.updateAllWidgets(context);
        call.resolve();
    }

    @PluginMethod
    public void loadBackupData(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        JSObject res = new JSObject();
        res.put("coursesJson", prefs.getString(KEY_COURSES, ""));
        res.put("settingsJson", prefs.getString(KEY_SETTINGS, ""));
        res.put("adjustmentsJson", prefs.getString(KEY_ADJUSTMENTS, ""));
        call.resolve(res);
    }

    @PluginMethod
    public void saveBgImage(PluginCall call) {
        String dataUrl = call.getString("dataUrl", "");
        if (dataUrl == null || dataUrl.isEmpty()) {
            File f = getBgFile();
            if (f.exists()) f.delete();
            JSObject res = new JSObject();
            res.put("ok", true);
            call.resolve(res);
            return;
        }
        try {
            String base64 = dataUrl;
            int commaIdx = dataUrl.indexOf(',');
            if (commaIdx >= 0) {
                base64 = dataUrl.substring(commaIdx + 1);
            }
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            try (FileOutputStream fos = new FileOutputStream(getBgFile(), false)) {
                fos.write(bytes);
                fos.flush();
            }
            JSObject res = new JSObject();
            res.put("ok", true);
            res.put("bytes", bytes.length);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("保存背景图失败: " + e.getMessage());
        }
    }

    @PluginMethod
    public void getBgImage(PluginCall call) {
        File file = getBgFile();
        JSObject res = new JSObject();
        if (!file.exists() || file.length() == 0) {
            res.put("dataUrl", "");
            call.resolve(res);
            return;
        }
        try (FileInputStream fis = new FileInputStream(file);
             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int len;
            while ((len = fis.read(buf)) != -1) {
                bos.write(buf, 0, len);
            }
            String encoded = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
            res.put("dataUrl", "data:image/jpeg;base64," + encoded);
            call.resolve(res);
        } catch (Exception e) {
            res.put("dataUrl", "");
            call.resolve(res);
        }
    }

    @PluginMethod
    public void clearBgImage(PluginCall call) {
        File file = getBgFile();
        if (file.exists()) {
            file.delete();
        }
        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }
}
