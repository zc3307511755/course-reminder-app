/**
 * 课程时间、作息联动、教学周次、调休、排程计算、ICS/CSV/文本/OCR 导入导出模块
 */
(function (root) {
  const WEEKDAY_NAMES = {
    1: '星期一',
    2: '星期二',
    3: '星期三',
    4: '星期四',
    5: '星期五',
    6: '星期六',
    7: '星期日',
  };

  const SHORT_WEEKDAY_NAMES = {
    1: '周一',
    2: '周二',
    3: '周三',
    4: '周四',
    5: '周五',
    6: '周六',
    7: '周日',
  };

  const WEEKTYPE_LABELS = {
    all: '全部周',
    odd: '单周',
    even: '双周',
  };

  function getIsoWeekday(date) {
    const day = date.getDay();
    return day === 0 ? 7 : day;
  }

  function formatIsoDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseTimeToMinutes(timeStr) {
    const parts = String(timeStr || '').split(':');
    if (parts.length !== 2) return NaN;
    const h = Number(parts[0]);
    const m = Number(parts[1]);
    if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
      return NaN;
    }
    return h * 60 + m;
  }

  function minutesToTimeStr(totalMinutes) {
    const clamped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
    const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
    const mm = String(clamped % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  /** 按高校作息规则批量生成 4/6/8/10/12 节上下课时间（支持 90 分钟大课制与 45 分钟标准制） */
  function generatePeriodTimes(options) {
    const opts = options || {};
    const totalPeriods = [4, 6, 8, 10, 12].includes(Number(opts.totalPeriods))
      ? Number(opts.totalPeriods)
      : 12;
    const morningStart = parseTimeToMinutes(opts.morningStart || '08:00');
    const afternoonStart = parseTimeToMinutes(opts.afternoonStart || '14:00');
    const eveningStart = parseTimeToMinutes(opts.eveningStart || '19:00');
    const defaultDuration = totalPeriods <= 6 ? 90 : 45;
    const defaultBreak = totalPeriods <= 6 ? 20 : 10;
    const classDuration = Math.max(20, Math.min(180, Number(opts.classDuration) || defaultDuration));
    const breakDuration = Math.max(0, Math.min(40, Number(opts.breakDuration) || defaultBreak));
    const bigBreakDuration = Math.max(breakDuration, Math.min(45, Number(opts.bigBreakDuration) || 20));

    let morningCount = 4;
    let afternoonCount = 4;
    let eveningCount = 4;
    if (totalPeriods === 4) {
      morningCount = 2;
      afternoonCount = 2;
      eveningCount = 0;
    } else if (totalPeriods === 6) {
      morningCount = 2;
      afternoonCount = 2;
      eveningCount = 2;
    } else if (totalPeriods === 8) {
      morningCount = 4;
      afternoonCount = 4;
      eveningCount = 0;
    } else if (totalPeriods === 10) {
      morningCount = 4;
      afternoonCount = 4;
      eveningCount = 2;
    }

    const result = [];
    let p = 1;
    let cursor = morningStart;
    for (let i = 0; i < morningCount; i++, p++) {
      const end = cursor + classDuration;
      result.push({ period: p, start: minutesToTimeStr(cursor), end: minutesToTimeStr(end) });
      cursor = end + (morningCount >= 4 && i === 1 ? bigBreakDuration : breakDuration);
    }
    cursor = afternoonStart;
    for (let i = 0; i < afternoonCount; i++, p++) {
      const end = cursor + classDuration;
      result.push({ period: p, start: minutesToTimeStr(cursor), end: minutesToTimeStr(end) });
      cursor = end + (afternoonCount >= 4 && i === 1 ? bigBreakDuration : breakDuration);
    }
    cursor = eveningStart;
    for (let i = 0; i < eveningCount; i++, p++) {
      const end = cursor + classDuration;
      result.push({ period: p, start: minutesToTimeStr(cursor), end: minutesToTimeStr(end) });
      cursor = end + breakDuration;
    }
    return result;
  }

  /** 根据每天总节数获取午休/晚间分隔与自适应行高（解决 4 节大课卡片过短） */
  function getGridLayoutMeta(totalPeriods, userRowHeight) {
    const tp = [4, 6, 8, 10, 12].includes(Number(totalPeriods)) ? Number(totalPeriods) : 12;
    const baseH = Number(userRowHeight) || 50;
    let morningEnd = 4;
    let afternoonEnd = 8;
    let minAutoH = 44;

    if (tp === 4) {
      morningEnd = 2;
      afternoonEnd = 0;
      minAutoH = 112;
    } else if (tp === 6) {
      morningEnd = 2;
      afternoonEnd = 4;
      minAutoH = 82;
    } else if (tp === 8) {
      morningEnd = 4;
      afternoonEnd = 0;
      minAutoH = 66;
    } else if (tp === 10) {
      morningEnd = 4;
      afternoonEnd = 8;
      minAutoH = 54;
    }

    return {
      totalPeriods: tp,
      morningEnd,
      afternoonEnd,
      rowHeight: Math.max(baseH, minAutoH),
    };
  }

  /** 根据作息表解析课程的有效上下课时间与所属节次 */
  function resolveCourseTimes(course, periodTimes) {
    const list = Array.isArray(periodTimes) ? periodTimes : [];
    const sp = Number(course.startPeriod);
    const ep = Number(course.endPeriod);
    if (!course.useCustomTime && Number.isInteger(sp) && Number.isInteger(ep) && sp >= 1 && ep >= sp && list[sp - 1]) {
      const p1 = list[sp - 1];
      const p2 = list[ep - 1] || p1;
      return {
        startTime: p1.start,
        endTime: p2.end,
        startPeriod: sp,
        endPeriod: ep,
      };
    }

    const sMin = parseTimeToMinutes(course.startTime);
    const eMin = parseTimeToMinutes(course.endTime);
    let inferredStart = 1;
    let bestDiff = Infinity;
    list.forEach((p, idx) => {
      const diff = Math.abs(sMin - parseTimeToMinutes(p.start));
      if (diff < bestDiff) {
        bestDiff = diff;
        inferredStart = idx + 1;
      }
    });
    let inferredEnd = inferredStart;
    let bestEndDiff = Infinity;
    for (let idx = inferredStart - 1; idx < list.length; idx++) {
      const diff = Math.abs(eMin - parseTimeToMinutes(list[idx].end));
      if (diff < bestEndDiff) {
        bestEndDiff = diff;
        inferredEnd = idx + 1;
      }
    }
    return {
      startTime: course.startTime,
      endTime: course.endTime,
      startPeriod: Number.isInteger(sp) && sp >= 1 ? sp : inferredStart,
      endPeriod: Number.isInteger(ep) && ep >= inferredStart ? ep : Math.max(inferredStart, inferredEnd),
    };
  }

  function formatDurationMinutes(totalMinutes) {
    const mins = Math.max(0, Math.ceil(totalMinutes));
    const hours = Math.floor(mins / 60);
    const remain = mins % 60;
    if (hours > 0 && remain > 0) return `${hours} 小时 ${remain} 分钟`;
    if (hours > 0) return `${hours} 小时`;
    if (remain === 0) return '不足 1 分钟';
    return `${remain} 分钟`;
  }

  function formatLeadLabel(leadMinutes) {
    if (leadMinutes === 60) return '1 小时';
    if (leadMinutes === 120) return '2 小时';
    return `${leadMinutes} 分钟`;
  }

  function getWeekNumber(semesterStartDate, targetDate) {
    if (!semesterStartDate || !/^\d{4}-\d{2}-\d{2}$/.test(semesterStartDate)) {
      return 1;
    }
    const [y, m, d] = semesterStartDate.split('-').map(Number);
    const startMidnight = new Date(y, m - 1, d, 0, 0, 0, 0);
    const targetMidnight = new Date(
      targetDate.getFullYear(),
      targetDate.getMonth(),
      targetDate.getDate(),
      0,
      0,
      0,
      0
    );
    const diffDays = Math.floor((targetMidnight.getTime() - startMidnight.getTime()) / 86400000);
    if (diffDays < 0) return 0;
    return Math.floor(diffDays / 7) + 1;
  }

  /** 获取某教学周周一~周日的日期数组 */
  function getDatesOfWeek(semesterStartDate, weekNum) {
    const baseStr =
      semesterStartDate && /^\d{4}-\d{2}-\d{2}$/.test(semesterStartDate)
        ? semesterStartDate
        : formatIsoDate(new Date());
    const [y, m, d] = baseStr.split('-').map(Number);
    const startMonday = new Date(y, m - 1, d, 0, 0, 0, 0);
    const dayOfStart = getIsoWeekday(startMonday);
    const alignedMonday = new Date(
      startMonday.getFullYear(),
      startMonday.getMonth(),
      startMonday.getDate() - (dayOfStart - 1) + (Math.max(1, weekNum) - 1) * 7
    );

    const days = [];
    for (let i = 0; i < 7; i++) {
      const dt = new Date(
        alignedMonday.getFullYear(),
        alignedMonday.getMonth(),
        alignedMonday.getDate() + i
      );
      days.push({
        dayOfWeek: i + 1,
        monthDay: `${dt.getMonth() + 1}/${dt.getDate()}`,
        isoDate: formatIsoDate(dt),
      });
    }
    return days;
  }

  function isCourseActiveInWeek(course, weekNum) {
    if (weekNum <= 0) return false;
    if (Array.isArray(course.activeWeeks) && course.activeWeeks.length > 0) {
      return course.activeWeeks.includes(weekNum);
    }
    const startWeek = Number(course.startWeek) || 1;
    const endWeek = Number(course.endWeek) || 20;
    if (weekNum < startWeek || weekNum > endWeek) return false;

    const weekType = course.weekType || 'all';
    if (weekType === 'odd') return weekNum % 2 === 1;
    if (weekType === 'even') return weekNum % 2 === 0;
    return true;
  }

  function formatCourseWeeksText(course) {
    const weeks =
      Array.isArray(course.activeWeeks) && course.activeWeeks.length > 0
        ? [...course.activeWeeks].sort((a, b) => a - b)
        : null;
    if (!weeks) {
      const wt =
        course.weekType && course.weekType !== 'all'
          ? `（${WEEKTYPE_LABELS[course.weekType]}）`
          : '';
      return `${course.startWeek || 1}-${course.endWeek || 20}周${wt}`;
    }

    const parts = [];
    let i = 0;
    while (i < weeks.length) {
      const start = weeks[i];
      let end = start;
      while (i + 1 < weeks.length && weeks[i + 1] === end + 1) {
        i++;
        end = weeks[i];
      }
      if (start === end) parts.push(`${start}`);
      else parts.push(`${start}-${end}`);
      i++;
    }
    const wt =
      course.weekType && course.weekType !== 'all' && weeks.length > 2
        ? `（${WEEKTYPE_LABELS[course.weekType]}）`
        : '';
    return parts.join(',') + '周' + wt;
  }

  function resolveEffectiveDayForDate(date, adjustments) {
    const iso = formatIsoDate(date);
    const list = Array.isArray(adjustments) ? adjustments : [];
    const hit = list.find((a) => a.date === iso);
    if (!hit) {
      return { weekday: getIsoWeekday(date), adjustment: null };
    }
    if (hit.type === 'holiday') {
      return { weekday: null, adjustment: hit };
    }
    if (hit.type === 'swap' && Number(hit.targetWeekday) >= 1 && Number(hit.targetWeekday) <= 7) {
      return { weekday: Number(hit.targetWeekday), adjustment: hit };
    }
    return { weekday: getIsoWeekday(date), adjustment: null };
  }

  function sortCourses(courses, periodTimes) {
    return [...courses].sort((a, b) => {
      if (Number(a.dayOfWeek) !== Number(b.dayOfWeek)) {
        return Number(a.dayOfWeek) - Number(b.dayOfWeek);
      }
      const ta = periodTimes ? resolveCourseTimes(a, periodTimes).startTime : a.startTime;
      const tb = periodTimes ? resolveCourseTimes(b, periodTimes).startTime : b.startTime;
      return parseTimeToMinutes(ta) - parseTimeToMinutes(tb);
    });
  }

  function getCourseStatus(course, now, periodTimes) {
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const resolved = periodTimes ? resolveCourseTimes(course, periodTimes) : course;
    const startMinutes = parseTimeToMinutes(resolved.startTime);
    const endMinutes = parseTimeToMinutes(resolved.endTime);

    if (nowMinutes >= endMinutes) return 'finished';
    if (nowMinutes >= startMinutes && nowMinutes < endMinutes) return 'ongoing';
    return 'upcoming';
  }

  function getTodaySummary(courses, now, semesterStartDate, adjustments, periodTimes) {
    const currentWeek = getWeekNumber(semesterStartDate, now);
    const { weekday: effectiveWeekday, adjustment } = resolveEffectiveDayForDate(now, adjustments);
    const nowSecondsTotal =
      now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

    if (effectiveWeekday === null) {
      return {
        todayWeekday: getIsoWeekday(now),
        currentWeek,
        adjustment,
        todayCourses: [],
        hero: {
          state: 'done',
          badge: `第 ${Math.max(1, currentWeek)} 周 · 假期免打扰`,
          title: '今天已设为放假停课',
          desc: adjustment && adjustment.note ? adjustment.note : '好好享受假期，今日不会触发上课提醒',
        },
      };
    }

    const todayCourses = sortCourses(
      courses
        .filter(
          (c) => Number(c.dayOfWeek) === effectiveWeekday && isCourseActiveInWeek(c, currentWeek)
        )
        .map((c) => {
          const resolved = periodTimes ? resolveCourseTimes(c, periodTimes) : c;
          return {
            ...c,
            startTime: resolved.startTime,
            endTime: resolved.endTime,
            startPeriod: resolved.startPeriod,
            endPeriod: resolved.endPeriod,
          };
        }),
      periodTimes
    ).map((course) => ({
      ...course,
      status: getCourseStatus(course, now, periodTimes),
    }));

    const swapHint =
      adjustment && adjustment.type === 'swap'
        ? `（按${WEEKDAY_NAMES[effectiveWeekday]}调休）`
        : '';

    if (todayCourses.length === 0) {
      return {
        todayWeekday: effectiveWeekday,
        currentWeek,
        adjustment,
        todayCourses: [],
        hero: {
          state: 'empty',
          badge: currentWeek > 0 ? `第 ${currentWeek} 周 · 今日无课${swapHint}` : '尚未开学',
          title: currentWeek > 0 ? '今天没有安排课程' : '当前日期早于学期开始日期',
          desc:
            currentWeek > 0
              ? '可在「周课表」点击空格子加课，或点击「导入课表」'
              : '可在「设置」中调整学期开始日期',
        },
      };
    }

    const ongoing = todayCourses.find((c) => c.status === 'ongoing');
    const nextCourse = todayCourses.find((c) => c.status === 'upcoming');

    if (nextCourse) {
      const startSeconds = parseTimeToMinutes(nextCourse.startTime) * 60;
      const diffMinutes = Math.max(1, Math.ceil((startSeconds - nowSecondsTotal) / 60));
      const countdown = formatDurationMinutes(diffMinutes);
      return {
        todayWeekday: effectiveWeekday,
        currentWeek,
        adjustment,
        todayCourses,
        hero: {
          state: 'upcoming',
          badge: ongoing
            ? `第 ${currentWeek} 周 · 正在上 ${ongoing.name}${swapHint}`
            : `第 ${currentWeek} 周 · 最近一节课${swapHint}`,
          title: `${countdown}后有课：${nextCourse.name}`,
          desc: `时间 ${nextCourse.startTime} - ${nextCourse.endTime} ｜ 教室 ${nextCourse.room}`,
        },
      };
    }

    if (ongoing) {
      const endSeconds = parseTimeToMinutes(ongoing.endTime) * 60;
      const remainMinutes = Math.max(1, Math.ceil((endSeconds - nowSecondsTotal) / 60));
      return {
        todayWeekday: effectiveWeekday,
        currentWeek,
        adjustment,
        todayCourses,
        hero: {
          state: 'ongoing',
          badge: `第 ${currentWeek} 周 · 正在上课${swapHint}`,
          title: `正在上：${ongoing.name}`,
          desc: `教室 ${ongoing.room} ｜ 距离下课还有 ${formatDurationMinutes(remainMinutes)}`,
        },
      };
    }

    return {
      todayWeekday: effectiveWeekday,
      currentWeek,
      adjustment,
      todayCourses,
      hero: {
        state: 'done',
        badge: `第 ${currentWeek} 周 · 今日完成${swapHint}`,
        title: '今天的课已经全部上完啦',
        desc: `今日共 ${todayCourses.length} 节课，好好休息`,
      },
    };
  }

  function hashToPositiveInt(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = (hash * 31 + str.charCodeAt(i)) | 0;
    }
    return Math.abs(hash) % 100000000;
  }

  function buildUpcomingNotifications(courses, settings, now, daysAhead = 7, adjustments = []) {
    if (!settings || !settings.notificationsEnabled) {
      return [];
    }

    const globalLeadMinutes = Number(settings.leadMinutes) || 60;
    const semesterStartDate = settings.semesterStartDate;
    const periodTimes = settings.periodTimes;
    const items = [];
    const seenIds = new Set();

    for (let offset = 0; offset < daysAhead; offset++) {
      const targetDate = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + offset,
        0,
        0,
        0,
        0
      );
      const { weekday: effectiveWeekday } = resolveEffectiveDayForDate(targetDate, adjustments);
      if (effectiveWeekday === null) continue;

      const targetWeekNum = getWeekNumber(semesterStartDate, targetDate);

      const dayCourses = sortCourses(
        courses
          .filter(
            (c) => Number(c.dayOfWeek) === effectiveWeekday && isCourseActiveInWeek(c, targetWeekNum)
          )
          .map((c) => {
            const resolved = periodTimes ? resolveCourseTimes(c, periodTimes) : c;
            return { ...c, startTime: resolved.startTime, endTime: resolved.endTime };
          }),
        periodTimes
      );

      const pendingToday = [];
      for (const course of dayCourses) {
        const startMins = parseTimeToMinutes(course.startTime);
        const endMins = parseTimeToMinutes(course.endTime);
        if (!Number.isFinite(startMins) || !Number.isFinite(endMins)) continue;

        const classStart = new Date(
          targetDate.getFullYear(),
          targetDate.getMonth(),
          targetDate.getDate(),
          Math.floor(startMins / 60),
          startMins % 60,
          0,
          0
        );
        const classEnd = new Date(
          targetDate.getFullYear(),
          targetDate.getMonth(),
          targetDate.getDate(),
          Math.floor(endMins / 60),
          endMins % 60,
          0,
          0
        );

        const courseLeadMinutes =
          Number(course.remindMinutes) > 0 ? Number(course.remindMinutes) : globalLeadMinutes;
        const triggerAt = new Date(classStart.getTime() - courseLeadMinutes * 60 * 1000);
        if (triggerAt.getTime() <= now.getTime()) {
          continue;
        }

        pendingToday.push({ course, classStart, classEnd, triggerAt, courseLeadMinutes });
      }

      const dateTag = `${targetDate.getFullYear()}${String(targetDate.getMonth() + 1).padStart(2, '0')}${String(targetDate.getDate()).padStart(2, '0')}`;

      pendingToday.forEach((entry, idx) => {
        const { course, classStart, classEnd, triggerAt, courseLeadMinutes } = entry;
        const leadLabel = formatLeadLabel(courseLeadMinutes);
        const remainingCount = pendingToday.length - idx;
        let id = hashToPositiveInt(`${course.id}_${dateTag}_${courseLeadMinutes}`) + 1000;
        while (seenIds.has(id)) {
          id += 1;
        }
        seenIds.add(id);

        items.push({
          id,
          courseId: course.id,
          courseName: course.name,
          startTime: course.startTime,
          endTime: course.endTime,
          room: course.room || '待定',
          teacher: course.teacher || '',
          note: course.note || '',
          leadMinutes: courseLeadMinutes,
          leadLabel,
          remainingCount,
          classStartMillis: classStart.getTime(),
          classEndMillis: classEnd.getTime(),
          title: `上课提醒：${course.name}`,
          body: `${leadLabel}后有课（${course.startTime}）｜ 教室：${course.room || '待定'}`,
          triggerAt,
        });
      });
    }

    return items.sort((a, b) => a.triggerAt.getTime() - b.triggerAt.getTime());
  }

  function buildIcsContent(courses, semesterStartDate, periodTimes) {
    if (!semesterStartDate || !/^\d{4}-\d{2}-\d{2}$/.test(semesterStartDate)) {
      return '';
    }
    const [sy, sm, sd] = semesterStartDate.split('-').map(Number);
    const pad2 = (n) => String(n).padStart(2, '0');
    const fmtDt = (d) =>
      `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}T${pad2(d.getHours())}${pad2(d.getMinutes())}00`;

    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//CourseReminder//WakeUpStyle//CN',
      'CALSCALE:GREGORIAN',
      'X-WR-CALNAME:我的课程表',
    ];

    for (const course of sortCourses(courses, periodTimes)) {
      const resolved = periodTimes ? resolveCourseTimes(course, periodTimes) : course;
      const startMins = parseTimeToMinutes(resolved.startTime);
      const endMins = parseTimeToMinutes(resolved.endTime);
      if (!Number.isFinite(startMins) || !Number.isFinite(endMins)) continue;

      const weeks =
        Array.isArray(course.activeWeeks) && course.activeWeeks.length > 0
          ? course.activeWeeks
          : [1];

      for (const weekNum of weeks) {
        const dayOffset = (weekNum - 1) * 7 + (Number(course.dayOfWeek) - 1);
        const dtStart = new Date(
          sy,
          sm - 1,
          sd + dayOffset,
          Math.floor(startMins / 60),
          startMins % 60,
          0
        );
        const dtEnd = new Date(
          sy,
          sm - 1,
          sd + dayOffset,
          Math.floor(endMins / 60),
          endMins % 60,
          0
        );
        const desc = [
          course.teacher ? `教师：${course.teacher}` : '',
          course.note ? `备注：${course.note}` : '',
          `第 ${weekNum} 周`,
        ]
          .filter(Boolean)
          .join('\\n');

        lines.push(
          'BEGIN:VEVENT',
          `UID:${course.id}_w${weekNum}@coursereminder`,
          `DTSTART:${fmtDt(dtStart)}`,
          `DTEND:${fmtDt(dtEnd)}`,
          `SUMMARY:${course.name}`,
          `LOCATION:${course.room || ''}`,
          `DESCRIPTION:${desc}`,
          'END:VEVENT'
        );
      }
    }

    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  }

  /** 生成带 UTF-8 BOM 的标准 CSV 导入模板 */
  function buildCsvTemplate() {
    return (
      '\uFEFF课程名称,星期(1-7),开始节次(或时间),结束节次(或时间),教室,教师,周次(如1-16或1-16单),备注\n' +
      '高等数学,1,1,2,教学楼A302,张老师,1-16,带教材\n' +
      '大学英语,3,08:00,09:40,B205,李老师,1-16双,带上耳机\n'
    );
  }

  /** 解析 CSV 文本行（支持引号字段、节次数字或 HH:MM 时间） */
  function parseCsvCourses(csvText, periodTimes) {
    const cleanText = String(csvText || '').replace(/^\uFEFF/, '');
    const rawLines = cleanText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (rawLines.length === 0) return [];

    const splitCsvRow = (row) => {
      const cells = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        if (ch === '"') {
          if (inQuotes && row[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if ((ch === ',' || ch === '，' || ch === '\t') && !inQuotes) {
          cells.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      cells.push(cur.trim());
      return cells;
    };

    const parsed = [];
    for (let idx = 0; idx < rawLines.length; idx++) {
      const cols = splitCsvRow(rawLines[idx]);
      if (cols.length < 4) continue;
      // 跳过表头行
      if (idx === 0 && /课程|名称|name/i.test(cols[0])) continue;

      const name = cols[0];
      if (!name) continue;
      const dayRaw = cols[1];
      const dayNum = parseWeekdayToken(dayRaw) || Math.min(7, Math.max(1, Number(dayRaw) || 1));

      const startRaw = cols[2];
      const endRaw = cols[3];
      let startPeriod = Number(startRaw);
      let endPeriod = Number(endRaw);
      let useCustomTime = false;
      let startTime = '08:00';
      let endTime = '09:40';

      if (/^\d{1,2}:\d{2}$/.test(startRaw) && /^\d{1,2}:\d{2}$/.test(endRaw)) {
        const pad = (t) => (t.length === 4 ? '0' + t : t);
        startTime = pad(startRaw);
        endTime = pad(endRaw);
        useCustomTime = true;
        startPeriod = 1;
        endPeriod = 2;
      } else {
        startPeriod = Math.min(12, Math.max(1, Number.isInteger(startPeriod) ? startPeriod : 1));
        endPeriod = Math.min(12, Math.max(startPeriod, Number.isInteger(endPeriod) ? endPeriod : startPeriod));
        const mapped = mapPeriodsToTime(startPeriod, endPeriod, periodTimes);
        startTime = mapped.startTime;
        endTime = mapped.endTime;
      }

      const room = cols[4] || '待定';
      const teacher = cols[5] || '';
      const weekInfo = extractWeekInfo((cols[6] || '1-20') + (/周/.test(cols[6] || '') ? '' : '周'));
      const note = cols[7] || '';

      parsed.push({
        name,
        dayOfWeek: dayNum,
        startPeriod,
        endPeriod,
        useCustomTime,
        startTime,
        endTime,
        room,
        teacher,
        note,
        ...weekInfo,
      });
    }
    return sortCourses(parsed, periodTimes);
  }

  /** 解析纯文本课表（按行或分隔符提取每门课） */
  function parseTextCourses(text, periodTimes) {
    const blocks = String(text || '')
      .split(/\n{2,}|(?=^(?:星期[一二三四五六日天]|周[一二三四五六日天]))/m)
      .map((s) => s.trim())
      .filter(Boolean);

    const parsed = [];
    for (const block of blocks) {
      const lines = block
        .split(/\r?\n|[,，/|]/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (lines.length === 0) continue;

      let dayOfWeek = 1;
      const remainingLines = [];
      for (const l of lines) {
        const dayHit = l.match(/(星期[一二三四五六日天]|周[一二三四五六日天])/);
        if (dayHit) {
          dayOfWeek = parseWeekdayToken(dayHit[1]) || dayOfWeek;
          const rest = l.replace(dayHit[1], '').trim();
          if (rest) remainingLines.push(rest);
        } else {
          remainingLines.push(l);
        }
      }

      const fields = extractCourseFields(remainingLines, 0, 0, 100, periodTimes);
      if (fields) {
        parsed.push({ dayOfWeek, ...fields });
      }
    }
    return sortCourses(parsed, periodTimes);
  }

  // ===== 离线 OCR 坐标聚类解析器（v4.0：左列节次 Y 轴标定 + 单元格多课拆分） =====
  function parseWeekdayToken(text) {
    const clean = String(text || '').replace(/\s+/g, '');
    const map = [
      { day: 1, re: /^(?:星期一|周一|礼拜一|Mon(?:day)?)$/i },
      { day: 2, re: /^(?:星期二|周二|礼拜二|Tue(?:sday)?)$/i },
      { day: 3, re: /^(?:星期三|周三|礼拜三|Wed(?:nesday)?)$/i },
      { day: 4, re: /^(?:星期四|周四|礼拜四|Thu(?:rsday)?)$/i },
      { day: 5, re: /^(?:星期五|周五|礼拜五|Fri(?:day)?)$/i },
      { day: 6, re: /^(?:星期六|周六|礼拜六|Sat(?:urday)?)$/i },
      { day: 7, re: /^(?:星期日|星期天|周日|周天|礼拜日|Sun(?:day)?)$/i },
    ];
    for (const item of map) {
      if (item.re.test(clean)) return item.day;
    }
    return null;
  }

  function extractWeekInfo(text) {
    let startWeek = 1;
    let endWeek = 20;
    let weekType = 'all';

    const weekMatch = text.match(/(\d{1,2})\s*[-~至到]\s*(\d{1,2})\s*周/);
    if (weekMatch) {
      startWeek = Math.max(1, Number(weekMatch[1]));
      endWeek = Math.max(startWeek, Number(weekMatch[2]));
    } else {
      const singleWeek = text.match(/第?\s*(\d{1,2})\s*周/);
      if (singleWeek) {
        startWeek = Number(singleWeek[1]);
        endWeek = startWeek;
      }
    }

    if (/单周|[\(（]\s*单\s*[\)）]/.test(text)) weekType = 'odd';
    else if (/双周|[\(（]\s*双\s*[\)）]/.test(text)) weekType = 'even';

    return { startWeek, endWeek, weekType };
  }

  function mapPeriodsToTime(startPeriod, endPeriod, periodTimes) {
    const list = Array.isArray(periodTimes) && periodTimes.length > 0 ? periodTimes : [];
    const p1 = list[startPeriod - 1];
    const p2 = list[endPeriod - 1] || p1;
    if (p1 && p2) {
      return { startTime: p1.start, endTime: p2.end };
    }
    return { startTime: '08:00', endTime: '09:40' };
  }

  /** 利用左列节次 Y 轴标定把单元格的 [top, bottom] 转为精确节次 */
  function mapYBoxToPeriods(boxTop, boxBottom, periodAnchors, bodyTop, bodyBottom) {
    if (Array.isArray(periodAnchors) && periodAnchors.length >= 2) {
      let startP = 1;
      let endP = 1;
      let bestTopDist = Infinity;
      let bestBotDist = Infinity;

      for (const anchor of periodAnchors) {
        const dTop = Math.abs(boxTop - anchor.top);
        const dBot = Math.abs(boxBottom - anchor.bottom);
        if (dTop < bestTopDist) {
          bestTopDist = dTop;
          startP = anchor.period;
        }
        if (dBot < bestBotDist) {
          bestBotDist = dBot;
          endP = anchor.period;
        }
      }
      return {
        startPeriod: startP,
        endPeriod: Math.max(startP, endP),
      };
    }

    const height = Math.max(1, bodyBottom - bodyTop);
    const centerY = (boxTop + boxBottom) / 2;
    const ratio = Math.min(0.95, Math.max(0, (centerY - bodyTop) / height));
    const slot = Math.min(5, Math.floor(ratio * 5));
    const pairStart = slot * 2 + 1;
    return { startPeriod: pairStart, endPeriod: pairStart + 1 };
  }

  function extractTimeInfo(text, boxTop, boxBottom, bodyTop, bodyBottom, periodTimes, periodAnchors) {
    const exactMatch = text.match(/(\d{1,2}:\d{2})\s*[-~至到]\s*(\d{1,2}:\d{2})/);
    if (exactMatch) {
      const pad = (t) => (t.length === 4 ? '0' + t : t);
      return {
        startTime: pad(exactMatch[1]),
        endTime: pad(exactMatch[2]),
        startPeriod: 1,
        endPeriod: 2,
        useCustomTime: true,
      };
    }

    const periodRange = text.match(/第?\s*(\d{1,2})\s*[-~至到,、]\s*(\d{1,2})\s*节/);
    if (periodRange) {
      const pStart = Math.min(12, Math.max(1, Number(periodRange[1])));
      const pEnd = Math.min(12, Math.max(pStart, Number(periodRange[2])));
      const mapped = mapPeriodsToTime(pStart, pEnd, periodTimes);
      return {
        ...mapped,
        startPeriod: pStart,
        endPeriod: pEnd,
        useCustomTime: false,
      };
    }

    const inferred = mapYBoxToPeriods(boxTop, boxBottom, periodAnchors, bodyTop, bodyBottom);
    const mapped = mapPeriodsToTime(inferred.startPeriod, inferred.endPeriod, periodTimes);
    return {
      ...mapped,
      startPeriod: inferred.startPeriod,
      endPeriod: inferred.endPeriod,
      useCustomTime: false,
    };
  }

  /** 若同一个格子里识别到多门并列/上下叠放的课（含多个“X-Y周”段落），自动拆分成多个课程片段 */
  function splitStackedCourseLines(lines) {
    const weekMarkerIndexes = [];
    lines.forEach((line, idx) => {
      if (/\d{1,2}\s*[-~至到]\s*\d{1,2}\s*周/.test(line)) {
        weekMarkerIndexes.push(idx);
      }
    });
    if (weekMarkerIndexes.length <= 1) return [lines];

    const groups = [];
    let startIdx = 0;
    for (let k = 1; k < weekMarkerIndexes.length; k++) {
      // 通常下一门课名位于第 k 个周次标记的前 1 行
      const splitAt = Math.max(startIdx + 1, weekMarkerIndexes[k] - 1);
      groups.push(lines.slice(startIdx, splitAt));
      startIdx = splitAt;
    }
    groups.push(lines.slice(startIdx));
    return groups.filter((g) => g.length > 0);
  }

  function extractCourseFields(lines, boxTop, boxBottom, bodyBottom, periodTimes, bodyTop = 0, periodAnchors = []) {
    const fullText = lines.join(' ');
    const { startWeek, endWeek, weekType } = extractWeekInfo(fullText);
    const timeInfo = extractTimeInfo(
      fullText,
      boxTop,
      boxBottom,
      bodyTop,
      bodyBottom,
      periodTimes,
      periodAnchors
    );

    let room = '';
    let teacher = '';
    const candidateNames = [];

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      if (
        /^(?:第?\d{1,2}[-~至到]?\d{0,2}节|\d{1,2}:\d{2}[-~]\d{1,2}:\d{2}|[（(]?\d{1,2}[-~]\d{1,2}周[）)]?)$/.test(
          line
        )
      ) {
        continue;
      }

      const roomMatch =
        line.match(/(?:教室|地点)[：:]\s*([^\s]+)/) ||
        line.match(/^@([^\s]+)/) ||
        line.match(
          /((?:教学楼|实验楼|综合楼|信息楼|实训楼|主楼|逸夫楼|[教实信综楼馆区])[^\s,;，；]{1,14}\d+[^\s,;，；]*)/
        ) ||
        line.match(/^([A-Za-z]-?\d{3,4}[A-Za-z]?|\d{3,4}室?)$/);

      if (!room && roomMatch) {
        room = (roomMatch[1] || roomMatch[0]).replace(/^(?:@|教室[：:]|地点[：:])/, '').trim();
        continue;
      }

      const teacherPrefix = line.match(/(?:教师|老师|任课)[：:]\s*([^\s]+)/);
      if (!teacher && teacherPrefix) {
        teacher = teacherPrefix[1].trim();
        continue;
      }

      const cleaned = line
        .replace(/[\(（]?\d{1,2}\s*[-~至到]\s*\d{1,2}\s*周[\)）]?/g, '')
        .replace(/[\(（]?\s*[单双]周?\s*[\)）]?/g, '')
        .replace(/第?\d{1,2}\s*[-~至到]\s*\d{1,2}\s*节/g, '')
        .trim();

      if (cleaned.length >= 2) {
        if (candidateNames.length > 0 && !teacher && /^[\u4e00-\u9fa5]{2,4}(?:老师)?$/.test(cleaned)) {
          teacher = cleaned;
        } else {
          candidateNames.push(cleaned);
        }
      }
    }

    const name = (candidateNames[0] || '').slice(0, 30);
    if (!name) return null;

    return {
      name,
      room: room || '待补充教室',
      teacher,
      startPeriod: timeInfo.startPeriod,
      endPeriod: timeInfo.endPeriod,
      useCustomTime: timeInfo.useCustomTime,
      startTime: timeInfo.startTime,
      endTime: timeInfo.endTime,
      startWeek,
      endWeek,
      weekType,
    };
  }

  function parseTimetableBlocks(ocrBlocks, periodTimes, imageWidth, imageHeight) {
    if (!Array.isArray(ocrBlocks) || ocrBlocks.length === 0) {
      return [];
    }

    const validBlocks = ocrBlocks
      .filter((b) => b && typeof b.text === 'string' && b.text.trim().length > 0)
      .map((b) => ({
        text: b.text.trim(),
        left: Number(b.left) || 0,
        top: Number(b.top) || 0,
        right: Number(b.right) || 0,
        bottom: Number(b.bottom) || 0,
        cx: ((Number(b.left) || 0) + (Number(b.right) || 0)) / 2,
        cy: ((Number(b.top) || 0) + (Number(b.bottom) || 0)) / 2,
        h: Math.max(12, (Number(b.bottom) || 0) - (Number(b.top) || 0)),
      }));

    if (validBlocks.length === 0) return [];

    const weekdayCols = new Map();
    let headerBottom = 0;
    for (const b of validBlocks) {
      const tokens = b.text.split(/\s+/);
      if (tokens.length === 1) {
        const day = parseWeekdayToken(tokens[0]);
        if (day) {
          weekdayCols.set(day, b.cx);
          headerBottom = Math.max(headerBottom, b.bottom);
        }
      }
    }

    const minX = Math.min(...validBlocks.map((b) => b.left));
    const maxX = Math.max(...validBlocks.map((b) => b.right), Number(imageWidth) || 1);
    const minY = headerBottom > 0 ? headerBottom + 4 : Math.min(...validBlocks.map((b) => b.top));
    const maxY = Math.max(...validBlocks.map((b) => b.bottom), Number(imageHeight) || 1);

    const colWidth = (maxX - minX) / 7;
    const colCenters = [];
    for (let d = 1; d <= 7; d++) {
      colCenters.push({
        day: d,
        cx: weekdayCols.has(d) ? weekdayCols.get(d) : minX + colWidth * (d - 0.5),
      });
    }

    // 标定左侧节次列（1..12）的 Y 坐标锚点
    const periodAnchors = [];
    for (const b of validBlocks) {
      if (b.cx < colCenters[0].cx - colWidth * 0.45 && b.top >= minY - 6) {
        const pMatch = b.text.match(/^第?\s*(\d{1,2})\s*节?$/);
        if (pMatch) {
          const pNum = Number(pMatch[1]);
          if (pNum >= 1 && pNum <= 12) {
            periodAnchors.push({ period: pNum, top: b.top, bottom: b.bottom });
          }
        }
      }
    }
    periodAnchors.sort((a, b) => a.period - b.period);

    const contentBlocks = validBlocks.filter((b) => {
      if (headerBottom > 0 && b.bottom <= headerBottom + 2) return false;
      if (parseWeekdayToken(b.text)) return false;
      if (
        /^(?:节次|时间|上午|下午|晚上|午休|\d{1,2}|第?\d{1,2}节|\d{1,2}:\d{2})$/.test(b.text) &&
        b.cx < colCenters[0].cx - colWidth * 0.45
      ) {
        return false;
      }
      return true;
    });

    const buckets = new Map();
    for (let d = 1; d <= 7; d++) buckets.set(d, []);

    for (const b of contentBlocks) {
      let bestDay = 1;
      let bestDist = Infinity;
      for (const col of colCenters) {
        const dist = Math.abs(b.cx - col.cx);
        if (dist < bestDist) {
          bestDist = dist;
          bestDay = col.day;
        }
      }
      if (bestDay === 1 && b.cx < colCenters[0].cx - colWidth * 0.55) continue;
      buckets.get(bestDay).push(b);
    }

    const parsedCourses = [];
    for (let d = 1; d <= 7; d++) {
      const list = buckets.get(d).sort((a, b) => a.top - b.top);
      const clusters = [];

      for (const block of list) {
        const last = clusters[clusters.length - 1];
        const mergeThreshold = Math.max(block.h * 2.2, (maxY - minY) * 0.045);
        if (last && block.top - last.bottom <= mergeThreshold) {
          last.blocks.push(block);
          last.bottom = Math.max(last.bottom, block.bottom);
        } else {
          clusters.push({
            top: block.top,
            bottom: block.bottom,
            blocks: [block],
          });
        }
      }

      for (const cluster of clusters) {
        const lines = cluster.blocks
          .flatMap((b) => b.text.split(/\n+/))
          .map((s) => s.trim())
          .filter(Boolean);
        const subGroups = splitStackedCourseLines(lines);
        for (const subLines of subGroups) {
          const fields = extractCourseFields(
            subLines,
            cluster.top,
            cluster.bottom,
            maxY,
            periodTimes,
            minY,
            periodAnchors
          );
          if (!fields) continue;
          parsedCourses.push({
            dayOfWeek: d,
            ...fields,
          });
        }
      }
    }

    return sortCourses(parsedCourses, periodTimes);
  }

  /** 检测某门待保存/导入课程是否与现有课程在时间与周次上冲突（非阻断） */
  function findCourseConflicts(candidate, existingCourses, periodTimes) {
    if (!candidate || !Array.isArray(existingCourses) || existingCourses.length === 0) return [];
    const candDay = Number(candidate.dayOfWeek);
    const candResolved = periodTimes ? resolveCourseTimes(candidate, periodTimes) : candidate;
    const candStart = parseTimeToMinutes(candResolved.startTime);
    const candEnd = parseTimeToMinutes(candResolved.endTime);
    if (!Number.isInteger(candDay) || !Number.isFinite(candStart) || !Number.isFinite(candEnd) || candEnd <= candStart) {
      return [];
    }

    const getWeeksSet = (c) => {
      if (Array.isArray(c.activeWeeks) && c.activeWeeks.length > 0) {
        return new Set(c.activeWeeks.map(Number));
      }
      const sw = Math.max(1, Number(c.startWeek) || 1);
      const ew = Math.max(sw, Number(c.endWeek) || 20);
      const wt = c.weekType || 'all';
      const set = new Set();
      for (let w = sw; w <= ew; w++) {
        if (wt === 'odd' && w % 2 === 0) continue;
        if (wt === 'even' && w % 2 === 1) continue;
        set.add(w);
      }
      return set;
    };

    const candWeeks = getWeeksSet(candidate);
    const conflicts = [];

    for (const other of existingCourses) {
      if (!other) continue;
      if (candidate.id && other.id && candidate.id === other.id) continue;
      if (Number(other.dayOfWeek) !== candDay) continue;

      const otherResolved = periodTimes ? resolveCourseTimes(other, periodTimes) : other;
      const otherStart = parseTimeToMinutes(otherResolved.startTime);
      const otherEnd = parseTimeToMinutes(otherResolved.endTime);
      if (!Number.isFinite(otherStart) || !Number.isFinite(otherEnd)) continue;
      if (!(candStart < otherEnd && otherStart < candEnd)) continue;

      const otherWeeks = getWeeksSet(other);
      const overlapWeeks = [];
      candWeeks.forEach((w) => {
        if (otherWeeks.has(w)) overlapWeeks.push(w);
      });
      if (overlapWeeks.length === 0) continue;

      overlapWeeks.sort((a, b) => a - b);
      conflicts.push({
        id: other.id,
        name: other.name,
        room: other.room || '待定',
        startTime: otherResolved.startTime,
        endTime: otherResolved.endTime,
        overlapWeeks,
      });
    }

    return conflicts;
  }

  const api = {
    WEEKDAY_NAMES,
    SHORT_WEEKDAY_NAMES,
    WEEKTYPE_LABELS,
    getIsoWeekday,
    formatIsoDate,
    parseTimeToMinutes,
    minutesToTimeStr,
    generatePeriodTimes,
    getGridLayoutMeta,
    resolveCourseTimes,
    findCourseConflicts,
    formatDurationMinutes,
    formatLeadLabel,
    getWeekNumber,
    getDatesOfWeek,
    isCourseActiveInWeek,
    formatCourseWeeksText,
    resolveEffectiveDayForDate,
    sortCourses,
    getCourseStatus,
    getTodaySummary,
    buildUpcomingNotifications,
    buildIcsContent,
    buildCsvTemplate,
    parseCsvCourses,
    parseTextCourses,
    mapPeriodsToTime,
    parseTimetableBlocks,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.CourseSchedule = api;
})(typeof window !== 'undefined' ? window : globalThis);
