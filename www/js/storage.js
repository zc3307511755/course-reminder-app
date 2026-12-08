/**
 * 本地存储模块：负责课程列表、学期设置与作息时间表的本地持久化（无需服务器）
 */
(function (global) {
  const COURSES_KEY = 'course_reminder_courses_v1';
  const SETTINGS_KEY = 'course_reminder_settings_v1';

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

  function normalizeCourse(item) {
    const startWeek = Math.max(1, Number(item.startWeek) || 1);
    const endWeek = Math.max(startWeek, Number(item.endWeek) || 20);
    const weekType = ['all', 'odd', 'even'].includes(item.weekType) ? item.weekType : 'all';
    return {
      id: String(item.id),
      name: String(item.name).trim(),
      dayOfWeek: Number(item.dayOfWeek),
      startTime: String(item.startTime),
      endTime: String(item.endTime),
      room: String(item.room || '待定').trim(),
      teacher: String(item.teacher || '').trim(),
      startWeek,
      endWeek,
      weekType,
    };
  }

  function loadCourses() {
    const list = safeParse(localStorage.getItem(COURSES_KEY), []);
    if (!Array.isArray(list)) return [];
    return list
      .filter(
        (item) =>
          item &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          Number.isInteger(Number(item.dayOfWeek)) &&
          typeof item.startTime === 'string' &&
          typeof item.endTime === 'string'
      )
      .map(normalizeCourse);
  }

  function saveCourses(courses) {
    localStorage.setItem(COURSES_KEY, JSON.stringify(courses.map(normalizeCourse)));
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
    return {
      notificationsEnabled:
        typeof saved.notificationsEnabled === 'boolean' ? saved.notificationsEnabled : true,
      leadMinutes: Number.isFinite(leadMinutes) && leadMinutes > 0 ? leadMinutes : 60,
      notificationStyle: saved.notificationStyle === 'standard' ? 'standard' : 'island',
      semesterStartDate:
        typeof saved.semesterStartDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(saved.semesterStartDate)
          ? saved.semesterStartDate
          : getCurrentMondayIso(),
      periodTimes: normalizePeriodTimes(saved.periodTimes),
    };
  }

  function saveSettings(settings) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }

  function createId() {
    return 'c_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  global.CourseStorage = {
    DEFAULT_PERIOD_TIMES,
    getCurrentMondayIso,
    loadCourses,
    saveCourses,
    loadSettings,
    saveSettings,
    createId,
  };
})(window);
