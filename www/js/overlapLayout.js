/**
 * 独立模块：冲突课程并排布局算法（纯函数，支持 Node 单元测试与浏览器）
 * 输入：同一天内已按开始节次排序或未排序的课程块数组 [{ startPeriod, endPeriod, ... }]
 * 输出：为每个块附加 { colIndex, colCount }，用于周课表网格同列并排显示
 */
(function (root) {
  function computeOverlapLayout(blocks) {
    if (!Array.isArray(blocks) || blocks.length === 0) return [];

    // 按星期分组
    const byDay = new Map();
    blocks.forEach((blk) => {
      const day = Number(blk.course ? blk.course.dayOfWeek : blk.dayOfWeek) || 1;
      if (!byDay.has(day)) byDay.set(day, []);
      byDay.get(day).push({
        ...blk,
        _sp: Number(blk.startPeriod) || 1,
        _ep: Math.max(Number(blk.startPeriod) || 1, Number(blk.endPeriod) || 1),
      });
    });

    const result = [];
    for (const dayList of byDay.values()) {
      dayList.sort((a, b) => (a._sp !== b._sp ? a._sp - b._sp : b._ep - a._ep));

      // 拆分为互不相连的重叠簇
      const clusters = [];
      let currentCluster = [];
      let clusterMaxEnd = -1;

      for (const item of dayList) {
        if (currentCluster.length === 0 || item._sp <= clusterMaxEnd) {
          currentCluster.push(item);
          if (item._ep > clusterMaxEnd) clusterMaxEnd = item._ep;
        } else {
          clusters.push(currentCluster);
          currentCluster = [item];
          clusterMaxEnd = item._ep;
        }
      }
      if (currentCluster.length > 0) clusters.push(currentCluster);

      // 每个簇内做贪心列分配
      for (const cluster of clusters) {
        const colEnds = [];
        for (const item of cluster) {
          let assignedCol = -1;
          for (let c = 0; c < colEnds.length; c++) {
            if (colEnds[c] < item._sp) {
              assignedCol = c;
              colEnds[c] = item._ep;
              break;
            }
          }
          if (assignedCol === -1) {
            assignedCol = colEnds.length;
            colEnds.push(item._ep);
          }
          item.colIndex = assignedCol;
        }
        const totalCols = Math.max(1, colEnds.length);
        for (const item of cluster) {
          item.colCount = totalCols;
          delete item._sp;
          delete item._ep;
          result.push(item);
        }
      }
    }

    return result;
  }

  const api = { computeOverlapLayout };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.CourseOverlapLayout = api;
})(typeof window !== 'undefined' ? window : globalThis);
