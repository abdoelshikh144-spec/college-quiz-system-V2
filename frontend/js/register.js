// Student Registration and Validation Logic
// Connects index.html to backend APIs with Reference-Driven Flow (Exam Cards & Start Sheet)

document.addEventListener('DOMContentLoaded', () => {
  const studentIdInput = document.getElementById('studentIdInput');
  const verifyBtn = document.getElementById('verifyBtn');
  const subjectSelect = document.getElementById('subjectSelect');
  const startExamBtn = document.getElementById('startExamBtn');
  const alertBox = document.getElementById('alertBox');
  const verifiedBanner = document.getElementById('studentVerifiedBanner');
  const verifiedStudentName = document.getElementById('verifiedStudentName');
  const verifiedStudentDept = document.getElementById('verifiedStudentDept');
  const registrationForm = document.getElementById('registrationForm');
  const deptTabs = document.querySelectorAll('.dept-tab-btn');
  const selectedDepartmentVal = document.getElementById('selectedDepartmentVal');
  const deptLockNotice = document.getElementById('deptLockNotice');

  // Reference Flow Elements
  const screenSubjects = document.getElementById('screenSubjects');
  const subjectsGrid = document.getElementById('subjectsGrid');
  const logoutStudentBtn = document.getElementById('logoutStudentBtn');
  const startExamModal = document.getElementById('startExamModal');
  const closeStartModalBtn = document.getElementById('closeStartModalBtn');
  const confirmStartExamBtn = document.getElementById('confirmStartExamBtn');
  const startBannerTitle = document.getElementById('startBannerTitle');
  const startSubjectName = document.getElementById('startSubjectName');
  const startTotalQ = document.getElementById('startTotalQ');
  const startPassRate = document.getElementById('startPassRate');

  let verifiedStudent = null;
  let cachedDepartmentSubjects = [];
  let pendingSubjectToStart = null;

  function showAlert(msg, isError = true) {
    if (!alertBox) return;
    alertBox.textContent = msg;
    alertBox.className = isError ? 'alert alert-danger' : 'alert alert-success';
    alertBox.style.display = 'block';
  }

  function hideAlert() {
    if (!alertBox) return;
    alertBox.style.display = 'none';
    alertBox.textContent = '';
  }

  // Set active department tab
  function setActiveDeptTab(dept) {
    if (selectedDepartmentVal) selectedDepartmentVal.value = dept;
    deptTabs.forEach((btn) => {
      const match = btn.getAttribute('data-dept') === dept;
      btn.classList.toggle('btn-primary', match);
      btn.classList.toggle('btn-secondary', !match);
    });
  }

  // Load subjects dynamically from MongoDB based on selected department
  async function loadSubjects(department) {
    if (!department) {
      if (subjectSelect) {
        subjectSelect.innerHTML = `<option value="">${t('selectSubjectOption')}</option>`;
        subjectSelect.disabled = true;
      }
      if (subjectsGrid) subjectsGrid.innerHTML = '';
      if (startExamBtn) startExamBtn.disabled = true;
      return;
    }

    try {
      if (subjectSelect) {
        subjectSelect.disabled = true;
        subjectSelect.innerHTML = `<option value="">${t('loading')}</option>`;
      }
      if (subjectsGrid) {
        subjectsGrid.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; color: var(--text-muted); padding: 20px;">${t('loading')}</div>`;
      }

      const res = await fetch(`/api/subjects/public?department=${encodeURIComponent(department)}`);
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to load subjects');
      }

      cachedDepartmentSubjects = data.subjects || [];

      if (cachedDepartmentSubjects.length === 0) {
        if (subjectSelect) {
          subjectSelect.innerHTML = `<option value="">${t('noSubjectsAvailable')}</option>`;
          subjectSelect.disabled = true;
        }
        if (subjectsGrid) {
          subjectsGrid.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; color: var(--text-muted); padding: 20px;">${t('noSubjectsAvailable')}</div>`;
        }
        if (startExamBtn) startExamBtn.disabled = true;
        return;
      }

      // 1. Populate standard select for backward compatibility
      if (subjectSelect) {
        let optionsHtml = `<option value="">${t('selectSubjectOption')}</option>`;
        cachedDepartmentSubjects.forEach((subj) => {
          optionsHtml += `<option value="${subj._id}">${subj.code} - ${subj.name}</option>`;
        });
        subjectSelect.innerHTML = optionsHtml;
        subjectSelect.disabled = false;
      }

      // 2. Render Reference Subject Cards Grid
      renderSubjectsGrid(cachedDepartmentSubjects);

      checkFormReady();
    } catch (err) {
      console.error('Load Subjects Error:', err);
      showAlert(err.message);
      if (subjectSelect) subjectSelect.disabled = true;
    }
  }

  // Render Subject Cards Grid
  function renderSubjectsGrid(subjects) {
    if (!subjectsGrid) return;
    subjectsGrid.innerHTML = '';

    subjects.forEach((subj) => {
      const card = document.createElement('div');
      card.className = 'subject-card';

      const codeBadge = document.createElement('span');
      codeBadge.className = 'subject-code-badge';
      codeBadge.textContent = subj.code;

      const title = document.createElement('h3');
      title.textContent = subj.name;

      const meta = document.createElement('div');
      meta.style.fontSize = '0.8rem';
      meta.style.color = 'var(--text-muted)';
      meta.style.marginBottom = '14px';
      meta.textContent = `${t('passRateRequired')} ${subj.passingPercentage}%`;

      const takeBtn = document.createElement('button');
      takeBtn.type = 'button';
      takeBtn.className = 'btn-primary-sm';
      takeBtn.textContent = t('takeExamBtn') || 'Take Exam';

      takeBtn.addEventListener('click', () => {
        openStartExamSheet(subj);
      });

      card.appendChild(codeBadge);
      card.appendChild(title);
      card.appendChild(meta);
      card.appendChild(takeBtn);

      subjectsGrid.appendChild(card);
    });
  }

  // Open Exam Introduction / Start Exam Modal
  function openStartExamSheet(subj) {
    pendingSubjectToStart = subj;
    if (subjectSelect) subjectSelect.value = subj._id;

    if (startBannerTitle) startBannerTitle.textContent = subj.name;
    if (startSubjectName) startSubjectName.textContent = `${subj.code} - ${subj.name}`;
    if (startPassRate) startPassRate.textContent = `${subj.passingPercentage}%`;
    if (startTotalQ) {
      startTotalQ.textContent = subj.questionCount && subj.questionCount > 0 ? subj.questionCount : 'All Available Questions';
    }

    if (startExamModal) startExamModal.classList.add('active');
  }

  if (closeStartModalBtn) {
    closeStartModalBtn.addEventListener('click', () => {
      if (startExamModal) startExamModal.classList.remove('active');
    });
  }

  // Department Tab Click Handler (Before Verification)
  deptTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (verifiedStudent) return;
      const dept = btn.getAttribute('data-dept');
      setActiveDeptTab(dept);
      loadSubjects(dept);
    });
  });

  // Verify Student ID with MongoDB
  async function verifyStudentId() {
    hideAlert();
    const studentId = studentIdInput.value.trim().toUpperCase();

    if (!studentId) {
      showAlert(t('idRequired'));
      return;
    }

    try {
      verifyBtn.disabled = true;
      verifyBtn.textContent = t('verifyingStudent');

      const res = await fetch(`/api/students/verify/${encodeURIComponent(studentId)}`);
      const data = await res.json();

      if (!res.ok || !data.success) {
        verifiedStudent = null;
        if (verifiedBanner) verifiedBanner.style.display = 'none';
        if (deptLockNotice) deptLockNotice.style.display = 'none';
        if (screenSubjects) screenSubjects.style.display = 'none';

        deptTabs.forEach((btn) => {
          btn.style.pointerEvents = 'auto';
          btn.style.opacity = '1';
        });

        if (subjectSelect) {
          subjectSelect.innerHTML = `<option value="">${t('selectSubjectOption')}</option>`;
          subjectSelect.disabled = true;
        }
        if (startExamBtn) startExamBtn.disabled = true;
        showAlert(data.message || t('idNotFound'));
        return;
      }

      // Verified successfully
      verifiedStudent = data.student;
      if (verifiedStudentName) verifiedStudentName.textContent = verifiedStudent.fullName;
      if (verifiedStudentDept) verifiedStudentDept.textContent = verifiedStudent.department;
      if (verifiedBanner) verifiedBanner.style.display = 'block';
      if (screenSubjects) screenSubjects.style.display = 'block';

      // Lock department to student's verified department
      setActiveDeptTab(verifiedStudent.department);
      if (deptLockNotice) deptLockNotice.style.display = 'block';

      deptTabs.forEach((btn) => {
        const isStudentDept = btn.getAttribute('data-dept') === verifiedStudent.department;
        if (!isStudentDept) {
          btn.style.pointerEvents = 'none';
          btn.style.opacity = '0.4';
        } else {
          btn.style.pointerEvents = 'none';
          btn.style.opacity = '1';
        }
      });

      // Load subjects for student's department
      await loadSubjects(verifiedStudent.department);
    } catch (err) {
      console.error('Verify Student Error:', err);
      showAlert('Network error while verifying student ID. Please ensure server is running.');
    } finally {
      verifyBtn.disabled = false;
      verifyBtn.textContent = t('verifyIdBtn');
    }
  }

  // Logout / Reset Student ID
  if (logoutStudentBtn) {
    logoutStudentBtn.addEventListener('click', () => {
      verifiedStudent = null;
      studentIdInput.value = '';
      if (verifiedBanner) verifiedBanner.style.display = 'none';
      if (screenSubjects) screenSubjects.style.display = 'none';
      if (deptLockNotice) deptLockNotice.style.display = 'none';

      deptTabs.forEach((btn) => {
        btn.style.pointerEvents = 'auto';
        btn.style.opacity = '1';
      });

      if (subjectSelect) {
        subjectSelect.innerHTML = `<option value="">${t('selectSubjectOption')}</option>`;
        subjectSelect.disabled = true;
      }
      if (startExamBtn) startExamBtn.disabled = true;
      hideAlert();
    });
  }

  function checkFormReady() {
    const isReady = verifiedStudent && subjectSelect && subjectSelect.value;
    if (startExamBtn) startExamBtn.disabled = !isReady;
  }

  // Event Listeners
  verifyBtn.addEventListener('click', verifyStudentId);

  studentIdInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      verifyStudentId();
    }
  });

  if (subjectSelect) {
    subjectSelect.addEventListener('change', () => {
      checkFormReady();
      const selectedSubj = cachedDepartmentSubjects.find((s) => s._id === subjectSelect.value);
      if (selectedSubj) {
        openStartExamSheet(selectedSubj);
      }
    });
  }

  // Start Exam Execution
  async function executeStartExam(subjectId) {
    hideAlert();

    if (!verifiedStudent) {
      showAlert(t('idRequired'));
      return;
    }

    if (!subjectId) {
      showAlert(t('selectSubjectRequired'));
      return;
    }

    try {
      if (confirmStartExamBtn) {
        confirmStartExamBtn.disabled = true;
        confirmStartExamBtn.textContent = t('loading');
      }
      if (startExamBtn) {
        startExamBtn.disabled = true;
        startExamBtn.textContent = t('loading');
      }

      const payload = {
        studentId: verifiedStudent.studentId,
        subjectId: subjectId,
      };

      const res = await fetch('/api/exams/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        if (startExamModal) startExamModal.classList.remove('active');

        // If already attempted or session expired
        if (data.alreadyAttempted && data.resultId) {
          showAlert(data.message);
          setTimeout(() => {
            window.location.href = `result.html?resultId=${data.resultId}&studentId=${encodeURIComponent(verifiedStudent.studentId)}`;
          }, 2500);
          return;
        }

        if (data.expired && data.resultId) {
          showAlert(data.message);
          setTimeout(() => {
            window.location.href = `result.html?resultId=${data.resultId}&studentId=${encodeURIComponent(verifiedStudent.studentId)}`;
          }, 2500);
          return;
        }

        throw new Error(data.message || 'Failed to start examination');
      }

      // Save session details to sessionStorage
      sessionStorage.setItem('current_exam_session', JSON.stringify({
        sessionId: data.sessionId,
        studentId: data.student.studentId,
        studentName: data.student.fullName,
        department: data.student.department,
        subjectId: data.subject.id,
        subjectName: data.subject.name,
        subjectCode: data.subject.code,
        passingPercentage: data.subject.passingPercentage,
        totalQuestions: data.totalQuestions || (data.questions ? data.questions.length : 0),
        remainingSeconds: data.remainingSeconds,
        questions: data.questions,
        savedAnswers: data.savedAnswers || [],
      }));

      // Redirect to exam page
      window.location.href = 'exam.html';
    } catch (err) {
      console.error('Start Exam Submission Error:', err);
      showAlert(err.message);
      if (startExamModal) startExamModal.classList.remove('active');
      if (confirmStartExamBtn) {
        confirmStartExamBtn.disabled = false;
        confirmStartExamBtn.textContent = t('startExamBtn');
      }
      if (startExamBtn) {
        startExamBtn.disabled = false;
        startExamBtn.textContent = t('startExamBtn');
      }
    }
  }

  if (confirmStartExamBtn) {
    confirmStartExamBtn.addEventListener('click', () => {
      const subjId = pendingSubjectToStart ? pendingSubjectToStart._id : (subjectSelect ? subjectSelect.value : null);
      executeStartExam(subjId);
    });
  }

  // Form submission: Start Exam
  registrationForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const subjId = subjectSelect ? subjectSelect.value : null;
    executeStartExam(subjId);
  });

  // Re-load subjects if language switched
  window.addEventListener('app_language_changed', () => {
    if (selectedDepartmentVal && selectedDepartmentVal.value) {
      loadSubjects(selectedDepartmentVal.value);
    }
  });
});
