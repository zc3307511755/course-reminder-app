package com.student.coursereminder;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.view.View;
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
 * 桌面 4x2 今日课表与下一节课倒计时小组件
 * 直接读取 NativeSyncPlugin 同步的原生 SharedPreferences 数据，无需打开 App
 */
public class TodayWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_REFRESH_WIDGET = "com.student.coursereminder.ACTION_REFRESH_WIDGET";

    private static final int[] ROW_IDS = {
        R.id.widget_row_1, R.id.widget_row_2, R.id.widget_row_3, R.id.widget_row_4
    };
    private static final int[] DOT_IDS = {
        R.id.widget_dot_1, R.id.widget_dot_2, R.id.widget_dot_3, R.id.widget_dot_4
    };
    private static final int[] NAME_IDS = {
        R.id.widget_name_1, R.id.widget_name_2, R.id.widget_name_3, R.id.widget_name_4
    };
    private static final int[] META_IDS = {
        R.id.widget_meta_1, R.id.widget_meta_2, R.id.widget_meta_3, R.id.widget_meta_4
    };

    public static void updateAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;
        ComponentName cn = new ComponentName(context, TodayWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(cn);
        if (ids != null && ids.length > 0) {
            for (int id : ids) {
                updateSingleWidget(context, manager, id);
            }
        }
        MiniCountdownWidgetProvider.updateAllWidgets(context);
        scheduleNextRefresh(context);
    }

    private static void scheduleNextRefresh(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent intent = new Intent(context, TodayWidgetProvider.class);
        intent.setAction(ACTION_REFRESH_WIDGET);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getBroadcast(context, 77, intent, flags);
        long nextAt = System.currentTimeMillis() + 15L * 60L * 1000L;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC, nextAt, pi);
            } else {
                am.set(AlarmManager.RTC, nextAt, pi);
            }
        } catch (Exception ignored) {
        }
    }

    static int computeWeekNumberPublic(String startDateStr, Calendar target) {
        return computeWeekNumber(startDateStr, target);
    }

    static boolean isActiveInWeekPublic(JSONObject c, int weekNum) {
        return isActiveInWeek(c, weekNum);
    }

    static int parseMinutesPublic(String hhmm) {
        return parseMinutes(hhmm);
    }

    static String[] resolveTimePairPublic(JSONObject c, JSONArray periodTimes) {
        CourseItem item = resolveCourseItem(c, periodTimes);
        if (item == null) return new String[]{"08:00", "09:40"};
        return new String[]{item.startTime, item.endTime};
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
        if (ACTION_REFRESH_WIDGET.equals(action)
            || Intent.ACTION_DATE_CHANGED.equals(action)
            || Intent.ACTION_TIME_CHANGED.equals(action)) {
            updateAllWidgets(context);
        }
    }

    private static void updateSingleWidget(Context context, AppWidgetManager manager, int widgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_today_courses);

        // 点击主卡片打开 App
        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) piFlags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent openPi = PendingIntent.getActivity(context, 0, launchIntent, piFlags);
        views.setOnClickPendingIntent(R.id.widget_root, openPi);

        // 点击右上角刷新按钮立即重算
        Intent refreshIntent = new Intent(context, TodayWidgetProvider.class);
        refreshIntent.setAction(ACTION_REFRESH_WIDGET);
        PendingIntent refreshPi = PendingIntent.getBroadcast(context, 1, refreshIntent, piFlags);
        views.setOnClickPendingIntent(R.id.widget_refresh_btn, refreshPi);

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
            if ("dark".equals(themeMode)) {
                isDark = true;
            } else if ("light".equals(themeMode)) {
                isDark = false;
            } else {
                int nightMask = context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
                isDark = nightMask == Configuration.UI_MODE_NIGHT_YES;
            }
            int primaryTextColor = isDark ? 0xFFFFFFFF : 0xFF000000;
            int mutedTextColor = isDark ? 0xFFAEAEB2 : 0xFF6C6C70;
            int accentTextColor = isDark ? 0xFF4CA3FF : 0xFF0062CE;
            views.setInt(R.id.widget_root, "setBackgroundResource", isDark ? R.drawable.widget_card_bg_dark : R.drawable.widget_card_bg);
            views.setTextColor(R.id.widget_date_week, primaryTextColor);
            views.setTextColor(R.id.widget_refresh_btn, accentTextColor);
            views.setTextColor(R.id.widget_empty, mutedTextColor);
            for (int i = 0; i < ROW_IDS.length; i++) {
                views.setTextColor(NAME_IDS[i], primaryTextColor);
                views.setTextColor(META_IDS[i], mutedTextColor);
            }

            Calendar now = Calendar.getInstance();
            int currentWeek = computeWeekNumber(semesterStart, now);
            String todayIso = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(now.getTime());
            String dateTitle = new SimpleDateFormat("M月d日 E", Locale.CHINA).format(now.getTime());

            views.setTextViewText(R.id.widget_date_week, dateTitle + " · 第" + Math.max(1, currentWeek) + "周");

            // 检查今日放假/调休
            Integer effectiveDay = getIsoWeekday(now);
            boolean isHoliday = false;
            for (int i = 0; i < adjArr.length(); i++) {
                JSONObject adj = adjArr.optJSONObject(i);
                if (adj != null && todayIso.equals(adj.optString("date"))) {
                    String type = adj.optString("type");
                    if ("holiday".equals(type)) {
                        isHoliday = true;
                    } else if ("swap".equals(type)) {
                        int td = adj.optInt("targetWeekday", 0);
                        if (td >= 1 && td <= 7) effectiveDay = td;
                    }
                    break;
                }
            }

            List<CourseItem> todayList = new ArrayList<>();
            if (!isHoliday && currentWeek > 0) {
                for (int i = 0; i < coursesArr.length(); i++) {
                    JSONObject c = coursesArr.optJSONObject(i);
                    if (c == null) continue;
                    if (c.optInt("dayOfWeek") != effectiveDay) continue;
                    if (!isActiveInWeek(c, currentWeek)) continue;

                    CourseItem item = resolveCourseItem(c, periodTimes);
                    if (item != null) todayList.add(item);
                }
            }

            Collections.sort(todayList, Comparator.comparingInt(a -> a.startMins));

            int nowMins = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
            CourseItem ongoing = null;
            CourseItem upcoming = null;
            List<CourseItem> visibleList = new ArrayList<>();

            for (CourseItem item : todayList) {
                if (nowMins >= item.startMins && nowMins < item.endMins && ongoing == null) {
                    ongoing = item;
                } else if (nowMins < item.startMins && upcoming == null) {
                    upcoming = item;
                }
                if (nowMins < item.endMins) {
                    visibleList.add(item);
                }
            }

            if (isHoliday) {
                views.setTextViewText(R.id.widget_banner_text, "今天已设放假停课 · 好好休息");
            } else if (todayList.isEmpty()) {
                views.setTextViewText(R.id.widget_banner_text, "今天没有安排课程");
            } else if (ongoing != null) {
                int remain = Math.max(1, ongoing.endMins - nowMins);
                views.setTextViewText(
                    R.id.widget_banner_text,
                    "正在上：" + ongoing.name + "（@" + ongoing.room + " · 剩" + remain + "分钟）"
                );
            } else if (upcoming != null) {
                int diff = Math.max(1, upcoming.startMins - nowMins);
                String countdown = diff >= 60 ? (diff / 60 + "小时" + (diff % 60 > 0 ? diff % 60 + "分" : "")) : (diff + "分钟");
                views.setTextViewText(
                    R.id.widget_banner_text,
                    countdown + "后：" + upcoming.name + "（" + upcoming.startTime + " · " + upcoming.room + "）"
                );
            } else {
                views.setTextViewText(R.id.widget_banner_text, "今日 " + todayList.size() + " 节课已全部上完");
            }

            if (visibleList.isEmpty()) {
                views.setViewVisibility(R.id.widget_empty, View.VISIBLE);
                views.setTextViewText(
                    R.id.widget_empty,
                    todayList.isEmpty() ? "今日无课，可点击打开 App 查看周课表" : "今日课程已全部结束"
                );
                for (int rowId : ROW_IDS) views.setViewVisibility(rowId, View.GONE);
            } else {
                views.setViewVisibility(R.id.widget_empty, View.GONE);
                for (int i = 0; i < ROW_IDS.length; i++) {
                    if (i < visibleList.size()) {
                        CourseItem item = visibleList.get(i);
                        views.setViewVisibility(ROW_IDS[i], View.VISIBLE);
                        views.setTextViewText(NAME_IDS[i], item.name);
                        views.setTextViewText(META_IDS[i], item.startTime + "-" + item.endTime + " · " + item.room);
                        try {
                            views.setInt(DOT_IDS[i], "setBackgroundColor", Color.parseColor(item.color));
                        } catch (Exception ignored) {
                        }
                    } else {
                        views.setViewVisibility(ROW_IDS[i], View.GONE);
                    }
                }
            }
        } catch (Exception e) {
            views.setTextViewText(R.id.widget_banner_text, "点击打开课程表提醒");
        }

        manager.updateAppWidget(widgetId, views);
    }

    private static int getIsoWeekday(Calendar cal) {
        int d = cal.get(Calendar.DAY_OF_WEEK);
        return d == Calendar.SUNDAY ? 7 : (d - 1);
    }

    private static int computeWeekNumber(String startDateStr, Calendar target) {
        if (startDateStr == null || !startDateStr.matches("\\d{4}-\\d{2}-\\d{2}")) return 1;
        try {
            String[] p = startDateStr.split("-");
            Calendar start = Calendar.getInstance();
            start.set(Integer.parseInt(p[0]), Integer.parseInt(p[1]) - 1, Integer.parseInt(p[2]), 0, 0, 0);
            start.set(Calendar.MILLISECOND, 0);

            Calendar t = (Calendar) target.clone();
            t.set(Calendar.HOUR_OF_DAY, 0);
            t.set(Calendar.MINUTE, 0);
            t.set(Calendar.SECOND, 0);
            t.set(Calendar.MILLISECOND, 0);

            long diffDays = (t.getTimeInMillis() - start.getTimeInMillis()) / 86400000L;
            if (diffDays < 0) return 0;
            return (int) (diffDays / 7L) + 1;
        } catch (Exception e) {
            return 1;
        }
    }

    private static boolean isActiveInWeek(JSONObject c, int weekNum) {
        JSONArray active = c.optJSONArray("activeWeeks");
        if (active != null && active.length() > 0) {
            for (int i = 0; i < active.length(); i++) {
                if (active.optInt(i) == weekNum) return true;
            }
            return false;
        }
        int sw = c.optInt("startWeek", 1);
        int ew = c.optInt("endWeek", 20);
        if (weekNum < sw || weekNum > ew) return false;
        String wt = c.optString("weekType", "all");
        if ("odd".equals(wt)) return weekNum % 2 == 1;
        if ("even".equals(wt)) return weekNum % 2 == 0;
        return true;
    }

    private static CourseItem resolveCourseItem(JSONObject c, JSONArray periodTimes) {
        String startTime = c.optString("startTime", "08:00");
        String endTime = c.optString("endTime", "09:40");
        boolean custom = c.optBoolean("useCustomTime", false);
        int sp = c.optInt("startPeriod", 0);
        int ep = c.optInt("endPeriod", 0);
        if (!custom && periodTimes != null && sp >= 1 && ep >= sp && sp <= periodTimes.length()) {
            JSONObject p1 = periodTimes.optJSONObject(sp - 1);
            JSONObject p2 = periodTimes.optJSONObject(Math.min(ep - 1, periodTimes.length() - 1));
            if (p1 != null && p2 != null) {
                startTime = p1.optString("start", startTime);
                endTime = p2.optString("end", endTime);
            }
        }
        int sMin = parseMinutes(startTime);
        int eMin = parseMinutes(endTime);
        if (sMin < 0 || eMin < 0) return null;

        CourseItem item = new CourseItem();
        item.name = c.optString("name", "未命名");
        item.room = c.optString("room", "待定");
        item.color = c.optString("color", "#2563EB");
        item.startTime = startTime;
        item.endTime = endTime;
        item.startMins = sMin;
        item.endMins = eMin;
        return item;
    }

    private static int parseMinutes(String hhmm) {
        try {
            String[] p = hhmm.split(":");
            return Integer.parseInt(p[0]) * 60 + Integer.parseInt(p[1]);
        } catch (Exception e) {
            return -1;
        }
    }

    private static class CourseItem {
        String name;
        String room;
        String color;
        String startTime;
        String endTime;
        int startMins;
        int endMins;
    }
}
