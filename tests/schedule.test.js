const test = require('node:test');
const assert = require('node:assert/strict');
const schedule = require('../www/js/schedule.js');

const DEFAULT_PERIODS = schedule.generatePeriodTimes();

test('generatePeriodTimes 与 resolveCourseTimes 实现作息表和课程自动联动', () => {
  const customPeriods = schedule.generatePeriodTimes({
    morningStart: '08:30',
    afternoonStart: '14:30',
    eveningStart: '19:30',
    classDuration: 45,
    breakDuration: 10,
    bigBreakDuration: 20,
  });
  assert.equal(customPeriods[0].start, '08:30');
  assert.equal(customPeriods[0].end, '09:15');
  assert.equal(customPeriods[4].start, '14:30');

  const resolved = schedule.resolveCourseTimes(
    { startPeriod: 1, endPeriod: 2, useCustomTime: false, startTime: '08:00', endTime: '09:40' },
    customPeriods
  );
  assert.equal(resolved.startTime, '08:30');
  assert.equal(resolved.endTime, '10:10');
});

test('getDatesOfWeek 返回指定教学周周一至周日的日历日期', () => {
  const days = schedule.getDatesOfWeek('2026-12-07', 2);
  assert.equal(days.length, 7);
  assert.equal(days[0].isoDate, '2026-12-14');
  assert.equal(days[0].monthDay, '12/14');
  assert.equal(days[6].isoDate, '2026-12-20');
});

test('parseCsvCourses 支持节次与具体时间混合导入', () => {
  const csv = schedule.buildCsvTemplate();
  const list = schedule.parseCsvCourses(csv, DEFAULT_PERIODS);
  assert.equal(list.length, 2);
  assert.equal(list[0].name, '高等数学');
  assert.equal(list[0].startPeriod, 1);
  assert.equal(list[0].endPeriod, 2);
  assert.equal(list[0].useCustomTime, false);
  assert.equal(list[1].name, '大学英语');
  assert.equal(list[1].useCustomTime, true);
  assert.equal(list[1].startTime, '08:00');
});

test('parseTextCourses 能从粘贴的多行文本中提取课程', () => {
  const text = '星期二\n线性代数\n3-4节 1-16周\n@A201\n王老师\n\n星期四\n操作系统\n5-6节 1-12周(单)\n实验楼305';
  const list = schedule.parseTextCourses(text, DEFAULT_PERIODS);
  assert.equal(list.length, 2);
  assert.equal(list[0].dayOfWeek, 2);
  assert.equal(list[0].startPeriod, 3);
  assert.equal(list[0].endPeriod, 4);
  assert.equal(list[1].dayOfWeek, 4);
  assert.equal(list[1].weekType, 'odd');
});

test('parseTimetableBlocks 利用左列节次锚点标定位置并拆分同格叠放课程', () => {
  const blocks = [
    { text: '周一', left: 120, top: 10, right: 200, bottom: 40 },
    { text: '周二', left: 220, top: 10, right: 300, bottom: 40 },
    { text: '1', left: 10, top: 60, right: 40, bottom: 110 },
    { text: '2', left: 10, top: 120, right: 40, bottom: 170 },
    { text: '3', left: 10, top: 180, right: 40, bottom: 230 },
    { text: '4', left: 10, top: 240, right: 40, bottom: 290 },
    { text: '高等数学\n1-8周\n教学楼A302\n大学物理\n9-16周\n@B105', left: 120, top: 65, right: 200, bottom: 165 },
  ];

  const parsed = schedule.parseTimetableBlocks(blocks, DEFAULT_PERIODS, 820, 600);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].name, '高等数学');
  assert.equal(parsed[0].startPeriod, 1);
  assert.equal(parsed[0].endPeriod, 2);
  assert.equal(parsed[1].name, '大学物理');
  assert.equal(parsed[1].room, 'B105');
});

test('generatePeriodTimes 与 getGridLayoutMeta 正确支持 4 节大课制与 8 节标准制', () => {
  const four = schedule.generatePeriodTimes({ totalPeriods: 4, morningStart: '08:00', afternoonStart: '14:00', classDuration: 90, breakDuration: 20 });
  assert.equal(four.length, 4);
  assert.equal(four[0].start, '08:00');
  assert.equal(four[0].end, '09:30');
  assert.equal(four[2].start, '14:00');
  assert.equal(four[3].end, '17:20');

  const layout4 = schedule.getGridLayoutMeta(4, 50);
  assert.equal(layout4.morningEnd, 2);
  assert.equal(layout4.afternoonEnd, 0);
  assert.ok(layout4.rowHeight >= 108);

  const eight = schedule.generatePeriodTimes({ totalPeriods: 8 });
  assert.equal(eight.length, 8);
  const layout8 = schedule.getGridLayoutMeta(8, 50);
  assert.equal(layout8.morningEnd, 4);
  assert.equal(layout8.afternoonEnd, 0);
  assert.ok(layout8.rowHeight >= 60);
});

test('buildUpcomingNotifications 支持单门课独立提前提醒分钟数', () => {
  const now = new Date('2026-12-07T06:00:00');
  const settings = {
    notificationsEnabled: true,
    leadMinutes: 60,
    semesterStartDate: '2026-12-07',
    periodTimes: DEFAULT_PERIODS,
  };
  const courses = [
    {
      id: 'c_global',
      name: '高等数学',
      dayOfWeek: 1,
      startPeriod: 1,
      endPeriod: 2,
      useCustomTime: false,
      startTime: '08:00',
      endTime: '09:40',
      room: 'A101',
      activeWeeks: [1],
      remindMinutes: null,
    },
    {
      id: 'c_custom',
      name: '实验课',
      dayOfWeek: 1,
      startPeriod: 3,
      endPeriod: 4,
      useCustomTime: false,
      startTime: '10:00',
      endTime: '11:40',
      room: 'B202',
      activeWeeks: [1],
      remindMinutes: 15,
    },
  ];
  const items = schedule.buildUpcomingNotifications(courses, settings, now, 1, []);
  assert.equal(items.length, 2);
  const mathItem = items.find((i) => i.courseId === 'c_global');
  const labItem = items.find((i) => i.courseId === 'c_custom');
  assert.equal(mathItem.leadMinutes, 60);
  assert.equal(mathItem.triggerAt.getHours(), 7);
  assert.equal(mathItem.triggerAt.getMinutes(), 0);
  assert.equal(labItem.leadMinutes, 15);
  assert.equal(labItem.triggerAt.getHours(), 9);
  assert.equal(labItem.triggerAt.getMinutes(), 45);
});

test('findCourseConflicts 正确检测同星期同周次的时间重叠并忽略自身与错周课程', () => {
  const existing = [
    {
      id: 'c1',
      name: '高数',
      dayOfWeek: 1,
      startPeriod: 1,
      endPeriod: 2,
      useCustomTime: false,
      startTime: '08:00',
      endTime: '09:40',
      room: 'A101',
      activeWeeks: [1, 3, 5],
    },
    {
      id: 'c2',
      name: '英语',
      dayOfWeek: 1,
      startPeriod: 1,
      endPeriod: 2,
      useCustomTime: false,
      startTime: '08:00',
      endTime: '09:40',
      room: 'A202',
      activeWeeks: [2, 4, 6],
    },
  ];

  // 与 c1 重叠，与 c2 错周不重叠
  const hits = schedule.findCourseConflicts(
    {
      id: 'c3',
      name: '线代',
      dayOfWeek: 1,
      startPeriod: 2,
      endPeriod: 3,
      useCustomTime: false,
      startTime: '08:55',
      endTime: '10:45',
      activeWeeks: [1, 3],
    },
    existing,
    DEFAULT_PERIODS
  );
  assert.equal(hits.length, 1);
  assert.equal(hits[0].id, 'c1');
  assert.deepEqual(hits[0].overlapWeeks, [1, 3]);

  // 编辑自身时不报冲突
  const selfHits = schedule.findCourseConflicts(existing[0], existing, DEFAULT_PERIODS);
  assert.equal(selfHits.length, 0);
});

test('computeOverlapLayout 将同一天重叠课程自动分配到并排列', () => {
  const { computeOverlapLayout } = require('../www/js/overlapLayout.js');
  const laidOut = computeOverlapLayout([
    { course: { id: 'a', dayOfWeek: 1 }, startPeriod: 1, endPeriod: 2 },
    { course: { id: 'b', dayOfWeek: 1 }, startPeriod: 2, endPeriod: 3 },
    { course: { id: 'c', dayOfWeek: 1 }, startPeriod: 5, endPeriod: 6 },
  ]);
  const a = laidOut.find((x) => x.course.id === 'a');
  const b = laidOut.find((x) => x.course.id === 'b');
  const c = laidOut.find((x) => x.course.id === 'c');
  assert.equal(a.colCount, 2);
  assert.equal(b.colCount, 2);
  assert.notEqual(a.colIndex, b.colIndex);
  assert.equal(c.colCount, 1);
  assert.equal(c.colIndex, 0);
});
