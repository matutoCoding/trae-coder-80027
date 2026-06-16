const { db } = require('../db/database');

function checkTimeOverlap(teacherId, date, startTime, endTime, excludeSlotId = null) {
  let query = `
    SELECT * FROM time_slots 
    WHERE teacher_id = ? 
      AND date = ? 
      AND status != 'cancelled'
      AND (
        (start_time < ? AND end_time > ?) OR
        (start_time < ? AND end_time > ?) OR
        (start_time >= ? AND end_time <= ?)
      )
  `;
  
  const params = [teacherId, date, endTime, startTime, endTime, startTime, startTime, endTime];
  
  if (excludeSlotId) {
    query += ' AND id != ?';
    params.push(excludeSlotId);
  }
  
  const overlapping = db.prepare(query).all(...params);
  
  return {
    hasConflict: overlapping.length > 0,
    conflictingSlots: overlapping
  };
}

function addTimeSlot(teacherId, date, startTime, endTime) {
  const teacher = db.prepare('SELECT * FROM teachers WHERE id = ?').get(teacherId);
  if (!teacher) {
    return { success: false, error: '老师不存在' };
  }

  const conflict = checkTimeOverlap(teacherId, date, startTime, endTime);
  if (conflict.hasConflict) {
    return { 
      success: false, 
      error: '时段冲突', 
      conflictingSlots: conflict.conflictingSlots 
    };
  }

  const result = db.prepare(`
    INSERT INTO time_slots (teacher_id, date, start_time, end_time, status)
    VALUES (?, ?, ?, ?, 'available')
  `).run(teacherId, date, startTime, endTime);

  return {
    success: true,
    slotId: result.lastInsertRowid
  };
}

function batchAddTimeSlots(teacherId, slots) {
  const results = [];
  const successSlots = [];
  const failedSlots = [];

  const stmt = db.prepare(`
    INSERT INTO time_slots (teacher_id, date, start_time, end_time, status)
    VALUES (?, ?, ?, ?, 'available')
  `);

  const addMany = db.transaction((slotList) => {
    for (const slot of slotList) {
      const conflict = checkTimeOverlap(teacherId, slot.date, slot.start_time, slot.end_time);
      if (conflict.hasConflict) {
        failedSlots.push({
          ...slot,
          error: '时段冲突'
        });
      } else {
        const result = stmt.run(teacherId, slot.date, slot.start_time, slot.end_time);
        successSlots.push({
          id: result.lastInsertRowid,
          ...slot
        });
      }
    }
  });

  addMany(slots);

  return {
    success: true,
    successCount: successSlots.length,
    failedCount: failedSlots.length,
    successSlots,
    failedSlots
  };
}

function getTeacherTimeSlots(teacherId, date = null, status = null) {
  let query = 'SELECT * FROM time_slots WHERE teacher_id = ?';
  const params = [teacherId];

  if (date) {
    query += ' AND date = ?';
    params.push(date);
  }

  if (status) {
    query += ' AND status = ?';
    params.push(status);
  }

  query += ' ORDER BY date ASC, start_time ASC';

  const slots = db.prepare(query).all(...params);
  return slots;
}

function getAvailableTimeSlots(teacherId, startDate = null) {
  let query = `
    SELECT * FROM time_slots 
    WHERE teacher_id = ? AND status = 'available'
  `;
  const params = [teacherId];

  if (startDate) {
    query += ' AND date >= ?';
    params.push(startDate);
  }

  query += ' ORDER BY date ASC, start_time ASC';

  const slots = db.prepare(query).all(...params);
  return slots;
}

function bookTimeSlot(slotId, bookingId) {
  const slot = db.prepare('SELECT * FROM time_slots WHERE id = ?').get(slotId);
  
  if (!slot) {
    return { success: false, error: '时段不存在' };
  }

  if (slot.status !== 'available') {
    return { success: false, error: '时段不可预约' };
  }

  db.prepare(`
    UPDATE time_slots 
    SET status = 'booked', booking_id = ?
    WHERE id = ? AND status = 'available'
  `).run(bookingId, slotId);

  return { success: true };
}

function releaseTimeSlot(slotId) {
  const slot = db.prepare('SELECT * FROM time_slots WHERE id = ?').get(slotId);
  
  if (!slot) {
    return { success: false, error: '时段不存在' };
  }

  db.prepare(`
    UPDATE time_slots 
    SET status = 'available', booking_id = NULL
    WHERE id = ?
  `).run(slotId);

  return { success: true };
}

function cancelTimeSlot(slotId) {
  const slot = db.prepare('SELECT * FROM time_slots WHERE id = ?').get(slotId);
  
  if (!slot) {
    return { success: false, error: '时段不存在' };
  }

  if (slot.status === 'booked') {
    return { success: false, error: '已预约的时段不能直接取消，请先退订' };
  }

  db.prepare(`
    UPDATE time_slots SET status = 'cancelled' WHERE id = ?
  `).run(slotId);

  return { success: true };
}

function checkStudentBookingConflict(studentId, date, startTime, endTime, excludeBookingId = null) {
  let query = `
    SELECT b.*, ts.date, ts.start_time, ts.end_time
    FROM bookings b
    JOIN time_slots ts ON b.time_slot_id = ts.id
    WHERE b.student_id = ? 
      AND b.status = 'confirmed'
      AND ts.date = ?
      AND (
        (ts.start_time < ? AND ts.end_time > ?) OR
        (ts.start_time < ? AND ts.end_time > ?) OR
        (ts.start_time >= ? AND ts.end_time <= ?)
      )
  `;

  const params = [studentId, date, endTime, startTime, endTime, startTime, startTime, endTime];

  if (excludeBookingId) {
    query += ' AND b.id != ?';
    params.push(excludeBookingId);
  }

  const conflicts = db.prepare(query).all(...params);

  return {
    hasConflict: conflicts.length > 0,
    conflictingBookings: conflicts
  };
}

module.exports = {
  checkTimeOverlap,
  addTimeSlot,
  batchAddTimeSlots,
  getTeacherTimeSlots,
  getAvailableTimeSlots,
  bookTimeSlot,
  releaseTimeSlot,
  cancelTimeSlot,
  checkStudentBookingConflict
};
