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
 * - 亮屏解锁且有悬浮窗权限时：启动灵动岛悬浮胶囊（手动关闭）
 * - 锁屏或无悬浮窗权限时：自动兜底弹出高优先级锁屏系统通知，保证不漏课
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
            String leadLabel = intent.getStringExtra("leadLabel");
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
                serviceIntent.putExtra("leadLabel", leadLabel);
                try {
                    ContextCompat.startForegroundService(context, serviceIntent);
                    return;
                } catch (Exception ignored) {
                    // 后台启动前台服务受限时，降级为高优先级系统通知
                }
            }

            postFallbackNotification(
                context,
                id,
                title != null ? title : ("上课提醒：" + courseName),
                body != null ? body : (leadLabel + "后有课（" + startTime + "）｜ 教室：" + room)
            );
        } finally {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        }
    }

    private void postFallbackNotification(Context context, int id, String title, String body) {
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

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setAutoCancel(true)
            .setContentIntent(contentIntent);

        nm.notify(id, builder.build());
    }
}
