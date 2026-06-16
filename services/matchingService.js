const { db } = require('../db/database');
const scheduleService = require('./scheduleService');
const matchScoreService = require('./matchScoreService');

function studentExpressIntent(studentId, teacherId, subject, timeSlotId = null, trialLesson = false) {
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId);
  const teacher = db.prepare('SELECT * FROM teachers WHERE id = ?').get(teacherId);

  if (!student) {
    return { success: false, error: '学员不存在' };
  }
  if (!teacher) {
    return { success: false, error: '老师不存在' };
  }

  let existingIntention = db.prepare(`
    SELECT * FROM intentions 
    WHERE student_id = ? AND teacher_id = ? AND status = 'pending'
  `).get(studentId, teacherId);

  if (existingIntention) {
    if (existingIntention.student_intent === 1) {
      return { 
        success: false, 
        error: '您已经表达过意愿了', 
        intentionId: existingIntention.id 
      };
    }

    db.prepare(`
      UPDATE intentions 
      SET student_intent = 1, subject = ?, time_slot_id = ?, trial_lesson = ?
      WHERE id = ?
    `).run(subject, timeSlotId, trialLesson ? 1 : 0, existingIntention.id);

    existingIntention = db.prepare('SELECT * FROM intentions WHERE id = ?').get(existingIntention.id);
  } else {
    const result = db.prepare(`
      INSERT INTO intentions (student_id, teacher_id, subject, time_slot_id, student_intent, trial_lesson)
      VALUES (?, ?, ?, ?, 1, ?)
    `).run(studentId, teacherId, subject, timeSlotId, trialLesson ? 1 : 0);

    existingIntention = db.prepare('SELECT * FROM intentions WHERE id = ?').get(result.lastInsertRowid);
  }

  if (existingIntention.teacher_intent === 1) {
    return confirmMatch(existingIntention.id);
  }

  return {
    success: true,
    intentionId: existingIntention.id,
    status: 'pending',
    message: '已表达意愿，等待老师回应'
  };
}

function teacherExpressIntent(teacherId, studentId, subject, timeSlotId = null, trialLesson = false) {
  const teacher = db.prepare('SELECT * FROM teachers WHERE id = ?').get(teacherId);
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId);

  if (!teacher) {
    return { success: false, error: '老师不存在' };
  }
  if (!student) {
    return { success: false, error: '学员不存在' };
  }

  let existingIntention = db.prepare(`
    SELECT * FROM intentions 
    WHERE student_id = ? AND teacher_id = ? AND status = 'pending'
  `).get(studentId, teacherId);

  if (existingIntention) {
    if (existingIntention.teacher_intent === 1) {
      return { 
        success: false, 
        error: '您已经表达过意愿了', 
        intentionId: existingIntention.id 
      };
    }

    db.prepare(`
      UPDATE intentions 
      SET teacher_intent = 1, subject = ?, time_slot_id = ?, trial_lesson = ?
      WHERE id = ?
    `).run(subject, timeSlotId, trialLesson ? 1 : 0, existingIntention.id);

    existingIntention = db.prepare('SELECT * FROM intentions WHERE id = ?').get(existingIntention.id);
  } else {
    const result = db.prepare(`
      INSERT INTO intentions (student_id, teacher_id, subject, time_slot_id, teacher_intent, trial_lesson)
      VALUES (?, ?, ?, ?, 1, ?)
    `).run(studentId, teacherId, subject, timeSlotId, trialLesson ? 1 : 0);

    existingIntention = db.prepare('SELECT * FROM intentions WHERE id = ?').get(result.lastInsertRowid);
  }

  if (existingIntention.student_intent === 1) {
    return confirmMatch(existingIntention.id);
  }

  return {
    success: true,
    intentionId: existingIntention.id,
    status: 'pending',
    message: '已表达意愿，等待学员回应'
  };
}

function confirmMatch(intentionId) {
  const intention = db.prepare('SELECT * FROM intentions WHERE id = ?').get(intentionId);

  if (!intention) {
    return { success: false, error: '意愿记录不存在' };
  }

  if (intention.status === 'matched') {
    return { success: false, error: '已经撮合成功' };
  }

  if (intention.student_intent !== 1 || intention.teacher_intent !== 1) {
    return { success: false, error: '双方意愿未达成一致' };
  }

  let bookingId = null;

  if (intention.time_slot_id) {
    const slot = db.prepare('SELECT * FROM time_slots WHERE id = ?').get(intention.time_slot_id);
    
    if (slot) {
      const studentConflict = scheduleService.checkStudentBookingConflict(
        intention.student_id, 
        slot.date, 
        slot.start_time, 
        slot.end_time
      );

      if (studentConflict.hasConflict) {
        return { 
          success: false, 
          error: '学员该时段已有其他课程安排',
          conflicts: studentConflict.conflictingBookings
        };
      }

      const bookingResult = db.prepare(`
        INSERT INTO bookings (intention_id, student_id, teacher_id, time_slot_id, subject, lesson_type, status)
        VALUES (?, ?, ?, ?, ?, ?, 'confirmed')
      `).run(
        intention.id, 
        intention.student_id, 
        intention.teacher_id, 
        intention.time_slot_id, 
        intention.subject,
        intention.trial_lesson ? 'trial' : 'formal'
      );

      bookingId = bookingResult.lastInsertRowid;

      scheduleService.bookTimeSlot(intention.time_slot_id, bookingId);
    }
  }

  db.prepare(`
    UPDATE intentions 
    SET status = 'matched', match_time = datetime('now')
    WHERE id = ?
  `).run(intentionId);

  return {
    success: true,
    intentionId,
    status: 'matched',
    bookingId,
    message: '双向匹配成功！'
  };
}

function cancelIntention(intentionId, cancelBy) {
  const intention = db.prepare('SELECT * FROM intentions WHERE id = ?').get(intentionId);

  if (!intention) {
    return { success: false, error: '意愿记录不存在' };
  }

  if (intention.status === 'matched') {
    return { success: false, error: '已撮合成功的意愿不能取消，请退订课程' };
  }

  db.prepare(`
    UPDATE intentions SET status = 'cancelled' WHERE id = ?
  `).run(intentionId);

  return { success: true };
}

function cancelBooking(bookingId, cancelBy) {
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);

  if (!booking) {
    return { success: false, error: '预约不存在' };
  }

  if (booking.status === 'cancelled') {
    return { success: false, error: '预约已取消' };
  }

  db.prepare(`
    UPDATE bookings 
    SET status = 'cancelled', cancel_time = datetime('now'), cancel_by = ?
    WHERE id = ?
  `).run(cancelBy, bookingId);

  if (booking.time_slot_id) {
    scheduleService.releaseTimeSlot(booking.time_slot_id);
  }

  return { 
    success: true,
    message: '退订成功，时段已释放'
  };
}

function getStudentIntentions(studentId, status = null) {
  let query = `
    SELECT i.*, t.id as teacher_id, u.name as teacher_name, u.avatar,
           t.subjects, t.hourly_rate, t.review_score,
           ts.date, ts.start_time, ts.end_time
    FROM intentions i
    JOIN teachers t ON i.teacher_id = t.id
    JOIN users u ON t.user_id = u.id
    LEFT JOIN time_slots ts ON i.time_slot_id = ts.id
    WHERE i.student_id = ?
  `;
  const params = [studentId];

  if (status) {
    query += ' AND i.status = ?';
    params.push(status);
  }

  query += ' ORDER BY i.created_at DESC';

  return db.prepare(query).all(...params);
}

function getTeacherIntentions(teacherId, status = null) {
  let query = `
    SELECT i.*, s.id as student_id, u.name as student_name, u.avatar,
           s.grade, s.subjects as student_subjects,
           ts.date, ts.start_time, ts.end_time
    FROM intentions i
    JOIN students s ON i.student_id = s.id
    JOIN users u ON s.user_id = u.id
    LEFT JOIN time_slots ts ON i.time_slot_id = ts.id
    WHERE i.teacher_id = ?
  `;
  const params = [teacherId];

  if (status) {
    query += ' AND i.status = ?';
    params.push(status);
  }

  query += ' ORDER BY i.created_at DESC';

  return db.prepare(query).all(...params);
}

function getStudentBookings(studentId, status = null) {
  let query = `
    SELECT b.*, t.id as teacher_id, u.name as teacher_name, u.avatar,
           ts.date, ts.start_time, ts.end_time,
           t.subjects, t.hourly_rate
    FROM bookings b
    JOIN teachers t ON b.teacher_id = t.id
    JOIN users u ON t.user_id = u.id
    JOIN time_slots ts ON b.time_slot_id = ts.id
    WHERE b.student_id = ?
  `;
  const params = [studentId];

  if (status) {
    query += ' AND b.status = ?';
    params.push(status);
  }

  query += ' ORDER BY ts.date DESC, ts.start_time DESC';

  return db.prepare(query).all(...params);
}

function getTeacherBookings(teacherId, status = null) {
  let query = `
    SELECT b.*, s.id as student_id, u.name as student_name, u.avatar,
           ts.date, ts.start_time, ts.end_time,
           s.grade
    FROM bookings b
    JOIN students s ON b.student_id = s.id
    JOIN users u ON s.user_id = u.id
    JOIN time_slots ts ON b.time_slot_id = ts.id
    WHERE b.teacher_id = ?
  `;
  const params = [teacherId];

  if (status) {
    query += ' AND b.status = ?';
    params.push(status);
  }

  query += ' ORDER BY ts.date DESC, ts.start_time DESC';

  return db.prepare(query).all(...params);
}

module.exports = {
  studentExpressIntent,
  teacherExpressIntent,
  confirmMatch,
  cancelIntention,
  cancelBooking,
  getStudentIntentions,
  getTeacherIntentions,
  getStudentBookings,
  getTeacherBookings
};
