package com.student.coursereminder;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.os.Build;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 桌面 2x2 精简倒计时小组件（Apple OLED 风格，自动跟随浅色/深色主题）
 */
public class MiniCountdownWidgetProvider extends AppWidgetProvider {

    public static void updateAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;
        ComponentName cn = new ComponentName(context, MiniCountdownWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(cn);
        if (ids != null && ids.length > 0) {
            for (int id : ids) {
                updateSingleWidget(context, manager, id);
            }
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            updateSingleWidget(context, appWidgetManager, id);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent == null || intent.getAction() == null) return;
        String action = intent.getAction();
        if (TodayWidgetProvider.ACTION_REFRESH_WIDGET.equals(action)
            || Intent.ACTION_DATE_CHANGED.equals(action)
            || Intent.ACTION_TIME_CHANGED.equals(action)) {
            updateAllWidgets(context);
        }
    }

    private static void updateSingleWidget(Context context, AppWidgetManager manager, int widgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_mini_countdown);

        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) piFlags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent openPi = PendingIntent.getActivity(context, 11, launchIntent, piFlags);
        views.setOnClickPendingIntent(R.id.mini_widget_root, openPi);

        SharedPreferences prefs = context.getSharedPreferences(NativeSyncPlugin.PREFS_NAME, Context.MODE_PRIVATE);
        String coursesRaw = prefs.getString(NativeSyncPlugin.KEY_COURSES, "[]");
        String settingsRaw = prefs.getString(NativeSyncPlugin.KEY_SETTINGS, "{}");
        String adjustmentsRaw = prefs.getString(NativeSyncPlugin.KEY_ADJUSTMENTS, "[]");

        try {
            JSONObject settings = new JSONObject(settingsRaw);
            JSONArray coursesArr = new JSONArray(coursesRaw);
            JSONArray adjArr = new JSONArray(adjustmentsRaw);
            JSONArray periodTimes = settings.optJSONArray("periodTimes");
            String semesterStart = settings.optString("semesterStartDate", "");

            String themeMode = settings.optString("themeMode", "auto");
            boolean isDark;
            if ("dark".equals(themeMode)) isDark = true;
            else if ("light".equals(themeMode)) isDark = false;
            else {
                int mask = context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
                isDark = mask == Configuration.UI_MODE_NIGHT_YES;
            }

            int primaryColor = isDark ? 0xFFFFFFFF : 0xFF000000;
            int mutedColor = isDark ? 0xFFAEAEB2 : 0xFF6C6C70;
            int accentColor = isDark ? 0xFF4CA3FF : 0xFF0062CE;
            int ongoingColor = isDark ? 0xFF30D158 : 0xFF047857;

            views.setInt(R.id.mini_widget_root, "setBackgroundResource",
                isDark ? R.drawable.widget_card_bg_dark : R.drawable.widget_card_bg);
            views.setTextColor(R.id.mini_date_label, mutedColor);
            views.setTextColor(R.id.mini_course_name, primaryColor);
            views.setTextColor(R.id.mini_course_meta, mutedColor);

            Calendar now = Calendar.getInstance();
            int currentWeek = TodayWidgetProvider.computeWeekNumberPublic(semesterStart, now);
            String dateTitle = new SimpleDateFormat("M/d E", Locale.CHINA).format(now.getTime());
            String todayIso = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(now.getTime());
            views.setTextViewText(R.id.mini_date_label, dateTitle + " · 第" + Math.max(1, currentWeek) + "周");

            int d = now.get(Calendar.DAY_OF_WEEK);
            int effectiveDay = d == Calendar.SUNDAY ? 7 : (d - 1);
            boolean isHoliday = false;
            for (int i = 0; i < adjArr.length(); i++) {
                JSONObject adj = adjArr.optJSONObject(i);
                if (adj != null && todayIso.equals(adj.optString("date"))) {
                    if ("holiday".equals(adj.optString("type"))) isHoliday = true;
                    else if ("swap".equals(adj.optString("type"))) {
                        int td = adj.optInt("targetWeekday", 0);
                        if (td >= 1 && td <= 7) effectiveDay = td;
                    }
                    break;
                }
            }

            List<int[]> slots = new ArrayList<>();
            List<JSONObject> slotObjs = new ArrayList<>();
            List<String[]> slotTimes = new ArrayList<>();
            if (!isHoliday && currentWeek > 0) {
                for (int i = 0; i < coursesArr.length(); i++) {
                    JSONObject c = coursesArr.optJSONObject(i);
                    if (c == null || c.optInt("dayOfWeek") != effectiveDay) continue;
                    if (!TodayWidgetProvider.isActiveInWeekPublic(c, currentWeek)) continue;
                    String[] st = TodayWidgetProvider.resolveTimePairPublic(c, periodTimes);
                    int sm = TodayWidgetProvider.parseMinutesPublic(st[0]);
                    int em = TodayWidgetProvider.parseMinutesPublic(st[1]);
                    if (sm < 0 || em < 0) continue;
                    slots.add(new int[]{sm, em});
                    slotObjs.add(c);
                    slotTimes.add(st);
                }
            }

            List<Integer> order = new ArrayList<>();
            for (int i = 0; i < slots.size(); i++) order.add(i);
            Collections.sort(order, Comparator.comparingInt(i -> slots.get(i)[0]));

            int nowMins = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
            int ongoingIdx = -1;
            int nextIdx = -1;
            for (int idx : order) {
                int sm = slots.get(idx)[0];
                int em = slots.get(idx)[1];
                if (nowMins >= sm && nowMins < em && ongoingIdx < 0) ongoingIdx = idx;
                else if (nowMins < sm && nextIdx < 0) nextIdx = idx;
            }

            if (isHoliday) {
                views.setTextColor(R.id.mini_countdown, mutedColor);
                views.setTextViewText(R.id.mini_countdown, "放假中");
                views.setTextViewText(R.id.mini_course_name, "好好休息");
                views.setTextViewText(R.id.mini_course_meta, "今日停课");
            } else if (ongoingIdx >= 0) {
                int remain = Math.max(1, slots.get(ongoingIdx)[1] - nowMins);
                JSONObject c = slotObjs.get(ongoingIdx);
                views.setTextColor(R.id.mini_countdown, ongoingColor);
                views.setTextViewText(R.id.mini_countdown, "上课中");
                views.setTextViewText(R.id.mini_course_name, c.optString("name", "课程"));
                views.setTextViewText(R.id.mini_course_meta, "剩 " + remain + " 分钟 · " + c.optString("room", "待定"));
            } else if (nextIdx >= 0) {
                int diff = Math.max(1, slots.get(nextIdx)[0] - nowMins);
                String text = diff >= 60 ? (diff / 60 + "h" + (diff % 60 > 0 ? diff % 60 + "m" : "")) : (diff + " 分钟后");
                JSONObject c = slotObjs.get(nextIdx);
                views.setTextColor(R.id.mini_countdown, accentColor);
                views.setTextViewText(R.id.mini_countdown, text);
                views.setTextViewText(R.id.mini_course_name, c.optString("name", "课程"));
                views.setTextViewText(R.id.mini_course_meta, slotTimes.get(nextIdx)[0] + " · " + c.optString("room", "待定"));
            } else {
                views.setTextColor(R.id.mini_countdown, mutedColor);
                views.setTextViewText(R.id.mini_countdown, slotObjs.isEmpty() ? "今日无课" : "已上完");
                views.setTextViewText(R.id.mini_course_name, slotObjs.isEmpty() ? "点击查看周课表" : "今日共 " + slotObjs.size() + " 节课");
                views.setTextViewText(R.id.mini_course_meta, "休息一下");
            }
        } catch (Exception ignored) {
        }

        manager.updateAppWidget(widgetId, views);
    }
}
