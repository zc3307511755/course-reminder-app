package com.student.coursereminder;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.ObjectAnimator;
import android.animation.PropertyValuesHolder;
import android.animation.ValueAnimator;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.text.TextUtils;
import android.transition.ChangeBounds;
import android.transition.Fade;
import android.transition.TransitionManager;
import android.transition.TransitionSet;
import android.util.TypedValue;
import android.view.DisplayCutout;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.view.animation.OvershootInterpolator;
import android.widget.LinearLayout;
import android.widget.Space;
import android.widget.TextView;
import androidx.core.app.NotificationCompat;

/**
 * 苹果风纯黑 OLED 灵动岛悬浮胶囊服务（v3.0）：
 * - 真正嵌入屏幕顶部状态栏区域，自动避让居中挖孔摄像头
 * - 支持实时跳秒/跳分倒计时（未开课显示 MM:SS，开课后自动切换「上课中」）
 * - 展开大卡片显示课程详情、备注与「今日还有 X 门课」，支持滑动/点击手动关闭
 */
public class DynamicIslandService extends Service {

    private static final int FOREGROUND_ID = 77001;
    private static final String SERVICE_CHANNEL_ID = "dynamic_island_service";

    private final Handler tickerHandler = new Handler(Looper.getMainLooper());
    private Runnable tickerRunnable;

    private WindowManager windowManager;
    private WindowManager.LayoutParams windowParams;
    private LinearLayout rootContainer;
    private LinearLayout compactRow;
    private LinearLayout expandedBox;
    private Space cameraSpacer;
    private GradientDrawable bgDrawable;
    private GradientDrawable compactDotBg;
    private GradientDrawable expDotBg;
    private TextView compactBadgeView;
    private TextView expLeadPillView;
    private ObjectAnimator pulseAnimator;

    private boolean isExpanded = false;
    private boolean isDismissing = false;
    private int compactWidthPx;
    private int expandedWidthPx;
    private int topMarginPx;
    private int cutoutSafeTopPaddingPx = 0;

    private long classStartMillis = 0L;
    private long classEndMillis = 0L;
    private int currentReminderId = 88001;
    private android.os.Bundle currentExtras = null;
    private String fallbackLeadLabel = "即将";

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        startForeground(FOREGROUND_ID, buildServiceNotification());

        String courseName = intent != null ? intent.getStringExtra("courseName") : "课程提醒";
        String startTime = intent != null ? intent.getStringExtra("startTime") : "";
        String endTime = intent != null ? intent.getStringExtra("endTime") : "";
        String room = intent != null ? intent.getStringExtra("room") : "待定";
        String teacher = intent != null ? intent.getStringExtra("teacher") : "";
        String note = intent != null ? intent.getStringExtra("note") : "";
        String leadLabel = intent != null ? intent.getStringExtra("leadLabel") : "即将";
        int remainingCount = intent != null ? intent.getIntExtra("remainingCount", 1) : 1;
        classStartMillis = intent != null ? intent.getLongExtra("classStartMillis", 0L) : 0L;
        classEndMillis = intent != null ? intent.getLongExtra("classEndMillis", 0L) : 0L;
        currentReminderId = intent != null ? intent.getIntExtra("id", 88001) : 88001;
        currentExtras = intent != null && intent.getExtras() != null ? new android.os.Bundle(intent.getExtras()) : null;
        fallbackLeadLabel = leadLabel != null ? leadLabel : "即将";

        removeIslandViewOnly();
        showIsland(
            courseName != null ? courseName : "课程提醒",
            startTime != null ? startTime : "",
            endTime != null ? endTime : "",
            room != null ? room : "待定",
            teacher != null ? teacher : "",
            note != null ? note : "",
            remainingCount
        );
        playAlertSoundAndVibrate();

        return START_NOT_STICKY;
    }

    private void showIsland(
        String courseName,
        String startTime,
        String endTime,
        String room,
        String teacher,
        String note,
        int remainingCount
    ) {
        isExpanded = false;
        isDismissing = false;

        int screenWidth = getResources().getDisplayMetrics().widthPixels;
        compactWidthPx = Math.min(screenWidth - dp(40), dp(124));
        expandedWidthPx = Math.min(screenWidth - dp(24), dp(350));
        topMarginPx = dp(4);

        rootContainer = new LinearLayout(this);
        rootContainer.setOrientation(LinearLayout.VERTICAL);
        rootContainer.setElevation(dp(16));
        rootContainer.setClipToPadding(false);

        bgDrawable = new GradientDrawable();
        bgDrawable.setColor(Color.parseColor("#000000"));
        bgDrawable.setCornerRadius(dp(15));
        bgDrawable.setStroke(dp(1), Color.parseColor("#27272A"));
        rootContainer.setBackground(bgDrawable);
        applyCompactPadding();

        // 1. 紧凑胶囊行（左右分栏避让居中挖孔）
        compactRow = new LinearLayout(this);
        compactRow.setOrientation(LinearLayout.HORIZONTAL);
        compactRow.setGravity(Gravity.CENTER_VERTICAL);
        compactRow.setMinimumHeight(dp(18));

        LinearLayout leftSlot = new LinearLayout(this);
        leftSlot.setOrientation(LinearLayout.HORIZONTAL);
        leftSlot.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams leftLp = new LinearLayout.LayoutParams(
            0,
            LinearLayout.LayoutParams.WRAP_CONTENT,
            1f
        );

        View dot = new View(this);
        compactDotBg = new GradientDrawable();
        compactDotBg.setShape(GradientDrawable.OVAL);
        compactDotBg.setColor(Color.parseColor("#34D399"));
        dot.setBackground(compactDotBg);
        LinearLayout.LayoutParams dotLp = new LinearLayout.LayoutParams(dp(6), dp(6));
        dotLp.rightMargin = dp(4);
        leftSlot.addView(dot, dotLp);
        startDotPulse(dot);

        TextView compactName = new TextView(this);
        compactName.setText(courseName);
        compactName.setTextColor(Color.WHITE);
        compactName.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f);
        compactName.setTypeface(null, Typeface.BOLD);
        compactName.setSingleLine(true);
        compactName.setEllipsize(TextUtils.TruncateAt.END);
        leftSlot.addView(compactName);
        compactRow.addView(leftSlot, leftLp);

        cameraSpacer = new Space(this);
        compactRow.addView(cameraSpacer, new LinearLayout.LayoutParams(dp(4), dp(1)));

        LinearLayout rightSlot = new LinearLayout(this);
        rightSlot.setOrientation(LinearLayout.HORIZONTAL);
        rightSlot.setGravity(Gravity.CENTER_VERTICAL | Gravity.END);
        LinearLayout.LayoutParams rightLp = new LinearLayout.LayoutParams(
            0,
            LinearLayout.LayoutParams.WRAP_CONTENT,
            0.85f
        );

        compactBadgeView = new TextView(this);
        compactBadgeView.setTextColor(Color.parseColor("#6EE7B7"));
        compactBadgeView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f);
        compactBadgeView.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        compactBadgeView.setSingleLine(true);
        compactBadgeView.setGravity(Gravity.END);
        rightSlot.addView(compactBadgeView);
        compactRow.addView(rightSlot, rightLp);

        rootContainer.addView(compactRow);

        // 2. 展开后的苹果风大卡片内容
        expandedBox = new LinearLayout(this);
        expandedBox.setOrientation(LinearLayout.VERTICAL);
        expandedBox.setVisibility(View.GONE);

        LinearLayout headerRow = new LinearLayout(this);
        headerRow.setOrientation(LinearLayout.HORIZONTAL);
        headerRow.setGravity(Gravity.CENTER_VERTICAL);

        View expDot = new View(this);
        expDotBg = new GradientDrawable();
        expDotBg.setShape(GradientDrawable.OVAL);
        expDotBg.setColor(Color.parseColor("#34D399"));
        expDot.setBackground(expDotBg);
        LinearLayout.LayoutParams expDotLp = new LinearLayout.LayoutParams(dp(10), dp(10));
        expDotLp.rightMargin = dp(8);
        headerRow.addView(expDot, expDotLp);

        TextView expTitle = new TextView(this);
        expTitle.setText(courseName);
        expTitle.setTextColor(Color.WHITE);
        expTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        expTitle.setTypeface(null, Typeface.BOLD);
        expTitle.setSingleLine(true);
        expTitle.setEllipsize(TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams expTitleLp = new LinearLayout.LayoutParams(
            0,
            LinearLayout.LayoutParams.WRAP_CONTENT,
            1f
        );
        expTitleLp.rightMargin = dp(8);
        headerRow.addView(expTitle, expTitleLp);

        expLeadPillView = new TextView(this);
        expLeadPillView.setTextColor(Color.parseColor("#6EE7B7"));
        expLeadPillView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
        expLeadPillView.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        expLeadPillView.setPadding(dp(9), dp(3), dp(9), dp(3));
        GradientDrawable pillBg = new GradientDrawable();
        pillBg.setColor(Color.parseColor("#064E3B"));
        pillBg.setCornerRadius(dp(12));
        expLeadPillView.setBackground(pillBg);
        headerRow.addView(expLeadPillView);
        expandedBox.addView(headerRow);

        TextView expInfo = new TextView(this);
        String timeRange = !startTime.isEmpty()
            ? (startTime + (endTime.isEmpty() ? "" : " - " + endTime))
            : "即将上课";
        String infoLine = "🕒 " + timeRange + "   📍 " + room +
            (teacher.isEmpty() ? "" : "   👤 " + teacher);
        expInfo.setText(infoLine);
        expInfo.setTextColor(Color.parseColor("#D4D4D8"));
        expInfo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        expInfo.setPadding(0, dp(8), 0, dp(4));
        expandedBox.addView(expInfo);

        if (!note.isEmpty()) {
            TextView noteView = new TextView(this);
            noteView.setText("📝 备注：" + note);
            noteView.setTextColor(Color.parseColor("#A1A1AA"));
            noteView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
            noteView.setPadding(0, 0, 0, dp(4));
            expandedBox.addView(noteView);
        }

        if (remainingCount > 0) {
            TextView countView = new TextView(this);
            countView.setText("📅 今日还有 " + remainingCount + " 门课");
            countView.setTextColor(Color.parseColor("#93C5FD"));
            countView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
            countView.setPadding(0, 0, 0, dp(10));
            expandedBox.addView(countView);
        }

        LinearLayout actionRow = new LinearLayout(this);
        actionRow.setOrientation(LinearLayout.HORIZONTAL);

        TextView closeActionBtn = createPillButton("知道了", "#27272A", Color.parseColor("#E4E4E7"));
        closeActionBtn.setOnClickListener(v -> dismissWithAnimation(0f, -dp(50)));
        LinearLayout.LayoutParams closeLp = new LinearLayout.LayoutParams(
            0,
            LinearLayout.LayoutParams.WRAP_CONTENT,
            1f
        );
        closeLp.rightMargin = dp(6);
        actionRow.addView(closeActionBtn, closeLp);

        TextView snoozeBtn = createPillButton("5分钟后", "#1E293B", Color.parseColor("#93C5FD"));
        snoozeBtn.setOnClickListener(v -> {
            try {
                DynamicIslandReceiver.scheduleSnooze5Minutes(this, currentExtras, currentReminderId);
            } catch (Exception ignored) {
            }
            dismissWithAnimation(0f, -dp(50));
        });
        LinearLayout.LayoutParams snoozeLp = new LinearLayout.LayoutParams(
            0,
            LinearLayout.LayoutParams.WRAP_CONTENT,
            1f
        );
        snoozeLp.rightMargin = dp(6);
        actionRow.addView(snoozeBtn, snoozeLp);

        TextView openAppBtn = createPillButton("打开课表", "#0071EC", Color.WHITE);
        openAppBtn.setOnClickListener(v -> {
            Intent launch = new Intent(this, MainActivity.class);
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(launch);
            dismissAndStop();
        });
        LinearLayout.LayoutParams openLp = new LinearLayout.LayoutParams(
            0,
            LinearLayout.LayoutParams.WRAP_CONTENT,
            1f
        );
        actionRow.addView(openAppBtn, openLp);

        expandedBox.addView(actionRow);
        rootContainer.addView(expandedBox);

        attachTouchGestures();

        rootContainer.addOnAttachStateChangeListener(new View.OnAttachStateChangeListener() {
            @Override
            public void onViewAttachedToWindow(View v) {
                adaptToDisplayCutout(v);
            }

            @Override
            public void onViewDetachedFromWindow(View v) {}
        });

        int layoutType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            : WindowManager.LayoutParams.TYPE_PHONE;

        windowParams = new WindowManager.LayoutParams(
            compactWidthPx,
            WindowManager.LayoutParams.WRAP_CONTENT,
            layoutType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT
        );
        windowParams.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        windowParams.y = topMarginPx;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            windowParams.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            windowParams.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }

        rootContainer.setScaleX(0.65f);
        rootContainer.setScaleY(0.65f);
        rootContainer.setAlpha(0f);

        try {
            windowManager.addView(rootContainer, windowParams);
            startCountdownTicker();
            rootContainer.animate()
                .scaleX(1f)
                .scaleY(1f)
                .alpha(1f)
                .setDuration(280)
                .setInterpolator(new OvershootInterpolator(1.15f))
                .start();
        } catch (Exception e) {
            stopSelf();
        }
    }

    /** 每秒刷新一次实时倒计时与上课状态 */
    private void startCountdownTicker() {
        stopCountdownTicker();
        tickerRunnable = new Runnable() {
            @Override
            public void run() {
                if (isDismissing || rootContainer == null) return;
                updateCountdownText();
                tickerHandler.postDelayed(this, 1000L);
            }
        };
        updateCountdownText();
        tickerHandler.postDelayed(tickerRunnable, 1000L);
    }

    private void stopCountdownTicker() {
        if (tickerRunnable != null) {
            tickerHandler.removeCallbacks(tickerRunnable);
            tickerRunnable = null;
        }
    }

    private void updateCountdownText() {
        if (compactBadgeView == null || expLeadPillView == null) return;
        long now = System.currentTimeMillis();

        if (classStartMillis <= 0L) {
            compactBadgeView.setText(formatShortLead(fallbackLeadLabel));
            expLeadPillView.setText(fallbackLeadLabel + "后开始");
            return;
        }

        long diffStart = classStartMillis - now;
        if (diffStart > 0) {
            long totalSec = (diffStart + 999) / 1000;
            long hours = totalSec / 3600;
            long mins = (totalSec % 3600) / 60;
            long secs = totalSec % 60;

            if (hours > 0) {
                compactBadgeView.setText(String.format("%dh%02dm", hours, mins));
                expLeadPillView.setText(String.format("距上课 %d:%02d:%02d", hours, mins, secs));
            } else {
                compactBadgeView.setText(String.format("%02d:%02d", mins, secs));
                expLeadPillView.setText(String.format("距上课 %02d:%02d", mins, secs));
            }
            compactBadgeView.setTextColor(Color.parseColor("#6EE7B7"));
            return;
        }

        // 已开课
        compactDotBg.setColor(Color.parseColor("#3B82F6"));
        expDotBg.setColor(Color.parseColor("#3B82F6"));
        if (classEndMillis > now) {
            long remainMin = Math.max(1, (classEndMillis - now + 59999) / 60000);
            compactBadgeView.setText("上课中");
            compactBadgeView.setTextColor(Color.parseColor("#93C5FD"));
            expLeadPillView.setText("上课中 · 剩" + remainMin + "m");
        } else {
            compactBadgeView.setText("已开始");
            compactBadgeView.setTextColor(Color.parseColor("#93C5FD"));
            expLeadPillView.setText("课程已开始");
        }
    }

    private void adaptToDisplayCutout(View view) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return;
        WindowInsets insets = view.getRootWindowInsets();
        if (insets == null) return;
        DisplayCutout cutout = insets.getDisplayCutout();
        if (cutout == null) return;

        int screenWidth = getResources().getDisplayMetrics().widthPixels;
        int centerX = screenWidth / 2;

        for (Rect rect : cutout.getBoundingRects()) {
            if (rect.top < dp(48) && rect.left < centerX + dp(36) && rect.right > centerX - dp(36)) {
                int cutoutW = rect.width();
                int gap = Math.max(cutoutW + dp(8), dp(26));
                LinearLayout.LayoutParams spacerLp =
                    (LinearLayout.LayoutParams) cameraSpacer.getLayoutParams();
                spacerLp.width = gap;
                cameraSpacer.setLayoutParams(spacerLp);

                int maxCompact = Math.min(screenWidth - dp(32), dp(142));
                compactWidthPx = Math.max(compactWidthPx, maxCompact);
                if (!isExpanded && windowParams != null && rootContainer.isAttachedToWindow()) {
                    windowParams.width = compactWidthPx;
                    windowManager.updateViewLayout(rootContainer, windowParams);
                }

                cutoutSafeTopPaddingPx = Math.max(0, rect.bottom - topMarginPx + dp(6));
                break;
            }
        }
    }

    private void attachTouchGestures() {
        final int touchSlop = ViewConfiguration.get(this).getScaledTouchSlop();
        rootContainer.setOnTouchListener(new View.OnTouchListener() {
            float startX;
            float startY;
            boolean dragging;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                if (isDismissing) return true;
                switch (event.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        startX = event.getRawX();
                        startY = event.getRawY();
                        dragging = false;
                        return true;

                    case MotionEvent.ACTION_MOVE:
                        float dx = event.getRawX() - startX;
                        float dy = event.getRawY() - startY;
                        if (!dragging && (Math.abs(dx) > touchSlop || Math.abs(dy) > touchSlop)) {
                            dragging = true;
                        }
                        if (dragging) {
                            rootContainer.setTranslationX(dx * 0.85f);
                            if (dy < 0) {
                                rootContainer.setTranslationY(dy * 0.7f);
                            }
                            float progress = Math.min(
                                1f,
                                Math.max(Math.abs(dx) / dp(130), Math.max(0f, -dy) / dp(70))
                            );
                            rootContainer.setAlpha(1f - progress * 0.65f);
                        }
                        return true;

                    case MotionEvent.ACTION_UP:
                    case MotionEvent.ACTION_CANCEL:
                        float finalDx = event.getRawX() - startX;
                        float finalDy = event.getRawY() - startY;
                        if (!dragging) {
                            toggleExpand();
                        } else if (Math.abs(finalDx) > dp(64)) {
                            dismissWithAnimation(finalDx > 0 ? dp(220) : -dp(220), 0f);
                        } else if (finalDy < -dp(32)) {
                            dismissWithAnimation(0f, -dp(70));
                        } else {
                            rootContainer.animate()
                                .translationX(0f)
                                .translationY(0f)
                                .alpha(1f)
                                .setDuration(200)
                                .setInterpolator(new OvershootInterpolator(1.0f))
                                .start();
                        }
                        return true;
                }
                return false;
            }
        });
    }

    private void toggleExpand() {
        if (windowParams == null || !rootContainer.isAttachedToWindow()) return;

        isExpanded = !isExpanded;
        TransitionSet set = new TransitionSet()
            .addTransition(new ChangeBounds())
            .addTransition(new Fade())
            .setDuration(240)
            .setInterpolator(new AccelerateDecelerateInterpolator());
        TransitionManager.beginDelayedTransition(rootContainer, set);

        if (isExpanded) {
            compactRow.setVisibility(View.GONE);
            expandedBox.setVisibility(View.VISIBLE);
            applyExpandedPadding();
        } else {
            expandedBox.setVisibility(View.GONE);
            compactRow.setVisibility(View.VISIBLE);
            applyCompactPadding();
        }

        int fromWidth = windowParams.width;
        int toWidth = isExpanded ? expandedWidthPx : compactWidthPx;
        float fromRadius = isExpanded ? dp(15) : dp(28);
        float toRadius = isExpanded ? dp(28) : dp(15);

        ValueAnimator animator = ValueAnimator.ofFloat(0f, 1f);
        animator.setDuration(240);
        animator.setInterpolator(new AccelerateDecelerateInterpolator());
        animator.addUpdateListener(anim -> {
            if (!rootContainer.isAttachedToWindow() || isDismissing) return;
            float f = anim.getAnimatedFraction();
            windowParams.width = Math.round(fromWidth + (toWidth - fromWidth) * f);
            bgDrawable.setCornerRadius(fromRadius + (toRadius - fromRadius) * f);
            windowManager.updateViewLayout(rootContainer, windowParams);
        });
        animator.start();
    }

    private void applyCompactPadding() {
        rootContainer.setPadding(dp(8), dp(4), dp(8), dp(4));
    }

    private void applyExpandedPadding() {
        int topPad = Math.max(dp(14), cutoutSafeTopPaddingPx);
        rootContainer.setPadding(dp(16), topPad, dp(16), dp(14));
    }

    private void startDotPulse(View dot) {
        PropertyValuesHolder sx = PropertyValuesHolder.ofFloat(View.SCALE_X, 1f, 1.35f, 1f);
        PropertyValuesHolder sy = PropertyValuesHolder.ofFloat(View.SCALE_Y, 1f, 1.35f, 1f);
        PropertyValuesHolder alpha = PropertyValuesHolder.ofFloat(View.ALPHA, 1f, 0.55f, 1f);
        pulseAnimator = ObjectAnimator.ofPropertyValuesHolder(dot, sx, sy, alpha);
        pulseAnimator.setDuration(1400);
        pulseAnimator.setRepeatCount(ValueAnimator.INFINITE);
        pulseAnimator.start();
    }

    private String formatShortLead(String leadLabel) {
        if (leadLabel == null) return "即将";
        return leadLabel.replace(" ", "").replace("小时", "h").replace("分钟", "m") + "后";
    }

    private TextView createPillButton(String label, String bgColorHex, int textColor) {
        TextView tv = new TextView(this);
        tv.setText(label);
        tv.setTextColor(textColor);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        tv.setTypeface(null, Typeface.BOLD);
        tv.setGravity(Gravity.CENTER);
        tv.setPadding(dp(12), dp(9), dp(12), dp(9));
        GradientDrawable d = new GradientDrawable();
        d.setColor(Color.parseColor(bgColorHex));
        d.setCornerRadius(dp(18));
        tv.setBackground(d);
        return tv;
    }

    private void dismissWithAnimation(float targetX, float targetY) {
        if (isDismissing || rootContainer == null) return;
        isDismissing = true;
        stopCountdownTicker();
        rootContainer.animate()
            .translationX(targetX)
            .translationY(targetY)
            .alpha(0f)
            .scaleX(0.85f)
            .scaleY(0.85f)
            .setDuration(180)
            .setListener(new AnimatorListenerAdapter() {
                @Override
                public void onAnimationEnd(Animator animation) {
                    dismissAndStop();
                }
            })
            .start();
    }

    private void playAlertSoundAndVibrate() {
        try {
            Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            Ringtone ringtone = RingtoneManager.getRingtone(getApplicationContext(), uri);
            if (ringtone != null) ringtone.play();
        } catch (Exception ignored) {
        }
        try {
            Vibrator vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (vibrator != null && vibrator.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createOneShot(180, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    vibrator.vibrate(180);
                }
            }
        } catch (Exception ignored) {
        }
    }

    private Notification buildServiceNotification() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                SERVICE_CHANNEL_ID,
                "灵动岛胶囊显示",
                NotificationManager.IMPORTANCE_LOW
            );
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null) nm.createNotificationChannel(ch);
        }

        Intent launch = new Intent(this, MainActivity.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pi = PendingIntent.getActivity(this, 1, launch, flags);

        return new NotificationCompat.Builder(this, SERVICE_CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle("课程表灵动岛展示中")
            .setContentText("滑动顶部灵动岛胶囊或点击展开可手动关闭")
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(pi)
            .build();
    }

    private void removeIslandViewOnly() {
        stopCountdownTicker();
        if (pulseAnimator != null) {
            pulseAnimator.cancel();
            pulseAnimator = null;
        }
        if (windowManager != null && rootContainer != null) {
            try {
                windowManager.removeView(rootContainer);
            } catch (Exception ignored) {
            }
            rootContainer = null;
        }
    }

    private void dismissAndStop() {
        removeIslandViewOnly();
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        removeIslandViewOnly();
    }

    private int dp(int value) {
        return Math.round(
            TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                value,
                getResources().getDisplayMetrics()
            )
        );
    }
}
