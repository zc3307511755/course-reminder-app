package com.student.coursereminder;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 灵动岛闹钟本地持久化与 AlarmManager 调度管理
 * 支持全量取消、重新安排以及手机重启后自动恢复
 */
public final class DynamicIslandAlarmStore {

    private static final String PREFS_NAME = "dynamic_island_alarms_v1";
    private static final String KEY_ITEMS = "items_json";

    private DynamicIslandAlarmStore() {}

    public static void scheduleAll(Context context, JSONArray items) {
        cancelAll(context);
        if (items == null || items.length() == 0) {
            return;
        }

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_ITEMS, items.toString()).apply();

        long now = System.currentTimeMillis();
        for (int i = 0; i < items.length(); i++) {
            JSONObject obj = items.optJSONObject(i);
            if (obj == null) continue;
            long triggerAt = obj.optLong("triggerAtMillis", 0L);
            if (triggerAt <= now) continue;
            scheduleSingleAlarm(context, obj);
        }
    }

    public static void cancelAll(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_ITEMS, "[]");
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            try {
                JSONArray arr = new JSONArray(raw);
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject obj = arr.optJSONObject(i);
                    if (obj == null) continue;
                    int id = obj.optInt("id", 0);
                    if (id == 0) continue;
                    PendingIntent pi = buildPendingIntent(context, obj, PendingIntent.FLAG_NO_CREATE);
                    if (pi != null) {
                        am.cancel(pi);
                        pi.cancel();
                    }
                }
            } catch (Exception ignored) {
            }
        }
        prefs.edit().remove(KEY_ITEMS).apply();
    }

    public static void restoreAll(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_ITEMS, "[]");
        long now = System.currentTimeMillis();
        try {
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject obj = arr.optJSONObject(i);
                if (obj == null) continue;
                if (obj.optLong("triggerAtMillis", 0L) > now) {
                    scheduleSingleAlarm(context, obj);
                }
            }
        } catch (Exception ignored) {
        }
    }

    public static int getPendingCount(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_ITEMS, "[]");
        long now = System.currentTimeMillis();
        int count = 0;
        try {
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject obj = arr.optJSONObject(i);
                if (obj != null && obj.optLong("triggerAtMillis", 0L) > now) {
                    count++;
                }
            }
        } catch (Exception ignored) {
        }
        return count;
    }

    public static void scheduleSingleAlarm(Context context, JSONObject obj) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        long triggerAt = obj.optLong("triggerAtMillis", 0L);
        PendingIntent pi = buildPendingIntent(context, obj, PendingIntent.FLAG_UPDATE_CURRENT);
        if (pi == null) return;

        boolean canExact = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            canExact = am.canScheduleExactAlarms();
        }

        if (canExact) {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
        } else {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
        }
    }

    private static PendingIntent buildPendingIntent(Context context, JSONObject obj, int baseFlag) {
        int id = obj.optInt("id", 0);
        Intent intent = new Intent(context, DynamicIslandReceiver.class);
        intent.putExtra("id", id);
        intent.putExtra("courseName", obj.optString("courseName", "课程提醒"));
        intent.putExtra("startTime", obj.optString("startTime", ""));
        intent.putExtra("endTime", obj.optString("endTime", ""));
        intent.putExtra("room", obj.optString("room", "待定"));
        intent.putExtra("teacher", obj.optString("teacher", ""));
        intent.putExtra("note", obj.optString("note", ""));
        intent.putExtra("leadLabel", obj.optString("leadLabel", "即将"));
        intent.putExtra("remainingCount", obj.optInt("remainingCount", 1));
        intent.putExtra("classStartMillis", obj.optLong("classStartMillis", 0L));
        intent.putExtra("classEndMillis", obj.optLong("classEndMillis", 0L));
        intent.putExtra("dismissAfterMinutes", obj.optInt("dismissAfterMinutes", 15));
        intent.putExtra("title", obj.optString("title", "上课提醒"));
        intent.putExtra("body", obj.optString("body", ""));

        int flags = baseFlag;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(context, id, intent, flags);
    }
}
