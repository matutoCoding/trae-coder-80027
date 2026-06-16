const { db } = require('./db/database');

function initSeedData() {
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  if (userCount > 0) {
    console.log('检测到已有数据，跳过种子数据初始化');
    return;
  }

  console.log('正在初始化种子数据...');

  const addUser = db.prepare(`
    INSERT INTO users (wechat_userid, name, role, phone, avatar)
    VALUES (?, ?, ?, ?, ?)
  `);

  const addTeacher = db.prepare(`
    INSERT INTO teachers (user_id, subjects, grade_levels, experience_years, education, certifications, hourly_rate, bio, status, review_score, review_count)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const addStudent = db.prepare(`
    INSERT INTO students (user_id, grade, subjects, location, preferred_time, budget)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const addSlot = db.prepare(`
    INSERT INTO time_slots (teacher_id, date, start_time, end_time, status)
    VALUES (?, ?, ?, ?, 'available')
  `);

  const adminId = addUser.run('wx_admin', '管理员', 'admin', '13800000000', '').lastInsertRowid;

  const teacher1UserId = addUser.run('wx_zhang', '张老师', 'teacher', '13800000001', '').lastInsertRowid;
  addTeacher.run(
    teacher1UserId,
    '数学,物理',
    '初一,初二,初三,高一,高二',
    8,
    '北京师范大学数学系硕士',
    '高级教师资格证,数学竞赛教练',
    250,
    '擅长激发学生学习兴趣，教学方法灵活多样，多名学生考入重点学校。',
    'approved',
    4.8,
    36
  );

  const teacher2UserId = addUser.run('wx_li', '李老师', 'teacher', '13800000002', '').lastInsertRowid;
  addTeacher.run(
    teacher2UserId,
    '英语',
    '小学,初一,初二,初三',
    5,
    '上海外国语大学英语系本科',
    '英语专业八级,TESOL认证',
    200,
    '注重听说读写全面发展，课堂氛围轻松活泼，让孩子爱上英语。',
    'approved',
    4.9,
    42
  );

  const teacher3UserId = addUser.run('wx_wang', '王老师', 'teacher', '13800000003', '').lastInsertRowid;
  addTeacher.run(
    teacher3UserId,
    '语文,作文',
    '小学,初一,初二',
    10,
    '华东师范大学中文系本科',
    '特级教师,语文教研员',
    300,
    '从教十余年，教学经验丰富，擅长作文辅导和阅读理解提升。',
    'approved',
    4.7,
    58
  );

  const teacher4UserId = addUser.run('wx_chen', '陈老师', 'teacher', '13800000004', '').lastInsertRowid;
  addTeacher.run(
    teacher4UserId,
    '化学,生物',
    '初三,高一,高二,高三',
    6,
    '南开大学化学系硕士',
    '中级教师资格证',
    220,
    '化学实验教学专家，善于用生活中的例子解释化学原理。',
    'pending',
    0,
    0
  );

  const student1UserId = addUser.run('wx_xiaoming', '小明', 'student', '13900000001', '').lastInsertRowid;
  addStudent.run(
    student1UserId,
    '初二',
    '数学,物理,英语',
    '北京市海淀区',
    '周末上午',
    250
  );

  const student2UserId = addUser.run('wx_xiaohong', '小红', 'student', '13900000002', '').lastInsertRowid;
  addStudent.run(
    student2UserId,
    '初三',
    '数学,英语,化学',
    '北京市朝阳区',
    '工作日晚上,周末',
    200
  );

  const student3UserId = addUser.run('wx_xiaogang', '小刚', 'student', '13900000003', '').lastInsertRowid;
  addStudent.run(
    student3UserId,
    '高一',
    '数学,物理,化学',
    '北京市西城区',
    '周末全天',
    280
  );

  const student4UserId = addUser.run('wx_xiaoli', '小丽', 'student', '13900000004', '').lastInsertRowid;
  addStudent.run(
    student4UserId,
    '小学五年级',
    '英语,语文,数学',
    '北京市东城区',
    '周六周日下午',
    180
  );

  const today = new Date();
  const dates = [];
  for (let i = 0; i < 7; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() + i);
    dates.push(date.toISOString().split('T')[0]);
  }

  const timeSlots = [
    { start: '09:00', end: '10:00' },
    { start: '10:30', end: '11:30' },
    { start: '14:00', end: '15:00' },
    { start: '15:30', end: '16:30' },
    { start: '19:00', end: '20:00' },
  ];

  for (let teacherId = 1; teacherId <= 4; teacherId++) {
    dates.forEach((date, dateIndex) => {
      const dayOfWeek = new Date(date).getDay();
      if (teacherId === 1) {
        if (dateIndex % 2 === 0) {
          addSlot.run(teacherId, date, '09:00', '10:00');
          addSlot.run(teacherId, date, '10:30', '11:30');
        }
        if (dayOfWeek === 0 || dayOfWeek === 6) {
          addSlot.run(teacherId, date, '14:00', '15:00');
          addSlot.run(teacherId, date, '15:30', '16:30');
        }
      } else if (teacherId === 2) {
        if (dayOfWeek === 6) {
          timeSlots.forEach(slot => {
            addSlot.run(teacherId, date, slot.start, slot.end);
          });
        } else if (dayOfWeek >= 1 && dayOfWeek <= 5) {
          addSlot.run(teacherId, date, '19:00', '20:00');
        }
      } else if (teacherId === 3) {
        if (dayOfWeek === 0 || dayOfWeek === 6) {
          addSlot.run(teacherId, date, '09:00', '11:00');
          addSlot.run(teacherId, date, '14:00', '16:00');
        }
      } else {
        if (dateIndex % 3 === 0) {
          addSlot.run(teacherId, date, '10:00', '12:00');
          addSlot.run(teacherId, date, '15:00', '17:00');
        }
      }
    });
  }

  console.log('种子数据初始化完成！');
  console.log('');
  console.log('测试账号：');
  console.log('  学员端：小明、小红、小刚、小丽');
  console.log('  老师端：张老师、李老师、王老师、陈老师(待审核)');
  console.log('  管理员：管理员');
  console.log('');
}

module.exports = { initSeedData };
