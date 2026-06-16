const API_BASE = '/api';

let currentUser = null;
let currentRole = null;
let currentProfile = null;

function showToast(message, duration = 2000) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => {
    toast.classList.remove('show');
  }, duration);
}

function showModal(modalId) {
  document.getElementById(modalId).classList.add('active');
}

function hideModal(modalId) {
  document.getElementById(modalId).classList.remove('active');
}

async function apiRequest(url, options = {}) {
  try {
    const response = await fetch(API_BASE + url, {
      headers: {
        'Content-Type': 'application/json',
      },
      ...options,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    return await response.json();
  } catch (error) {
    console.error('API请求错误:', error);
    return { success: false, error: '网络错误' };
  }
}

function getAvatar(name) {
  return name ? name.charAt(0) : '?';
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return `${month}月${day}日 ${weekdays[date.getDay()]}`;
}

function getStatusText(status) {
  const statusMap = {
    'pending': '待确认',
    'matched': '已撮合',
    'cancelled': '已取消',
    'confirmed': '已确认',
    'completed': '已完成',
    'available': '可预约',
    'booked': '已预约',
    'trial': '试听中',
    'approved': '已通过',
    'rejected': '未通过'
  };
  return statusMap[status] || status;
}

function getStatusClass(status) {
  const classMap = {
    'pending': 'status-pending',
    'matched': 'status-matched',
    'cancelled': 'status-cancelled',
    'confirmed': 'status-confirmed',
    'approved': 'status-matched',
    'rejected': 'status-cancelled'
  };
  return classMap[status] || 'status-pending';
}

async function initApp() {
  const storedUser = localStorage.getItem('tutoring_user');
  const storedRole = localStorage.getItem('tutoring_role');
  
  if (storedUser && storedRole) {
    currentUser = JSON.parse(storedUser);
    currentRole = storedRole;
    await loadProfile();
    showMainApp();
  } else {
    showPage('page-welcome');
  }
}

async function loadProfile() {
  if (currentRole === 'student') {
    const result = await apiRequest(`/student/profile?user_id=${currentUser.id}`);
    if (result.success) {
      currentProfile = result.profile;
    }
  } else if (currentRole === 'teacher') {
    const result = await apiRequest(`/teacher/profile?user_id=${currentUser.id}`);
    if (result.success) {
      currentProfile = result.teacher;
    }
  }
}

function showPage(pageId) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById(pageId).classList.add('active');
}

function showMainApp() {
  if (currentRole === 'student') {
    showStudentApp();
  } else if (currentRole === 'teacher') {
    showTeacherApp();
  } else if (currentRole === 'admin') {
    showAdminApp();
  }
}

function selectRole(role) {
  currentRole = role;
  localStorage.setItem('tutoring_role', role);
  showPage('page-login');
}

async function handleLogin() {
  const name = document.getElementById('login-name').value.trim();
  if (!name) {
    showToast('请输入姓名');
    return;
  }

  const wechatUserid = 'wx_' + name.toLowerCase().replace(/\s/g, '_');
  
  const result = await apiRequest('/login', {
    method: 'POST',
    body: { wechat_userid: wechatUserid, name, role: currentRole }
  });

  if (result.success) {
    currentUser = result.user;
    currentProfile = result.profile;
    localStorage.setItem('tutoring_user', JSON.stringify(result.user));
    showMainApp();
  } else {
    showToast(result.error || '登录失败');
  }
}

function logout() {
  currentUser = null;
  currentRole = null;
  currentProfile = null;
  localStorage.removeItem('tutoring_user');
  localStorage.removeItem('tutoring_role');
  showPage('page-welcome');
}

function showStudentApp() {
  showPage('page-student-home');
  loadStudentHome();
  setupStudentTabs();
}

function setupStudentTabs() {
  document.querySelectorAll('.student-tab').forEach(tab => {
    tab.onclick = function() {
      const target = this.dataset.page;
      document.querySelectorAll('.student-tab').forEach(t => t.classList.remove('active'));
      this.classList.add('active');
      
      document.querySelectorAll('.student-page').forEach(p => p.classList.remove('active'));
      document.getElementById(target).classList.add('active');

      if (target === 'student-home') loadStudentHome();
      if (target === 'student-teachers') loadMatchedTeachers();
      if (target === 'student-intentions') loadStudentIntentions();
      if (target === 'student-bookings') loadStudentBookings();
      if (target === 'student-profile') loadStudentProfile();
    };
  });
}

function loadStudentHome() {
  document.getElementById('student-welcome-name').textContent = currentUser.name;
  
  document.getElementById('quick-find-teacher').onclick = () => {
    document.querySelector('[data-page="student-teachers"]').click();
  };
  document.getElementById('quick-my-booking').onclick = () => {
    document.querySelector('[data-page="student-bookings"]').click();
  };
  document.getElementById('quick-intention').onclick = () => {
    document.querySelector('[data-page="student-intentions"]').click();
  };
  document.getElementById('quick-trial').onclick = () => {
    document.querySelector('[data-page="student-teachers"]').click();
  };
}

async function loadMatchedTeachers() {
  const container = document.getElementById('matched-teachers-list');
  container.innerHTML = '<div class="loading">加载中...</div>';

  const studentId = currentProfile?.id;
  if (!studentId) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">👤</div>请先完善个人资料</div>';
    return;
  }

  const result = await apiRequest(`/teachers/matched?student_id=${studentId}&limit=20`);

  if (!result.success) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">😕</div>${result.error || '加载失败'}</div>`;
    return;
  }

  if (!result.matched_teachers || result.matched_teachers.length === 0) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">🔍</div>暂无匹配的老师</div>';
    return;
  }

  container.innerHTML = result.matched_teachers.map(teacher => `
    <div class="teacher-item" onclick="showTeacherDetail(${teacher.teacher_id})">
      <div class="avatar">${getAvatar(teacher.teacher_name)}</div>
      <div class="item-info">
        <div class="item-name">${teacher.teacher_name}老师</div>
        <div class="item-desc">教龄${teacher.experience_years}年 · ${teacher.subjects}</div>
        <div class="tags">
          ${teacher.matched_subjects.slice(0, 3).map(s => `<span class="tag">${s}</span>`).join('')}
        </div>
      </div>
      <div class="match-score">
        <div class="score-number">${teacher.match_score}</div>
        <div class="score-label">契合度</div>
      </div>
    </div>
  `).join('');
}

async function showTeacherDetail(teacherId) {
  const result = await apiRequest(`/teacher/profile?teacher_id=${teacherId}`);
  
  if (!result.success) {
    showToast('加载失败');
    return;
  }

  const teacher = result.teacher;
  const studentId = currentProfile?.id;

  document.getElementById('teacher-detail-name').textContent = teacher.name + '老师';
  document.getElementById('teacher-detail-avatar').textContent = getAvatar(teacher.name);
  document.getElementById('teacher-detail-subjects').textContent = teacher.subjects || '暂无';
  document.getElementById('teacher-detail-grades').textContent = teacher.grade_levels || '暂无';
  document.getElementById('teacher-detail-exp').textContent = (teacher.experience_years || 0) + '年';
  document.getElementById('teacher-detail-rate').textContent = '¥' + (teacher.hourly_rate || 0) + '/小时';
  document.getElementById('teacher-detail-rating').textContent = (teacher.review_score || 0).toFixed(1) + '分';
  document.getElementById('teacher-detail-bio').textContent = teacher.bio || '暂无简介';
  document.getElementById('teacher-detail-education').textContent = teacher.education || '暂无';
  document.getElementById('teacher-detail-certs').textContent = teacher.certifications || '暂无';

  const matchResult = await apiRequest(`/teachers/matched?student_id=${studentId}&limit=100`);
  let matchScore = 0;
  if (matchResult.success) {
    const matched = matchResult.matched_teachers.find(t => t.teacher_id === teacherId);
    if (matched) {
      matchScore = matched.match_score;
      const details = matched.match_details;
      document.getElementById('match-details').innerHTML = `
        <div class="match-detail-item"><span class="match-detail-label">科目匹配</span><span class="match-detail-score">${details.subjectScore}分</span></div>
        <div class="match-detail-item"><span class="match-detail-label">年级匹配</span><span class="match-detail-score">${details.gradeScore}分</span></div>
        <div class="match-detail-item"><span class="match-detail-label">时间可用</span><span class="match-detail-score">${details.timeScore}分</span></div>
        <div class="match-detail-item"><span class="match-detail-label">预算匹配</span><span class="match-detail-score">${details.budgetScore}分</span></div>
        <div class="match-detail-item"><span class="match-detail-label">评价得分</span><span class="match-detail-score">${details.ratingScore}分</span></div>
        <div class="match-detail-item"><span class="match-detail-label">经验加分</span><span class="match-detail-score">${details.expScore}分</span></div>
      `;
    }
  }
  document.getElementById('teacher-detail-score').textContent = matchScore;

  document.getElementById('btn-teacher-detail-intent').onclick = () => expressIntent(teacherId, false);
  document.getElementById('btn-teacher-detail-trial').onclick = () => showTrialSchedule(teacherId);

  showModal('modal-teacher-detail');
}

async function expressIntent(teacherId, isTrial) {
  const studentId = currentProfile?.id;
  if (!studentId) {
    showToast('请先完善个人资料');
    return;
  }

  const subject = prompt('请输入想学习的科目：');
  if (!subject) return;

  const result = await apiRequest('/intention/student', {
    method: 'POST',
    body: {
      student_id: studentId,
      teacher_id: teacherId,
      subject: subject,
      trial_lesson: isTrial
    }
  });

  if (result.success) {
    if (result.status === 'matched') {
      showToast('🎉 双向匹配成功！');
    } else {
      showToast('已表达意愿，等待老师回应');
    }
    hideModal('modal-teacher-detail');
    loadStudentIntentions();
  } else {
    showToast(result.error || '操作失败');
  }
}

async function showTrialSchedule(teacherId) {
  hideModal('modal-teacher-detail');
  
  const result = await apiRequest(`/timeslots/available?teacher_id=${teacherId}`);
  
  const slotContainer = document.getElementById('trial-slots');
  
  if (!result.success || !result.slots || result.slots.length === 0) {
    slotContainer.innerHTML = '<div class="empty-state" style="padding:20px"><div class="empty-icon">📅</div>暂无可用时段</div>';
  } else {
    const slotsByDate = {};
    result.slots.forEach(slot => {
      if (!slotsByDate[slot.date]) slotsByDate[slot.date] = [];
      slotsByDate[slot.date].push(slot);
    });

    slotContainer.innerHTML = Object.entries(slotsByDate).map(([date, slots]) => `
      <div style="margin-bottom:16px">
        <div class="section-title" style="margin:0 0 8px">${formatDate(date)}</div>
        <div class="slot-grid">
          ${slots.map(slot => `
            <div class="slot-card available" data-slot-id="${slot.id}" onclick="selectTrialSlot(${slot.id})">
              ${slot.start_time}-${slot.end_time}
            </div>
          `).join('')}
        </div>
      </div>
    `).join('');
  }

  document.getElementById('btn-confirm-trial').onclick = () => confirmTrialBooking(teacherId);
  
  showModal('modal-trial-schedule');
}

let selectedTrialSlotId = null;

function selectTrialSlot(slotId) {
  selectedTrialSlotId = slotId;
  document.querySelectorAll('#trial-slots .slot-card').forEach(card => {
    card.classList.remove('selected');
  });
  document.querySelector(`#trial-slots [data-slot-id="${slotId}"]`).classList.add('selected');
}

async function confirmTrialBooking(teacherId) {
  if (!selectedTrialSlotId) {
    showToast('请选择时段');
    return;
  }

  const subject = prompt('请输入试听科目：');
  if (!subject) return;

  const studentId = currentProfile?.id;
  
  const result = await apiRequest('/trial/schedule', {
    method: 'POST',
    body: {
      student_id: studentId,
      teacher_id: teacherId,
      time_slot_id: selectedTrialSlotId,
      subject: subject
    }
  });

  if (result.success) {
    showToast('试听申请已提交');
    hideModal('modal-trial-schedule');
    selectedTrialSlotId = null;
    loadStudentIntentions();
  } else {
    showToast(result.error || '预约失败');
  }
}

async function loadStudentIntentions() {
  const container = document.getElementById('student-intentions-list');
  container.innerHTML = '<div class="loading">加载中...</div>';

  const studentId = currentProfile?.id;
  if (!studentId) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">📋</div>暂无意愿记录</div>';
    return;
  }

  const result = await apiRequest(`/intentions/student?student_id=${studentId}`);

  if (!result.success) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">😕</div>加载失败</div>';
    return;
  }

  if (!result.intentions || result.intentions.length === 0) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">📋</div>暂无意愿记录</div>';
    return;
  }

  container.innerHTML = result.intentions.map(item => `
    <div class="intention-item">
      <div class="avatar">${getAvatar(item.teacher_name)}</div>
      <div class="item-info">
        <div class="item-name">${item.teacher_name}老师</div>
        <div class="item-desc">科目：${item.subject} ${item.trial_lesson ? '· 试听课' : ''}</div>
        <div class="item-desc">
          ${item.date ? `${formatDate(item.date)} ${item.start_time}-${item.end_time}` : '待选择时段'}
        </div>
        <span class="status-badge ${getStatusClass(item.status)}">${getStatusText(item.status)}</span>
        ${item.student_intent ? '<span class="tag tag-green" style="margin-left:6px">我有意向</span>' : ''}
        ${item.teacher_intent ? '<span class="tag tag-blue" style="margin-left:6px">老师有意向</span>' : ''}
      </div>
    </div>
  `).join('');
}

async function loadStudentBookings() {
  const container = document.getElementById('student-bookings-list');
  container.innerHTML = '<div class="loading">加载中...</div>';

  const studentId = currentProfile?.id;
  if (!studentId) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">📅</div>暂无课程预约</div>';
    return;
  }

  const result = await apiRequest(`/bookings/student?student_id=${studentId}`);

  if (!result.success) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">😕</div>加载失败</div>';
    return;
  }

  if (!result.bookings || result.bookings.length === 0) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">📅</div>暂无课程预约</div>';
    return;
  }

  container.innerHTML = result.bookings.map(item => `
    <div class="booking-item">
      <div class="avatar">${getAvatar(item.teacher_name)}</div>
      <div class="item-info">
        <div class="item-name">${item.teacher_name}老师</div>
        <div class="item-desc">${item.subject} · ${item.lesson_type === 'trial' ? '试听课' : '正式课'}</div>
        <div class="item-desc">${formatDate(item.date)} ${item.start_time}-${item.end_time}</div>
        <span class="status-badge ${getStatusClass(item.status)}">${getStatusText(item.status)}</span>
      </div>
      ${item.status === 'confirmed' ? `
        <button class="btn btn-sm btn-secondary" onclick="cancelBooking(${item.id}, 'student')">退订</button>
      ` : ''}
    </div>
  `).join('');
}

async function cancelBooking(bookingId, cancelBy) {
  if (!confirm('确定要退订吗？退订后时段将被释放。')) return;

  const result = await apiRequest('/booking/cancel', {
    method: 'POST',
    body: { booking_id: bookingId, cancel_by: cancelBy }
  });

  if (result.success) {
    showToast('退订成功');
    if (currentRole === 'student') {
      loadStudentBookings();
    } else {
      loadTeacherBookings();
    }
  } else {
    showToast(result.error || '退订失败');
  }
}

async function loadStudentProfile() {
  if (!currentProfile) {
    await loadProfile();
  }

  document.getElementById('student-profile-name').textContent = currentUser.name;
  document.getElementById('student-profile-avatar').textContent = getAvatar(currentUser.name);
  document.getElementById('student-profile-phone').textContent = currentUser.phone || '未设置';
  document.getElementById('profile-grade').value = currentProfile?.grade || '';
  document.getElementById('profile-subjects').value = currentProfile?.subjects || '';
  document.getElementById('profile-location').value = currentProfile?.location || '';
  document.getElementById('profile-budget').value = currentProfile?.budget || '';
  document.getElementById('profile-preferred-time').value = currentProfile?.preferred_time || '';
}

async function saveStudentProfile() {
  const result = await apiRequest('/student/profile', {
    method: 'POST',
    body: {
      user_id: currentUser.id,
      grade: document.getElementById('profile-grade').value,
      subjects: document.getElementById('profile-subjects').value,
      location: document.getElementById('profile-location').value,
      budget: document.getElementById('profile-budget').value,
      preferred_time: document.getElementById('profile-preferred-time').value
    }
  });

  if (result.success) {
    showToast('保存成功');
    await loadProfile();
  } else {
    showToast(result.error || '保存失败');
  }
}

function showTeacherApp() {
  showPage('page-teacher-home');
  loadTeacherHome();
  setupTeacherTabs();
}

function setupTeacherTabs() {
  document.querySelectorAll('.teacher-tab').forEach(tab => {
    tab.onclick = function() {
      const target = this.dataset.page;
      document.querySelectorAll('.teacher-tab').forEach(t => t.classList.remove('active'));
      this.classList.add('active');
      
      document.querySelectorAll('.teacher-page').forEach(p => p.classList.remove('active'));
      document.getElementById(target).classList.add('active');

      if (target === 'teacher-home') loadTeacherHome();
      if (target === 'teacher-students') loadMatchedStudents();
      if (target === 'teacher-slots') loadTeacherSlots();
      if (target === 'teacher-intentions') loadTeacherIntentions();
      if (target === 'teacher-bookings') loadTeacherBookings();
      if (target === 'teacher-profile') loadTeacherProfilePage();
    };
  });
}

function loadTeacherHome() {
  document.getElementById('teacher-welcome-name').textContent = currentUser.name + '老师';
  
  const status = currentProfile?.status || 'pending';
  const statusText = getStatusText(status);
  document.getElementById('teacher-status').textContent = statusText;
  document.getElementById('teacher-status').className = 'status-badge ' + getStatusClass(status);

  document.getElementById('quick-manage-slot').onclick = () => {
    document.querySelector('[data-page="teacher-slots"]').click();
  };
  document.getElementById('quick-find-student').onclick = () => {
    document.querySelector('[data-page="teacher-students"]').click();
  };
  document.getElementById('quick-teacher-booking').onclick = () => {
    document.querySelector('[data-page="teacher-bookings"]').click();
  };
  document.getElementById('quick-teacher-intention').onclick = () => {
    document.querySelector('[data-page="teacher-intentions"]').click();
  };
}

async function loadMatchedStudents() {
  const container = document.getElementById('matched-students-list');
  container.innerHTML = '<div class="loading">加载中...</div>';

  const teacherId = currentProfile?.id;
  if (!teacherId) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">👤</div>请先完善老师资料</div>';
    return;
  }

  const result = await apiRequest(`/students/matched?teacher_id=${teacherId}&limit=20`);

  if (!result.success) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">😕</div>${result.error || '加载失败'}</div>`;
    return;
  }

  if (!result.matched_students || result.matched_students.length === 0) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">🔍</div>暂无匹配的学员</div>';
    return;
  }

  container.innerHTML = result.matched_students.map(student => `
    <div class="student-item" onclick="showStudentDetail(${student.student_id})">
      <div class="avatar">${getAvatar(student.student_name)}</div>
      <div class="item-info">
        <div class="item-name">${student.student_name}</div>
        <div class="item-desc">${student.grade || '未设置年级'} · ${student.subjects || '未设置科目'}</div>
        <div class="tags">
          ${student.matched_subjects.slice(0, 3).map(s => `<span class="tag">${s}</span>`).join('')}
        </div>
      </div>
      <div class="match-score">
        <div class="score-number">${student.match_score}</div>
        <div class="score-label">契合度</div>
      </div>
    </div>
  `).join('');
}

async function showStudentDetail(studentId) {
  const result = await apiRequest(`/student/profile?user_id=1`);
  const studentResult = await apiRequest(`/students/matched?teacher_id=${currentProfile.id}&limit=100`);
  
  let studentInfo = null;
  if (studentResult.success) {
    studentInfo = studentResult.matched_students.find(s => s.student_id === studentId);
  }

  if (studentInfo) {
    document.getElementById('student-detail-name').textContent = studentInfo.student_name;
    document.getElementById('student-detail-avatar').textContent = getAvatar(studentInfo.student_name);
    document.getElementById('student-detail-grade').textContent = studentInfo.grade || '暂无';
    document.getElementById('student-detail-subjects').textContent = studentInfo.subjects || '暂无';
    document.getElementById('student-detail-location').textContent = studentInfo.location || '暂无';
    document.getElementById('student-detail-budget').textContent = '¥' + (studentInfo.budget || 0) + '/小时';
    document.getElementById('student-detail-time').textContent = studentInfo.preferred_time || '暂无';
    document.getElementById('student-detail-score').textContent = studentInfo.match_score;

    const details = studentInfo.match_details;
    document.getElementById('student-match-details').innerHTML = `
      <div class="match-detail-item"><span class="match-detail-label">科目匹配</span><span class="match-detail-score">${details.subjectScore}分</span></div>
      <div class="match-detail-item"><span class="match-detail-label">年级匹配</span><span class="match-detail-score">${details.gradeScore}分</span></div>
      <div class="match-detail-item"><span class="match-detail-label">时间可用</span><span class="match-detail-score">${details.timeScore}分</span></div>
      <div class="match-detail-item"><span class="match-detail-label">预算匹配</span><span class="match-detail-score">${details.budgetScore}分</span></div>
    `;
  }

  document.getElementById('btn-student-detail-intent').onclick = () => teacherExpressIntent(studentId);

  showModal('modal-student-detail');
}

async function teacherExpressIntent(studentId) {
  const teacherId = currentProfile?.id;
  if (!teacherId) {
    showToast('请先完善老师资料');
    return;
  }

  const subject = prompt('请输入可教授的科目：');
  if (!subject) return;

  const result = await apiRequest('/intention/teacher', {
    method: 'POST',
    body: {
      teacher_id: teacherId,
      student_id: studentId,
      subject: subject
    }
  });

  if (result.success) {
    if (result.status === 'matched') {
      showToast('🎉 双向匹配成功！');
    } else {
      showToast('已表达意愿，等待学员回应');
    }
    hideModal('modal-student-detail');
    loadTeacherIntentions();
  } else {
    showToast(result.error || '操作失败');
  }
}

async function loadTeacherSlots() {
  const container = document.getElementById('teacher-slots-list');
  container.innerHTML = '<div class="loading">加载中...</div>';

  const teacherId = currentProfile?.id;
  if (!teacherId) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">📅</div>请先完善老师资料</div>';
    return;
  }

  const result = await apiRequest(`/timeslots/teacher?teacher_id=${teacherId}`);

  if (!result.success) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">😕</div>加载失败</div>';
    return;
  }

  if (!result.slots || result.slots.length === 0) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">📅</div>暂无排课时段</div>';
    return;
  }

  const slotsByDate = {};
  result.slots.forEach(slot => {
    if (!slotsByDate[slot.date]) slotsByDate[slot.date] = [];
    slotsByDate[slot.date].push(slot);
  });

  container.innerHTML = Object.entries(slotsByDate).sort().map(([date, slots]) => `
    <div class="card" style="margin:8px 0">
      <div class="card-title" style="font-size:14px;margin-bottom:8px">
        ${formatDate(date)}
        <span class="more">${slots.length}个时段</span>
      </div>
      <div class="slot-grid">
        ${slots.map(slot => `
          <div class="slot-card ${slot.status}" data-slot-id="${slot.id}">
            ${slot.start_time}<br>${slot.end_time}
            <div style="font-size:10px;margin-top:2px">${getStatusText(slot.status)}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `).join('');
}

function showAddSlotModal() {
  document.getElementById('slot-date').value = '';
  document.getElementById('slot-start').value = '';
  document.getElementById('slot-end').value = '';
  showModal('modal-add-slot');
}

async function addTimeSlot() {
  const date = document.getElementById('slot-date').value;
  const startTime = document.getElementById('slot-start').value;
  const endTime = document.getElementById('slot-end').value;

  if (!date || !startTime || !endTime) {
    showToast('请填写完整信息');
    return;
  }

  const teacherId = currentProfile?.id;
  
  const result = await apiRequest('/timeslots/add', {
    method: 'POST',
    body: {
      teacher_id: teacherId,
      date,
      start_time: startTime,
      end_time: endTime
    }
  });

  if (result.success) {
    showToast('添加成功');
    hideModal('modal-add-slot');
    loadTeacherSlots();
  } else {
    showToast(result.error || '添加失败');
  }
}

function showBatchAddSlot() {
  const date = prompt('请输入日期（格式：YYYY-MM-DD）：');
  if (!date) return;

  const times = [];
  const timeStr = prompt('请输入时段，每行一个（格式：HH:MM-HH:MM）：\n例如：\n09:00-10:00\n14:00-15:30');
  if (!timeStr) return;

  timeStr.split('\n').forEach(line => {
    const trimmed = line.trim();
    if (trimmed && trimmed.includes('-')) {
      const [start, end] = trimmed.split('-');
      if (start && end) {
        times.push({ date, start_time: start.trim(), end_time: end.trim() });
      }
    }
  });

  if (times.length === 0) {
    showToast('未识别到有效时段');
    return;
  }

  batchAddTimeSlots(times);
}

async function batchAddTimeSlots(slots) {
  const teacherId = currentProfile?.id;
  
  const result = await apiRequest('/timeslots/batch', {
    method: 'POST',
    body: {
      teacher_id: teacherId,
      slots
    }
  });

  if (result.success) {
    showToast(`成功添加${result.successCount}个时段，失败${result.failedCount}个`);
    loadTeacherSlots();
  } else {
    showToast(result.error || '添加失败');
  }
}

async function loadTeacherIntentions() {
  const container = document.getElementById('teacher-intentions-list');
  container.innerHTML = '<div class="loading">加载中...</div>';

  const teacherId = currentProfile?.id;
  if (!teacherId) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">📋</div>暂无意愿记录</div>';
    return;
  }

  const result = await apiRequest(`/intentions/teacher?teacher_id=${teacherId}`);

  if (!result.success) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">😕</div>加载失败</div>';
    return;
  }

  if (!result.intentions || result.intentions.length === 0) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">📋</div>暂无意愿记录</div>';
    return;
  }

  container.innerHTML = result.intentions.map(item => `
    <div class="intention-item">
      <div class="avatar">${getAvatar(item.student_name)}</div>
      <div class="item-info">
        <div class="item-name">${item.student_name}</div>
        <div class="item-desc">科目：${item.subject} ${item.trial_lesson ? '· 试听课' : ''}</div>
        <div class="item-desc">
          ${item.date ? `${formatDate(item.date)} ${item.start_time}-${item.end_time}` : '待选择时段'}
        </div>
        <span class="status-badge ${getStatusClass(item.status)}">${getStatusText(item.status)}</span>
        ${item.student_intent ? '<span class="tag tag-green" style="margin-left:6px">学员有意向</span>' : ''}
        ${item.teacher_intent ? '<span class="tag tag-blue" style="margin-left:6px">我有意向</span>' : ''}
      </div>
      ${item.status === 'pending' && item.student_intent === 1 && item.teacher_intent === 0 ? `
        <button class="btn btn-sm btn-primary" onclick="teacherAcceptIntention(${item.id})">接单</button>
      ` : ''}
      ${item.trial_lesson && item.student_intent && !item.teacher_intent ? `
        <button class="btn btn-sm btn-primary" onclick="confirmTrialByTeacher(${item.id})">确认试听</button>
      ` : ''}
    </div>
  `).join('');
}

async function teacherAcceptIntention(intentionId) {
  const teacherId = currentProfile?.id;
  if (!teacherId) return;

  const intentionResult = await apiRequest(`/intentions/teacher?teacher_id=${teacherId}`);
  let intention = null;
  if (intentionResult.success) {
    intention = intentionResult.intentions.find(i => i.id === intentionId);
  }

  if (!intention) {
    showToast('记录不存在');
    return;
  }

  const result = await apiRequest('/intention/teacher', {
    method: 'POST',
    body: {
      teacher_id: teacherId,
      student_id: intention.student_id,
      subject: intention.subject,
      time_slot_id: intention.time_slot_id,
      trial_lesson: intention.trial_lesson
    }
  });

  if (result.success) {
    if (result.status === 'matched') {
      showToast('🎉 接单成功，已撮合！');
    } else {
      showToast('已表达意愿');
    }
    loadTeacherIntentions();
  } else {
    showToast(result.error || '操作失败');
  }
}

async function confirmTrialByTeacher(intentionId) {
  const teacherId = currentProfile?.id;
  
  const result = await apiRequest('/trial/confirm', {
    method: 'POST',
    body: {
      intention_id: intentionId,
      teacher_id: teacherId
    }
  });

  if (result.success) {
    showToast('试听已确认');
    loadTeacherIntentions();
    loadTeacherBookings();
  } else {
    showToast(result.error || '操作失败');
  }
}

async function loadTeacherBookings() {
  const container = document.getElementById('teacher-bookings-list');
  container.innerHTML = '<div class="loading">加载中...</div>';

  const teacherId = currentProfile?.id;
  if (!teacherId) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">📅</div>暂无课程安排</div>';
    return;
  }

  const result = await apiRequest(`/bookings/teacher?teacher_id=${teacherId}`);

  if (!result.success) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">😕</div>加载失败</div>';
    return;
  }

  if (!result.bookings || result.bookings.length === 0) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">📅</div>暂无课程安排</div>';
    return;
  }

  container.innerHTML = result.bookings.map(item => `
    <div class="booking-item">
      <div class="avatar">${getAvatar(item.student_name)}</div>
      <div class="item-info">
        <div class="item-name">${item.student_name}</div>
        <div class="item-desc">${item.subject} · ${item.lesson_type === 'trial' ? '试听课' : '正式课'}</div>
        <div class="item-desc">${formatDate(item.date)} ${item.start_time}-${item.end_time}</div>
        <span class="status-badge ${getStatusClass(item.status)}">${getStatusText(item.status)}</span>
      </div>
      ${item.status === 'confirmed' ? `
        <button class="btn btn-sm btn-secondary" onclick="cancelBooking(${item.id}, 'teacher')">取消</button>
      ` : ''}
    </div>
  `).join('');
}

async function loadTeacherProfilePage() {
  if (!currentProfile) {
    await loadProfile();
  }

  document.getElementById('teacher-profile-name').textContent = currentUser.name;
  document.getElementById('teacher-profile-avatar').textContent = getAvatar(currentUser.name);
  
  const profile = currentProfile || {};
  document.getElementById('teacher-profile-subjects').value = profile.subjects || '';
  document.getElementById('teacher-profile-grades').value = profile.grade_levels || '';
  document.getElementById('teacher-profile-exp').value = profile.experience_years || '';
  document.getElementById('teacher-profile-education').value = profile.education || '';
  document.getElementById('teacher-profile-certs').value = profile.certifications || '';
  document.getElementById('teacher-profile-rate').value = profile.hourly_rate || '';
  document.getElementById('teacher-profile-bio').value = profile.bio || '';

  const status = profile.status || 'pending';
  document.getElementById('teacher-profile-status').textContent = getStatusText(status);
  document.getElementById('teacher-profile-status').className = 'status-badge ' + getStatusClass(status);
}

async function saveTeacherProfile() {
  const result = await apiRequest('/teacher/profile', {
    method: 'POST',
    body: {
      user_id: currentUser.id,
      subjects: document.getElementById('teacher-profile-subjects').value,
      grade_levels: document.getElementById('teacher-profile-grades').value,
      experience_years: parseInt(document.getElementById('teacher-profile-exp').value) || 0,
      education: document.getElementById('teacher-profile-education').value,
      certifications: document.getElementById('teacher-profile-certs').value,
      hourly_rate: parseFloat(document.getElementById('teacher-profile-rate').value) || 0,
      bio: document.getElementById('teacher-profile-bio').value
    }
  });

  if (result.success) {
    showToast('保存成功，等待审核');
    await loadProfile();
    loadTeacherHome();
  } else {
    showToast(result.error || '保存失败');
  }
}

function showAdminApp() {
  showPage('page-admin');
  loadPendingTeachers();
}

async function loadPendingTeachers() {
  const container = document.getElementById('pending-teachers-list');
  container.innerHTML = '<div class="loading">加载中...</div>';

  const result = await apiRequest('/teachers/pending');

  if (!result.success || !result.teachers || result.teachers.length === 0) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">✅</div>暂无待审核老师</div>';
    return;
  }

  container.innerHTML = result.teachers.map(teacher => `
    <div class="teacher-item">
      <div class="avatar">${getAvatar(teacher.name)}</div>
      <div class="item-info">
        <div class="item-name">${teacher.name}</div>
        <div class="item-desc">科目：${teacher.subjects}</div>
        <div class="item-desc">教龄：${teacher.experience_years}年 · ${teacher.education || '学历未填'}</div>
      </div>
      <div style="display:flex;flex-direction:column;gap:4px">
        <button class="btn btn-sm btn-primary" onclick="reviewTeacher(${teacher.id}, true)">通过</button>
        <button class="btn btn-sm btn-secondary" onclick="reviewTeacher(${teacher.id}, false)">拒绝</button>
      </div>
    </div>
  `).join('');
}

async function reviewTeacher(teacherId, approved) {
  const comment = approved ? '' : prompt('请输入拒绝原因：');
  if (!approved && comment === null) return;

  const result = await apiRequest('/teacher/review', {
    method: 'POST',
    body: {
      teacher_id: teacherId,
      approved,
      comment: comment || ''
    }
  });

  if (result.success) {
    showToast(approved ? '已通过' : '已拒绝');
    loadPendingTeachers();
  } else {
    showToast(result.error || '操作失败');
  }
}

function initSeedData() {
  const hasSeed = localStorage.getItem('seed_data_init');
  if (hasSeed) return;
  
  setTimeout(() => {
    console.log('提示: 可以登录后手动添加测试数据');
  }, 1000);
}

document.addEventListener('DOMContentLoaded', () => {
  initApp();
  initSeedData();
});
