package com.student.coursereminder;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;

/**
 * 灵动岛悬浮胶囊与闹钟调度桥接插件
 */
@CapacitorPlugin(name = "DynamicIsland")
public class DynamicIslandPlugin extends Plugin {

    @PluginMethod
    public void canDrawOverlays(PluginCall call) {
        boolean granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(getContext());
        JSObject res = new JSObject();
        res.put("granted", granted);
        call.resolve(res);
    }

    @PluginMethod
    public void requestOverlayPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(getContext())) {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + getContext().getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        }
        call.resolve();
    }

    @PluginMethod
    public void scheduleReminders(PluginCall call) {
        JSArray items = call.getArray("items");
        DynamicIslandAlarmStore.scheduleAll(getContext(), items);
        JSObject res = new JSObject();
        res.put("scheduledCount", DynamicIslandAlarmStore.getPendingCount(getContext()));
        call.resolve(res);
    }

    @PluginMethod
    public void cancelAllReminders(PluginCall call) {
        DynamicIslandAlarmStore.cancelAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void getPendingCount(PluginCall call) {
        JSObject res = new JSObject();
        res.put("count", DynamicIslandAlarmStore.getPendingCount(getContext()));
        call.resolve(res);
    }

    @PluginMethod
    public void showTestIsland(PluginCall call) {
        Context context = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(context)) {
            call.reject("未开启悬浮窗权限，请先允许「显示在其他应用上层」");
            return;
        }

        int delayMs = call.getInt("delayMs", 0);
        String courseName = call.getString("courseName", "高等数学");
        String startTime = call.getString("startTime", "14:00");
        String endTime = call.getString("endTime", "15:40");
        String room = call.getString("room", "教学楼 A302");
        String teacher = call.getString("teacher", "张老师");
        String note = call.getString("note", "请带好教材与实验报告");
        String leadLabel = call.getString("leadLabel", "5 秒");
        int remainingCount = call.getInt("remainingCount", 3);
        long now = System.currentTimeMillis();
        long classStartMillis = now + delayMs + 95_000L; // 预览时展示 1分35秒 实时跳秒倒计时
        long classEndMillis = classStartMillis + 90 * 60_000L;

        if (delayMs <= 0) {
            Intent serviceIntent = new Intent(context, DynamicIslandService.class);
            serviceIntent.putExtra("courseName", courseName);
            serviceIntent.putExtra("startTime", startTime);
            serviceIntent.putExtra("endTime", endTime);
            serviceIntent.putExtra("room", room);
            serviceIntent.putExtra("teacher", teacher);
            serviceIntent.putExtra("note", note);
            serviceIntent.putExtra("leadLabel", leadLabel);
            serviceIntent.putExtra("remainingCount", remainingCount);
            serviceIntent.putExtra("classStartMillis", classStartMillis);
            serviceIntent.putExtra("classEndMillis", classEndMillis);
            ContextCompat.startForegroundService(context, serviceIntent);
            call.resolve();
            return;
        }

        try {
            JSONObject obj = new JSONObject();
            obj.put("id", 999998);
            obj.put("triggerAtMillis", System.currentTimeMillis() + delayMs);
            obj.put("courseName", courseName);
            obj.put("startTime", startTime);
            obj.put("endTime", endTime);
            obj.put("room", room);
            obj.put("teacher", teacher);
            obj.put("note", note);
            obj.put("leadLabel", leadLabel);
            obj.put("remainingCount", remainingCount);
            obj.put("classStartMillis", classStartMillis);
            obj.put("classEndMillis", classEndMillis);
            obj.put("dismissAfterMinutes", 15);
            obj.put("title", "上课提醒：" + courseName);
            obj.put("body", leadLabel + "后有课（" + startTime + "）｜ 教室：" + room);
            DynamicIslandAlarmStore.scheduleSingleAlarm(context, obj);
            call.resolve();
        } catch (Exception e) {
            call.reject("测试灵动岛安排失败: " + e.getMessage());
        }
    }
}
