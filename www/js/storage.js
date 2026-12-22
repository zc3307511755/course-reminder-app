/**
 * 本地存储模块（v4.0）：
 * 负责课程列表（支持节次联动与自定义时间）、调休配置、学期作息与外观偏好的持久化
 */
(function (global) {
  const COURSES_KEY = 'course_reminder_courses_v1';
  const SETTINGS_KEY = 'course_reminder_settings_v1';
  const ADJUSTMENTS_KEY = 'course_reminder_adjustments_v1';
  const BG_IMAGE_KEY = 'course_reminder_bg_image_v1';

  const COURSE_COLORS = [
    '#2563EB',
    '#059669',
    '#7C3AED',
    '#D97706',
    '#DB2777',
    '#0891B2',
    '#4F46E5',
    '#DC2626',
    '#0D9488',
    '#9333EA',
  ];

  const DEFAULT_PERIOD_TIMES = [
    { period: 1, start: '08:00', end: '08:45' },
    { period: 2, start: '08:55', end: '09:40' },
    { period: 3, start: '10:00', end: '10:45' },
    { period: 4, start: '10:55', end: '11:40' },
    { period: 5, start: '14:00', end: '14:45' },
    { period: 6, start: '14:55', end: '15:40' },
    { period: 7, start: '16:00', end: '16:45' },
    { period: 8, start: '16:55', end: '17:40' },
    { period: 9, start: '19:00', end: '19:45' },
    { period: 10, start: '19:55', end: '20:40' },
    { period: 11, start: '20:50', end: '21:35' },
    { period: 12, start: '21:45', end: '22:30' },
  ];

  function getCurrentMondayIso() {
    const now = new Date();
    const day = now.getDay();
    const diffToMonday = day === 0 ? -6 : 1 - day;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);
    const y = monday.getFullYear();
    const m = String(monday.getMonth() + 1).padStart(2, '0');
    const d = String(monday.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function safeParse(raw, fallback) {
    if (!raw) return fallback;
    try {
      return JSON.parse(raw);
    } catch (err) {
      console.warn('解析本地存储失败，已使用默认值:', err);
      return fallback;
    }
  }

  function pickDefaultColor(name) {
    const str = String(name || 'course');
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = (hash * 31 + str.charCodeAt(i)) | 0;
    }
    return COURSE_COLORS[Math.abs(hash) % COURSE_COLORS.length];
  }

  function buildActiveWeeks(startWeek, endWeek, weekType) {
    const weeks = [];
    for (let w = startWeek; w <= endWeek; w++) {
      if (weekType === 'odd' && w % 2 === 0) continue;
      if (weekType === 'even' && w % 2 === 1) continue;
      weeks.push(w);
    }
    return weeks;
  }

  function parseMinutesSimple(hhmm) {
    const parts = String(hhmm || '').split(':');
    if (parts.length !== 2) return NaN;
    return Number(parts[0]) * 60 + Number(parts[1]);
  }

  /** 根据起止时间反推最匹配的节次范围，兼容旧数据迁移 */
  function inferPeriodSpanFromTimes(startTime, endTime, periodTimes) {
    const list = Array.isArray(periodTimes) && periodTimes.length > 0 ? periodTimes : DEFAULT_PERIOD_TIMES;
    const sMin = parseMinutesSimple(startTime);
    const eMin = parseMinutesSimple(endTime);
    if (!Number.isFinite(sMin) || !Number.isFinite(eMin)) {
      return { startPeriod: 1, endPeriod: 2, exactMatch: false };
    }

    let startPeriod = 1;
    let bestDiff = Infinity;
    list.forEach((p, idx) => {
      const diff = Math.abs(sMin - parseMinutesSimple(p.start));
      if (diff < bestDiff) {
        bestDiff = diff;
        startPeriod = idx + 1;
      }
    });

    let endPeriod = startPeriod;
    let bestEndDiff = Infinity;
    for (let idx = startPeriod - 1; idx < list.length; idx++) {
      const diff = Math.abs(eMin - parseMinutesSimple(list[idx].end));
      if (diff < bestEndDiff) {
        bestEndDiff = diff;
        endPeriod = idx + 1;
      }
    }

    const exactMatch = bestDiff <= 5 && bestEndDiff <= 5;
    return { startPeriod, endPeriod: Math.max(startPeriod, endPeriod), exactMatch };
  }

  function normalizeCourse(item, periodTimes) {
    const startWeek = Math.max(1, Number(item.startWeek) || 1);
    const endWeek = Math.max(startWeek, Number(item.endWeek) || 20);
    const weekType = ['all', 'odd', 'even'].includes(item.weekType) ? item.weekType : 'all';

    let activeWeeks = Array.isArray(item.activeWeeks)
      ? [...new Set(item.activeWeeks.map(Number).filter((w) => Number.isInteger(w) && w >= 1 && w <= 30))].sort(
          (a, b) => a - b
        )
      : [];
    if (activeWeeks.length === 0) {
      activeWeeks = buildActiveWeeks(startWeek, endWeek, weekType);
    }

    const list = Array.isArray(periodTimes) && periodTimes.length > 0 ? periodTimes : DEFAULT_PERIOD_TIMES;
    let startPeriod = Number(item.startPeriod);
    let endPeriod = Number(item.endPeriod);
    let useCustomTime = typeof item.useCustomTime === 'boolean' ? item.useCustomTime : null;

    if (!Number.isInteger(startPeriod) || startPeriod < 1 || startPeriod > 12 || !Number.isInteger(endPeriod) || endPeriod < startPeriod) {
      const inferred = inferPeriodSpanFromTimes(item.startTime, item.endTime, list);
      startPeriod = inferred.startPeriod;
      endPeriod = inferred.endPeriod;
      if (useCustomTime === null) {
        useCustomTime = !inferred.exactMatch;
      }
    } else if (useCustomTime === null) {
      useCustomTime = false;
    }

    let startTime = String(item.startTime || '');
    let endTime = String(item.endTime || '');
    if (!useCustomTime) {
      const p1 = list[startPeriod - 1];
      const p2 = list[endPeriod - 1] || p1;
      if (p1 && p2) {
        startTime = p1.start;
        endTime = p2.end;
      }
    }

    const rawRemind = item.remindMinutes;
    const parsedRemind =
      rawRemind === null || rawRemind === undefined || rawRemind === '' ? null : Number(rawRemind);
    const remindMinutes =
      Number.isFinite(parsedRemind) && parsedRemind > 0
        ? Math.min(240, Math.round(parsedRemind))
        : null;

    return {
      id: String(item.id),
      name: String(item.name).trim(),
      dayOfWeek: Number(item.dayOfWeek),
      startPeriod,
      endPeriod,
      useCustomTime,
      startTime,
      endTime,
      room: String(item.room || '待定').trim(),
      teacher: String(item.teacher || '').trim(),
      note: String(item.note || '').trim(),
      remindMinutes,
      color:
        typeof item.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(item.color)
          ? item.color
          : pickDefaultColor(item.name),
      startWeek: activeWeeks.length > 0 ? activeWeeks[0] : startWeek,
      endWeek: activeWeeks.length > 0 ? activeWeeks[activeWeeks.length - 1] : endWeek,
      weekType,
      activeWeeks,
    };
  }

  function loadCourses(periodTimes) {
    const list = safeParse(localStorage.getItem(COURSES_KEY), []);
    if (!Array.isArray(list)) return [];
    const pt = periodTimes || loadSettings().periodTimes;
    return list
      .filter(
        (item) =>
          item &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          Number.isInteger(Number(item.dayOfWeek)) &&
          ((typeof item.startTime === 'string' && typeof item.endTime === 'string') ||
            (Number.isInteger(Number(item.startPeriod)) && Number.isInteger(Number(item.endPeriod))))
      )
      .map((item) => normalizeCourse(item, pt));
  }

  function getNativeSyncPlugin() {
    return global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.NativeSync;
  }

  function stripBgImageJson(rawSettings) {
    if (!rawSettings) return '{}';
    const obj = safeParse(rawSettings, {});
    if (obj && typeof obj === 'object' && 'bgImage' in obj) {
      delete obj.bgImage;
      return JSON.stringify(obj);
    }
    return rawSettings;
  }

  function syncAllToNative() {
    const nativeSync = getNativeSyncPlugin();
    if (!nativeSync || typeof nativeSync.syncData !== 'function') return;
    try {
      nativeSync
        .syncData({
          coursesJson: localStorage.getItem(COURSES_KEY) || '[]',
          settingsJson: stripBgImageJson(localStorage.getItem(SETTINGS_KEY) || '{}'),
          adjustmentsJson: localStorage.getItem(ADJUSTMENTS_KEY) || '[]',
        })
        .catch(() => {});
    } catch (_) {}
  }

  async function saveBgImage(dataUrl) {
    const clean = typeof dataUrl === 'string' ? dataUrl : '';
    const nativeSync = getNativeSyncPlugin();
    // 确保 SETTINGS_KEY 不再携带大体积 base64
    const rawSettings = safeParse(localStorage.getItem(SETTINGS_KEY), null);
    if (rawSettings && typeof rawSettings === 'object' && 'bgImage' in rawSettings) {
      delete rawSettings.bgImage;
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(rawSettings));
    }

    if (nativeSync && typeof nativeSync.saveBgImage === 'function') {
      try {
        await nativeSync.saveBgImage({ dataUrl: clean });
        localStorage.removeItem(BG_IMAGE_KEY);
        return;
      } catch (err) {
        console.warn('原生保存背景图失败，回退浏览器存储:', err);
      }
    }
    try {
      if (clean) localStorage.setItem(BG_IMAGE_KEY, clean);
      else localStorage.removeItem(BG_IMAGE_KEY);
    } catch (err) {
      console.warn('保存背景图失败:', err);
    }
  }

  async function loadBgImage() {
    // 兼容旧版：如果 SETTINGS_KEY 里还残留 bgImage，自动迁移到独立存储并瘦身
    const rawSettings = safeParse(localStorage.getItem(SETTINGS_KEY), null);
    if (rawSettings && typeof rawSettings === 'object' && rawSettings.bgImage) {
      const legacy = rawSettings.bgImage;
      await saveBgImage(legacy);
      return legacy;
    }

    const nativeSync = getNativeSyncPlugin();
    if (nativeSync && typeof nativeSync.getBgImage === 'function') {
      try {
        const res = await nativeSync.getBgImage();
        if (res && typeof res.dataUrl === 'string' && res.dataUrl) {
          return res.dataUrl;
        }
      } catch (_) {}
    }
    return localStorage.getItem(BG_IMAGE_KEY) || '';
  }

  async function clearBgImage() {
    const nativeSync = getNativeSyncPlugin();
    const rawSettings = safeParse(localStorage.getItem(SETTINGS_KEY), null);
    if (rawSettings && typeof rawSettings === 'object' && 'bgImage' in rawSettings) {
      delete rawSettings.bgImage;
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(rawSettings));
    }
    localStorage.removeItem(BG_IMAGE_KEY);
    if (nativeSync && typeof nativeSync.clearBgImage === 'function') {
      try {
        await nativeSync.clearBgImage();
      } catch (_) {}
    }
  }

  async function restoreFromNativeIfNeeded() {
    const nativeSync =
      global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.NativeSync;
    if (!nativeSync || typeof nativeSync.loadBackupData !== 'function') return false;
    try {
      const hasLocalCourses = Boolean(localStorage.getItem(COURSES_KEY));
      const hasLocalSettings = Boolean(localStorage.getItem(SETTINGS_KEY));
      if (hasLocalCourses && hasLocalSettings) return false;

      const backup = await nativeSync.loadBackupData();
      let restored = false;
      if (!hasLocalCourses && backup && backup.coursesJson && backup.coursesJson !== '[]') {
        localStorage.setItem(COURSES_KEY, backup.coursesJson);
        restored = true;
      }
      if (!hasLocalSettings && backup && backup.settingsJson && backup.settingsJson !== '{}') {
        localStorage.setItem(SETTINGS_KEY, backup.settingsJson);
        restored = true;
      }
      if (!localStorage.getItem(ADJUSTMENTS_KEY) && backup && backup.adjustmentsJson && backup.adjustmentsJson !== '[]') {
        localStorage.setItem(ADJUSTMENTS_KEY, backup.adjustmentsJson);
        restored = true;
      }
      return restored;
    } catch (_) {
      return false;
    }
  }

  function saveCourses(courses, periodTimes) {
    const pt = periodTimes || loadSettings().periodTimes;
    localStorage.setItem(
      COURSES_KEY,
      JSON.stringify(courses.map((c) => normalizeCourse(c, pt)))
    );
    syncAllToNative();
  }

  function normalizePeriodTimes(rawList) {
    if (!Array.isArray(rawList) || rawList.length === 0) {
      return DEFAULT_PERIOD_TIMES.map((p) => ({ ...p }));
    }
    return DEFAULT_PERIOD_TIMES.map((def, idx) => {
      const custom = rawList[idx];
      return {
        period: def.period,
        start: custom && /^\d{2}:\d{2}$/.test(custom.start) ? custom.start : def.start,
        end: custom && /^\d{2}:\d{2}$/.test(custom.end) ? custom.end : def.end,
      };
    });
  }

  function loadSettings() {
    const saved = safeParse(localStorage.getItem(SETTINGS_KEY), {});
    const leadMinutes = Number(saved.leadMinutes);
    const dismissAfterMinutes = Number(saved.dismissAfterMinutes);
    const cardRadius = Number(saved.cardRadius);
    const cardOpacity = Number(saved.cardOpacity);
    const rowHeight = Number(saved.rowHeight);

    return {
      notificationsEnabled:
        typeof saved.notificationsEnabled === 'boolean' ? saved.notificationsEnabled : true,
      leadMinutes: Number.isFinite(leadMinutes) && leadMinutes > 0 ? leadMinutes : 60,
      dismissAfterMinutes:
        Number.isFinite(dismissAfterMinutes) && dismissAfterMinutes >= 0
          ? dismissAfterMinutes
          : 15,
      notificationStyle: saved.notificationStyle === 'standard' ? 'standard' : 'island',
      semesterStartDate:
        typeof saved.semesterStartDate === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(saved.semesterStartDate)
          ? saved.semesterStartDate
          : getCurrentMondayIso(),
      periodTimes: normalizePeriodTimes(saved.periodTimes),
      showWeekend: typeof saved.showWeekend === 'boolean' ? saved.showWeekend : true,
      showOtherWeek: typeof saved.showOtherWeek === 'boolean' ? saved.showOtherWeek : true,
      showGridLines: typeof saved.showGridLines === 'boolean' ? saved.showGridLines : true,
      showGridTeacher: typeof saved.showGridTeacher === 'boolean' ? saved.showGridTeacher : false,
      rowHeight: Number.isFinite(rowHeight) ? Math.min(72, Math.max(38, rowHeight)) : 50,
      cardRadius: Number.isFinite(cardRadius) ? Math.min(20, Math.max(4, cardRadius)) : 10,
      cardOpacity: Number.isFinite(cardOpacity) ? Math.min(100, Math.max(55, cardOpacity)) : 95,
      bgColor: typeof saved.bgColor === 'string' ? saved.bgColor : '',
      themeMode: ['auto', 'light', 'dark'].includes(saved.themeMode) ? saved.themeMode : 'auto',
      useMirrorUpdate: typeof saved.useMirrorUpdate === 'boolean' ? saved.useMirrorUpdate : true,
      totalPeriods: [4, 6, 8, 10, 12].includes(Number(saved.totalPeriods)) ? Number(saved.totalPeriods) : 12,
    };
  }

  function saveSettings(settings) {
    const clean = { ...settings };
    delete clean.bgImage;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(clean));
    syncAllToNative();
  }

  function loadAdjustments() {
    const list = safeParse(localStorage.getItem(ADJUSTMENTS_KEY), []);
    if (!Array.isArray(list)) return [];
    return list.filter(
      (a) =>
        a &&
        typeof a.id === 'string' &&
        typeof a.date === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(a.date) &&
        (a.type === 'holiday' || a.type === 'swap')
    );
  }

  function saveAdjustments(list) {
    localStorage.setItem(ADJUSTMENTS_KEY, JSON.stringify(list));
    syncAllToNative();
  }

  function createId() {
    return 'c_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  global.CourseStorage = {
    COURSE_COLORS,
    DEFAULT_PERIOD_TIMES,
    getCurrentMondayIso,
    pickDefaultColor,
    buildActiveWeeks,
    inferPeriodSpanFromTimes,
    normalizeCourse,
    loadCourses,
    saveCourses,
    loadSettings,
    saveSettings,
    loadAdjustments,
    saveAdjustments,
    saveBgImage,
    loadBgImage,
    clearBgImage,
    syncAllToNative,
    restoreFromNativeIfNeeded,
    createId,
  };
})(window);
