const { db } = require('../db/database');

function getUserByWechatId(wechatUserid) {
  const user = db.prepare('SELECT * FROM users WHERE wechat_userid = ?').get(wechatUserid);
  return user;
}

function getUserById(userId) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  return user;
}

function createUser(wechatUserid, name, role, phone = '', avatar = '') {
  const existing = getUserByWechatId(wechatUserid);
  if (existing) {
    return { success: false, error: '用户已存在', user: existing };
  }

  const result = db.prepare(`
    INSERT INTO users (wechat_userid, name, role, phone, avatar)
    VALUES (?, ?, ?, ?, ?)
  `).run(wechatUserid, name, role, phone, avatar);

  const user = getUserById(result.lastInsertRowid);

  if (role === 'student') {
    db.prepare(`
      INSERT INTO students (user_id, grade, subjects, location, budget)
      VALUES (?, '', '', '', 0)
    `).run(result.lastInsertRowid);
  }

  return { success: true, user };
}

function updateStudentProfile(userId, profileData) {
  const student = db.prepare('SELECT * FROM students WHERE user_id = ?').get(userId);

  if (!student) {
    return { success: false, error: '学员档案不存在' };
  }

  db.prepare(`
    UPDATE students 
    SET grade = ?, subjects = ?, location = ?, preferred_time = ?, budget = ?
    WHERE user_id = ?
  `).run(
    profileData.grade || student.grade,
    profileData.subjects || student.subjects,
    profileData.location || student.location,
    profileData.preferred_time || student.preferred_time,
    profileData.budget || student.budget,
    userId
  );

  return { success: true, message: '资料已更新' };
}

function getStudentProfile(userId) {
  const student = db.prepare(`
    SELECT s.*, u.name, u.avatar, u.phone, u.wechat_userid
    FROM students s
    JOIN users u ON s.user_id = u.id
    WHERE s.user_id = ?
  `).get(userId);

  return student;
}

function getStudentById(studentId) {
  const student = db.prepare(`
    SELECT s.*, u.name, u.avatar, u.phone
    FROM students s
    JOIN users u ON s.user_id = u.id
    WHERE s.id = ?
  `).get(studentId);

  return student;
}

function loginOrRegister(wechatUserid, name, role = 'student') {
  let user = getUserByWechatId(wechatUserid);

  if (!user) {
    const result = createUser(wechatUserid, name, role);
    if (result.success) {
      user = result.user;
    } else {
      return { success: false, error: result.error };
    }
  }

  let profile = null;
  if (user.role === 'student') {
    profile = getStudentProfile(user.id);
  } else if (user.role === 'teacher') {
    const teacherService = require('./teacherService');
    profile = teacherService.getTeacherByUserId(user.id);
  }

  return {
    success: true,
    user,
    profile
  };
}

module.exports = {
  getUserByWechatId,
  getUserById,
  createUser,
  updateStudentProfile,
  getStudentProfile,
  getStudentById,
  loginOrRegister
};
