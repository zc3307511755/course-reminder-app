/**
 * 独立模块：使用 HTML5 Canvas 将当前周课表渲染为 2x 高清 PNG 长图并触发下载
 */
(function (global) {
  function drawRoundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxWidth, maxLines) {
    const chars = String(text || '').split('');
    const lines = [];
    let cur = '';
    for (const ch of chars) {
      const next = cur + ch;
      if (ctx.measureText(next).width > maxWidth && cur) {
        lines.push(cur);
        cur = ch;
        if (lines.length >= maxLines) break;
      } else {
        cur = next;
      }
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    return lines;
  }

  async function loadImageOptional(dataUrl) {
    if (!dataUrl) return null;
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  }

  async function exportWeekAsPng(options) {
    const {
      courses,
      settings,
      viewingWeek,
      timetableName,
      bgImageDataUrl,
      schedule,
    } = options;

    const isDark =
      document.documentElement.getAttribute('data-theme') === 'dark';
    const layoutMeta = schedule.getGridLayoutMeta(
      settings.totalPeriods,
      settings.rowHeight
    );
    const totalP = layoutMeta.totalPeriods;
    const daysCount = settings.showWeekend ? 7 : 5;
    const activePeriods = settings.periodTimes.slice(0, totalP);
    const weekDates = schedule.getDatesOfWeek(
      settings.semesterStartDate,
      viewingWeek
    );

    const dpr = 2;
    const padX = 24;
    const headerH = 74;
    const colHeadH = 44;
    const timeColW = 54;
    const gap = 5;
    const rowH = Math.max(58, layoutMeta.rowHeight + 8);
    const colW = daysCount === 5 ? 116 : 86;
    const width = padX * 2 + timeColW + daysCount * colW + daysCount * gap;
    const gridH = colHeadH + gap + totalP * (rowH + gap);
    const footerH = 38;
    const height = headerH + gridH + footerH;

    const canvas = document.createElement('canvas');
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    // 背景
    ctx.fillStyle = isDark ? '#000000' : '#f2f2f7';
    ctx.fillRect(0, 0, width, height);

    const bgImg = await loadImageOptional(bgImageDataUrl);
    if (bgImg) {
      const scale = Math.max(width / bgImg.width, height / bgImg.height);
      const dw = bgImg.width * scale;
      const dh = bgImg.height * scale;
      ctx.drawImage(bgImg, (width - dw) / 2, (height - dh) / 2, dw, dh);
      ctx.fillStyle = isDark ? 'rgba(0,0,0,0.45)' : 'rgba(242,242,247,0.52)';
      ctx.fillRect(0, 0, width, height);
    }

    // 标题栏
    ctx.fillStyle = isDark ? '#ffffff' : '#000000';
    ctx.font = '700 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.textBaseline = 'middle';
    const title = `${timetableName || '我的课程表'} · 第 ${viewingWeek} 周`;
    ctx.fillText(title, padX, 34);

    ctx.fillStyle = isDark ? 'rgba(235,235,245,0.65)' : 'rgba(60,60,67,0.72)';
    ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    const rangeText =
      weekDates.length >= 7
        ? `${weekDates[0].monthDay} - ${weekDates[daysCount - 1].monthDay}`
        : '';
    ctx.fillText(rangeText, padX, 58);

    const gridTop = headerH;
    const cellBg = isDark ? 'rgba(28,28,30,0.88)' : 'rgba(255,255,255,0.92)';

    // 左上角表头
    drawRoundRect(ctx, padX, gridTop, timeColW, colHeadH, 10);
    ctx.fillStyle = cellBg;
    ctx.fill();
    ctx.fillStyle = isDark ? '#aeaeb2' : '#6c6c70';
    ctx.font = '600 12px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('节次', padX + timeColW / 2, gridTop + colHeadH / 2);

    // 星期表头
    for (let d = 1; d <= daysCount; d++) {
      const x = padX + timeColW + gap + (d - 1) * (colW + gap);
      drawRoundRect(ctx, x, gridTop, colW, colHeadH, 10);
      ctx.fillStyle = cellBg;
      ctx.fill();
      ctx.fillStyle = isDark ? '#ffffff' : '#000000';
      ctx.font = '600 13px -apple-system, sans-serif';
      ctx.fillText(schedule.SHORT_WEEKDAY_NAMES[d], x + colW / 2, gridTop + 16);
      ctx.fillStyle = isDark ? '#aeaeb2' : '#6c6c70';
      ctx.font = '500 11px -apple-system, sans-serif';
      ctx.fillText(weekDates[d - 1] ? weekDates[d - 1].monthDay : '', x + colW / 2, gridTop + 32);
    }

    // 左侧节次与网格线
    for (let p = 1; p <= totalP; p++) {
      const y = gridTop + colHeadH + gap + (p - 1) * (rowH + gap);
      const pt = activePeriods[p - 1];
      drawRoundRect(ctx, padX, y, timeColW, rowH, 10);
      ctx.fillStyle = cellBg;
      ctx.fill();
      ctx.fillStyle = isDark ? '#ffffff' : '#000000';
      ctx.font = '700 13px -apple-system, sans-serif';
      ctx.fillText(String(p), padX + timeColW / 2, y + rowH / 2 - 11);
      ctx.fillStyle = isDark ? '#aeaeb2' : '#6c6c70';
      ctx.font = '500 9.5px -apple-system, sans-serif';
      if (pt) {
        ctx.fillText(pt.start, padX + timeColW / 2, y + rowH / 2 + 4);
        ctx.fillText(pt.end, padX + timeColW / 2, y + rowH / 2 + 16);
      }

      if (settings.showGridLines) {
        for (let d = 1; d <= daysCount; d++) {
          const x = padX + timeColW + gap + (d - 1) * (colW + gap);
          drawRoundRect(ctx, x, y, colW, rowH, 9);
          ctx.fillStyle = isDark ? 'rgba(28,28,30,0.45)' : 'rgba(255,255,255,0.48)';
          ctx.fill();
        }
      }
    }

    // 绘制课程卡片
    for (const c of courses) {
      const d = Number(c.dayOfWeek);
      if (d < 1 || d > daysCount) continue;
      if (!schedule.isCourseActiveInWeek(c, viewingWeek)) continue;
      const resolved = schedule.resolveCourseTimes(c, activePeriods);
      const sp = Math.min(totalP, Math.max(1, resolved.startPeriod));
      const ep = Math.min(totalP, Math.max(sp, resolved.endPeriod));
      const x = padX + timeColW + gap + (d - 1) * (colW + gap);
      const y = gridTop + colHeadH + gap + (sp - 1) * (rowH + gap);
      const h = (ep - sp + 1) * rowH + (ep - sp) * gap;

      drawRoundRect(ctx, x, y, colW, h, Math.max(8, Number(settings.cardRadius) || 10));
      ctx.fillStyle = c.color || '#007aff';
      ctx.globalAlpha = Math.max(0.65, (Number(settings.cardOpacity) || 95) / 100);
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = '700 12.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      const titleLines = wrapLines(ctx, c.name, colW - 10, 3);
      const roomText = `@${c.room || '待定'}`;
      const teacherText = settings.showGridTeacher && c.teacher ? c.teacher : '';
      const totalLines = titleLines.length + 1 + (teacherText ? 1 : 0);
      const lineH = 15.5;
      let startY = y + h / 2 - ((totalLines - 1) * lineH) / 2;

      for (const ln of titleLines) {
        ctx.fillText(ln, x + colW / 2, startY);
        startY += lineH;
      }
      ctx.font = '500 10.5px -apple-system, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText(wrapLines(ctx, roomText, colW - 8, 1)[0] || '', x + colW / 2, startY);
      if (teacherText) {
        startY += 13;
        ctx.font = '500 9.5px -apple-system, sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.fillText(wrapLines(ctx, teacherText, colW - 8, 1)[0] || '', x + colW / 2, startY);
      }
    }

    // 页脚水印
    ctx.textAlign = 'right';
    ctx.fillStyle = isDark ? 'rgba(235,235,245,0.45)' : 'rgba(60,60,67,0.45)';
    ctx.font = '500 11px -apple-system, sans-serif';
    ctx.fillText('由「课程表提醒」生成', width - padX, height - 16);

    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `课程表-第${viewingWeek}周.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  }

  global.CourseImageExporter = {
    exportWeekAsPng,
  };
})(window);
