const { db } = require('../db/database');

function submitTeacherProfile(userId, profileData) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  
  if (!user) {
    return { success: false, error: '用户不存在' };
  }

  const existing = db.prepare('SELECT * FROM teachers WHERE user_id = ?').get(userId);

  if (existing) {
    if (existing.status === 'pending') {
      return { success: false, error: '资质审核中，请耐心等待' };
    }
    
    db.prepare(`
      UPDATE teachers 
      SET subjects = ?, grade_levels = ?, experience_years = ?, 
          education = ?, certifications = ?, hourly_rate = ?, 
          bio = ?, status = 'pending'
      WHERE user_id = ?
    `).run(
      profileData.subjects,
      profileData.grade_levels,
      profileData.experience_years || 0,
      profileData.education || '',
      profileData.certifications || '',
      profileData.hourly_rate || 0,
      profileData.bio || '',
      userId
    );

    return { success: true, message: '资料已更新，重新进入审核流程' };
  }

  db.prepare(`
    INSERT INTO teachers (user_id, subjects, grade_levels, experience_years, education, certifications, hourly_rate, bio, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')
  `).run(
    userId,
    profileData.subjects,
    profileData.grade_levels,
    profileData.experience_years || 0,
    profileData.education || '',
    profileData.certifications || '',
    profileData.hourly_rate || 0,
    profileData.bio || ''
  );

  return { success: true, message: '资料已提交，等待审核' };
}

function getTeacherProfile(teacherId) {
  const teacher = db.prepare(`
    SELECT t.*, u.name, u.avatar, u.phone, u.wechat_userid
    FROM teachers t
    JOIN users u ON t.user_id = u.id
    WHERE t.id = ?
  `).get(teacherId);

  if (!teacher) {
    return { success: false, error: '老师不存在' };
  }

  return { success: true, teacher };
}

function getTeacherByUserId(userId) {
  const teacher = db.prepare(`
    SELECT t.*, u.name, u.avatar, u.phone
    FROM teachers t
    JOIN users u ON t.user_id = u.id
    WHERE t.user_id = ?
  `).get(userId);

  return teacher;
}

function reviewTeacher(teacherId, approved, comment = '') {
  const teacher = db.prepare('SELECT * FROM teachers WHERE id = ?').get(teacherId);

  if (!teacher) {
    return { success: false, error: '老师不存在' };
  }

  if (teacher.status !== 'pending') {
    return { success: false, error: '该老师不在待审核状态' };
  }

  const status = approved ? 'approved' : 'rejected';
  
  db.prepare(`
    UPDATE teachers SET status = ? WHERE id = ?
  `).run(status, teacherId);

  db.prepare(`
    INSERT INTO audit_logs (user_id, action, detail)
    VALUES (?, 'teacher_review', ?)
  `).run(teacher.user_id, `审核结果: ${status}, 备注: ${comment}`);

  return { 
    success: true, 
    status,
    message: approved ? '审核通过' : '审核未通过'
  };
}

function getPendingTeachers() {
  const teachers = db.prepare(`
    SELECT t.*, u.name, u.avatar, u.phone
    FROM teachers t
    JOIN users u ON t.user_id = u.id
    WHERE t.status = 'pending'
    ORDER BY t.created_at DESC
  `).all();

  return teachers;
}

function getApprovedTeachers() {
  const teachers = db.prepare(`
    SELECT t.*, u.name, u.avatar, u.phone
    FROM teachers t
    JOIN users u ON t.user_id = u.id
    WHERE t.status = 'approved'
    ORDER BY t.review_score DESC, t.review_count DESC
  `).all();

  return teachers;
}

function scheduleTrialLesson(studentId, teacherId, timeSlotId, subject) {
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId);
  const teacher = db.prepare('SELECT * FROM teachers WHERE id = ?').get(teacherId);

  if (!student || !teacher) {
    return { success: false, error: '学员或老师不存在' };
  }

  const slot = db.prepare('SELECT * FROM time_slots WHERE id = ?').get(timeSlotId);
  
  if (!slot) {
    return { success: false, error: '时段不存在' };
  }

  if (slot.status !== 'available') {
    return { success: false, error: '时段不可用' };
  }

  const existingIntention = db.prepare(`
    SELECT * FROM intentions 
    WHERE student_id = ? AND teacher_id = ? AND status = 'pending' AND trial_lesson = 1
  `).get(studentId, teacherId);

  if (existingIntention) {
    return { success: false, error: '已有试听申请，请等待回应', intentionId: existingIntention.id };
  }

  const result = db.prepare(`
    INSERT INTO intentions (student_id, teacher_id, subject, time_slot_id, student_intent, trial_lesson)
    VALUES (?, ?, ?, ?, 1, 1)
  `).run(studentId, teacherId, subject, timeSlotId);

  return {
    success: true,
    intentionId: result.lastInsertRowid,
    message: '试听课申请已提交，等待老师确认'
  };
}

function confirmTrialLesson(intentionId, teacherId) {
  const intention = db.prepare('SELECT * FROM intentions WHERE id = ?').get(intentionId);

  if (!intention) {
    return { success: false, error: '意愿记录不存在' };
  }

  if (intention.teacher_id !== teacherId) {
    return { success: false, error: '无权操作此意愿' };
  }

  if (intention.trial_lesson !== 1) {
    return { success: false, error: '此不是试听课申请' };
  }

  const slot = db.prepare('SELECT * FROM time_slots WHERE id = ?').get(intention.time_slot_id);
  if (slot && slot.status !== 'available') {
    return { success: false, error: '时段已被占用' };
  }

  db.prepare(`
    UPDATE intentions SET teacher_intent = 1 WHERE id = ?
  `).run(intentionId);

  const bookingResult = db.prepare(`
    INSERT INTO bookings (intention_id, student_id, teacher_id, time_slot_id, subject, lesson_type, status)
    VALUES (?, ?, ?, ?, ?, 'trial', 'confirmed')
  `).run(
    intentionId,
    intention.student_id,
    intention.teacher_id,
    intention.time_slot_id,
    intention.subject
  );

  db.prepare(`
    UPDATE time_slots 
    SET status = 'trial', booking_id = ?
    WHERE id = ?
  `).run(bookingResult.lastInsertRowid, intention.time_slot_id);

  db.prepare(`
    UPDATE intentions 
    SET status = 'matched', match_time = datetime('now')
    WHERE id = ?
  `).run(intentionId);

  return {
    success: true,
    bookingId: bookingResult.lastInsertRowid,
    message: '试听课已确认'
  };
}

function addReview(bookingId, studentId, teacherId, score, comment = '') {
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);

  if (!booking) {
    return { success: false, error: '预约不存在' };
  }

  if (booking.status !== 'completed') {
    return { success: false, error: '课程完成后才能评价' };
  }

  const existingReview = db.prepare('SELECT * FROM reviews WHERE booking_id = ?').get(bookingId);
  if (existingReview) {
    return { success: false, error: '已评价过此课程' };
  }

  db.prepare(`
    INSERT INTO reviews (booking_id, student_id, teacher_id, score, comment)
    VALUES (?, ?, ?, ?, ?)
  `).run(bookingId, studentId, teacherId, score, comment);

  const stats = db.prepare(`
    SELECT AVG(score) as avg_score, COUNT(*) as count
    FROM reviews WHERE teacher_id = ?
  `).get(teacherId);

  db.prepare(`
    UPDATE teachers SET review_score = ?, review_count = ? WHERE id = ?
  `).run(stats.avg_score || 0, stats.count || 0, teacherId);

  return { success: true, message: '评价成功' };
}

function getTeacherReviews(teacherId, limit = 20) {
  const reviews = db.prepare(`
    SELECT r.*, u.name as student_name, u.avatar, b.lesson_type
    FROM reviews r
    JOIN students s ON r.student_id = s.id
    JOIN users u ON s.user_id = u.id
    JOIN bookings b ON r.booking_id = b.id
    WHERE r.teacher_id = ?
    ORDER BY r.created_at DESC
    LIMIT ?
  `).all(teacherId, limit);

  return reviews;
}

module.exports = {
  submitTeacherProfile,
  getTeacherProfile,
  getTeacherByUserId,
  reviewTeacher,
  getPendingTeachers,
  getApprovedTeachers,
  scheduleTrialLesson,
  confirmTrialLesson,
  addReview,
  getTeacherReviews
};
