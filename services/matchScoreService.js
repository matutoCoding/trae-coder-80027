const { db } = require('../db/database');

const WEIGHTS = {
  subjectMatch: 25,
  gradeMatch: 20,
  timeAvailability: 20,
  budgetMatch: 15,
  teacherRating: 10,
  experience: 10
};

function calculateMatchScore(student, teacher) {
  let totalScore = 0;
  let details = {};

  const studentSubjects = (student.subjects || '').split(',').map(s => s.trim()).filter(Boolean);
  const teacherSubjects = (teacher.subjects || '').split(',').map(s => s.trim()).filter(Boolean);
  
  const subjectIntersection = studentSubjects.filter(s => teacherSubjects.includes(s));
  const subjectScore = studentSubjects.length > 0 
    ? (subjectIntersection.length / studentSubjects.length) * WEIGHTS.subjectMatch 
    : 0;
  details.subjectScore = Math.round(subjectScore);
  totalScore += subjectScore;

  const studentGrades = (student.grade || '').split(',').map(g => g.trim()).filter(Boolean);
  const teacherGrades = (teacher.grade_levels || '').split(',').map(g => g.trim()).filter(Boolean);
  
  const gradeIntersection = studentGrades.filter(g => teacherGrades.includes(g));
  const gradeScore = studentGrades.length > 0 
    ? (gradeIntersection.length / studentGrades.length) * WEIGHTS.gradeMatch 
    : 0;
  details.gradeScore = Math.round(gradeScore);
  totalScore += gradeScore;

  const timeSlots = db.prepare(`
    SELECT COUNT(*) as count FROM time_slots 
    WHERE teacher_id = ? AND status = 'available' AND date >= date('now')
  `).get(teacher.id);
  
  const timeScore = timeSlots.count > 0 ? WEIGHTS.timeAvailability : 0;
  details.timeScore = timeScore;
  totalScore += timeScore;

  if (student.budget && teacher.hourly_rate) {
    const budget = parseFloat(student.budget);
    const rate = parseFloat(teacher.hourly_rate);
    if (rate <= budget) {
      details.budgetScore = WEIGHTS.budgetMatch;
      totalScore += WEIGHTS.budgetMatch;
    } else if (rate <= budget * 1.2) {
      const budgetScore = WEIGHTS.budgetMatch * (1 - (rate - budget) / (budget * 0.5));
      details.budgetScore = Math.round(Math.max(0, budgetScore));
      totalScore += Math.max(0, budgetScore);
    } else {
      details.budgetScore = 0;
    }
  } else {
    details.budgetScore = 0;
  }

  const ratingScore = (teacher.review_score || 0) * 2;
  details.ratingScore = Math.round(ratingScore);
  totalScore += ratingScore;

  const expYears = teacher.experience_years || 0;
  const expScore = Math.min(expYears * 2, WEIGHTS.experience);
  details.expScore = Math.round(expScore);
  totalScore += expScore;

  return {
    totalScore: Math.round(totalScore),
    details,
    matchedSubjects: subjectIntersection,
    matchedGrades: gradeIntersection
  };
}

function getMatchedTeachers(studentId, limit = 20) {
  const student = db.prepare(`
    SELECT s.*, u.name as student_name 
    FROM students s 
    JOIN users u ON s.user_id = u.id 
    WHERE s.id = ?
  `).get(studentId);

  if (!student) {
    return { error: '学员不存在' };
  }

  const teachers = db.prepare(`
    SELECT t.*, u.name as teacher_name, u.avatar, u.phone
    FROM teachers t
    JOIN users u ON t.user_id = u.id
    WHERE t.status = 'approved'
  `).all();

  const results = teachers.map(teacher => {
    const matchResult = calculateMatchScore(student, teacher);
    return {
      teacher_id: teacher.id,
      teacher_name: teacher.teacher_name,
      avatar: teacher.avatar,
      subjects: teacher.subjects,
      grade_levels: teacher.grade_levels,
      experience_years: teacher.experience_years,
      hourly_rate: teacher.hourly_rate,
      review_score: teacher.review_score,
      review_count: teacher.review_count,
      bio: teacher.bio,
      match_score: matchResult.totalScore,
      match_details: matchResult.details,
      matched_subjects: matchResult.matchedSubjects,
      matched_grades: matchResult.matchedGrades
    };
  });

  results.sort((a, b) => b.match_score - a.match_score);

  return {
    student,
    matched_teachers: results.slice(0, limit),
    total_count: results.length
  };
}

function getMatchedStudents(teacherId, limit = 20) {
  const teacher = db.prepare(`
    SELECT t.*, u.name as teacher_name 
    FROM teachers t 
    JOIN users u ON t.user_id = u.id 
    WHERE t.id = ?
  `).get(teacherId);

  if (!teacher) {
    return { error: '老师不存在' };
  }

  const students = db.prepare(`
    SELECT s.*, u.name as student_name, u.avatar, u.phone
    FROM students s
    JOIN users u ON s.user_id = u.id
  `).all();

  const results = students.map(student => {
    const matchResult = calculateMatchScore(student, teacher);
    return {
      student_id: student.id,
      student_name: student.student_name,
      avatar: student.avatar,
      grade: student.grade,
      subjects: student.subjects,
      location: student.location,
      budget: student.budget,
      preferred_time: student.preferred_time,
      match_score: matchResult.totalScore,
      match_details: matchResult.details,
      matched_subjects: matchResult.matchedSubjects,
      matched_grades: matchResult.matchedGrades
    };
  });

  results.sort((a, b) => b.match_score - a.match_score);

  return {
    teacher,
    matched_students: results.slice(0, limit),
    total_count: results.length
  };
}

module.exports = {
  calculateMatchScore,
  getMatchedTeachers,
  getMatchedStudents,
  WEIGHTS
};
