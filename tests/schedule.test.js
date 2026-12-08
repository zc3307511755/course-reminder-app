const test = require('node:test');
const assert = require('node:assert/strict');
const schedule = require('../www/js/schedule.js');

const DEFAULT_PERIODS = [
  { period: 1, start: '08:00', end: '08:45' },
  { period: 2, start: '08:55', end: '09:40' },
  { period: 3, start: '10:00', end: '10:45' },
  { period: 4, start: '10:55', end: '11:40' },
  { period: 5, start: '14:00', end: '14:45' },
  { period: 6, start: '14:55', end: '15:40' },
];

test('getIsoWeekday 正确将周一到周日映射为 1 到 7', () => {
  assert.equal(schedule.getIsoWeekday(new Date(2026, 11, 7)), 1);
  assert.equal(schedule.getIsoWeekday(new Date(2026, 11, 13)), 7);
});

test('getWeekNumber 与 isCourseActiveInWeek 正确判断周次范围与单双周', () => {
  // 学期开始 2026-09-07（周一），2026-09-21 是第 3 周（单周）
  const week3 = schedule.getWeekNumber('2026-09-07', new Date(2026, 8, 21));
  assert.equal(week3, 3);

  assert.equal(
    schedule.isCourseActiveInWeek({ startWeek: 1, endWeek: 16, weekType: 'odd' }, week3),
    true
  );
  assert.equal(
    schedule.isCourseActiveInWeek({ startWeek: 1, endWeek: 16, weekType: 'even' }, week3),
    false
  );
  assert.equal(
    schedule.isCourseActiveInWeek({ startWeek: 5, endWeek: 16, weekType: 'all' }, week3),
    false
  );
});

test('getTodaySummary 按周次过滤今日课程并正确判定状态', () => {
  const now = new Date(2026, 11, 7, 10, 30, 0); // 第 1 周周一 10:30
  const semesterStart = '2026-12-07';
  const courses = [
    { id: '2', name: '高等数学', dayOfWeek: 1, startTime: '14:00', endTime: '15:40', room: 'A302', startWeek: 1, endWeek: 16, weekType: 'all' },
    { id: '1', name: '大学英语', dayOfWeek: 1, startTime: '08:00', endTime: '09:40', room: 'B101', startWeek: 1, endWeek: 16, weekType: 'all' },
    { id: '3', name: '数据结构', dayOfWeek: 1, startTime: '10:00', endTime: '11:40', room: 'C205', startWeek: 1, endWeek: 16, weekType: 'odd' },
    { id: '5', name: '双周实验课', dayOfWeek: 1, startTime: '16:00', endTime: '17:40', room: 'E101', startWeek: 1, endWeek: 16, weekType: 'even' },
  ];

  const summary = schedule.getTodaySummary(courses, now, semesterStart);
  assert.equal(summary.currentWeek, 1);
  assert.equal(summary.todayCourses.length, 3); // 双周实验课在第 1 周被过滤
  assert.deepEqual(
    summary.todayCourses.map((c) => [c.name, c.status]),
    [
      ['大学英语', 'finished'],
      ['数据结构', 'ongoing'],
      ['高等数学', 'upcoming'],
    ]
  );
  assert.match(summary.hero.title, /3 小时 30 分钟后有课：高等数学/);
});

test('buildUpcomingNotifications 按周次与提醒开关生成未来 7 天通知', () => {
  const now = new Date(2026, 11, 7, 12, 10, 0);
  const courses = [
    { id: 'c1', name: '午后课程', dayOfWeek: 1, startTime: '13:00', endTime: '14:40', room: 'A101', startWeek: 1, endWeek: 16, weekType: 'all' },
    { id: 'c2', name: '下午课程', dayOfWeek: 1, startTime: '14:00', endTime: '15:40', room: 'A202', startWeek: 1, endWeek: 16, weekType: 'all' },
    { id: 'c3', name: '下周才开始', dayOfWeek: 2, startTime: '10:00', endTime: '11:40', room: 'A303', startWeek: 2, endWeek: 16, weekType: 'all' },
  ];
  const settings = {
    notificationsEnabled: true,
    leadMinutes: 60,
    semesterStartDate: '2026-12-07',
  };

  const list = schedule.buildUpcomingNotifications(courses, settings, now, 7);
  assert.equal(list.length, 1);
  assert.equal(list[0].courseName, '下午课程');
  assert.equal(list[0].triggerAt.getHours(), 13);
});

test('parseTimetableBlocks 能够根据 OCR 坐标还原星期、课程、教室、教师与节次', () => {
  const blocks = [
    { text: '周一', left: 120, top: 10, right: 200, bottom: 40 },
    { text: '周二', left: 220, top: 10, right: 300, bottom: 40 },
    { text: '周三', left: 320, top: 10, right: 400, bottom: 40 },
    { text: '周四', left: 420, top: 10, right: 500, bottom: 40 },
    { text: '周五', left: 520, top: 10, right: 600, bottom: 40 },
    { text: '周六', left: 620, top: 10, right: 700, bottom: 40 },
    { text: '周日', left: 720, top: 10, right: 800, bottom: 40 },

    { text: '高等数学\n1-2节 1-16周(单)\n教学楼A302\n张伟', left: 120, top: 70, right: 200, bottom: 160 },
    { text: '大学英语\n3-4节 2-15周\n@B205', left: 320, top: 200, right: 400, bottom: 290 },
  ];

  const parsed = schedule.parseTimetableBlocks(blocks, DEFAULT_PERIODS, 820, 900);
  assert.equal(parsed.length, 2);

  assert.equal(parsed[0].dayOfWeek, 1);
  assert.equal(parsed[0].name, '高等数学');
  assert.equal(parsed[0].startTime, '08:00');
  assert.equal(parsed[0].endTime, '09:40');
  assert.equal(parsed[0].startWeek, 1);
  assert.equal(parsed[0].endWeek, 16);
  assert.equal(parsed[0].weekType, 'odd');
  assert.equal(parsed[0].room, '教学楼A302');
  assert.equal(parsed[0].teacher, '张伟');

  assert.equal(parsed[1].dayOfWeek, 3);
  assert.equal(parsed[1].name, '大学英语');
  assert.equal(parsed[1].startTime, '10:00');
  assert.equal(parsed[1].endTime, '11:40');
  assert.equal(parsed[1].startWeek, 2);
  assert.equal(parsed[1].endWeek, 15);
  assert.equal(parsed[1].room, 'B205');
});
