const express = require('express');
const router = express.Router();
const userService = require('../services/userService');
const teacherService = require('../services/teacherService');
const matchScoreService = require('../services/matchScoreService');
const matchingService = require('../services/matchingService');
const scheduleService = require('../services/scheduleService');

router.post('/login', (req, res) => {
  const { wechat_userid, name, role } = req.body;
  
  if (!wechat_userid || !name) {
    return res.json({ success: false, error: '缺少必要参数' });
  }

  const result = userService.loginOrRegister(wechat_userid, name, role || 'student');
  res.json(result);
});

router.get('/user/:id', (req, res) => {
  const user = userService.getUserById(req.params.id);
  if (!user) {
    return res.json({ success: false, error: '用户不存在' });
  }
  res.json({ success: true, user });
});

router.get('/student/profile', (req, res) => {
  const { user_id } = req.query;
  const profile = userService.getStudentProfile(user_id);
  if (!profile) {
    return res.json({ success: false, error: '学员档案不存在' });
  }
  res.json({ success: true, profile });
});

router.post('/student/profile', (req, res) => {
  const { user_id, grade, subjects, location, preferred_time, budget } = req.body;
  
  if (!user_id) {
    return res.json({ success: false, error: '缺少用户ID' });
  }

  const result = userService.updateStudentProfile(user_id, {
    grade, subjects, location, preferred_time, budget
  });
  res.json(result);
});

router.get('/teachers/matched', (req, res) => {
  const { student_id, limit } = req.query;
  
  if (!student_id) {
    return res.json({ success: false, error: '缺少学员ID' });
  }

  const result = matchScoreService.getMatchedTeachers(
    parseInt(student_id), 
    parseInt(limit) || 20
  );
  
  if (result.error) {
    return res.json({ success: false, error: result.error });
  }
  
  res.json({ success: true, ...result });
});

router.get('/students/matched', (req, res) => {
  const { teacher_id, limit } = req.query;
  
  if (!teacher_id) {
    return res.json({ success: false, error: '缺少老师ID' });
  }

  const result = matchScoreService.getMatchedStudents(
    parseInt(teacher_id), 
    parseInt(limit) || 20
  );
  
  if (result.error) {
    return res.json({ success: false, error: result.error });
  }
  
  res.json({ success: true, ...result });
});

router.post('/intention/student', (req, res) => {
  const { student_id, teacher_id, subject, time_slot_id, trial_lesson } = req.body;
  
  if (!student_id || !teacher_id || !subject) {
    return res.json({ success: false, error: '缺少必要参数' });
  }

  const result = matchingService.studentExpressIntent(
    parseInt(student_id),
    parseInt(teacher_id),
    subject,
    time_slot_id ? parseInt(time_slot_id) : null,
    trial_lesson || false
  );
  res.json(result);
});

router.post('/intention/teacher', (req, res) => {
  const { teacher_id, student_id, subject, time_slot_id, trial_lesson } = req.body;
  
  if (!teacher_id || !student_id || !subject) {
    return res.json({ success: false, error: '缺少必要参数' });
  }

  const result = matchingService.teacherExpressIntent(
    parseInt(teacher_id),
    parseInt(student_id),
    subject,
    time_slot_id ? parseInt(time_slot_id) : null,
    trial_lesson || false
  );
  res.json(result);
});

router.post('/intention/cancel', (req, res) => {
  const { intention_id, cancel_by } = req.body;
  
  if (!intention_id) {
    return res.json({ success: false, error: '缺少意愿ID' });
  }

  const result = matchingService.cancelIntention(parseInt(intention_id), cancel_by);
  res.json(result);
});

router.get('/intentions/student', (req, res) => {
  const { student_id, status } = req.query;
  
  if (!student_id) {
    return res.json({ success: false, error: '缺少学员ID' });
  }

  const intentions = matchingService.getStudentIntentions(parseInt(student_id), status);
  res.json({ success: true, intentions });
});

router.get('/intentions/teacher', (req, res) => {
  const { teacher_id, status } = req.query;
  
  if (!teacher_id) {
    return res.json({ success: false, error: '缺少老师ID' });
  }

  const intentions = matchingService.getTeacherIntentions(parseInt(teacher_id), status);
  res.json({ success: true, intentions });
});

router.post('/booking/cancel', (req, res) => {
  const { booking_id, cancel_by } = req.body;
  
  if (!booking_id) {
    return res.json({ success: false, error: '缺少预约ID' });
  }

  const result = matchingService.cancelBooking(parseInt(booking_id), cancel_by || 'student');
  res.json(result);
});

router.get('/bookings/student', (req, res) => {
  const { student_id, status } = req.query;
  
  if (!student_id) {
    return res.json({ success: false, error: '缺少学员ID' });
  }

  const bookings = matchingService.getStudentBookings(parseInt(student_id), status);
  res.json({ success: true, bookings });
});

router.get('/bookings/teacher', (req, res) => {
  const { teacher_id, status } = req.query;
  
  if (!teacher_id) {
    return res.json({ success: false, error: '缺少老师ID' });
  }

  const bookings = matchingService.getTeacherBookings(parseInt(teacher_id), status);
  res.json({ success: true, bookings });
});

router.get('/teacher/profile', (req, res) => {
  const { teacher_id, user_id } = req.query;
  
  if (teacher_id) {
    const result = teacherService.getTeacherProfile(parseInt(teacher_id));
    return res.json(result);
  }
  
  if (user_id) {
    const teacher = teacherService.getTeacherByUserId(parseInt(user_id));
    if (!teacher) {
      return res.json({ success: false, error: '老师档案不存在' });
    }
    return res.json({ success: true, teacher });
  }
  
  res.json({ success: false, error: '缺少参数' });
});

router.post('/teacher/profile', (req, res) => {
  const { user_id, subjects, grade_levels, experience_years, education, certifications, hourly_rate, bio } = req.body;
  
  if (!user_id) {
    return res.json({ success: false, error: '缺少用户ID' });
  }

  const result = teacherService.submitTeacherProfile(parseInt(user_id), {
    subjects, grade_levels, experience_years, education, certifications, hourly_rate, bio
  });
  res.json(result);
});

router.get('/teachers/pending', (req, res) => {
  const teachers = teacherService.getPendingTeachers();
  res.json({ success: true, teachers });
});

router.post('/teacher/review', (req, res) => {
  const { teacher_id, approved, comment } = req.body;
  
  if (!teacher_id || approved === undefined) {
    return res.json({ success: false, error: '缺少必要参数' });
  }

  const result = teacherService.reviewTeacher(parseInt(teacher_id), approved, comment);
  res.json(result);
});

router.get('/timeslots/teacher', (req, res) => {
  const { teacher_id, date, status } = req.query;
  
  if (!teacher_id) {
    return res.json({ success: false, error: '缺少老师ID' });
  }

  const slots = scheduleService.getTeacherTimeSlots(
    parseInt(teacher_id),
    date,
    status
  );
  res.json({ success: true, slots });
});

router.get('/timeslots/available', (req, res) => {
  const { teacher_id, start_date } = req.query;
  
  if (!teacher_id) {
    return res.json({ success: false, error: '缺少老师ID' });
  }

  const slots = scheduleService.getAvailableTimeSlots(
    parseInt(teacher_id),
    start_date
  );
  res.json({ success: true, slots });
});

router.post('/timeslots/add', (req, res) => {
  const { teacher_id, date, start_time, end_time } = req.body;
  
  if (!teacher_id || !date || !start_time || !end_time) {
    return res.json({ success: false, error: '缺少必要参数' });
  }

  const result = scheduleService.addTimeSlot(
    parseInt(teacher_id),
    date,
    start_time,
    end_time
  );
  res.json(result);
});

router.post('/timeslots/batch', (req, res) => {
  const { teacher_id, slots } = req.body;
  
  if (!teacher_id || !slots || !Array.isArray(slots)) {
    return res.json({ success: false, error: '缺少必要参数' });
  }

  const result = scheduleService.batchAddTimeSlots(parseInt(teacher_id), slots);
  res.json(result);
});

router.post('/timeslots/cancel', (req, res) => {
  const { slot_id } = req.body;
  
  if (!slot_id) {
    return res.json({ success: false, error: '缺少时段ID' });
  }

  const result = scheduleService.cancelTimeSlot(parseInt(slot_id));
  res.json(result);
});

router.post('/trial/schedule', (req, res) => {
  const { student_id, teacher_id, time_slot_id, subject } = req.body;
  
  if (!student_id || !teacher_id || !time_slot_id || !subject) {
    return res.json({ success: false, error: '缺少必要参数' });
  }

  const result = teacherService.scheduleTrialLesson(
    parseInt(student_id),
    parseInt(teacher_id),
    parseInt(time_slot_id),
    subject
  );
  res.json(result);
});

router.post('/trial/confirm', (req, res) => {
  const { intention_id, teacher_id } = req.body;
  
  if (!intention_id || !teacher_id) {
    return res.json({ success: false, error: '缺少必要参数' });
  }

  const result = teacherService.confirmTrialLesson(
    parseInt(intention_id),
    parseInt(teacher_id)
  );
  res.json(result);
});

router.post('/review/add', (req, res) => {
  const { booking_id, student_id, teacher_id, score, comment } = req.body;
  
  if (!booking_id || !student_id || !teacher_id || !score) {
    return res.json({ success: false, error: '缺少必要参数' });
  }

  const result = teacherService.addReview(
    parseInt(booking_id),
    parseInt(student_id),
    parseInt(teacher_id),
    parseInt(score),
    comment || ''
  );
  res.json(result);
});

router.get('/reviews/teacher', (req, res) => {
  const { teacher_id, limit } = req.query;
  
  if (!teacher_id) {
    return res.json({ success: false, error: '缺少老师ID' });
  }

  const reviews = teacherService.getTeacherReviews(
    parseInt(teacher_id),
    parseInt(limit) || 20
  );
  res.json({ success: true, reviews });
});

router.get('/match/weights', (req, res) => {
  res.json({ success: true, weights: matchScoreService.WEIGHTS });
});

module.exports = router;
