package com.student.coursereminder;

import android.app.KeyguardManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

/**
 * 灵动岛闹钟触发广播接收器：
 * - 亮屏解锁且有悬浮窗权限时：启动灵动岛悬浮胶囊（支持实时倒计时与手动关闭）
 * - 锁屏或无悬浮窗权限时：兜底弹出带 Chronometer 实时倒计时的锁屏通知，并在开课后自动撤回
 */
public class DynamicIslandReceiver extends BroadcastReceiver {

    private static final String CHANNEL_ID = "course_reminders_v2";

    @Override
    public void onReceive(Context context, Intent intent) {
        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        PowerManager.WakeLock wakeLock = null;
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "CourseReminder:IslandWake");
            wakeLock.acquire(3000L);
        }

        try {
            int id = intent.getIntExtra("id", (int) (System.currentTimeMillis() % 100000));
            String courseName = intent.getStringExtra("courseName");
            String startTime = intent.getStringExtra("startTime");
            String endTime = intent.getStringExtra("endTime");
            String room = intent.getStringExtra("room");
            String teacher = intent.getStringExtra("teacher");
            String note = intent.getStringExtra("note");
            String leadLabel = intent.getStringExtra("leadLabel");
            int remainingCount = intent.getIntExtra("remainingCount", 1);
            long classStartMillis = intent.getLongExtra("classStartMillis", 0L);
            long classEndMillis = intent.getLongExtra("classEndMillis", 0L);
            int dismissAfterMinutes = intent.getIntExtra("dismissAfterMinutes", 15);
            String title = intent.getStringExtra("title");
            String body = intent.getStringExtra("body");

            KeyguardManager km = (KeyguardManager) context.getSystemService(Context.KEYGUARD_SERVICE);
            boolean isLocked = km != null && km.isKeyguardLocked();
            boolean isInteractive = pm == null || pm.isInteractive();
            boolean canOverlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(context);

            if (!isLocked && isInteractive && canOverlay) {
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
                try {
                    ContextCompat.startForegroundService(context, serviceIntent);
                    return;
                } catch (Exception ignored) {
                }
            }

            postFallbackNotification(
                context,
                id,
                title != null ? title : ("上课提醒：" + courseName),
                body != null ? body : (leadLabel + "后有课（" + startTime + "）｜ 教室：" + room),
                note,
                remainingCount,
                classStartMillis,
                dismissAfterMinutes
            );
        } finally {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        }
    }

    private void postFallbackNotification(
        Context context,
        int id,
        String title,
        String body,
        String note,
        int remainingCount,
        long classStartMillis,
        int dismissAfterMinutes
    ) {
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel(CHANNEL_ID) == null) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "上课提醒（高优先级）",
                NotificationManager.IMPORTANCE_HIGH
            );
            ch.enableVibration(true);
            ch.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }

        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentIntent = PendingIntent.getActivity(context, id, launchIntent, piFlags);

        StringBuilder bigText = new StringBuilder(body);
        if (note != null && !note.isEmpty()) {
            bigText.append("\n备注：").append(note);
        }
        if (remainingCount > 0) {
            bigText.append("\n今日还有 ").append(remainingCount).append(" 门课");
        }

        long now = System.currentTimeMillis();
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(bigText.toString()))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setAutoCancel(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(contentIntent);

        // 借鉴 WakeUp：开课前在通知栏显示实时倒计时，并在开课后自动撤回过期通知
        if (classStartMillis > now) {
            builder.setWhen(classStartMillis)
                .setShowWhen(true)
                .setUsesChronometer(true)
                .setChronometerCountDown(true);
            if (dismissAfterMinutes > 0) {
                long timeoutMs = (classStartMillis + dismissAfterMinutes * 60000L) - now;
                if (timeoutMs > 0) {
                    builder.setTimeoutAfter(timeoutMs);
                }
            }
        }

        nm.notify(id, builder.build());
    }
}
