/**
 * 主界面交互模块（v4.0）：
 * 1. 课程导入中心（截图离线识别 / CSV 模板导入 / 文本粘贴）+ 预览编辑与去重覆盖
 * 2. 作息时间表与课程深度联动（按节次自动随作息表更新，支持批量生成全天作息）
 * 3. 精修周课表网格（日历表头、午休/晚间分区、当前时间线、手势左右滑周与视觉定制）
 */
(function () {
  const { CourseStorage, CourseSchedule, CourseNotifications, CourseImageExporter, TimetableManager, CourseOverlapLayout, ClasslyExams, ClasslyAccount } = window;
  const ONBOARDING_KEY = 'course_reminder_onboarding_v2';

  let settings = CourseStorage.loadSettings();
  let courses = CourseStorage.loadCourses(settings.periodTimes);
  let adjustments = CourseStorage.loadAdjustments();

  let viewingWeek = Math.max(1, CourseSchedule.getWeekNumber(settings.semesterStartDate, new Date()));
  let allTabMode = 'grid'; // 'grid' | 'list'
  let pendingImportItems = [];
  let selectedColor = CourseStorage.COURSE_COLORS[0];
  let selectedWeeksSet = new Set(CourseStorage.buildActiveWeeks(1, 20, 'all'));
  let timeInputMode = 'period'; // 'period' | 'custom'
  let detailCourseId = null;
  let lastDeletedCourse = null;
  let currentBgImage = '';

  const el = {
    headerDate: document.getElementById('header-date'),
    nextBanner: document.getElementById('next-course-banner'),
    heroBadge: document.getElementById('hero-badge'),
    heroTitle: document.getElementById('hero-title'),
    heroDesc: document.getElementById('hero-desc'),
    permAlert: document.getElementById('permission-alert'),
    permAlertMsg: document.getElementById('permission-alert-msg'),
    todayCount: document.getElementById('today-count'),
    todayList: document.getElementById('today-course-list'),

    btnCurrentWeek: document.getElementById('btn-current-week'),
    btnWeekMore: document.getElementById('btn-week-more'),
    weekMoreMenu: document.getElementById('week-more-menu'),
    btnOpenTimetables: document.getElementById('btn-open-timetables'),
    btnExportPng: document.getElementById('btn-export-png'),
    examCountdownList: document.getElementById('exam-countdown-list'),
    examModal: document.getElementById('exam-modal'),
    examForm: document.getElementById('exam-form'),
    examNameInput: document.getElementById('exam-name-input'),
    examDateInput: document.getElementById('exam-date-input'),
    examRoomInput: document.getElementById('exam-room-input'),
    timetableModal: document.getElementById('timetable-modal'),
    timetableList: document.getElementById('timetable-list'),
    newTimetableName: document.getElementById('new-timetable-name'),
    btnToggleViewMode: document.getElementById('btn-toggle-view-mode'),
    weekGridWrapper: document.getElementById('week-grid-wrapper'),
    weekGridBoard: document.getElementById('week-grid-board'),
    allListWrapper: document.getElementById('all-list-wrapper'),
    allCount: document.getElementById('all-count'),
    allList: document.getElementById('all-course-list'),

    settingEnabled: document.getElementById('setting-enabled'),
    settingStyle: document.getElementById('setting-style'),
    settingLeadMinutes: document.getElementById('setting-lead-minutes'),
    settingDismissAfter: document.getElementById('setting-dismiss-after'),
    settingSemesterStart: document.getElementById('setting-semester-start'),
    semesterWeekHint: document.getElementById('semester-week-hint'),
    periodEditor: document.getElementById('period-editor'),
    adjustPanel: document.getElementById('adjust-panel'),
    adjustDate: document.getElementById('adjust-date'),
    adjustType: document.getElementById('adjust-type'),
    adjustTargetDay: document.getElementById('adjust-target-day'),
    adjustList: document.getElementById('adjust-list'),

    settingShowWeekend: document.getElementById('setting-show-weekend'),
    settingShowOtherWeek: document.getElementById('setting-show-other-week'),
    settingShowGridLines: document.getElementById('setting-show-grid-lines'),
    settingShowGridTeacher: document.getElementById('setting-show-grid-teacher'),
    settingThemeMode: document.getElementById('setting-theme-mode'),
    settingMirrorUpdate: document.getElementById('setting-mirror-update'),
    settingRowHeight: document.getElementById('setting-row-height'),
    settingCardRadius: document.getElementById('setting-card-radius'),
    settingCardOpacity: document.getElementById('setting-card-opacity'),
    rowHeightVal: document.getElementById('row-height-val'),
    radiusVal: document.getElementById('radius-val'),
    opacityVal: document.getElementById('opacity-val'),
    updateCheckStatus: document.getElementById('update-check-status'),
    updateModal: document.getElementById('update-modal'),
    updateModalTitle: document.getElementById('update-modal-title'),
    updateNotesBox: document.getElementById('update-notes-box'),
    updateProgressWrap: document.getElementById('update-progress-wrap'),
    updateProgressBar: document.getElementById('update-progress-bar'),
    updateProgressText: document.getElementById('update-progress-text'),
    btnStartUpdate: document.getElementById('btn-start-update'),

    permNotifyStatus: document.getElementById('perm-notify-status'),
    permExactStatus: document.getElementById('perm-exact-status'),
    permOverlayStatus: document.getElementById('perm-overlay-status'),
    permBatteryStatus: document.getElementById('perm-battery-status'),
    pendingNotifyStatus: document.getElementById('pending-notify-status'),

    permModal: document.getElementById('permission-modal'),
    guideNotifyStatus: document.getElementById('guide-notify-status'),
    guideExactStatus: document.getElementById('guide-exact-status'),
    guideOverlayStatus: document.getElementById('guide-overlay-status'),
    guideBatteryStatus: document.getElementById('guide-battery-status'),

    detailSheet: document.getElementById('detail-sheet-backdrop'),
    detailColorDot: document.getElementById('detail-color-dot'),
    detailName: document.getElementById('detail-name'),
    detailMetaList: document.getElementById('detail-meta-list'),

    importHubModal: document.getElementById('import-hub-modal'),
    inputImportText: document.getElementById('input-import-text'),

    importModal: document.getElementById('import-modal'),
    importSummary: document.getElementById('import-summary'),
    importMergeMode: document.getElementById('import-merge-mode'),
    rawOcrDetails: document.getElementById('raw-ocr-details'),
    importRawText: document.getElementById('import-raw-text'),
    importPreviewList: document.getElementById('import-preview-list'),

    modal: document.getElementById('course-modal'),
    modalTitle: document.getElementById('modal-title'),
    form: document.getElementById('course-form'),
    inputId: document.getElementById('course-id'),
    inputName: document.getElementById('course-name'),
    inputDay: document.getElementById('course-day'),
    btnModePeriod: document.getElementById('btn-mode-period'),
    btnModeCustom: document.getElementById('btn-mode-custom'),
    periodSelectBox: document.getElementById('period-select-box'),
    customTimeBox: document.getElementById('custom-time-box'),
    inputStartPeriod: document.getElementById('course-start-period'),
    inputEndPeriod: document.getElementById('course-end-period'),
    periodPreviewHint: document.getElementById('course-period-preview'),
    inputStart: document.getElementById('course-start'),
    inputEnd: document.getElementById('course-end'),
    inputRoom: document.getElementById('course-room'),
    inputTeacher: document.getElementById('course-teacher'),
    inputNote: document.getElementById('course-note'),
    inputRemindMinutes: document.getElementById('course-remind-minutes'),
    courseConflictWarning: document.getElementById('course-conflict-warning'),
    colorPickerRow: document.getElementById('course-color-picker'),
    weekGridPicker: document.getElementById('week-grid-picker'),
    formError: document.getElementById('form-error'),

    toast: document.getElementById('toast'),
    toastMsg: document.getElementById('toast-msg'),
    toastUndoBtn: document.getElementById('toast-undo-btn'),
  };

  let toastTimer = null;
  function showToast(msg, canUndo) {
    el.toastMsg.textContent = msg;
    el.toastUndoBtn.classList.toggle('hidden', !canUndo);
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.add('hidden');
      if (!canUndo) lastDeletedCourse = null;
    }, canUndo ? 5000 : 2600);
  }

  function escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function switchTab(tabId) {
    document.querySelectorAll('.tab-view').forEach((sec) => {
      sec.classList.toggle('active', sec.id === tabId);
    });
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabId);
    });
  }

  function renderHeaderDate(now) {
    const weekday = CourseSchedule.WEEKDAY_NAMES[CourseSchedule.getIsoWeekday(now)];
    const weekNum = CourseSchedule.getWeekNumber(settings.semesterStartDate, now);
    const weekText = weekNum > 0 ? `第 ${weekNum} 周` : '未开学';
    const month = now.getMonth() + 1;
    const day = now.getDate();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    el.headerDate.textContent = `${month}月${day}日 ${weekday} · ${weekText} · ${hh}:${mm}`;
  }

  function createCourseCardHtml(course, statusLabel) {
    const resolved = CourseSchedule.resolveCourseTimes(course, settings.periodTimes);
    const statusClass = course.status ? `status-${course.status}` : '';
    const tagHtml = statusLabel
      ? `<span class="status-tag ${course.status}">${statusLabel}</span>`
      : '';
    const periodLabel = course.useCustomTime
      ? ''
      : `（第${resolved.startPeriod}${resolved.endPeriod > resolved.startPeriod ? '-' + resolved.endPeriod : ''}节）`;
    const teacherHtml = course.teacher ? `<span>👤 ${escapeHtml(course.teacher)}</span>` : '';
    const remindBadgeHtml =
      Number(course.remindMinutes) > 0
        ? `<span>🔔 提前${escapeHtml(CourseSchedule.formatLeadLabel(Number(course.remindMinutes)))}</span>`
        : '';
    const borderStyle =
      course.status === 'ongoing'
        ? ''
        : `style="border-left-color:${escapeHtml(course.color || '#2563EB')}"`;

    return `
      <article class="course-card ${statusClass}" ${borderStyle} data-card-detail="${escapeHtml(course.id)}">
        <div class="course-main">
          <div class="course-top-row">
            <span class="course-name">${escapeHtml(course.name)}</span>
            ${tagHtml}
          </div>
          <div class="course-meta">
            <span>${escapeHtml(resolved.startTime)} - ${escapeHtml(resolved.endTime)}${escapeHtml(periodLabel)}</span>
            <span>${escapeHtml(course.room)}</span>
            ${teacherHtml}
            ${remindBadgeHtml}
          </div>
        </div>
        <span class="course-chevron" aria-hidden="true">›</span>
      </article>
    `;
  }

  function renderTodayView(now) {
    const summary = CourseSchedule.getTodaySummary(
      courses,
      now,
      settings.semesterStartDate,
      adjustments,
      settings.periodTimes
    );
    const { hero, todayCourses } = summary;

    el.nextBanner.classList.remove('is-ongoing', 'is-done');
    if (hero.state === 'ongoing') el.nextBanner.classList.add('is-ongoing');
    if (hero.state === 'done' || hero.state === 'empty') el.nextBanner.classList.add('is-done');

    el.heroBadge.textContent = hero.badge;
    el.heroTitle.textContent = hero.title;
    el.heroDesc.textContent = hero.desc;
    el.todayCount.textContent = `${todayCourses.length} 节`;
    if (ClasslyExams) {
      ClasslyExams.renderExamsSection(el.examCountdownList, now);
    }

    if (todayCourses.length === 0) {
      el.todayList.innerHTML =
        '<div class="empty-box">今天暂无课程。你可以切到「周课表」点击空格子加课，或点击「导入课表」。</div>';
      return;
    }

    const labelMap = {
      ongoing: '正在上课',
      upcoming: '未开始',
      finished: '已上完',
    };

    el.todayList.innerHTML = todayCourses
      .map((c) => createCourseCardHtml(c, labelMap[c.status]))
      .join('');
  }

  /** 把第 1-N 节映射到带动态午休/晚间分隔带的 CSS Grid 行号 */
  function periodToGridRow(period, layoutMeta) {
    const meta = layoutMeta || CourseSchedule.getGridLayoutMeta(settings.totalPeriods, settings.rowHeight);
    let row = period + 1;
    if (meta.morningEnd > 0 && period > meta.morningEnd) row += 1;
    if (meta.afternoonEnd > 0 && period > meta.afternoonEnd) row += 1;
    return row;
  }

  function getActivePeriodTimes() {
    const tp = [4, 6, 8, 10, 12].includes(Number(settings.totalPeriods)) ? Number(settings.totalPeriods) : 12;
    return settings.periodTimes.slice(0, tp);
  }

  function renderWeekGrid() {
    const now = new Date();
    const realWeek = Math.max(1, CourseSchedule.getWeekNumber(settings.semesterStartDate, now));
    const todayIso = CourseSchedule.formatIsoDate(now);
    const weekDates = CourseSchedule.getDatesOfWeek(settings.semesterStartDate, viewingWeek);
    const layoutMeta = CourseSchedule.getGridLayoutMeta(settings.totalPeriods, settings.rowHeight);
    const totalP = layoutMeta.totalPeriods;
    const rowH = layoutMeta.rowHeight;
    const activePeriods = getActivePeriodTimes();

    if (el.btnOpenTimetables && TimetableManager) {
      el.btnOpenTimetables.textContent = `切换课表（${TimetableManager.getActiveName(courses, settings, adjustments)}）`;
    }
    el.btnCurrentWeek.textContent =
      viewingWeek === realWeek ? `第 ${viewingWeek} 周（本周）` : `第 ${viewingWeek} 周（点回本周）`;

    if (currentBgImage) {
      el.weekGridWrapper.style.backgroundImage = `url("${currentBgImage}")`;
      el.weekGridWrapper.classList.add('has-bg');
    } else {
      el.weekGridWrapper.style.backgroundImage = 'none';
      el.weekGridWrapper.classList.remove('has-bg');
    }

    el.weekGridBoard.classList.toggle('no-grid-lines', !settings.showGridLines);

    const daysCount = settings.showWeekend ? 7 : 5;
    el.weekGridBoard.style.gridTemplateColumns = `38px repeat(${daysCount}, 1fr)`;

    const rowDefs = ['auto'];
    const morningDividerRow = layoutMeta.morningEnd > 0 ? layoutMeta.morningEnd + 2 : -1;
    const afternoonDividerRow =
      layoutMeta.afternoonEnd > 0
        ? layoutMeta.afternoonEnd + (layoutMeta.morningEnd > 0 ? 3 : 2)
        : -1;
    const totalGridRows =
      totalP + (morningDividerRow > 0 ? 1 : 0) + (afternoonDividerRow > 0 ? 1 : 0);
    for (let gr = 2; gr <= totalGridRows + 1; gr++) {
      if (gr === morningDividerRow || gr === afternoonDividerRow) {
        rowDefs.push('18px');
      } else {
        rowDefs.push(`${rowH}px`);
      }
    }
    el.weekGridBoard.style.gridTemplateRows = rowDefs.join(' ');

    const fragments = [];

    // 表头行：显示星期 + 对应日历日期
    fragments.push(`<div class="grid-header-cell" style="grid-column:1;grid-row:1;">节次</div>`);
    for (let d = 1; d <= daysCount; d++) {
      const dayMeta = weekDates[d - 1];
      const isToday = dayMeta && dayMeta.isoDate === todayIso;
      fragments.push(`
        <div class="grid-header-cell ${isToday ? 'is-today' : ''}" style="grid-column:${d + 1};grid-row:1;">
          <span>${CourseSchedule.SHORT_WEEKDAY_NAMES[d]}</span>
          <span class="grid-header-date">${dayMeta ? dayMeta.monthDay : ''}</span>
        </div>
      `);
    }

    if (morningDividerRow > 0) {
      fragments.push(`<div class="grid-section-divider" style="grid-row:${morningDividerRow};">午 休</div>`);
    }
    if (afternoonDividerRow > 0) {
      fragments.push(`<div class="grid-section-divider" style="grid-row:${afternoonDividerRow};">晚 间</div>`);
    }

    // 左侧作息时间列 + 空白可点击格子
    for (let p = 1; p <= totalP; p++) {
      const gridRow = periodToGridRow(p, layoutMeta);
      const pt = activePeriods[p - 1];
      fragments.push(`
        <div class="grid-time-cell" style="grid-column:1;grid-row:${gridRow};">
          <strong>${p}</strong>
          <span>${pt ? pt.start : ''}</span>
          <span>${pt ? pt.end : ''}</span>
        </div>
      `);
      for (let d = 1; d <= daysCount; d++) {
        fragments.push(
          `<div class="grid-slot-cell" data-empty-day="${d}" data-empty-period="${p}" style="grid-column:${d + 1};grid-row:${gridRow};"></div>`
        );
      }
    }

    // 过滤本周与非本周课程
    const occupied = new Set();
    const activeBlocks = [];
    const inactiveBlocks = [];

    for (const course of courses) {
      const d = Number(course.dayOfWeek);
      if (d < 1 || d > daysCount) continue;
      const resolved = CourseSchedule.resolveCourseTimes(course, activePeriods);
      const startPeriod = Math.min(totalP, Math.max(1, resolved.startPeriod));
      const endPeriod = Math.min(totalP, Math.max(startPeriod, resolved.endPeriod));
      const isActive = CourseSchedule.isCourseActiveInWeek(course, viewingWeek);
      const isOngoing =
        isActive &&
        viewingWeek === realWeek &&
        d === CourseSchedule.getIsoWeekday(now) &&
        CourseSchedule.getCourseStatus(course, now, activePeriods) === 'ongoing';

      if (isActive) {
        for (let r = startPeriod; r <= endPeriod; r++) occupied.add(`${d}-${r}`);
        activeBlocks.push({ course, startPeriod, endPeriod, isActive: true, isOngoing });
      } else if (settings.showOtherWeek) {
        inactiveBlocks.push({ course, startPeriod, endPeriod, isActive: false, isOngoing: false });
      }
    }

    const renderBlock = ({ course, startPeriod, endPeriod, isActive, isOngoing, colIndex = 0, colCount = 1 }) => {
      const col = Number(course.dayOfWeek) + 1;
      const rowStart = periodToGridRow(startPeriod, layoutMeta);
      const rowEnd = periodToGridRow(endPeriod, layoutMeta) + 1;
      const radius = settings.cardRadius || 10;
      const opacity = isActive ? (settings.cardOpacity || 95) / 100 : 0.42;
      const bg = course.color || '#007aff';
      const titlePrefix = isActive ? '' : '[非本周] ';
      const teacherHtml =
        settings.showGridTeacher && course.teacher && colCount === 1
          ? `<div class="grid-course-teacher">${escapeHtml(course.teacher)}</div>`
          : '';
      const timeHint =
        totalP <= 4 && colCount === 1
          ? `<div class="grid-course-teacher">${escapeHtml(CourseSchedule.resolveCourseTimes(course, activePeriods).startTime + '-' + CourseSchedule.resolveCourseTimes(course, activePeriods).endTime)}</div>`
          : '';
      const sideBySideStyle =
        colCount > 1
          ? `width:calc(${(100 / colCount).toFixed(2)}% - 1.5px);margin-left:calc(${((colIndex * 100) / colCount).toFixed(2)}% + ${colIndex > 0 ? 1.5 : 0}px);`
          : '';

      fragments.push(`
        <div
          class="grid-course-block ${isActive ? '' : 'is-other-week'} ${isOngoing ? 'is-ongoing-cell' : ''}"
          data-course-id="${escapeHtml(course.id)}"
          style="grid-column:${col};grid-row:${rowStart} / ${rowEnd};background-color:${escapeHtml(bg)};border-radius:${radius}px;opacity:${opacity};${sideBySideStyle}"
        >
          <div class="grid-course-title">${escapeHtml(titlePrefix + course.name)}</div>
          <div class="grid-course-room">@${escapeHtml(course.room)}</div>
          ${timeHint}
          ${teacherHtml}
        </div>
      `);
    };

    for (const blk of inactiveBlocks) {
      let conflict = false;
      for (let r = blk.startPeriod; r <= blk.endPeriod; r++) {
        if (occupied.has(`${blk.course.dayOfWeek}-${r}`)) conflict = true;
      }
      if (!conflict) renderBlock(blk);
    }
    const laidOutActive =
      CourseOverlapLayout && typeof CourseOverlapLayout.computeOverlapLayout === 'function'
        ? CourseOverlapLayout.computeOverlapLayout(activeBlocks)
        : activeBlocks;
    for (const blk of laidOutActive) {
      renderBlock(blk);
    }

    // 今日当前时间指示线
    const todayIndex = weekDates.findIndex((d) => d.isoDate === todayIso);
    if (todayIndex >= 0 && todayIndex < daysCount) {
      const nowMins = now.getHours() * 60 + now.getMinutes();
      for (let p = 1; p <= totalP; p++) {
        const pt = activePeriods[p - 1];
        if (!pt) continue;
        const sMin = CourseSchedule.parseTimeToMinutes(pt.start);
        const eMin = CourseSchedule.parseTimeToMinutes(pt.end);
        if (nowMins >= sMin && nowMins <= eMin) {
          const offsetPx = Math.round(((nowMins - sMin) / Math.max(1, eMin - sMin)) * rowH);
          fragments.push(
            `<div class="grid-now-line" style="grid-column:${todayIndex + 2};grid-row:${periodToGridRow(p, layoutMeta)};margin-top:${offsetPx}px;"></div>`
          );
          break;
        }
      }
    }

    el.weekGridBoard.innerHTML = fragments.join('');
  }

  function renderAllCoursesListView() {
    const sorted = CourseSchedule.sortCourses(courses, settings.periodTimes);
    el.allCount.textContent = `${sorted.length} 门`;

    if (sorted.length === 0) {
      el.allList.innerHTML =
        '<div class="empty-box">还没有课程。你可以点击右上角「+ 添加课程」，或点击上方「导入课表」。</div>';
      return;
    }

    const groups = new Map();
    for (let d = 1; d <= 7; d++) groups.set(d, []);
    for (const c of sorted) {
      groups.get(Number(c.dayOfWeek)).push(c);
    }

    const htmlParts = [];
    for (let d = 1; d <= 7; d++) {
      const list = groups.get(d);
      if (list.length === 0) continue;
      htmlParts.push(`
        <section>
          <h3 class="day-group-title">${CourseSchedule.WEEKDAY_NAMES[d]}（${list.length} 节）</h3>
          <div class="course-list">
            ${list.map((c) => createCourseCardHtml(c, '')).join('')}
          </div>
        </section>
      `);
    }

    el.allList.innerHTML = htmlParts.join('');
  }

  function renderAdjustmentsList() {
    if (adjustments.length === 0) {
      el.adjustList.innerHTML = '<div class="setting-hint">暂无调休/放假记录</div>';
      return;
    }
    el.adjustList.innerHTML = adjustments
      .map((item) => {
        const label =
          item.type === 'holiday'
            ? `${item.date} · 放假停课`
            : `${item.date} · 调休补 ${CourseSchedule.WEEKDAY_NAMES[item.targetWeekday]}`;
        return `
          <div class="adjust-item">
            <span>${escapeHtml(label)}</span>
            <button class="btn-chip danger" type="button" data-remove-adjust="${escapeHtml(item.id)}">删除</button>
          </div>
        `;
      })
      .join('');
  }

  function renderPeriodEditor() {
    const tp = [4, 6, 8, 10, 12].includes(Number(settings.totalPeriods)) ? Number(settings.totalPeriods) : 12;
    const activePeriods = getActivePeriodTimes();
    const afternoonStartDefault = tp <= 6 ? (activePeriods[2] ? activePeriods[2].start : '14:00') : (activePeriods[4] ? activePeriods[4].start : '14:00');
    const eveningStartDefault = (settings.periodTimes[8] && settings.periodTimes[8].start) || '19:00';
    const classMinDefault = tp <= 6 ? 90 : 45;
    const breakMinDefault = tp <= 6 ? 20 : 10;

    const batchHtml = `
      <div class="period-batch-box">
        <div class="setting-label">一键切换常用高校节次制度</div>
        <div class="week-quick-btns" style="flex-wrap:wrap;margin:4px 0 6px;">
          <button type="button" class="btn-chip ${tp === 4 ? 'btn-outline-sm' : ''}" data-preset-periods="4">4节大课(90分)</button>
          <button type="button" class="btn-chip ${tp === 8 ? 'btn-outline-sm' : ''}" data-preset-periods="8">8节标准(45分)</button>
          <button type="button" class="btn-chip ${tp === 12 ? 'btn-outline-sm' : ''}" data-preset-periods="12">12节完整(45分)</button>
        </div>
        <div class="period-batch-grid">
          <label>每天总节数
            <select id="batch-total-periods" class="import-input">
              <option value="4" ${tp === 4 ? 'selected' : ''}>4节</option>
              <option value="6" ${tp === 6 ? 'selected' : ''}>6节</option>
              <option value="8" ${tp === 8 ? 'selected' : ''}>8节</option>
              <option value="10" ${tp === 10 ? 'selected' : ''}>10节</option>
              <option value="12" ${tp === 12 ? 'selected' : ''}>12节</option>
            </select>
          </label>
          <label>上午开课<input id="batch-morning" type="time" value="${escapeHtml(activePeriods[0] ? activePeriods[0].start : '08:00')}" /></label>
          <label>下午开课<input id="batch-afternoon" type="time" value="${escapeHtml(afternoonStartDefault)}" /></label>
          <label>晚上开课<input id="batch-evening" type="time" value="${escapeHtml(eveningStartDefault)}" /></label>
          <label>单节(分钟)<input id="batch-class-min" type="number" min="20" max="180" value="${classMinDefault}" /></label>
          <label>课间(分钟)<input id="batch-break-min" type="number" min="0" max="40" value="${breakMinDefault}" /></label>
        </div>
        <button id="btn-generate-periods" class="btn-outline-sm" type="button">按以上规则生成并同步全部课程</button>
      </div>
    `;

    const rows = activePeriods
      .map(
        (p, idx) => `
      <div class="period-row">
        <span>第 ${p.period} 节</span>
        <input type="time" data-period-idx="${idx}" data-field="start" value="${escapeHtml(p.start)}" />
        <span>-</span>
        <input type="time" data-period-idx="${idx}" data-field="end" value="${escapeHtml(p.end)}" />
      </div>
    `
      )
      .join('');

    el.periodEditor.innerHTML =
      batchHtml +
      rows +
      '<button id="btn-save-periods" class="btn-primary" type="button">保存作息并同步课表</button>';

    const applyUpdatedPeriods = async (updatedPeriods, newTotal, msg) => {
      settings.totalPeriods = newTotal;
      // 保留完整 12 节槽位以便随时切回，前 newTotal 项使用最新时间
      const merged = CourseStorage.DEFAULT_PERIOD_TIMES.map((def, idx) =>
        updatedPeriods[idx] ? { period: idx + 1, start: updatedPeriods[idx].start, end: updatedPeriods[idx].end } : { ...def }
      );
      settings.periodTimes = merged;
      CourseStorage.saveSettings(settings);
      courses = courses.map((c) => CourseStorage.normalizeCourse(c, getActivePeriodTimes()));
      CourseStorage.saveCourses(courses, getActivePeriodTimes());
      renderPeriodEditor();
      populateModalPeriodSelects();
      renderAllViews();
      await syncNotificationsAndUI(false);
      showToast(msg);
    };

    el.periodEditor.querySelectorAll('[data-preset-periods]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const count = Number(btn.dataset.presetPeriods);
        const generated = CourseSchedule.generatePeriodTimes({
          totalPeriods: count,
          morningStart: '08:00',
          afternoonStart: '14:00',
          eveningStart: '19:00',
          classDuration: count <= 6 ? 90 : 45,
          breakDuration: count <= 6 ? 20 : 10,
          bigBreakDuration: 20,
        });
        await applyUpdatedPeriods(
          generated,
          count,
          `已切换为 ${count} 节制并自动调整网格高度`
        );
      });
    });

    document.getElementById('btn-generate-periods').addEventListener('click', async () => {
      const count = Number(document.getElementById('batch-total-periods').value) || 12;
      const generated = CourseSchedule.generatePeriodTimes({
        totalPeriods: count,
        morningStart: document.getElementById('batch-morning').value,
        afternoonStart: document.getElementById('batch-afternoon').value,
        eveningStart: document.getElementById('batch-evening').value,
        classDuration: Number(document.getElementById('batch-class-min').value),
        breakDuration: Number(document.getElementById('batch-break-min').value),
        bigBreakDuration: 20,
      });
      await applyUpdatedPeriods(generated, count, `已生成 ${count} 节作息表并同步全部课程`);
    });

    document.getElementById('btn-save-periods').addEventListener('click', async () => {
      const inputs = el.periodEditor.querySelectorAll('input[data-period-idx]');
      const updated = activePeriods.map((p) => ({ ...p }));
      inputs.forEach((inp) => {
        const idx = Number(inp.dataset.periodIdx);
        const field = inp.dataset.field;
        if (updated[idx] && inp.value) {
          updated[idx][field] = inp.value;
        }
      });
      await applyUpdatedPeriods(updated, tp, '学校作息表已保存，关联课程与提醒已同步');
    });
  }

  function renderSettingsControls() {
    el.settingEnabled.checked = settings.notificationsEnabled;
    el.settingStyle.value = settings.notificationStyle;
    el.settingLeadMinutes.value = String(settings.leadMinutes);
    el.settingDismissAfter.value = String(settings.dismissAfterMinutes);
    el.settingSemesterStart.value = settings.semesterStartDate;
    el.settingShowWeekend.checked = settings.showWeekend;
    el.settingShowOtherWeek.checked = settings.showOtherWeek;
    el.settingShowGridLines.checked = settings.showGridLines;
    el.settingShowGridTeacher.checked = settings.showGridTeacher;
    el.settingThemeMode.value = settings.themeMode || 'auto';
    el.settingMirrorUpdate.checked = settings.useMirrorUpdate !== false;
    el.settingRowHeight.value = String(settings.rowHeight);
    el.settingCardRadius.value = String(settings.cardRadius);
    el.settingCardOpacity.value = String(settings.cardOpacity);
    el.rowHeightVal.textContent = String(settings.rowHeight);
    el.radiusVal.textContent = String(settings.cardRadius);
    el.opacityVal.textContent = String(settings.cardOpacity);

    const summaryNotify = document.getElementById('summary-notify-val');
    if (summaryNotify) {
      summaryNotify.textContent = settings.notificationsEnabled ? '已开启' : '已关闭';
    }
    const summaryTheme = document.getElementById('summary-theme-val');
    if (summaryTheme) {
      const themeMap = { auto: '跟随系统', light: '浅色', dark: '深色' };
      summaryTheme.textContent = themeMap[settings.themeMode || 'auto'] || '跟随系统';
    }
    const currentWeek = CourseSchedule.getWeekNumber(settings.semesterStartDate, new Date());
    el.semesterWeekHint.textContent =
      currentWeek > 0
        ? `当前按此日期计算为：第 ${currentWeek} 周`
        : '当前日期早于学期开始日期（尚未开学）';
    renderAdjustmentsList();
  }

  async function refreshPermissionUI() {
    const perm = await CourseNotifications.getPermissionState();
    const pendingCount = await CourseNotifications.getPendingCount(settings);

    if (!perm.isNative) {
      el.permNotifyStatus.textContent = '电脑浏览器预览模式';
      el.permExactStatus.textContent = '仅安卓真机需要检查';
      el.permOverlayStatus.textContent = '仅安卓真机需要检查';
      el.permBatteryStatus.textContent = '仅安卓真机需要检查';
      el.pendingNotifyStatus.textContent = '浏览器预览模式';
      el.permAlert.classList.add('hidden');
      return perm;
    }

    const notifyOk = perm.display === 'granted';
    const exactOk = perm.exactAlarm === 'granted';
    const overlayOk = Boolean(perm.overlay);
    const batteryOk = Boolean(perm.batteryIgnoring);
    const needOverlay = settings.notificationStyle === 'island';

    el.permNotifyStatus.textContent = notifyOk ? '已开启' : '未开启（点击右侧授权）';
    el.permNotifyStatus.className = `perm-status ${notifyOk ? 'ok' : 'warn'}`;

    el.permExactStatus.textContent = exactOk ? '已开启' : '未开启（锁屏准时提醒必需）';
    el.permExactStatus.className = `perm-status ${exactOk ? 'ok' : 'warn'}`;

    el.permOverlayStatus.textContent = overlayOk
      ? '已开启（可弹出灵动岛胶囊）'
      : '未开启（选择灵动岛样式时必需）';
    el.permOverlayStatus.className = `perm-status ${overlayOk ? 'ok' : 'warn'}`;

    el.permBatteryStatus.textContent = batteryOk
      ? '已允许后台无限制运行'
      : '未关闭电池优化（建议开启防杀后台）';
    el.permBatteryStatus.className = `perm-status ${batteryOk ? 'ok' : 'warn'}`;

    el.guideNotifyStatus.textContent = notifyOk ? '已授权' : '未授权（点击右侧授权）';
    el.guideNotifyStatus.className = `perm-status ${notifyOk ? 'ok' : 'warn'}`;

    el.guideExactStatus.textContent = exactOk ? '已开启' : '未开启（准时触发必需）';
    el.guideExactStatus.className = `perm-status ${exactOk ? 'ok' : 'warn'}`;

    el.guideOverlayStatus.textContent = overlayOk ? '已开启' : '未开启（灵动岛悬浮胶囊必需）';
    el.guideOverlayStatus.className = `perm-status ${overlayOk ? 'ok' : 'warn'}`;

    el.guideBatteryStatus.textContent = batteryOk ? '已开启' : '未开启（建议点击右侧开启）';
    el.guideBatteryStatus.className = `perm-status ${batteryOk ? 'ok' : 'warn'}`;

    el.pendingNotifyStatus.textContent =
      pendingCount === null ? '未知' : `${pendingCount} 条待触发（未来 7 天）`;

    if (settings.notificationsEnabled && (!notifyOk || !exactOk || (needOverlay && !overlayOk))) {
      const missing = [];
      if (!notifyOk) missing.push('通知权限');
      if (!exactOk) missing.push('精确闹钟');
      if (needOverlay && !overlayOk) missing.push('悬浮窗(灵动岛)');
      el.permAlertMsg.textContent = `缺少：${missing.join('、')}，请点击右侧打开权限向导。`;
      el.permAlert.classList.remove('hidden');
    } else {
      el.permAlert.classList.add('hidden');
    }

    return perm;
  }

  function openPermissionModal() {
    el.permModal.classList.remove('hidden');
    refreshPermissionUI();
  }

  function closePermissionModal(markDone) {
    el.permModal.classList.add('hidden');
    if (markDone) {
      localStorage.setItem(ONBOARDING_KEY, '1');
    }
  }

  function renderAllViews() {
    const now = new Date();
    renderHeaderDate(now);
    renderTodayView(now);
    renderWeekGrid();
    renderAllCoursesListView();
    renderSettingsControls();
  }

  async function syncNotificationsAndUI(showMsg) {
    try {
      const res = await CourseNotifications.rescheduleAll(courses, settings, adjustments);
      await refreshPermissionUI();
      if (showMsg) {
        if (!settings.notificationsEnabled) {
          showToast('已关闭上课提醒');
        } else if (res.skippedReason === 'no_display_permission') {
          showToast('已保存，请先开启通知权限');
        } else {
          const styleText = settings.notificationStyle === 'island' ? '灵动岛' : '系统通知';
          showToast(`已更新未来 7 天共 ${res.scheduledCount} 条${styleText}提醒`);
        }
      }
    } catch (err) {
      console.error('重排通知失败:', err);
      showToast('通知安排失败，请检查权限设置');
    }
  }

  function populateModalPeriodSelects() {
    const activePeriods = getActivePeriodTimes();
    const optsStart = activePeriods
      .map((p) => `<option value="${p.period}">第 ${p.period} 节起 (${p.start})</option>`)
      .join('');
    const optsEnd = activePeriods
      .map((p) => `<option value="${p.period}">到第 ${p.period} 节 (${p.end})</option>`)
      .join('');
    const maxP = activePeriods.length;
    const prevS = String(Math.min(maxP, Math.max(1, Number(el.inputStartPeriod.value) || 1)));
    const prevE = String(Math.min(maxP, Math.max(Number(prevS), Number(el.inputEndPeriod.value) || (maxP <= 4 ? Number(prevS) : 2))));
    el.inputStartPeriod.innerHTML = optsStart;
    el.inputEndPeriod.innerHTML = optsEnd;
    el.inputStartPeriod.value = prevS;
    el.inputEndPeriod.value = prevE;
    updatePeriodPreviewHint();
  }

  function updatePeriodPreviewHint() {
    const sp = Number(el.inputStartPeriod.value) || 1;
    let ep = Number(el.inputEndPeriod.value) || sp;
    if (ep < sp) {
      ep = sp;
      el.inputEndPeriod.value = String(sp);
    }
    const mapped = CourseSchedule.mapPeriodsToTime(sp, ep, settings.periodTimes);
    el.periodPreviewHint.textContent = `随作息表联动时间：${mapped.startTime} - ${mapped.endTime}`;
    el.inputStart.value = mapped.startTime;
    el.inputEnd.value = mapped.endTime;
    updateCourseConflictWarning();
  }

  function updateCourseConflictWarning() {
    if (!el.courseConflictWarning) return;
    const id = el.inputId.value.trim();
    const dayOfWeek = Number(el.inputDay.value);
    const useCustomTime = timeInputMode === 'custom';
    const startPeriod = Number(el.inputStartPeriod.value) || 1;
    const endPeriod = Math.max(startPeriod, Number(el.inputEndPeriod.value) || startPeriod);
    let startTime = el.inputStart.value;
    let endTime = el.inputEnd.value;
    if (!useCustomTime) {
      const mapped = CourseSchedule.mapPeriodsToTime(startPeriod, endPeriod, settings.periodTimes);
      startTime = mapped.startTime;
      endTime = mapped.endTime;
    }
    const activeWeeks = [...selectedWeeksSet].sort((a, b) => a - b);
    if (!startTime || !endTime || activeWeeks.length === 0) {
      el.courseConflictWarning.classList.add('hidden');
      return;
    }
    const conflicts = CourseSchedule.findCourseConflicts(
      { id: id || null, dayOfWeek, startPeriod, endPeriod, useCustomTime, startTime, endTime, activeWeeks },
      courses,
      settings.periodTimes
    );
    if (conflicts.length === 0) {
      el.courseConflictWarning.classList.add('hidden');
      el.courseConflictWarning.textContent = '';
      return;
    }
    const summary = conflicts
      .slice(0, 2)
      .map((c) => `「${c.name}」(${c.startTime}-${c.endTime})`)
      .join('、');
    const more = conflicts.length > 2 ? ` 等 ${conflicts.length} 门课` : '';
    el.courseConflictWarning.textContent = `⚠️ 时间冲突提示：与现有 ${summary}${more}重叠（仍可正常保存）`;
    el.courseConflictWarning.classList.remove('hidden');
  }

  function setTimeInputMode(mode) {
    timeInputMode = mode === 'custom' ? 'custom' : 'period';
    el.btnModePeriod.classList.toggle('active', timeInputMode === 'period');
    el.btnModeCustom.classList.toggle('active', timeInputMode === 'custom');
    el.periodSelectBox.classList.toggle('hidden', timeInputMode !== 'period');
    el.customTimeBox.classList.toggle('hidden', timeInputMode !== 'custom');
    if (timeInputMode === 'period') {
      updatePeriodPreviewHint();
    }
  }

  function renderColorSwatches() {
    el.colorPickerRow.innerHTML = CourseStorage.COURSE_COLORS.map(
      (hex) =>
        `<button type="button" class="color-swatch ${hex === selectedColor ? 'active' : ''}" data-color="${hex}" style="background:${hex};" aria-label="选择颜色 ${hex}"></button>`
    ).join('');
  }

  function renderWeekGridPicker() {
    const buttons = [];
    for (let w = 1; w <= 20; w++) {
      buttons.push(
        `<button type="button" class="week-pill-btn ${selectedWeeksSet.has(w) ? 'active' : ''}" data-week-num="${w}">${w}</button>`
      );
    }
    el.weekGridPicker.innerHTML = buttons.join('');
  }

  function openCourseModal(course, preset) {
    el.formError.classList.add('hidden');
    populateModalPeriodSelects();

    if (course) {
      const resolved = CourseSchedule.resolveCourseTimes(course, settings.periodTimes);
      el.modalTitle.textContent = '编辑课程';
      el.inputId.value = course.id;
      el.inputName.value = course.name;
      el.inputDay.value = String(course.dayOfWeek);
      el.inputStartPeriod.value = String(resolved.startPeriod);
      el.inputEndPeriod.value = String(resolved.endPeriod);
      el.inputStart.value = resolved.startTime;
      el.inputEnd.value = resolved.endTime;
      setTimeInputMode(course.useCustomTime ? 'custom' : 'period');
      el.inputRoom.value = course.room;
      el.inputTeacher.value = course.teacher || '';
      el.inputNote.value = course.note || '';
      el.inputRemindMinutes.value =
        Number(course.remindMinutes) > 0 ? String(course.remindMinutes) : '';
      selectedColor = course.color || CourseStorage.COURSE_COLORS[0];
      selectedWeeksSet = new Set(
        Array.isArray(course.activeWeeks) && course.activeWeeks.length > 0
          ? course.activeWeeks
          : CourseStorage.buildActiveWeeks(
              course.startWeek || 1,
              course.endWeek || 20,
              course.weekType || 'all'
            )
      );
    } else {
      el.modalTitle.textContent = '添加课程';
      el.inputId.value = '';
      el.inputName.value = '';
      el.inputDay.value = String(
        preset && preset.dayOfWeek ? preset.dayOfWeek : CourseSchedule.getIsoWeekday(new Date())
      );
      const sp = preset && preset.startPeriod ? preset.startPeriod : 1;
      const ep = preset && preset.endPeriod ? preset.endPeriod : Math.min(12, sp + 1);
      el.inputStartPeriod.value = String(sp);
      el.inputEndPeriod.value = String(ep);
      setTimeInputMode('period');
      el.inputRoom.value = '';
      el.inputTeacher.value = '';
      el.inputNote.value = '';
      el.inputRemindMinutes.value = '';
      selectedColor =
        CourseStorage.COURSE_COLORS[courses.length % CourseStorage.COURSE_COLORS.length];
      selectedWeeksSet = new Set(CourseStorage.buildActiveWeeks(1, 20, 'all'));
    }
    renderColorSwatches();
    renderWeekGridPicker();
    updateCourseConflictWarning();
    el.modal.classList.remove('hidden');
    el.inputName.focus();
  }

  function closeCourseModal() {
    el.modal.classList.add('hidden');
  }

  function openDetailSheet(courseId) {
    const course = courses.find((c) => c.id === courseId);
    if (!course) return;
    const resolved = CourseSchedule.resolveCourseTimes(course, settings.periodTimes);
    detailCourseId = courseId;
    el.detailColorDot.style.background = course.color || '#2563EB';
    el.detailName.textContent = course.name;
    const periodHint = course.useCustomTime
      ? '自定义时间'
      : `第 ${resolved.startPeriod}${resolved.endPeriod > resolved.startPeriod ? '-' + resolved.endPeriod : ''} 节（联动校历作息）`;
    const remindText =
      Number(course.remindMinutes) > 0
        ? `提前 ${CourseSchedule.formatLeadLabel(Number(course.remindMinutes))}（独立设置）`
        : `提前 ${CourseSchedule.formatLeadLabel(settings.leadMinutes)}（跟随全局）`;
    const rows = [
      `📅 ${CourseSchedule.WEEKDAY_NAMES[course.dayOfWeek]} · ${CourseSchedule.formatCourseWeeksText(course)}`,
      `🕒 时间：${resolved.startTime} - ${resolved.endTime} · ${periodHint}`,
      `📍 教室：${course.room}`,
      `🔔 提醒：${remindText}`,
      course.teacher ? `👤 教师：${course.teacher}` : '',
      course.note ? `📝 备注：${course.note}` : '',
    ].filter(Boolean);
    el.detailMetaList.innerHTML = rows.map((r) => `<div>${escapeHtml(r)}</div>`).join('');
    el.detailSheet.classList.remove('hidden');
  }

  function closeDetailSheet() {
    el.detailSheet.classList.add('hidden');
  }

  async function deleteCourseById(id) {
    const target = courses.find((c) => c.id === id);
    if (!target) return;
    lastDeletedCourse = { ...target };
    courses = courses.filter((c) => c.id !== id);
    CourseStorage.saveCourses(courses, settings.periodTimes);
    renderAllViews();
    await syncNotificationsAndUI(false);
    showToast(`已删除「${target.name}」`, true);
  }

  async function handleSaveCourse(event) {
    event.preventDefault();
    const id = el.inputId.value.trim();
    const name = el.inputName.value.trim();
    const dayOfWeek = Number(el.inputDay.value);
    const room = el.inputRoom.value.trim();
    const teacher = el.inputTeacher.value.trim();
    const note = el.inputNote.value.trim();
    const remindMinutes = el.inputRemindMinutes.value ? Number(el.inputRemindMinutes.value) : null;
    const useCustomTime = timeInputMode === 'custom';

    let startPeriod = Number(el.inputStartPeriod.value) || 1;
    let endPeriod = Math.max(startPeriod, Number(el.inputEndPeriod.value) || startPeriod);
    let startTime = el.inputStart.value;
    let endTime = el.inputEnd.value;

    if (!useCustomTime) {
      const mapped = CourseSchedule.mapPeriodsToTime(startPeriod, endPeriod, settings.periodTimes);
      startTime = mapped.startTime;
      endTime = mapped.endTime;
    }

    if (!name || !room) {
      el.formError.textContent = '请填写课程名称和上课教室';
      el.formError.classList.remove('hidden');
      return;
    }

    const startMins = CourseSchedule.parseTimeToMinutes(startTime);
    const endMins = CourseSchedule.parseTimeToMinutes(endTime);
    if (!Number.isFinite(startMins) || !Number.isFinite(endMins) || endMins <= startMins) {
      el.formError.textContent = '结束时间必须晚于开始时间';
      el.formError.classList.remove('hidden');
      return;
    }

    const activeWeeks = [...selectedWeeksSet].sort((a, b) => a - b);
    if (activeWeeks.length === 0) {
      el.formError.textContent = '请至少选择 1 个上课周次';
      el.formError.classList.remove('hidden');
      return;
    }

    const allOdd = activeWeeks.every((w) => w % 2 === 1);
    const allEven = activeWeeks.every((w) => w % 2 === 0);
    const weekType =
      allOdd && activeWeeks.length > 1
        ? 'odd'
        : allEven && activeWeeks.length > 1
        ? 'even'
        : 'all';

    const record = CourseStorage.normalizeCourse(
      {
        id: id || CourseStorage.createId(),
        name,
        dayOfWeek,
        startPeriod,
        endPeriod,
        useCustomTime,
        startTime,
        endTime,
        room,
        teacher,
        note,
        remindMinutes,
        color: selectedColor,
        startWeek: activeWeeks[0],
        endWeek: activeWeeks[activeWeeks.length - 1],
        weekType,
        activeWeeks,
      },
      settings.periodTimes
    );

    if (id) {
      courses = courses.map((item) => (item.id === id ? record : item));
    } else {
      courses.push(record);
    }

    CourseStorage.saveCourses(courses, settings.periodTimes);
    closeCourseModal();
    renderAllViews();
    await syncNotificationsAndUI(true);
  }

  async function handleCourseAction(event) {
    const btn = event.target.closest('button[data-action]');
    if (btn) {
      const id = btn.dataset.id;
      const action = btn.dataset.action;
      const target = courses.find((c) => c.id === id);
      if (!target) return;

      if (action === 'edit') {
        openCourseModal(target);
      } else if (action === 'delete') {
        await deleteCourseById(id);
      }
      return;
    }
    const card = event.target.closest('[data-card-detail]');
    if (card) {
      openDetailSheet(card.dataset.cardDetail);
    }
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ===== 导入中心与预览确认 =====
  function openImportPreview(parsedCourses, sourceLabel, rawText) {
    pendingImportItems = parsedCourses.map((c) => {
      const normalized = CourseStorage.normalizeCourse(
        { id: 'tmp', ...c },
        settings.periodTimes
      );
      return { ...normalized, selected: true };
    });

    const maxImportedP = pendingImportItems.reduce((m, c) => Math.max(m, Number(c.endPeriod) || 1), 1);
    const periodHint =
      maxImportedP <= 4 && Number(settings.totalPeriods) > 4
        ? '（检测到课程集中在 1-4 节，可在「设置 → 学校作息表」一键切换为「4节大课制」，课表卡片会高大饱满！）'
        : '';
    el.importSummary.textContent = `${sourceLabel}共解析出 ${pendingImportItems.length} 门课程，可核对节次或修改后确认导入${periodHint}`;
    el.rawOcrDetails.classList.toggle('hidden', !rawText);
    el.importRawText.textContent = rawText || '';
    renderImportPreviewList();
    el.importHubModal.classList.add('hidden');
    el.importModal.classList.remove('hidden');
  }

  function renderImportPreviewList() {
    if (pendingImportItems.length === 0) {
      el.importPreviewList.innerHTML =
        '<div class="empty-box">未能解析出有效课程，请核对内容格式或稍作调整后重试。</div>';
      return;
    }

    const periodOpts = (selected) =>
      settings.periodTimes
        .map(
          (p) =>
            `<option value="${p.period}" ${Number(selected) === p.period ? 'selected' : ''}>第${p.period}节(${p.start})</option>`
        )
        .join('');

    el.importPreviewList.innerHTML = pendingImportItems
      .map((item, idx) => {
        const conflicts = CourseSchedule.findCourseConflicts(
          { ...item, id: null },
          courses,
          settings.periodTimes
        );
        const conflictHtml =
          conflicts.length > 0
            ? `<div class="import-conflict-tip">⚠️ 与现有「${escapeHtml(conflicts[0].name)}」(${escapeHtml(conflicts[0].startTime)}-${escapeHtml(conflicts[0].endTime)})${conflicts.length > 1 ? `等${conflicts.length}门` : ''}时间冲突</div>`
            : '';
        return `
      <div class="import-item" data-import-idx="${idx}">
        <label class="import-item-head">
          <input type="checkbox" data-field="selected" ${item.selected ? 'checked' : ''} />
          <span>第 ${idx + 1} 门 · ${item.useCustomTime ? '自定义时间' : '节次随作息表联动'}</span>
        </label>
        ${conflictHtml}
        <div class="import-grid-2">
          <input class="import-input" type="text" data-field="name" value="${escapeHtml(item.name)}" placeholder="课程名" />
          <input class="import-input" type="text" data-field="room" value="${escapeHtml(item.room)}" placeholder="教室" />
        </div>
        <div class="import-grid-3">
          <select class="import-input" data-field="dayOfWeek">
            ${[1, 2, 3, 4, 5, 6, 7]
              .map(
                (d) =>
                  `<option value="${d}" ${Number(item.dayOfWeek) === d ? 'selected' : ''}>${CourseSchedule.WEEKDAY_NAMES[d]}</option>`
              )
              .join('')}
          </select>
          <select class="import-input" data-field="startPeriod">${periodOpts(item.startPeriod)}</select>
          <select class="import-input" data-field="endPeriod">${periodOpts(item.endPeriod)}</select>
        </div>
        <div class="import-grid-2">
          <input class="import-input" type="time" data-field="startTime" value="${escapeHtml(item.startTime)}" />
          <input class="import-input" type="time" data-field="endTime" value="${escapeHtml(item.endTime)}" />
        </div>
        <div class="import-grid-3">
          <input class="import-input" type="text" data-field="teacher" value="${escapeHtml(item.teacher)}" placeholder="教师(选填)" />
          <input class="import-input" type="number" min="1" max="30" data-field="startWeek" value="${item.startWeek}" />
          <input class="import-input" type="number" min="1" max="30" data-field="endWeek" value="${item.endWeek}" />
        </div>
        <select class="import-input" data-field="weekType">
          <option value="all" ${item.weekType === 'all' ? 'selected' : ''}>全部周</option>
          <option value="odd" ${item.weekType === 'odd' ? 'selected' : ''}>仅单周</option>
          <option value="even" ${item.weekType === 'even' ? 'selected' : ''}>仅双周</option>
        </select>
      </div>
    `;
      })
      .join('');
  }

  async function handleStartImageImport() {
    try {
      showToast('正在打开相册并执行离线识别...');
      const ocrResult = await CourseNotifications.pickAndRecognizeCourseImage();
      if (!ocrResult || ocrResult.cancelled) return;
      if (ocrResult.unsupported) {
        showToast('离线图片识图仅支持在安卓手机端运行，可改用 CSV 或文本粘贴导入');
        return;
      }

      const parsed = CourseSchedule.parseTimetableBlocks(
        ocrResult.blocks || [],
        settings.periodTimes,
        ocrResult.imageWidth,
        ocrResult.imageHeight
      );
      openImportPreview(parsed, '离线截图识别完成，', ocrResult.fullText || '（未识别到文字）');
    } catch (err) {
      console.error('图片导入失败:', err);
      showToast(err && err.message ? err.message : '图片识别失败，请更换清晰的课表截图');
    }
  }

  async function handleConfirmImport() {
    const cards = el.importPreviewList.querySelectorAll('.import-item');
    const toAdd = [];

    cards.forEach((card) => {
      const getVal = (field) => card.querySelector(`[data-field="${field}"]`);
      if (!getVal('selected').checked) return;

      const name = getVal('name').value.trim();
      const room = getVal('room').value.trim() || '待定';
      const dayOfWeek = Number(getVal('dayOfWeek').value);
      const startPeriod = Number(getVal('startPeriod').value) || 1;
      const endPeriod = Math.max(startPeriod, Number(getVal('endPeriod').value) || startPeriod);
      const startTime = getVal('startTime').value;
      const endTime = getVal('endTime').value;
      const teacher = getVal('teacher').value.trim();
      const startWeek = Math.max(1, Number(getVal('startWeek').value) || 1);
      const endWeek = Math.max(startWeek, Number(getVal('endWeek').value) || 20);
      const weekType = getVal('weekType').value;

      const mapped = CourseSchedule.mapPeriodsToTime(startPeriod, endPeriod, settings.periodTimes);
      const useCustomTime = startTime !== mapped.startTime || endTime !== mapped.endTime;

      if (!name || !startTime || !endTime) return;
      toAdd.push(
        CourseStorage.normalizeCourse(
          {
            id: CourseStorage.createId(),
            name,
            dayOfWeek,
            startPeriod,
            endPeriod,
            useCustomTime,
            startTime,
            endTime,
            room,
            teacher,
            startWeek,
            endWeek,
            weekType,
          },
          settings.periodTimes
        )
      );
    });

    if (toAdd.length === 0) {
      showToast('请至少保留一门有效课程');
      return;
    }

    const mode = el.importMergeMode.value;
    let addedCount = 0;
    let skippedCount = 0;

    if (mode === 'replace') {
      courses = toAdd;
      addedCount = toAdd.length;
    } else {
      const existingKeys = new Set(
        courses.map((c) => `${c.name}|${c.dayOfWeek}|${c.startTime}|${c.endTime}`)
      );
      for (const item of toAdd) {
        const key = `${item.name}|${item.dayOfWeek}|${item.startTime}|${item.endTime}`;
        if (existingKeys.has(key)) {
          skippedCount++;
          continue;
        }
        existingKeys.add(key);
        courses.push(item);
        addedCount++;
      }
    }

    CourseStorage.saveCourses(courses, settings.periodTimes);
    el.importModal.classList.add('hidden');
    renderAllViews();
    await syncNotificationsAndUI(false);
    showToast(
      skippedCount > 0
        ? `成功导入 ${addedCount} 门课程，已自动跳过 ${skippedCount} 门重复课程`
        : `成功导入 ${addedCount} 门课程`
    );
  }

  function bindEvents() {
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchTab(btn.dataset.tab);
        if (btn.dataset.tab === 'view-settings') {
          const home = document.getElementById('settings-home');
          if (home) home.classList.remove('hidden');
          document.querySelectorAll('.settings-subpage').forEach((p) => p.classList.add('hidden'));
        }
      });
    });

    // iOS 设置二级子页面导航
    document.querySelectorAll('[data-settings-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.dataset.settingsOpen;
        const home = document.getElementById('settings-home');
        if (home) home.classList.add('hidden');
        document.querySelectorAll('.settings-subpage').forEach((p) => {
          p.classList.toggle('hidden', p.id !== targetId);
        });
      });
    });
    document.querySelectorAll('[data-settings-back]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const home = document.getElementById('settings-home');
        if (home) home.classList.remove('hidden');
        document.querySelectorAll('.settings-subpage').forEach((p) => p.classList.add('hidden'));
      });
    });

    document.getElementById('btn-open-add').addEventListener('click', () => openCourseModal(null));
    document.getElementById('btn-close-modal').addEventListener('click', closeCourseModal);
    document.getElementById('btn-cancel-modal').addEventListener('click', closeCourseModal);
    document.getElementById('btn-go-settings').addEventListener('click', openPermissionModal);
    document.getElementById('btn-open-guide').addEventListener('click', openPermissionModal);

    // 节次模式与联动
    el.btnModePeriod.addEventListener('click', () => {
      setTimeInputMode('period');
      updateCourseConflictWarning();
    });
    el.btnModeCustom.addEventListener('click', () => {
      setTimeInputMode('custom');
      updateCourseConflictWarning();
    });
    el.inputStartPeriod.addEventListener('change', updatePeriodPreviewHint);
    el.inputEndPeriod.addEventListener('change', updatePeriodPreviewHint);
    el.inputDay.addEventListener('change', updateCourseConflictWarning);
    el.inputStart.addEventListener('change', updateCourseConflictWarning);
    el.inputEnd.addEventListener('change', updateCourseConflictWarning);

    // 周课表切周 & 手势左右滑周
    document.getElementById('btn-prev-week').addEventListener('click', () => {
      viewingWeek = Math.max(1, viewingWeek - 1);
      renderWeekGrid();
    });
    document.getElementById('btn-next-week').addEventListener('click', () => {
      viewingWeek = Math.min(30, viewingWeek + 1);
      renderWeekGrid();
    });
    document.getElementById('btn-current-week').addEventListener('click', () => {
      viewingWeek = Math.max(1, CourseSchedule.getWeekNumber(settings.semesterStartDate, new Date()));
      renderWeekGrid();
    });
    const renderTimetableList = () => {
      if (!TimetableManager || !el.timetableList) return;
      const { list, activeId } = TimetableManager.ensureInitialized(courses, settings, adjustments);
      el.timetableList.innerHTML = list
        .map(
          (tt) => `
          <div class="guide-step">
            <div class="guide-step-info">
              <div class="guide-step-title">${escapeHtml(tt.name)}${tt.id === activeId ? '（当前）' : ''}</div>
              <div class="perm-status">${Array.isArray(tt.courses) ? tt.courses.length : 0} 门课 · 起始 ${escapeHtml(tt.semesterStartDate || '')}</div>
            </div>
            <div class="course-actions">
              ${tt.id === activeId ? '' : `<button type="button" class="btn-outline-sm" data-tt-switch="${escapeHtml(tt.id)}">切换</button>`}
              ${list.length > 1 ? `<button type="button" class="btn-chip danger" data-tt-del="${escapeHtml(tt.id)}">删除</button>` : ''}
            </div>
          </div>`
        )
        .join('');
    };

    if (el.btnOpenTimetables) {
      el.btnOpenTimetables.addEventListener('click', () => {
        if (TimetableManager) TimetableManager.snapshotActive(courses, settings, adjustments);
        renderTimetableList();
        el.timetableModal.classList.remove('hidden');
      });
    }
    const closeTtBtn = document.getElementById('btn-close-timetable-modal');
    if (closeTtBtn) {
      closeTtBtn.addEventListener('click', () => el.timetableModal.classList.add('hidden'));
    }
    if (el.timetableList) {
      el.timetableList.addEventListener('click', async (e) => {
        const sw = e.target.closest('[data-tt-switch]');
        const del = e.target.closest('[data-tt-del]');
        if (sw && TimetableManager) {
          const target = TimetableManager.switchTimetable(sw.dataset.ttSwitch, courses, settings, adjustments);
          if (target) {
            courses = (target.courses || []).map((c) => CourseStorage.normalizeCourse(c, target.periodTimes || settings.periodTimes));
            adjustments = target.adjustments || [];
            settings.semesterStartDate = target.semesterStartDate || settings.semesterStartDate;
            settings.totalPeriods = target.totalPeriods || settings.totalPeriods;
            settings.periodTimes = target.periodTimes || settings.periodTimes;
            CourseStorage.saveSettings(settings);
            CourseStorage.saveCourses(courses, settings.periodTimes);
            CourseStorage.saveAdjustments(adjustments);
            viewingWeek = Math.max(1, CourseSchedule.getWeekNumber(settings.semesterStartDate, new Date()));
            renderPeriodEditor();
            populateModalPeriodSelects();
            renderAllViews();
            await syncNotificationsAndUI(true);
            el.timetableModal.classList.add('hidden');
            showToast(`已切换至「${target.name}」`);
          }
        } else if (del && TimetableManager) {
          const res = TimetableManager.deleteTimetable(del.dataset.ttDel);
          const active = res.list.find((t) => t.id === res.activeId);
          if (active) {
            courses = (active.courses || []).map((c) => CourseStorage.normalizeCourse(c, active.periodTimes || settings.periodTimes));
            adjustments = active.adjustments || [];
            CourseStorage.saveCourses(courses, settings.periodTimes);
            CourseStorage.saveAdjustments(adjustments);
            renderAllViews();
            await syncNotificationsAndUI(false);
          }
          renderTimetableList();
          showToast('已删除课表');
        }
      });
    }
    const createTtBtn = document.getElementById('btn-create-timetable');
    if (createTtBtn) {
      createTtBtn.addEventListener('click', async () => {
        if (!TimetableManager) return;
        const name = (el.newTimetableName.value || '').trim();
        if (!name) {
          showToast('请先输入新课表名称');
          return;
        }
        const created = TimetableManager.createTimetable(name, false, courses, settings, adjustments);
        TimetableManager.switchTimetable(created.id, courses, settings, adjustments);
        courses = [];
        adjustments = [];
        CourseStorage.saveCourses(courses, settings.periodTimes);
        CourseStorage.saveAdjustments(adjustments);
        el.newTimetableName.value = '';
        renderAllViews();
        await syncNotificationsAndUI(false);
        el.timetableModal.classList.add('hidden');
        showToast(`已创建并切换至「${created.name}」`);
      });
    }
    if (el.btnExportPng) {
      el.btnExportPng.addEventListener('click', async () => {
        if (!CourseImageExporter) return;
        showToast('正在生成高清课表长图...');
        await CourseImageExporter.exportWeekAsPng({
          courses,
          settings,
          viewingWeek,
          timetableName: TimetableManager ? TimetableManager.getActiveName(courses, settings, adjustments) : '我的课程表',
          bgImageDataUrl: currentBgImage,
          schedule: CourseSchedule,
        });
        showToast(`已导出「课程表-第${viewingWeek}周.png」`);
      });
    }

    // 周课表「···」更多菜单
    const closeWeekMenu = () => {
      if (el.weekMoreMenu) el.weekMoreMenu.classList.add('hidden');
    };
    if (el.btnWeekMore && el.weekMoreMenu) {
      el.btnWeekMore.addEventListener('click', (e) => {
        e.stopPropagation();
        el.weekMoreMenu.classList.toggle('hidden');
      });
      document.addEventListener('click', (e) => {
        if (!el.weekMoreMenu.classList.contains('hidden') && !e.target.closest('.week-menu-anchor')) {
          closeWeekMenu();
        }
      });
      el.weekMoreMenu.addEventListener('click', () => {
        closeWeekMenu();
      });
    }

    // 考试倒计时交互
    const openExamBtn = document.getElementById('btn-open-exam-modal');
    if (openExamBtn && el.examModal) {
      openExamBtn.addEventListener('click', () => {
        el.examNameInput.value = '';
        el.examRoomInput.value = '';
        el.examDateInput.value = CourseSchedule.formatIsoDate(new Date());
        el.examModal.classList.remove('hidden');
        el.examNameInput.focus();
      });
    }
    const closeExamModal = () => {
      if (el.examModal) el.examModal.classList.add('hidden');
    };
    const closeExamBtn = document.getElementById('btn-close-exam-modal');
    const cancelExamBtn = document.getElementById('btn-cancel-exam-modal');
    if (closeExamBtn) closeExamBtn.addEventListener('click', closeExamModal);
    if (cancelExamBtn) cancelExamBtn.addEventListener('click', closeExamModal);
    if (el.examForm && ClasslyExams) {
      el.examForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const created = ClasslyExams.addExam(
          el.examNameInput.value,
          el.examDateInput.value,
          el.examRoomInput.value
        );
        if (created) {
          closeExamModal();
          ClasslyExams.renderExamsSection(el.examCountdownList, new Date());
          showToast(`已添加「${created.name}」倒计时`);
        }
      });
    }
    if (el.examCountdownList && ClasslyExams) {
      el.examCountdownList.addEventListener('click', (e) => {
        const delBtn = e.target.closest('[data-exam-del]');
        if (!delBtn) return;
        ClasslyExams.removeExam(delBtn.dataset.examDel);
        ClasslyExams.renderExamsSection(el.examCountdownList, new Date());
        showToast('已删除考试倒计时');
      });
    }

    el.btnToggleViewMode.addEventListener('click', () => {
      allTabMode = allTabMode === 'grid' ? 'list' : 'grid';
      el.weekGridWrapper.classList.toggle('hidden', allTabMode !== 'grid');
      el.allListWrapper.classList.toggle('hidden', allTabMode !== 'list');
      el.btnToggleViewMode.textContent = allTabMode === 'grid' ? '切换列表' : '切换网格';
    });

    let swipeStartX = 0;
    let swipeStartY = 0;
    el.weekGridWrapper.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches && e.touches[0]) {
          swipeStartX = e.touches[0].clientX;
          swipeStartY = e.touches[0].clientY;
        }
      },
      { passive: true }
    );
    el.weekGridWrapper.addEventListener(
      'touchend',
      (e) => {
        if (!e.changedTouches || !e.changedTouches[0]) return;
        const dx = e.changedTouches[0].clientX - swipeStartX;
        const dy = e.changedTouches[0].clientY - swipeStartY;
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          viewingWeek = dx < 0 ? Math.min(30, viewingWeek + 1) : Math.max(1, viewingWeek - 1);
          renderWeekGrid();
        }
      },
      { passive: true }
    );

    el.weekGridBoard.addEventListener('click', (e) => {
      const courseEl = e.target.closest('[data-course-id]');
      if (courseEl) {
        openDetailSheet(courseEl.dataset.courseId);
        return;
      }
      const emptyCell = e.target.closest('[data-empty-day]');
      if (emptyCell) {
        const day = Number(emptyCell.dataset.emptyDay);
        const startPeriod = Number(emptyCell.dataset.emptyPeriod) || 1;
        const maxP = Number(settings.totalPeriods) || 12;
        const endPeriod = maxP <= 4 ? startPeriod : Math.min(maxP, startPeriod + 1);
        openCourseModal(null, {
          dayOfWeek: day,
          startPeriod,
          endPeriod,
        });
      }
    });

    // 底部详情 BottomSheet
    el.detailSheet.addEventListener('click', (e) => {
      if (e.target === el.detailSheet) closeDetailSheet();
    });
    document.getElementById('btn-detail-copy').addEventListener('click', async () => {
      const c = courses.find((x) => x.id === detailCourseId);
      if (!c) return;
      const resolved = CourseSchedule.resolveCourseTimes(c, settings.periodTimes);
      const text = `${c.name}｜${CourseSchedule.WEEKDAY_NAMES[c.dayOfWeek]} ${resolved.startTime}-${resolved.endTime}｜${c.room}${c.teacher ? '｜' + c.teacher : ''}`;
      try {
        await navigator.clipboard.writeText(text);
        showToast('已复制到剪贴板');
      } catch (_) {
        showToast(text);
      }
      closeDetailSheet();
    });
    document.getElementById('btn-detail-edit').addEventListener('click', () => {
      const c = courses.find((x) => x.id === detailCourseId);
      closeDetailSheet();
      if (c) openCourseModal(c);
    });
    document.getElementById('btn-detail-delete').addEventListener('click', async () => {
      const id = detailCourseId;
      closeDetailSheet();
      if (id) await deleteCourseById(id);
    });

    // 撤销删除
    el.toastUndoBtn.addEventListener('click', async () => {
      if (!lastDeletedCourse) return;
      courses.push(lastDeletedCourse);
      lastDeletedCourse = null;
      CourseStorage.saveCourses(courses, settings.periodTimes);
      el.toast.classList.add('hidden');
      renderAllViews();
      await syncNotificationsAndUI(false);
      showToast('已恢复课程');
    });

    // 颜色与 5 列周次网格
    el.colorPickerRow.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-color]');
      if (!btn) return;
      selectedColor = btn.dataset.color;
      renderColorSwatches();
    });
    el.weekGridPicker.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-week-num]');
      if (!btn) return;
      const w = Number(btn.dataset.weekNum);
      if (selectedWeeksSet.has(w)) selectedWeeksSet.delete(w);
      else selectedWeeksSet.add(w);
      renderWeekGridPicker();
      updateCourseConflictWarning();
    });
    document.querySelectorAll('[data-week-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.weekPreset;
        selectedWeeksSet = new Set(CourseStorage.buildActiveWeeks(1, 20, preset));
        renderWeekGridPicker();
        updateCourseConflictWarning();
      });
    });

    // 导入中心交互
    document.getElementById('btn-open-import-hub').addEventListener('click', () => {
      el.importHubModal.classList.remove('hidden');
    });
    document.getElementById('btn-close-hub').addEventListener('click', () => {
      el.importHubModal.classList.add('hidden');
    });
    document.querySelectorAll('.hub-tab').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        document.querySelectorAll('.hub-tab').forEach((b) => b.classList.remove('active'));
        tabBtn.classList.add('active');
        document.querySelectorAll('.hub-pane').forEach((p) => p.classList.add('hidden'));
        document.getElementById(tabBtn.dataset.hubTab).classList.remove('hidden');
      });
    });
    document.getElementById('btn-hub-pick-image').addEventListener('click', handleStartImageImport);
    document.getElementById('btn-download-csv-tpl').addEventListener('click', () => {
      downloadFile('课程表导入模板.csv', CourseSchedule.buildCsvTemplate(), 'text/csv;charset=utf-8');
      showToast('已下载标准 CSV 模板');
    });
    document.getElementById('input-import-csv').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const parsed = CourseSchedule.parseCsvCourses(reader.result, settings.periodTimes);
        openImportPreview(parsed, 'CSV 表格解析完成，', '');
      };
      reader.readAsText(file, 'UTF-8');
      e.target.value = '';
    });
    document.getElementById('btn-hub-parse-text').addEventListener('click', () => {
      const raw = el.inputImportText.value;
      const parsed = CourseSchedule.parseTextCourses(raw, settings.periodTimes);
      openImportPreview(parsed, '文本智能解析完成，', '');
    });

    // 导入预览里：改节次时自动同步起止时间输入框
    el.importPreviewList.addEventListener('change', (e) => {
      const target = e.target;
      if (target.dataset.field === 'startPeriod' || target.dataset.field === 'endPeriod') {
        const card = target.closest('.import-item');
        const spEl = card.querySelector('[data-field="startPeriod"]');
        const epEl = card.querySelector('[data-field="endPeriod"]');
        const sp = Number(spEl.value) || 1;
        let ep = Number(epEl.value) || sp;
        if (ep < sp) {
          ep = sp;
          epEl.value = String(sp);
        }
        const mapped = CourseSchedule.mapPeriodsToTime(sp, ep, settings.periodTimes);
        card.querySelector('[data-field="startTime"]').value = mapped.startTime;
        card.querySelector('[data-field="endTime"]').value = mapped.endTime;
      }
    });

    document.getElementById('btn-close-import').addEventListener('click', () =>
      el.importModal.classList.add('hidden')
    );
    document.getElementById('btn-cancel-import').addEventListener('click', () =>
      el.importModal.classList.add('hidden')
    );
    document.getElementById('btn-confirm-import').addEventListener('click', handleConfirmImport);

    document.getElementById('btn-close-perm-modal').addEventListener('click', () =>
      closePermissionModal(false)
    );
    document.getElementById('btn-dismiss-guide').addEventListener('click', () =>
      closePermissionModal(true)
    );
    document.getElementById('btn-finish-guide').addEventListener('click', async () => {
      closePermissionModal(true);
      await syncNotificationsAndUI(true);
    });

    document.getElementById('btn-toggle-periods').addEventListener('click', (e) => {
      const hidden = el.periodEditor.classList.toggle('hidden');
      e.target.textContent = hidden ? '展开编辑' : '收起';
    });
    document.getElementById('btn-toggle-adjust').addEventListener('click', (e) => {
      const hidden = el.adjustPanel.classList.toggle('hidden');
      e.target.textContent = hidden ? '展开设置' : '收起';
    });

    el.adjustType.addEventListener('change', () => {
      el.adjustTargetDay.classList.toggle('hidden', el.adjustType.value !== 'swap');
    });
    document.getElementById('btn-add-adjust').addEventListener('click', async () => {
      const date = el.adjustDate.value;
      if (!date) {
        showToast('请先选择日期');
        return;
      }
      const type = el.adjustType.value;
      const targetWeekday = Number(el.adjustTargetDay.value);
      adjustments = adjustments.filter((a) => a.date !== date);
      adjustments.push({
        id: CourseStorage.createId(),
        date,
        type,
        targetWeekday: type === 'swap' ? targetWeekday : undefined,
      });
      CourseStorage.saveAdjustments(adjustments);
      renderAllViews();
      await syncNotificationsAndUI(true);
    });
    el.adjustList.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-remove-adjust]');
      if (!btn) return;
      adjustments = adjustments.filter((a) => a.id !== btn.dataset.removeAdjust);
      CourseStorage.saveAdjustments(adjustments);
      renderAllViews();
      await syncNotificationsAndUI(true);
    });

    el.modal.addEventListener('click', (e) => {
      if (e.target === el.modal) closeCourseModal();
    });

    el.form.addEventListener('submit', handleSaveCourse);
    el.todayList.addEventListener('click', handleCourseAction);
    el.allList.addEventListener('click', handleCourseAction);

    // 提醒设置
    el.settingEnabled.addEventListener('change', async () => {
      settings.notificationsEnabled = el.settingEnabled.checked;
      CourseStorage.saveSettings(settings);
      await syncNotificationsAndUI(true);
    });
    el.settingStyle.addEventListener('change', async () => {
      settings.notificationStyle = el.settingStyle.value;
      CourseStorage.saveSettings(settings);
      await syncNotificationsAndUI(true);
    });
    el.settingLeadMinutes.addEventListener('change', async () => {
      settings.leadMinutes = Number(el.settingLeadMinutes.value);
      CourseStorage.saveSettings(settings);
      await syncNotificationsAndUI(true);
    });
    el.settingDismissAfter.addEventListener('change', async () => {
      settings.dismissAfterMinutes = Number(el.settingDismissAfter.value);
      CourseStorage.saveSettings(settings);
      await syncNotificationsAndUI(true);
    });
    el.settingSemesterStart.addEventListener('change', async () => {
      if (el.settingSemesterStart.value) {
        settings.semesterStartDate = el.settingSemesterStart.value;
        CourseStorage.saveSettings(settings);
        viewingWeek = Math.max(1, CourseSchedule.getWeekNumber(settings.semesterStartDate, new Date()));
        renderAllViews();
        await syncNotificationsAndUI(true);
      }
    });

    // 网格视觉设置
    el.settingShowWeekend.addEventListener('change', () => {
      settings.showWeekend = el.settingShowWeekend.checked;
      CourseStorage.saveSettings(settings);
      renderWeekGrid();
    });
    el.settingShowOtherWeek.addEventListener('change', () => {
      settings.showOtherWeek = el.settingShowOtherWeek.checked;
      CourseStorage.saveSettings(settings);
      renderWeekGrid();
    });
    el.settingShowGridLines.addEventListener('change', () => {
      settings.showGridLines = el.settingShowGridLines.checked;
      CourseStorage.saveSettings(settings);
      renderWeekGrid();
    });
    el.settingShowGridTeacher.addEventListener('change', () => {
      settings.showGridTeacher = el.settingShowGridTeacher.checked;
      CourseStorage.saveSettings(settings);
      renderWeekGrid();
    });
    el.settingThemeMode.addEventListener('change', () => {
      settings.themeMode = el.settingThemeMode.value;
      CourseStorage.saveSettings(settings);
      applyTheme(settings.themeMode);
    });
    el.settingMirrorUpdate.addEventListener('change', () => {
      settings.useMirrorUpdate = el.settingMirrorUpdate.checked;
      CourseStorage.saveSettings(settings);
    });

    // 应用内检查更新与下载安装
    let pendingRemoteUpdate = null;
    const runCheckUpdate = async (silent) => {
      if (!silent) {
        el.updateCheckStatus.textContent = '正在检查最新版本...';
      }
      try {
        const res = await CourseNotifications.checkForUpdate(settings.useMirrorUpdate);
        if (res.hasUpdate) {
          pendingRemoteUpdate = res.remote;
          el.updateCheckStatus.textContent = `发现新版本 v${res.remote.versionName}（点击检查更新可安装）`;
          el.updateCheckStatus.className = 'perm-status ok';
          el.updateModalTitle.textContent = `发现新版本 v${res.remote.versionName}`;
          el.updateNotesBox.textContent = res.remote.notes || '包含性能优化与功能改进，建议更新体验。';
          el.updateProgressWrap.classList.add('hidden');
          el.btnStartUpdate.disabled = false;
          el.btnStartUpdate.textContent = '立即下载安装';
          el.updateModal.classList.remove('hidden');
        } else {
          el.updateCheckStatus.textContent = res.local.isNative
            ? `已是最新版本（v${res.local.versionName}）`
            : `线上最新版本为 v${res.remote.versionName}`;
          el.updateCheckStatus.className = 'perm-status ok';
          if (!silent) showToast('当前已是最新版本');
        }
      } catch (err) {
        el.updateCheckStatus.textContent = err && err.message ? err.message : '检查更新失败';
        el.updateCheckStatus.className = 'perm-status warn';
        if (!silent) showToast(el.updateCheckStatus.textContent);
      }
    };

    document.getElementById('btn-check-update').addEventListener('click', () => runCheckUpdate(false));
    document.getElementById('btn-close-update-modal').addEventListener('click', () =>
      el.updateModal.classList.add('hidden')
    );
    document.getElementById('btn-cancel-update').addEventListener('click', async () => {
      await CourseNotifications.cancelUpdateDownload();
      el.updateModal.classList.add('hidden');
      showToast('已取消下载');
    });
    el.btnStartUpdate.addEventListener('click', async () => {
      if (!pendingRemoteUpdate || !pendingRemoteUpdate.resolvedDownloadUrl) return;
      el.btnStartUpdate.disabled = true;
      el.btnStartUpdate.textContent = '正在下载...';
      el.updateProgressWrap.classList.remove('hidden');
      el.updateProgressBar.style.width = '0%';
      el.updateProgressText.textContent = '正在连接下载服务器...';

      try {
        const result = await CourseNotifications.downloadAndInstallUpdate(
          pendingRemoteUpdate.resolvedDownloadUrl,
          (prog) => {
            if (prog && prog.percent >= 0) {
              el.updateProgressBar.style.width = `${prog.percent}%`;
              const mb = ((prog.downloadedBytes || 0) / 1048576).toFixed(1);
              const totalMb = ((prog.totalBytes || 0) / 1048576).toFixed(1);
              el.updateProgressText.textContent = `已下载 ${prog.percent}%（${mb} MB / ${totalMb} MB）`;
            } else if (prog) {
              const mb = ((prog.downloadedBytes || 0) / 1048576).toFixed(1);
              el.updateProgressText.textContent = `已下载 ${mb} MB...`;
            }
          },
          pendingRemoteUpdate.directDownloadUrl
        );
        if (result && result.needPermission) {
          el.btnStartUpdate.disabled = false;
          el.btnStartUpdate.textContent = '继续下载安装';
          el.updateProgressWrap.classList.add('hidden');
          showToast(result.reason);
        } else if (result && result.ok) {
          el.updateProgressBar.style.width = '100%';
          el.updateProgressText.textContent = '下载完成，请在系统弹窗中确认安装';
          el.btnStartUpdate.disabled = false;
          el.btnStartUpdate.textContent = '重新拉起安装';
        }
      } catch (err) {
        el.btnStartUpdate.disabled = false;
        el.btnStartUpdate.textContent = '重试下载';
        el.updateProgressText.textContent = err && err.message ? err.message : '下载失败';
      }
    });
    el.settingRowHeight.addEventListener('input', () => {
      settings.rowHeight = Number(el.settingRowHeight.value);
      el.rowHeightVal.textContent = String(settings.rowHeight);
      CourseStorage.saveSettings(settings);
      renderWeekGrid();
    });
    el.settingCardRadius.addEventListener('input', () => {
      settings.cardRadius = Number(el.settingCardRadius.value);
      el.radiusVal.textContent = String(settings.cardRadius);
      CourseStorage.saveSettings(settings);
      renderWeekGrid();
    });
    el.settingCardOpacity.addEventListener('input', () => {
      settings.cardOpacity = Number(el.settingCardOpacity.value);
      el.opacityVal.textContent = String(settings.cardOpacity);
      CourseStorage.saveSettings(settings);
      renderWeekGrid();
    });

    document.getElementById('setting-bg-file').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const maxW = 900;
          const scale = Math.min(1, maxW / img.width);
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
          currentBgImage = dataUrl;
          CourseStorage.saveBgImage(dataUrl).catch(() => {});
          renderWeekGrid();
          showToast('课表背景图已更新（独立文件存储）');
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
    document.getElementById('btn-clear-bg').addEventListener('click', () => {
      currentBgImage = '';
      CourseStorage.clearBgImage().catch(() => {});
      renderWeekGrid();
      showToast('已恢复默认背景');
    });

    // 导出 ICS / JSON 备份与恢复
    document.getElementById('btn-export-ics').addEventListener('click', () => {
      const ics = CourseSchedule.buildIcsContent(
        courses,
        settings.semesterStartDate,
        settings.periodTimes
      );
      if (!ics) {
        showToast('请先设置学期开始日期');
        return;
      }
      downloadFile('课程表.ics', ics, 'text/calendar;charset=utf-8');
      showToast('已导出 课程表.ics');
    });
    document.getElementById('btn-export-json').addEventListener('click', () => {
      const payload = JSON.stringify({ courses, settings, adjustments }, null, 2);
      downloadFile('课程表备份.json', payload, 'application/json;charset=utf-8');
      showToast('已导出 课程表备份.json');
    });
    document.getElementById('input-import-json').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (Array.isArray(parsed.courses)) {
            courses = parsed.courses.map((c) =>
              CourseStorage.normalizeCourse(c, settings.periodTimes)
            );
            CourseStorage.saveCourses(courses, settings.periodTimes);
          }
          if (Array.isArray(parsed.adjustments)) {
            adjustments = parsed.adjustments;
            CourseStorage.saveAdjustments(adjustments);
          }
          renderAllViews();
          await syncNotificationsAndUI(true);
          showToast(`已从备份恢复 ${courses.length} 门课程`);
        } catch (_) {
          showToast('备份文件格式无效');
        }
      };
      reader.readAsText(file);
    });

    // 权限按钮
    const handleReqNotify = async () => {
      await CourseNotifications.requestDisplayPermission();
      await syncNotificationsAndUI(true);
    };
    const handleReqExact = async () => {
      await CourseNotifications.openExactAlarmSettings();
      await refreshPermissionUI();
    };
    const handleReqOverlay = async () => {
      await CourseNotifications.requestOverlayPermission();
      await refreshPermissionUI();
    };
    const handleOpenSysNotify = async () => {
      await CourseNotifications.openSystemNotificationSettings();
    };
    const handleReqBattery = async () => {
      await CourseNotifications.requestIgnoreBatteryOptimizations();
      await refreshPermissionUI();
    };

    document.getElementById('btn-req-notify').addEventListener('click', handleReqNotify);
    document.getElementById('guide-btn-notify').addEventListener('click', handleReqNotify);
    document.getElementById('btn-req-exact').addEventListener('click', handleReqExact);
    document.getElementById('guide-btn-exact').addEventListener('click', handleReqExact);
    document.getElementById('btn-req-overlay').addEventListener('click', handleReqOverlay);
    document.getElementById('guide-btn-overlay').addEventListener('click', handleReqOverlay);
    document.getElementById('btn-open-sys-notify').addEventListener('click', handleOpenSysNotify);
    document.getElementById('guide-btn-sys-notify').addEventListener('click', handleOpenSysNotify);
    document.getElementById('btn-req-battery').addEventListener('click', handleReqBattery);
    document.getElementById('guide-btn-battery').addEventListener('click', handleReqBattery);

    document.getElementById('btn-resync-notify').addEventListener('click', async () => {
      await syncNotificationsAndUI(true);
    });
    document.getElementById('btn-preview-island').addEventListener('click', async () => {
      const res = await CourseNotifications.showIslandTest(0);
      if (res.ok) {
        showToast('已弹出灵动岛胶囊，可看顶部实时跳秒倒计时');
      } else {
        showToast(res.reason || '请先开启悬浮窗权限');
      }
    });
    document.getElementById('btn-test-notify').addEventListener('click', async () => {
      const res = await CourseNotifications.sendTestNotification(settings);
      if (res.ok) {
        showToast('已安排 5 秒后测试提醒，可回桌面或锁屏验证');
      } else {
        showToast(res.reason || '发送失败，请先完善权限');
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        renderAllViews();
        syncNotificationsAndUI(false);
      }
    });
  }

  const systemDarkQuery = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
  function applyTheme(mode) {
    const isDark =
      mode === 'dark' || (mode === 'auto' && Boolean(systemDarkQuery && systemDarkQuery.matches));
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    const metaTheme = document.getElementById('meta-theme-color');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#000000' : '#f2f2f7');
    }
  }
  if (systemDarkQuery && typeof systemDarkQuery.addEventListener === 'function') {
    systemDarkQuery.addEventListener('change', () => {
      if (settings.themeMode === 'auto') applyTheme('auto');
    });
  }

  async function init() {
    // 若本地 WebView 缓存曾被系统清理，自动从 Android 原生 SharedPreferences 恢复课表数据
    const restored = await CourseStorage.restoreFromNativeIfNeeded();
    if (restored) {
      settings = CourseStorage.loadSettings();
      courses = CourseStorage.loadCourses(settings.periodTimes);
      adjustments = CourseStorage.loadAdjustments();
      viewingWeek = Math.max(1, CourseSchedule.getWeekNumber(settings.semesterStartDate, new Date()));
    }

    applyTheme(settings.themeMode);
    currentBgImage = await CourseStorage.loadBgImage();
    el.adjustDate.value = CourseSchedule.formatIsoDate(new Date());
    bindEvents();
    renderPeriodEditor();
    renderAllViews();
    CourseStorage.syncAllToNative();

    const perm = await refreshPermissionUI();
    if (perm.isNative) {
      if (perm.display === 'prompt') {
        await CourseNotifications.requestDisplayPermission();
      }
      const updatedPerm = await refreshPermissionUI();
      const onboardingDone = localStorage.getItem(ONBOARDING_KEY) === '1';
      const missingCore =
        updatedPerm.display !== 'granted' ||
        updatedPerm.exactAlarm !== 'granted' ||
        (settings.notificationStyle === 'island' && !updatedPerm.overlay);

      if (!onboardingDone || missingCore) {
        openPermissionModal();
      }

      // 静默检查一次应用内更新（不阻塞界面）
      setTimeout(() => {
        CourseNotifications.checkForUpdate(settings.useMirrorUpdate)
          .then((res) => {
            if (res && res.hasUpdate) {
              el.updateCheckStatus.textContent = `发现新版本 v${res.remote.versionName}（前往设置可更新）`;
              el.updateCheckStatus.className = 'perm-status ok';
              showToast(`发现新版本 v${res.remote.versionName}，可在「设置 → 版本与在线更新」中升级`);
            }
          })
          .catch(() => {});
      }, 2500);
    }

    await syncNotificationsAndUI(false);

    setInterval(() => {
      const now = new Date();
      renderHeaderDate(now);
      renderTodayView(now);
      renderWeekGrid();
    }, 30 * 1000);
  }

  // 供 Android 系统返回键 / 侧滑返回手势调用：按层级逐级返回，只有首页才交由系统双击退出
  window.__classlyHandleBack = function () {
    const modals = [
      el.updateModal,
      el.examModal,
      el.timetableModal,
      el.importModal,
      el.importHubModal,
      el.permModal,
      el.modal,
    ];
    if (el.weekMoreMenu && !el.weekMoreMenu.classList.contains('hidden')) {
      el.weekMoreMenu.classList.add('hidden');
      return true;
    }
    for (const m of modals) {
      if (m && !m.classList.contains('hidden')) {
        if (m === el.updateModal && CourseNotifications && typeof CourseNotifications.cancelUpdateDownload === 'function') {
          CourseNotifications.cancelUpdateDownload();
        }
        m.classList.add('hidden');
        return true;
      }
    }

    if (el.detailSheet && !el.detailSheet.classList.contains('hidden')) {
      closeDetailSheet();
      return true;
    }

    const activeSubpage = document.querySelector('.settings-subpage:not(.hidden)');
    if (activeSubpage) {
      activeSubpage.classList.add('hidden');
      const home = document.getElementById('settings-home');
      if (home) home.classList.remove('hidden');
      return true;
    }

    const todayView = document.getElementById('view-today');
    if (todayView && !todayView.classList.contains('active')) {
      switchTab('view-today');
      return true;
    }

    return false;
  };

  // 个人账户与 Supabase 云端同步交互
  function initAccountUI() {
    if (!ClasslyAccount) return;
    let authMode = 'login'; // 'login' | 'signup'
    let pendingAvatarUrl = '';

    const homeAvatar = document.getElementById('home-account-avatar');
    const homeName = document.getElementById('home-account-name');
    const homeSub = document.getElementById('home-account-sub');
    const cfgDetails = document.getElementById('supabase-cfg-details');
    const cfgSummary = document.getElementById('supabase-cfg-summary');
    const cfgUrl = document.getElementById('cfg-supabase-url');
    const cfgKey = document.getElementById('cfg-supabase-key');
    const authPanel = document.getElementById('account-auth-panel');
    const profilePanel = document.getElementById('account-profile-panel');
    const btnLoginMode = document.getElementById('btn-auth-mode-login');
    const btnSignupMode = document.getElementById('btn-auth-mode-signup');
    const btnAuthSubmit = document.getElementById('btn-auth-submit');
    const authMsg = document.getElementById('auth-msg');
    const avatarPreview = document.getElementById('profile-avatar-preview');
    const emailLabel = document.getElementById('profile-email-label');
    const nickInput = document.getElementById('profile-nickname');
    const schoolInput = document.getElementById('profile-school');
    const majorInput = document.getElementById('profile-major');
    const yearInput = document.getElementById('profile-enroll-year');
    const syncHint = document.getElementById('sync-status-hint');

    const renderAvatarEl = (node, url, fallbackText) => {
      if (!node) return;
      if (url) {
        node.style.backgroundImage = `url("${url}")`;
        node.textContent = '';
      } else {
        node.style.backgroundImage = 'none';
        node.textContent = (fallbackText || 'c').slice(0, 1).toUpperCase();
      }
    };

    const refreshAccountUI = () => {
      const cfg = ClasslyAccount.getConfig();
      const configured = ClasslyAccount.isConfigured();
      if (cfgUrl) cfgUrl.value = cfg.url;
      if (cfgKey) cfgKey.value = cfg.anonKey;
      if (cfgSummary) {
        cfgSummary.textContent = configured ? '云端服务配置（已连接 Supabase）' : '云端服务配置（请先填写 Supabase）';
      }
      if (cfgDetails && !configured) cfgDetails.open = true;

      const session = ClasslyAccount.getSession();
      const profile = ClasslyAccount.getCachedProfile();
      const lastSync = ClasslyAccount.getLastSyncTime();

      if (session && session.user) {
        const email = session.user.email || '';
        const displayName = profile.nickname || email.split('@')[0] || 'classly 用户';
        const subText = [profile.school, profile.major].filter(Boolean).join(' · ') || '已登录 · 点击管理资料与云同步';
        renderAvatarEl(homeAvatar, profile.avatar_url, displayName);
        if (homeName) homeName.textContent = displayName;
        if (homeSub) homeSub.textContent = subText;

        authPanel.classList.add('hidden');
        profilePanel.classList.remove('hidden');
        if (emailLabel) emailLabel.textContent = email;
        pendingAvatarUrl = profile.avatar_url || '';
        renderAvatarEl(avatarPreview, pendingAvatarUrl, displayName);
        if (nickInput) nickInput.value = profile.nickname || '';
        if (schoolInput) schoolInput.value = profile.school || '';
        if (majorInput) majorInput.value = profile.major || '';
        if (yearInput) yearInput.value = profile.enroll_year || '';
        if (syncHint) {
          syncHint.textContent = lastSync
            ? `上次同步：${new Date(lastSync).toLocaleString('zh-CN', { hour12: false })}`
            : '上次同步：尚未同步';
        }
      } else {
        renderAvatarEl(homeAvatar, '', 'c');
        if (homeName) homeName.textContent = '登录 classly 账号';
        if (homeSub) homeSub.textContent = '开启多设备云端同步';
        authPanel.classList.remove('hidden');
        profilePanel.classList.add('hidden');
      }
    };

    const setAuthMode = (mode) => {
      authMode = mode;
      btnLoginMode.classList.toggle('active', mode === 'login');
      btnSignupMode.classList.toggle('active', mode === 'signup');
      btnAuthSubmit.textContent = mode === 'login' ? '登录' : '注册账号';
      authMsg.textContent = '';
    };
    btnLoginMode.addEventListener('click', () => setAuthMode('login'));
    btnSignupMode.addEventListener('click', () => setAuthMode('signup'));

    document.getElementById('btn-save-supabase-cfg').addEventListener('click', () => {
      ClasslyAccount.saveConfig(cfgUrl.value, cfgKey.value);
      refreshAccountUI();
      if (ClasslyAccount.isConfigured()) {
        cfgDetails.open = false;
        showToast('Supabase 配置已保存');
      } else {
        showToast('请填写完整的 Project URL 与 Anon Key');
      }
    });

    document.getElementById('account-auth-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('auth-email').value.trim();
      const pwd = document.getElementById('auth-password').value;
      btnAuthSubmit.disabled = true;
      authMsg.textContent = authMode === 'login' ? '正在登录...' : '正在注册...';
      try {
        if (authMode === 'login') {
          await ClasslyAccount.signIn(email, pwd);
          await ClasslyAccount.fetchProfile().catch(() => {});
          showToast('登录成功');
          refreshAccountUI();
        } else {
          const res = await ClasslyAccount.signUp(email, pwd);
          if (res.needVerify) {
            authMsg.textContent = '注册成功，请前往邮箱点击验证链接后再登录。';
          } else {
            await ClasslyAccount.fetchProfile().catch(() => {});
            showToast('注册并登录成功');
            refreshAccountUI();
          }
        }
      } catch (err) {
        authMsg.textContent = err && err.message ? err.message : '操作失败，请重试';
      } finally {
        btnAuthSubmit.disabled = false;
      }
    });

    document.getElementById('input-profile-avatar').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const size = 160;
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          const scale = Math.max(size / img.width, size / img.height);
          const dw = img.width * scale;
          const dh = img.height * scale;
          ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
          pendingAvatarUrl = canvas.toDataURL('image/jpeg', 0.78);
          renderAvatarEl(avatarPreview, pendingAvatarUrl, nickInput.value || 'c');
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
    document.getElementById('btn-clear-avatar').addEventListener('click', () => {
      pendingAvatarUrl = '';
      renderAvatarEl(avatarPreview, '', nickInput.value || 'c');
    });

    document.getElementById('btn-save-profile').addEventListener('click', async () => {
      try {
        await ClasslyAccount.upsertProfile({
          nickname: nickInput.value,
          school: schoolInput.value,
          major: majorInput.value,
          enroll_year: yearInput.value,
          avatar_url: pendingAvatarUrl,
        });
        refreshAccountUI();
        showToast('个人资料已保存');
      } catch (err) {
        showToast(err && err.message ? err.message : '保存失败');
      }
    });

    document.getElementById('btn-cloud-push').addEventListener('click', async () => {
      try {
        const timetables = TimetableManager ? TimetableManager.snapshotActive(courses, settings, adjustments) : [];
        const exams = ClasslyExams ? ClasslyExams.loadExams() : [];
        await ClasslyAccount.pushSyncData({ courses, settings, adjustments, timetables, exams });
        refreshAccountUI();
        showToast('已成功上传到云端');
      } catch (err) {
        showToast(err && err.message ? err.message : '上传失败');
      }
    });

    document.getElementById('btn-cloud-pull').addEventListener('click', async () => {
      try {
        const remote = await ClasslyAccount.pullSyncData();
        if (!remote) {
          showToast('云端暂无备份数据');
          return;
        }
        if (Array.isArray(remote.timetables_json) && remote.timetables_json.length > 0) {
          localStorage.setItem('course_reminder_timetables_v1', JSON.stringify(remote.timetables_json));
        }
        if (remote.settings_json && typeof remote.settings_json === 'object') {
          settings = { ...settings, ...remote.settings_json };
          CourseStorage.saveSettings(settings);
          applyTheme(settings.themeMode);
        }
        if (Array.isArray(remote.courses_json)) {
          courses = remote.courses_json.map((c) => CourseStorage.normalizeCourse(c, settings.periodTimes));
          CourseStorage.saveCourses(courses, settings.periodTimes);
        }
        if (Array.isArray(remote.adjustments_json)) {
          adjustments = remote.adjustments_json;
          CourseStorage.saveAdjustments(adjustments);
        }
        if (Array.isArray(remote.exams_json) && ClasslyExams) {
          ClasslyExams.saveExams(remote.exams_json);
        }
        renderPeriodEditor();
        populateModalPeriodSelects();
        renderAllViews();
        await syncNotificationsAndUI(false);
        refreshAccountUI();
        showToast('已从云端拉取并同步到本地');
      } catch (err) {
        showToast(err && err.message ? err.message : '拉取失败');
      }
    });

    document.getElementById('btn-account-logout').addEventListener('click', async () => {
      await ClasslyAccount.signOut();
      refreshAccountUI();
      showToast('已退出登录');
    });

    refreshAccountUI();
    if (ClasslyAccount.getSession() && ClasslyAccount.isConfigured()) {
      ClasslyAccount.fetchProfile().then(refreshAccountUI).catch(() => {});
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    const splash = document.getElementById('launch-splash');
    if (splash) {
      setTimeout(() => {
        splash.remove();
      }, 2150);
    }
    init();
    initAccountUI();
  });
})();
