/**
 * 独立模块：多课表 / 多学期管理（保持与现有 CourseStorage 100% 兼容）
 * 当前激活课表的数据会实时双向镜像到主存储键，确保桌面小组件、灵动岛与备份零改动兼容
 */
(function (global) {
  const STORE_KEY = 'course_reminder_timetables_v1';
  const ACTIVE_KEY = 'course_reminder_active_timetable_id_v1';

  function readList() {
    try {
      const list = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
      return Array.isArray(list) ? list : [];
    } catch (_) {
      return [];
    }
  }

  function writeList(list) {
    localStorage.setItem(STORE_KEY, JSON.stringify(list));
  }

  function ensureInitialized(currentCourses, currentSettings, currentAdjustments) {
    let list = readList();
    let activeId = localStorage.getItem(ACTIVE_KEY) || '';
    if (list.length === 0) {
      const id = 'tt_default';
      list = [
        {
          id,
          name: '默认课表',
          courses: currentCourses || [],
          adjustments: currentAdjustments || [],
          semesterStartDate: currentSettings.semesterStartDate,
          totalPeriods: currentSettings.totalPeriods,
          periodTimes: currentSettings.periodTimes,
        },
      ];
      activeId = id;
      writeList(list);
      localStorage.setItem(ACTIVE_KEY, activeId);
    } else if (!list.some((t) => t.id === activeId)) {
      activeId = list[0].id;
      localStorage.setItem(ACTIVE_KEY, activeId);
    }
    return { list, activeId };
  }

  function snapshotActive(courses, settings, adjustments) {
    const { list, activeId } = ensureInitialized(courses, settings, adjustments);
    const updated = list.map((t) =>
      t.id === activeId
        ? {
            ...t,
            courses: courses || [],
            adjustments: adjustments || [],
            semesterStartDate: settings.semesterStartDate,
            totalPeriods: settings.totalPeriods,
            periodTimes: settings.periodTimes,
          }
        : t
    );
    writeList(updated);
    return updated;
  }

  function createTimetable(name, copyFromCurrent, courses, settings, adjustments) {
    const list = snapshotActive(courses, settings, adjustments);
    const id = 'tt_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5);
    const record = {
      id,
      name: String(name || '新课表').trim().slice(0, 20) || '新课表',
      courses: copyFromCurrent ? JSON.parse(JSON.stringify(courses || [])) : [],
      adjustments: copyFromCurrent ? JSON.parse(JSON.stringify(adjustments || [])) : [],
      semesterStartDate: settings.semesterStartDate,
      totalPeriods: settings.totalPeriods,
      periodTimes: JSON.parse(JSON.stringify(settings.periodTimes)),
    };
    list.push(record);
    writeList(list);
    return record;
  }

  function renameTimetable(id, newName) {
    const list = readList();
    const clean = String(newName || '').trim().slice(0, 20);
    if (!clean) return list;
    const updated = list.map((t) => (t.id === id ? { ...t, name: clean } : t));
    writeList(updated);
    return updated;
  }

  function deleteTimetable(id) {
    const list = readList();
    if (list.length <= 1) return { list, activeId: localStorage.getItem(ACTIVE_KEY) };
    const filtered = list.filter((t) => t.id !== id);
    writeList(filtered);
    let activeId = localStorage.getItem(ACTIVE_KEY);
    if (activeId === id) {
      activeId = filtered[0].id;
      localStorage.setItem(ACTIVE_KEY, activeId);
    }
    return { list: filtered, activeId };
  }

  function switchTimetable(targetId, curCourses, curSettings, curAdjustments) {
    const list = snapshotActive(curCourses, curSettings, curAdjustments);
    const target = list.find((t) => t.id === targetId);
    if (!target) return null;
    localStorage.setItem(ACTIVE_KEY, target.id);
    return target;
  }

  function getActiveName(courses, settings, adjustments) {
    const { list, activeId } = ensureInitialized(courses, settings, adjustments);
    const hit = list.find((t) => t.id === activeId);
    return hit ? hit.name : '默认课表';
  }

  global.TimetableManager = {
    ensureInitialized,
    snapshotActive,
    createTimetable,
    renameTimetable,
    deleteTimetable,
    switchTimetable,
    getActiveName,
    readList,
    getActiveId: () => localStorage.getItem(ACTIVE_KEY) || 'tt_default',
  };
})(window);
