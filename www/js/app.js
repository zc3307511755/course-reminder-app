/**
 * 主界面交互模块：管理课程、周次计算、图片导入预览、灵动岛设置与权限引导
 */
(function () {
  const { CourseStorage, CourseSchedule, CourseNotifications } = window;
  const ONBOARDING_KEY = 'course_reminder_onboarding_v2';

  let courses = CourseStorage.loadCourses();
  let settings = CourseStorage.loadSettings();
  let pendingImportItems = [];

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
    allCount: document.getElementById('all-count'),
    allList: document.getElementById('all-course-list'),

    settingEnabled: document.getElementById('setting-enabled'),
    settingStyle: document.getElementById('setting-style'),
    settingLeadMinutes: document.getElementById('setting-lead-minutes'),
    settingSemesterStart: document.getElementById('setting-semester-start'),
    semesterWeekHint: document.getElementById('semester-week-hint'),
    periodEditor: document.getElementById('period-editor'),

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

    importModal: document.getElementById('import-modal'),
    importSummary: document.getElementById('import-summary'),
    importRawText: document.getElementById('import-raw-text'),
    importPreviewList: document.getElementById('import-preview-list'),

    modal: document.getElementById('course-modal'),
    modalTitle: document.getElementById('modal-title'),
    form: document.getElementById('course-form'),
    inputId: document.getElementById('course-id'),
    inputName: document.getElementById('course-name'),
    inputDay: document.getElementById('course-day'),
    inputStart: document.getElementById('course-start'),
    inputEnd: document.getElementById('course-end'),
    inputRoom: document.getElementById('course-room'),
    inputTeacher: document.getElementById('course-teacher'),
    inputStartWeek: document.getElementById('course-start-week'),
    inputEndWeek: document.getElementById('course-end-week'),
    inputWeekType: document.getElementById('course-week-type'),
    formError: document.getElementById('form-error'),
    toast: document.getElementById('toast'),
  };

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.add('hidden');
    }, 2600);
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
    const statusClass = course.status ? `status-${course.status}` : '';
    const tagHtml = statusLabel
      ? `<span class="status-tag ${course.status}">${statusLabel}</span>`
      : '';
    const weekTypeText =
      course.weekType && course.weekType !== 'all'
        ? `（${CourseSchedule.WEEKTYPE_LABELS[course.weekType]}）`
        : '';
    const teacherHtml = course.teacher
      ? `<span>👤 ${escapeHtml(course.teacher)}</span>`
      : '';

    return `
      <article class="course-card ${statusClass}" data-id="${escapeHtml(course.id)}">
        <div class="course-main">
          <div class="course-top-row">
            <span class="course-name">${escapeHtml(course.name)}</span>
            ${tagHtml}
          </div>
          <div class="course-meta">
            <span>🕒 ${escapeHtml(course.startTime)} - ${escapeHtml(course.endTime)}</span>
            <span>📍 ${escapeHtml(course.room)}</span>
            ${teacherHtml}
            <span>📅 ${course.startWeek}-${course.endWeek}周${weekTypeText}</span>
          </div>
        </div>
        <div class="course-actions">
          <button class="btn-chip" data-action="edit" data-id="${escapeHtml(course.id)}" type="button">编辑</button>
          <button class="btn-chip danger" data-action="delete" data-id="${escapeHtml(course.id)}" type="button">删除</button>
        </div>
      </article>
    `;
  }

  function renderTodayView(now) {
    const summary = CourseSchedule.getTodaySummary(courses, now, settings.semesterStartDate);
    const { hero, todayCourses } = summary;

    el.nextBanner.classList.remove('is-ongoing', 'is-done');
    if (hero.state === 'ongoing') el.nextBanner.classList.add('is-ongoing');
    if (hero.state === 'done' || hero.state === 'empty') el.nextBanner.classList.add('is-done');

    el.heroBadge.textContent = hero.badge;
    el.heroTitle.textContent = hero.title;
    el.heroDesc.textContent = hero.desc;
    el.todayCount.textContent = `${todayCourses.length} 节`;

    if (todayCourses.length === 0) {
      el.todayList.innerHTML =
        '<div class="empty-box">今天暂无需要上的课程。你可以点击右上角「+ 添加课程」，或去「全部课程」点击「📷 图片导入」。</div>';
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

  function renderAllCoursesView() {
    const sorted = CourseSchedule.sortCourses(courses);
    el.allCount.textContent = `${sorted.length} 门`;

    if (sorted.length === 0) {
      el.allList.innerHTML =
        '<div class="empty-box">还没有课程。你可以点击右上角「+ 添加课程」，或点击上方「📷 图片导入」从课表截图离线识别。</div>';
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

  function renderPeriodEditor() {
    const rows = settings.periodTimes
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
      rows +
      '<button id="btn-save-periods" class="btn-primary" type="button">保存作息时间表</button>';

    document.getElementById('btn-save-periods').addEventListener('click', () => {
      const inputs = el.periodEditor.querySelectorAll('input[data-period-idx]');
      const updated = settings.periodTimes.map((p) => ({ ...p }));
      inputs.forEach((inp) => {
        const idx = Number(inp.dataset.periodIdx);
        const field = inp.dataset.field;
        if (updated[idx] && inp.value) {
          updated[idx][field] = inp.value;
        }
      });
      settings.periodTimes = updated;
      CourseStorage.saveSettings(settings);
      showToast('学校作息时间表已保存');
    });
  }

  function renderSettingsControls() {
    el.settingEnabled.checked = settings.notificationsEnabled;
    el.settingStyle.value = settings.notificationStyle;
    el.settingLeadMinutes.value = String(settings.leadMinutes);
    el.settingSemesterStart.value = settings.semesterStartDate;

    const currentWeek = CourseSchedule.getWeekNumber(settings.semesterStartDate, new Date());
    el.semesterWeekHint.textContent =
      currentWeek > 0
        ? `当前按此日期计算为：第 ${currentWeek} 周`
        : '当前日期早于学期开始日期（尚未开学）';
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
    renderAllCoursesView();
    renderSettingsControls();
  }

  async function syncNotificationsAndUI(showMsg) {
    try {
      const res = await CourseNotifications.rescheduleAll(courses, settings);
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

  function openCourseModal(course) {
    el.formError.classList.add('hidden');
    if (course) {
      el.modalTitle.textContent = '编辑课程';
      el.inputId.value = course.id;
      el.inputName.value = course.name;
      el.inputDay.value = String(course.dayOfWeek);
      el.inputStart.value = course.startTime;
      el.inputEnd.value = course.endTime;
      el.inputRoom.value = course.room;
      el.inputTeacher.value = course.teacher || '';
      el.inputStartWeek.value = String(course.startWeek || 1);
      el.inputEndWeek.value = String(course.endWeek || 20);
      el.inputWeekType.value = course.weekType || 'all';
    } else {
      el.modalTitle.textContent = '添加课程';
      el.inputId.value = '';
      el.inputName.value = '';
      el.inputDay.value = String(CourseSchedule.getIsoWeekday(new Date()));
      el.inputStart.value = '08:00';
      el.inputEnd.value = '09:40';
      el.inputRoom.value = '';
      el.inputTeacher.value = '';
      el.inputStartWeek.value = '1';
      el.inputEndWeek.value = '20';
      el.inputWeekType.value = 'all';
    }
    el.modal.classList.remove('hidden');
    el.inputName.focus();
  }

  function closeCourseModal() {
    el.modal.classList.add('hidden');
  }

  async function handleSaveCourse(event) {
    event.preventDefault();
    const id = el.inputId.value.trim();
    const name = el.inputName.value.trim();
    const dayOfWeek = Number(el.inputDay.value);
    const startTime = el.inputStart.value;
    const endTime = el.inputEnd.value;
    const room = el.inputRoom.value.trim();
    const teacher = el.inputTeacher.value.trim();
    const startWeek = Math.max(1, Number(el.inputStartWeek.value) || 1);
    const endWeek = Math.max(1, Number(el.inputEndWeek.value) || 20);
    const weekType = el.inputWeekType.value;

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

    if (endWeek < startWeek) {
      el.formError.textContent = '结束周不能小于起始周';
      el.formError.classList.remove('hidden');
      return;
    }

    const record = {
      id: id || CourseStorage.createId(),
      name,
      dayOfWeek,
      startTime,
      endTime,
      room,
      teacher,
      startWeek,
      endWeek,
      weekType,
    };

    if (id) {
      courses = courses.map((item) => (item.id === id ? record : item));
    } else {
      courses.push(record);
    }

    CourseStorage.saveCourses(courses);
    closeCourseModal();
    renderAllViews();
    await syncNotificationsAndUI(true);
  }

  async function handleCourseAction(event) {
    const btn = event.target.closest('button[data-action]');
    if (!btn) return;
    const id = btn.dataset.id;
    const action = btn.dataset.action;
    const target = courses.find((c) => c.id === id);
    if (!target) return;

    if (action === 'edit') {
      openCourseModal(target);
      return;
    }

    if (action === 'delete') {
      const ok = window.confirm(`确定删除课程「${target.name}」吗？`);
      if (!ok) return;
      courses = courses.filter((c) => c.id !== id);
      CourseStorage.saveCourses(courses);
      renderAllViews();
      await syncNotificationsAndUI(true);
    }
  }

  function renderImportPreviewList() {
    if (pendingImportItems.length === 0) {
      el.importPreviewList.innerHTML =
        '<div class="empty-box">未能从图片中自动切分出结构化课程，你可以展开上方「原始文字」参考，或手动添加课程。</div>';
      return;
    }

    el.importPreviewList.innerHTML = pendingImportItems
      .map(
        (item, idx) => `
      <div class="import-item" data-import-idx="${idx}">
        <label class="import-item-head">
          <input type="checkbox" data-field="selected" ${item.selected ? 'checked' : ''} />
          <span>第 ${idx + 1} 门识别课程</span>
        </label>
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
          <input class="import-input" type="time" data-field="startTime" value="${escapeHtml(item.startTime)}" />
          <input class="import-input" type="time" data-field="endTime" value="${escapeHtml(item.endTime)}" />
        </div>
        <div class="import-grid-3">
          <input class="import-input" type="text" data-field="teacher" value="${escapeHtml(item.teacher)}" placeholder="教师(选填)" />
          <input class="import-input" type="number" min="1" max="30" data-field="startWeek" value="${item.startWeek}" placeholder="起始周" />
          <input class="import-input" type="number" min="1" max="30" data-field="endWeek" value="${item.endWeek}" placeholder="结束周" />
        </div>
        <select class="import-input" data-field="weekType">
          <option value="all" ${item.weekType === 'all' ? 'selected' : ''}>全部周</option>
          <option value="odd" ${item.weekType === 'odd' ? 'selected' : ''}>仅单周</option>
          <option value="even" ${item.weekType === 'even' ? 'selected' : ''}>仅双周</option>
        </select>
      </div>
    `
      )
      .join('');
  }

  async function handleStartImageImport() {
    try {
      showToast('正在打开相册并执行离线识别...');
      const ocrResult = await CourseNotifications.pickAndRecognizeCourseImage();
      if (!ocrResult || ocrResult.cancelled) return;
      if (ocrResult.unsupported) {
        showToast('离线图片识图仅支持在安卓手机端运行');
        return;
      }

      const parsed = CourseSchedule.parseTimetableBlocks(
        ocrResult.blocks || [],
        settings.periodTimes,
        ocrResult.imageWidth,
        ocrResult.imageHeight
      );

      pendingImportItems = parsed.map((c) => ({ ...c, selected: true }));
      el.importSummary.textContent = `离线识别完成，共提取出 ${pendingImportItems.length} 门课程。请核对或修改后勾选导入：`;
      el.importRawText.textContent = ocrResult.fullText || '（未识别到文字）';
      renderImportPreviewList();
      el.importModal.classList.remove('hidden');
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
      const checked = getVal('selected').checked;
      if (!checked) return;

      const name = getVal('name').value.trim();
      const room = getVal('room').value.trim() || '待定';
      const dayOfWeek = Number(getVal('dayOfWeek').value);
      const startTime = getVal('startTime').value;
      const endTime = getVal('endTime').value;
      const teacher = getVal('teacher').value.trim();
      const startWeek = Math.max(1, Number(getVal('startWeek').value) || 1);
      const endWeek = Math.max(startWeek, Number(getVal('endWeek').value) || 20);
      const weekType = getVal('weekType').value;

      if (!name || !startTime || !endTime) return;
      toAdd.push({
        id: CourseStorage.createId(),
        name,
        dayOfWeek,
        startTime,
        endTime,
        room,
        teacher,
        startWeek,
        endWeek,
        weekType,
      });
    });

    if (toAdd.length === 0) {
      showToast('请至少保留一门有效课程');
      return;
    }

    courses = courses.concat(toAdd);
    CourseStorage.saveCourses(courses);
    el.importModal.classList.add('hidden');
    renderAllViews();
    await syncNotificationsAndUI(false);
    showToast(`成功导入 ${toAdd.length} 门课程`);
  }

  function bindEvents() {
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    document.getElementById('btn-open-add').addEventListener('click', () => openCourseModal(null));
    document.getElementById('btn-close-modal').addEventListener('click', closeCourseModal);
    document.getElementById('btn-cancel-modal').addEventListener('click', closeCourseModal);
    document.getElementById('btn-go-settings').addEventListener('click', openPermissionModal);
    document.getElementById('btn-open-guide').addEventListener('click', openPermissionModal);

    document.getElementById('btn-import-image').addEventListener('click', handleStartImageImport);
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

    el.modal.addEventListener('click', (e) => {
      if (e.target === el.modal) closeCourseModal();
    });

    el.form.addEventListener('submit', handleSaveCourse);
    el.todayList.addEventListener('click', handleCourseAction);
    el.allList.addEventListener('click', handleCourseAction);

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

    el.settingSemesterStart.addEventListener('change', async () => {
      if (el.settingSemesterStart.value) {
        settings.semesterStartDate = el.settingSemesterStart.value;
        CourseStorage.saveSettings(settings);
        renderAllViews();
        await syncNotificationsAndUI(true);
      }
    });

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
        showToast('已弹出灵动岛胶囊，请看屏幕顶部（点击 × 可关闭）');
      } else {
        showToast(res.reason || '请先开启悬浮窗权限');
      }
    });

    document.getElementById('btn-test-notify').addEventListener('click', async () => {
      const res = await CourseNotifications.sendTestNotification(settings);
      if (res.ok) {
        showToast('已安排 5 秒后测试提醒，可切回桌面或锁屏验证');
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

  async function init() {
    bindEvents();
    renderPeriodEditor();
    renderAllViews();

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
    }

    await syncNotificationsAndUI(false);

    setInterval(() => {
      const now = new Date();
      renderHeaderDate(now);
      renderTodayView(now);
    }, 30 * 1000);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
