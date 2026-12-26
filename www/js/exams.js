/**
 * 独立模块：考试与重要日程倒计时管理
 * 数据存储在 localStorage（classly_exams_v1），与首页极简卡片联动
 */
(function (global) {
  const EXAMS_KEY = 'classly_exams_v1';

  function loadExams() {
    try {
      const list = JSON.parse(localStorage.getItem(EXAMS_KEY) || '[]');
      if (!Array.isArray(list)) return [];
      return list.filter(
        (e) => e && typeof e.id === 'string' && typeof e.name === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date)
      );
    } catch (_) {
      return [];
    }
  }

  function saveExams(list) {
    localStorage.setItem(EXAMS_KEY, JSON.stringify(list));
  }

  function daysUntil(dateIso, now) {
    const [y, m, d] = dateIso.split('-').map(Number);
    const target = new Date(y, m - 1, d, 0, 0, 0, 0);
    const base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    return Math.round((target.getTime() - base.getTime()) / 86400000);
  }

  function escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderExamsSection(containerEl, now) {
    if (!containerEl) return;
    const list = loadExams()
      .map((e) => ({ ...e, diffDays: daysUntil(e.date, now || new Date()) }))
      .filter((e) => e.diffDays >= 0)
      .sort((a, b) => a.diffDays - b.diffDays);

    if (list.length === 0) {
      containerEl.innerHTML = '';
      containerEl.classList.add('hidden');
      return;
    }

    containerEl.classList.remove('hidden');
    containerEl.innerHTML = list
      .slice(0, 4)
      .map((e) => {
        const badgeText = e.diffDays === 0 ? '今天' : `${e.diffDays} 天`;
        const urgentClass = e.diffDays <= 3 ? 'is-urgent' : '';
        const meta = [e.date, e.room].filter(Boolean).join(' · ');
        return `
          <div class="exam-card ${urgentClass}">
            <div class="exam-info">
              <div class="exam-name">${escapeHtml(e.name)}</div>
              <div class="exam-meta">${escapeHtml(meta)}</div>
            </div>
            <div class="exam-end">
              <span class="exam-days">${badgeText}</span>
              <button type="button" class="exam-del-btn" data-exam-del="${escapeHtml(e.id)}" aria-label="删除考试">×</button>
            </div>
          </div>`;
      })
      .join('');
  }

  function addExam(name, dateIso, room) {
    const cleanName = String(name || '').trim();
    if (!cleanName || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return null;
    const list = loadExams();
    const record = {
      id: 'ex_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5),
      name: cleanName.slice(0, 30),
      date: dateIso,
      room: String(room || '').trim().slice(0, 24),
    };
    list.push(record);
    saveExams(list);
    return record;
  }

  function removeExam(id) {
    const filtered = loadExams().filter((e) => e.id !== id);
    saveExams(filtered);
    return filtered;
  }

  global.ClasslyExams = {
    loadExams,
    saveExams,
    addExam,
    removeExam,
    renderExamsSection,
    daysUntil,
  };
})(window);
