/**
 * 本地通知与原生桥接模块：
 * 统一封装 LocalNotifications（标准通知）、DynamicIsland（灵动岛悬浮胶囊）、
 * DeviceSettings（系统设置跳转）以及 CourseOcr（离线课表识图）
 */
(function (global) {
  const LEGACY_CHANNEL_ID = 'course_reminders';
  const CHANNEL_ID = 'course_reminders_v2';
  let channelReady = false;

  function getPlugins() {
    return (global.Capacitor && global.Capacitor.Plugins) || {};
  }

  function isNativeAndroid() {
    return Boolean(
      global.Capacitor &&
        typeof global.Capacitor.isNativePlatform === 'function' &&
        global.Capacitor.isNativePlatform()
    );
  }

  async function ensureChannel() {
    const { LocalNotifications } = getPlugins();
    if (!LocalNotifications || !isNativeAndroid() || channelReady) return;

    if (typeof LocalNotifications.deleteChannel === 'function') {
      try {
        await LocalNotifications.deleteChannel({ id: LEGACY_CHANNEL_ID });
      } catch (_) {}
    }

    if (typeof LocalNotifications.createChannel === 'function') {
      try {
        await LocalNotifications.createChannel({
          id: CHANNEL_ID,
          name: '上课提醒（高优先级）',
          description: '课程开始前准时弹出上课通知（支持锁屏与横幅显示）',
          importance: 5,
          visibility: 1,
          vibration: true,
          lights: true,
          lightColor: '#2563EB',
        });
        channelReady = true;
      } catch (err) {
        console.warn('创建通知渠道失败:', err);
      }
    }
  }

  async function getPermissionState() {
    const { LocalNotifications, DeviceSettings, DynamicIsland } = getPlugins();
    if (!LocalNotifications || !isNativeAndroid()) {
      return {
        isNative: false,
        display: 'browser',
        exactAlarm: 'browser',
        overlay: true,
        batteryIgnoring: true,
      };
    }

    let display = 'prompt';
    let exactAlarm = 'granted';
    let overlay = false;
    let batteryIgnoring = true;

    try {
      const perm = await LocalNotifications.checkPermissions();
      display = perm && perm.display ? perm.display : 'prompt';
    } catch (_) {}

    if (typeof LocalNotifications.checkExactNotificationSetting === 'function') {
      try {
        const exact = await LocalNotifications.checkExactNotificationSetting();
        exactAlarm = exact && exact.exact_alarm ? exact.exact_alarm : 'denied';
      } catch (_) {}
    }

    if (DynamicIsland && typeof DynamicIsland.canDrawOverlays === 'function') {
      try {
        const res = await DynamicIsland.canDrawOverlays();
        overlay = Boolean(res && res.granted);
      } catch (_) {}
    }

    if (DeviceSettings && typeof DeviceSettings.isIgnoringBatteryOptimizations === 'function') {
      try {
        const res = await DeviceSettings.isIgnoringBatteryOptimizations();
        batteryIgnoring = Boolean(res && res.ignoring);
      } catch (_) {}
    }

    return {
      isNative: true,
      display,
      exactAlarm,
      overlay,
      batteryIgnoring,
    };
  }

  async function requestDisplayPermission() {
    const { LocalNotifications } = getPlugins();
    if (!LocalNotifications || !isNativeAndroid()) return { display: 'browser' };
    return LocalNotifications.requestPermissions();
  }

  async function openExactAlarmSettings() {
    const { LocalNotifications } = getPlugins();
    if (!LocalNotifications || !isNativeAndroid()) return { exact_alarm: 'browser' };
    if (typeof LocalNotifications.changeExactNotificationSetting === 'function') {
      return LocalNotifications.changeExactNotificationSetting();
    }
    return { exact_alarm: 'granted' };
  }

  async function requestOverlayPermission() {
    const { DynamicIsland } = getPlugins();
    if (DynamicIsland && typeof DynamicIsland.requestOverlayPermission === 'function') {
      await DynamicIsland.requestOverlayPermission();
    }
  }

  async function openSystemNotificationSettings() {
    const { DeviceSettings } = getPlugins();
    if (DeviceSettings && typeof DeviceSettings.openNotificationSettings === 'function') {
      await DeviceSettings.openNotificationSettings();
    }
  }

  async function requestIgnoreBatteryOptimizations() {
    const { DeviceSettings } = getPlugins();
    if (DeviceSettings && typeof DeviceSettings.requestIgnoreBatteryOptimizations === 'function') {
      await DeviceSettings.requestIgnoreBatteryOptimizations();
    }
  }

  /** 清空所有标准通知和灵动岛闹钟后，按最新设置重排未来 7 天提醒 */
  async function rescheduleAll(courses, settings) {
    const { LocalNotifications, DynamicIsland } = getPlugins();
    const upcoming = global.CourseSchedule.buildUpcomingNotifications(
      courses,
      settings,
      new Date(),
      7
    );

    if (!LocalNotifications || !isNativeAndroid()) {
      return { scheduledCount: upcoming.length, isNative: false };
    }

    await ensureChannel();

    if (typeof LocalNotifications.cancelAll === 'function') {
      await LocalNotifications.cancelAll();
    }
    if (DynamicIsland && typeof DynamicIsland.cancelAllReminders === 'function') {
      await DynamicIsland.cancelAllReminders();
    }

    if (!settings.notificationsEnabled || upcoming.length === 0) {
      return { scheduledCount: 0, isNative: true };
    }

    const useIsland = settings.notificationStyle === 'island' && DynamicIsland;
    if (useIsland) {
      await DynamicIsland.scheduleReminders({
        items: upcoming.map((item) => ({
          id: item.id,
          triggerAtMillis: item.triggerAt.getTime(),
          courseName: item.courseName,
          startTime: item.startTime,
          endTime: item.endTime,
          room: item.room,
          teacher: item.teacher,
          leadLabel: item.leadLabel,
          title: item.title,
          body: item.body,
        })),
      });
      return { scheduledCount: upcoming.length, isNative: true, mode: 'island' };
    }

    const perm = await getPermissionState();
    if (perm.display !== 'granted') {
      return {
        scheduledCount: 0,
        isNative: true,
        skippedReason: 'no_display_permission',
      };
    }

    await LocalNotifications.schedule({
      notifications: upcoming.map((item) => ({
        id: item.id,
        title: item.title,
        body: item.body,
        channelId: CHANNEL_ID,
        schedule: {
          at: item.triggerAt,
          allowWhileIdle: true,
        },
      })),
    });

    return { scheduledCount: upcoming.length, isNative: true, mode: 'standard' };
  }

  async function getPendingCount(settings) {
    const { LocalNotifications, DynamicIsland } = getPlugins();
    if (!isNativeAndroid()) return null;
    try {
      if (settings && settings.notificationStyle === 'island' && DynamicIsland) {
        const res = await DynamicIsland.getPendingCount();
        return res && typeof res.count === 'number' ? res.count : 0;
      }
      if (LocalNotifications) {
        const pending = await LocalNotifications.getPending();
        return pending && Array.isArray(pending.notifications) ? pending.notifications.length : 0;
      }
    } catch (_) {}
    return 0;
  }

  async function showIslandTest(delayMs) {
    const { DynamicIsland } = getPlugins();
    if (!DynamicIsland || !isNativeAndroid()) {
      return { ok: false, reason: '灵动岛悬浮窗仅在安卓真机生效' };
    }
    try {
      await DynamicIsland.showTestIsland({
        delayMs: delayMs || 0,
        courseName: '高等数学（测试）',
        startTime: '14:00',
        endTime: '15:40',
        room: '教学楼 A302',
        teacher: '张老师',
        leadLabel: delayMs > 0 ? '5 秒' : '1 小时',
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: err && err.message ? err.message : '请先开启悬浮窗权限' };
    }
  }

  async function sendTestNotification(settings) {
    if (settings && settings.notificationStyle === 'island' && isNativeAndroid()) {
      return showIslandTest(5000);
    }

    const { LocalNotifications } = getPlugins();
    const fireAt = new Date(Date.now() + 5000);

    if (!LocalNotifications || !isNativeAndroid()) {
      if ('Notification' in global) {
        const res = await Notification.requestPermission();
        if (res === 'granted') {
          setTimeout(() => {
            new Notification('上课提醒测试', {
              body: '浏览器预览：这是一条测试提醒通知',
            });
          }, 5000);
          return { ok: true, mode: 'browser' };
        }
      }
      return { ok: false, mode: 'browser' };
    }

    await ensureChannel();
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      const req = await LocalNotifications.requestPermissions();
      if (req.display !== 'granted') {
        return { ok: false, reason: '未授予通知权限，请先允许通知' };
      }
    }

    await LocalNotifications.schedule({
      notifications: [
        {
          id: 999999,
          title: '课程表提醒测试',
          body: '如果你在锁屏状态看到这条消息，说明提醒配置成功！',
          channelId: CHANNEL_ID,
          schedule: {
            at: fireAt,
            allowWhileIdle: true,
          },
        },
      ],
    });

    return { ok: true, mode: 'native' };
  }

  async function pickAndRecognizeCourseImage() {
    const { CourseOcr } = getPlugins();
    if (!CourseOcr || !isNativeAndroid()) {
      return { unsupported: true };
    }
    return CourseOcr.pickAndRecognize();
  }

  global.CourseNotifications = {
    getPermissionState,
    requestDisplayPermission,
    openExactAlarmSettings,
    requestOverlayPermission,
    openSystemNotificationSettings,
    requestIgnoreBatteryOptimizations,
    rescheduleAll,
    getPendingCount,
    showIslandTest,
    sendTestNotification,
    pickAndRecognizeCourseImage,
  };
})(window);
