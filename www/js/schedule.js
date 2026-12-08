/**
 * 课程时间、教学周次、排程计算与离线 OCR 课表解析模块（纯函数逻辑）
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

  const WEEKTYPE_LABELS = {
    all: '全部周',
    odd: '单周',
    even: '双周',
  };

  function getIsoWeekday(date) {
    const day = date.getDay();
    return day === 0 ? 7 : day;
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

  /** 根据学期开始日期（第 1 周周一）计算 targetDate 属于第几周 */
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
    if (diffDays < 0) return 0; // 尚未开学
    return Math.floor(diffDays / 7) + 1;
  }

  /** 判断某门课在指定周次是否需要上课 */
  function isCourseActiveInWeek(course, weekNum) {
    if (weekNum <= 0) return false;
    const startWeek = Number(course.startWeek) || 1;
    const endWeek = Number(course.endWeek) || 20;
    if (weekNum < startWeek || weekNum > endWeek) return false;

    const weekType = course.weekType || 'all';
    if (weekType === 'odd') return weekNum % 2 === 1;
    if (weekType === 'even') return weekNum % 2 === 0;
    return true;
  }

  function sortCourses(courses) {
    return [...courses].sort((a, b) => {
      if (Number(a.dayOfWeek) !== Number(b.dayOfWeek)) {
        return Number(a.dayOfWeek) - Number(b.dayOfWeek);
      }
      return parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime);
    });
  }

  function getCourseStatus(course, now) {
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const startMinutes = parseTimeToMinutes(course.startTime);
    const endMinutes = parseTimeToMinutes(course.endTime);

    if (nowMinutes >= endMinutes) return 'finished';
    if (nowMinutes >= startMinutes && nowMinutes < endMinutes) return 'ongoing';
    return 'upcoming';
  }

  /** 计算今日课表（按当前教学周过滤）及顶部倒计时摘要 */
  function getTodaySummary(courses, now, semesterStartDate) {
    const todayWeekday = getIsoWeekday(now);
    const currentWeek = getWeekNumber(semesterStartDate, now);
    const nowSecondsTotal =
      now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

    const todayCourses = sortCourses(
      courses.filter(
        (c) => Number(c.dayOfWeek) === todayWeekday && isCourseActiveInWeek(c, currentWeek)
      )
    ).map((course) => ({
      ...course,
      status: getCourseStatus(course, now),
    }));

    if (todayCourses.length === 0) {
      return {
        todayWeekday,
        currentWeek,
        todayCourses: [],
        hero: {
          state: 'empty',
          badge: currentWeek > 0 ? `第 ${currentWeek} 周 · 今日无课` : '尚未开学',
          title: currentWeek > 0 ? '今天没有安排课程' : '当前日期早于学期开始日期',
          desc:
            currentWeek > 0
              ? '点击右上角“+ 添加课程”或去“全部课程”使用图片导入'
              : '可在「提醒设置」中调整学期开始日期',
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
        todayWeekday,
        currentWeek,
        todayCourses,
        hero: {
          state: 'upcoming',
          badge: ongoing
            ? `第 ${currentWeek} 周 · 正在上 ${ongoing.name}`
            : `第 ${currentWeek} 周 · 最近一节课`,
          title: `${countdown}后有课：${nextCourse.name}`,
          desc: `时间 ${nextCourse.startTime} - ${nextCourse.endTime} ｜ 教室 ${nextCourse.room}`,
        },
      };
    }

    if (ongoing) {
      const endSeconds = parseTimeToMinutes(ongoing.endTime) * 60;
      const remainMinutes = Math.max(1, Math.ceil((endSeconds - nowSecondsTotal) / 60));
      return {
        todayWeekday,
        currentWeek,
        todayCourses,
        hero: {
          state: 'ongoing',
          badge: `第 ${currentWeek} 周 · 正在上课`,
          title: `正在上：${ongoing.name}`,
          desc: `教室 ${ongoing.room} ｜ 距离下课还有 ${formatDurationMinutes(remainMinutes)}`,
        },
      };
    }

    return {
      todayWeekday,
      currentWeek,
      todayCourses,
      hero: {
        state: 'done',
        badge: `第 ${currentWeek} 周 · 今日完成`,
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

  /**
   * 生成未来 N 天（默认 7 天）需要安排的本地通知列表（自动按教学周次与单双周过滤）
   */
  function buildUpcomingNotifications(courses, settings, now, daysAhead = 7) {
    if (!settings || !settings.notificationsEnabled) {
      return [];
    }

    const leadMinutes = Number(settings.leadMinutes) || 60;
    const leadLabel = formatLeadLabel(leadMinutes);
    const semesterStartDate = settings.semesterStartDate;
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
      const targetWeekday = getIsoWeekday(targetDate);
      const targetWeekNum = getWeekNumber(semesterStartDate, targetDate);

      for (const course of courses) {
        if (Number(course.dayOfWeek) !== targetWeekday) continue;
        if (!isCourseActiveInWeek(course, targetWeekNum)) continue;

        const startMins = parseTimeToMinutes(course.startTime);
        if (!Number.isFinite(startMins)) continue;

        const classStart = new Date(
          targetDate.getFullYear(),
          targetDate.getMonth(),
          targetDate.getDate(),
          Math.floor(startMins / 60),
          startMins % 60,
          0,
          0
        );

        const triggerAt = new Date(classStart.getTime() - leadMinutes * 60 * 1000);
        if (triggerAt.getTime() <= now.getTime()) {
          continue;
        }

        const dateTag = `${targetDate.getFullYear()}${String(targetDate.getMonth() + 1).padStart(2, '0')}${String(targetDate.getDate()).padStart(2, '0')}`;
        let id = hashToPositiveInt(`${course.id}_${dateTag}_${leadMinutes}`) + 1000;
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
          leadLabel,
          title: `上课提醒：${course.name}`,
          body: `${leadLabel}后有课（${course.startTime}）｜ 教室：${course.room || '待定'}`,
          triggerAt,
        });
      }
    }

    return items.sort((a, b) => a.triggerAt.getTime() - b.triggerAt.getTime());
  }

  /**
   * 离线 OCR 坐标聚类解析器：
   * 将 ML Kit 返回的文字块按 (x, y) 坐标对齐到星期一~星期日网格，并提取课程字段
   */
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

  function extractTimeInfo(text, centerY, bodyTop, bodyBottom, periodTimes) {
    const exactMatch = text.match(/(\d{1,2}:\d{2})\s*[-~至到]\s*(\d{1,2}:\d{2})/);
    if (exactMatch) {
      const pad = (t) => (t.length === 4 ? '0' + t : t);
      return { startTime: pad(exactMatch[1]), endTime: pad(exactMatch[2]) };
    }

    const periodRange = text.match(/第?\s*(\d{1,2})\s*[-~至到,、]\s*(\d{1,2})\s*节/);
    if (periodRange) {
      const pStart = Math.min(12, Math.max(1, Number(periodRange[1])));
      const pEnd = Math.min(12, Math.max(pStart, Number(periodRange[2])));
      return mapPeriodsToTime(pStart, pEnd, periodTimes);
    }

    // 按纵坐标位置粗略估算所属节次（假设 10~12 节纵向平铺）
    const height = Math.max(1, bodyBottom - bodyTop);
    const ratio = Math.min(0.95, Math.max(0, (centerY - bodyTop) / height));
    const slot = Math.min(5, Math.floor(ratio * 5)); // 上午两段、下午两段、晚上一段
    const pairStart = slot * 2 + 1;
    return mapPeriodsToTime(pairStart, pairStart + 1, periodTimes);
  }

  function extractCourseFields(lines, centerY, bodyTop, bodyBottom, periodTimes) {
    const fullText = lines.join(' ');
    const { startWeek, endWeek, weekType } = extractWeekInfo(fullText);
    const { startTime, endTime } = extractTimeInfo(
      fullText,
      centerY,
      bodyTop,
      bodyBottom,
      periodTimes
    );

    let room = '';
    let teacher = '';
    const candidateNames = [];

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      // 跳过纯时间/周次/节次噪声行
      if (/^(?:第?\d{1,2}[-~至到]?\d{0,2}节|\d{1,2}:\d{2}[-~]\d{1,2}:\d{2}|[（(]?\d{1,2}[-~]\d{1,2}周[）)]?)$/.test(line)) {
        continue;
      }

      // 识别教室行（常见格式：教学楼A302、教1-203、@A302、实验楼305、A302）
      const roomMatch =
        line.match(/(?:教室|地点)[：:]\s*([^\s]+)/) ||
        line.match(/^@([^\s]+)/) ||
        line.match(/((?:教学楼|实验楼|综合楼|信息楼|实训楼|主楼|逸夫楼|[教实信综楼馆区])[^\s,;，；]{1,14}\d+[^\s,;，；]*)/) ||
        line.match(/^([A-Za-z]-?\d{3,4}[A-Za-z]?|\d{3,4}室?)$/);

      if (!room && roomMatch) {
        room = (roomMatch[1] || roomMatch[0]).replace(/^(?:@|教室[：:]|地点[：:])/, '').trim();
        continue;
      }

      // 识别教师行（如 "张老师"、"教师：王明" 或 2-3 个汉字人名且已有课程名）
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
      startTime,
      endTime,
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

    // 1. 查找星期表头列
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

    // 若缺少部分星期表头，线性插值补全 1~7 列中心坐标
    const colWidth = (maxX - minX) / 7;
    const colCenters = [];
    for (let d = 1; d <= 7; d++) {
      colCenters.push({
        day: d,
        cx: weekdayCols.has(d) ? weekdayCols.get(d) : minX + colWidth * (d - 0.5),
      });
    }

    // 过滤掉表头及最左侧“第几节/时间轴”纯数字列
    const contentBlocks = validBlocks.filter((b) => {
      if (headerBottom > 0 && b.bottom <= headerBottom + 2) return false;
      if (parseWeekdayToken(b.text)) return false;
      if (/^(?:节次|时间|上午|下午|晚上|午休|\d{1,2}|第?\d{1,2}节)$/.test(b.text) && b.cx < colCenters[0].cx - colWidth * 0.45) {
        return false;
      }
      return true;
    });

    // 2. 按最近的星期列分桶，再按 Y 距离聚合成同一门课的单元格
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
      // 明显在左侧边栏外的不算课程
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
        const centerY = (cluster.top + cluster.bottom) / 2;
        const fields = extractCourseFields(lines, centerY, minY, maxY, periodTimes);
        if (!fields) continue;
        parsedCourses.push({
          dayOfWeek: d,
          ...fields,
        });
      }
    }

    return sortCourses(parsedCourses);
  }

  const api = {
    WEEKDAY_NAMES,
    WEEKTYPE_LABELS,
    getIsoWeekday,
    parseTimeToMinutes,
    formatDurationMinutes,
    formatLeadLabel,
    getWeekNumber,
    isCourseActiveInWeek,
    sortCourses,
    getCourseStatus,
    getTodaySummary,
    buildUpcomingNotifications,
    parseTimetableBlocks,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.CourseSchedule = api;
})(typeof window !== 'undefined' ? window : globalThis);
