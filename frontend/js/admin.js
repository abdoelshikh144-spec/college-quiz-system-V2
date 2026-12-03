// Admin Dashboard Controller Logic
// Handles Department Filters, Bilingual Question Entry, JSON Bulk Import,
// Clean Manual Login, and Automatic Logout upon leaving portal

document.addEventListener('DOMContentLoaded', () => {
  // Use sessionStorage so closing browser tab automatically ends admin session
  let adminToken = sessionStorage.getItem('admin_token') || null;
  let cachedSubjects = [];
  let isInternalAction = false;

  // DOM Elements - Auth & Layout
  const adminLoginSection = document.getElementById('adminLoginSection');
  const adminDashboardSection = document.getElementById('adminDashboardSection');
  const adminLoginForm = document.getElementById('adminLoginForm');
  const adminEmailInput = document.getElementById('adminEmail');
  const adminPasswordInput = document.getElementById('adminPassword');
  const adminEmailDisplay = document.getElementById('adminEmailDisplay');
  const adminLogoutBtn = document.getElementById('adminLogoutBtn');
  const openAddAdminModalBtn = document.getElementById('openAddAdminModalBtn');
  const addAdminModal = document.getElementById('addAdminModal');
  const addAdminForm = document.getElementById('addAdminForm');
  const newAdminEmail = document.getElementById('newAdminEmail');
  const newAdminPassword = document.getElementById('newAdminPassword');
  const newAdminConfirmPassword = document.getElementById('newAdminConfirmPassword');
  const leaveToStudentPortalLink = document.getElementById('leaveToStudentPortalLink');
  const adminAlertBox = document.getElementById('adminAlertBox');

  // DOM Elements - Subjects
  const filterSubjectDept = document.getElementById('filterSubjectDept');
  const subjectsTableBody = document.getElementById('subjectsTableBody');
  const subjectModal = document.getElementById('subjectModal');
  const subjectForm = document.getElementById('subjectForm');
  const openAddSubjectModalBtn = document.getElementById('openAddSubjectModalBtn');
  const editSubjectId = document.getElementById('editSubjectId');
  const subDepartment = document.getElementById('subDepartment');
  const subCode = document.getElementById('subCode');
  const subName = document.getElementById('subName');
  const subPassingPercentage = document.getElementById('subPassingPercentage');
  const subjectModalTitle = document.getElementById('subjectModalTitle');

  // DOM Elements - Questions
  const questionDeptFilter = document.getElementById('questionDeptFilter');
  const questionSubjectFilter = document.getElementById('questionSubjectFilter');
  const questionsTableBody = document.getElementById('questionsTableBody');
  const openAddQuestionModalBtn = document.getElementById('openAddQuestionModalBtn');
  const questionModal = document.getElementById('questionModal');
  const manualQuestionForm = document.getElementById('manualQuestionForm');
  const manualQSubject = document.getElementById('manualQSubject');

  // DOM Elements - JSON Import & Preview
  const openImportJsonModalBtn = document.getElementById('openImportJsonModalBtn');
  const importJsonModal = document.getElementById('importJsonModal');
  const importJsonForm = document.getElementById('importJsonForm');
  const importDeptSelect = document.getElementById('importDeptSelect');
  const importSubjectSelect = document.getElementById('importSubjectSelect');
  const jsonFileInput = document.getElementById('jsonFileInput');
  const jsonTextArea = document.getElementById('jsonTextArea');
  const previewJsonBtn = document.getElementById('previewJsonBtn');
  const jsonPreviewSection = document.getElementById('jsonPreviewSection');
  const jsonStatTotal = document.getElementById('jsonStatTotal');
  const jsonStatValid = document.getElementById('jsonStatValid');
  const jsonStatInvalid = document.getElementById('jsonStatInvalid');
  const jsonQuestionsList = document.getElementById('jsonQuestionsList');
  const executeImportBtn = document.getElementById('executeImportBtn');
  const importReportBox = document.getElementById('importReportBox');
  const repTotal = document.getElementById('repTotal');
  const repSuccess = document.getElementById('repSuccess');
  const repFailed = document.getElementById('repFailed');
  const repFailedDetails = document.getElementById('repFailedDetails');

  // DOM Elements - Method 3 Image OCR Import
  const openImportImageModalBtn = document.getElementById('openImportImageModalBtn');
  const importImageModal = document.getElementById('importImageModal');
  const importImageForm = document.getElementById('importImageForm');
  const imgImportDeptSelect = document.getElementById('imgImportDeptSelect');
  const imgImportSubjectSelect = document.getElementById('imgImportSubjectSelect');
  const imgDropzone = document.getElementById('imgDropzone');
  const imgFileInput = document.getElementById('imgFileInput');
  const imgPreviewContainer = document.getElementById('imgPreviewContainer');
  const imgPreviewThumb = document.getElementById('imgPreviewThumb');
  const imgFileNameDisplay = document.getElementById('imgFileNameDisplay');
  const executeOcrBtn = document.getElementById('executeOcrBtn');
  const ocrLoadingBox = document.getElementById('ocrLoadingBox');
  const ocrPreviewSection = document.getElementById('ocrPreviewSection');
  const ocrStatTotal = document.getElementById('ocrStatTotal');
  const ocrStatValid = document.getElementById('ocrStatValid');
  const ocrStatReview = document.getElementById('ocrStatReview');
  const ocrPipelineInfoBox = document.getElementById('ocrPipelineInfoBox');
  const ocrReviewAlert = document.getElementById('ocrReviewAlert');
  const ocrQuestionsList = document.getElementById('ocrQuestionsList');
  const toggleRawOcrBtn = document.getElementById('toggleRawOcrBtn');
  const rawOcrContainer = document.getElementById('rawOcrContainer');
  const rawOcrTextArea = document.getElementById('rawOcrTextArea');
  const toggleGeneratedJsonBtn = document.getElementById('toggleGeneratedJsonBtn');
  const generatedJsonContainer = document.getElementById('generatedJsonContainer');
  const generatedJsonTextArea = document.getElementById('generatedJsonTextArea');
  const confirmImportOcrBtn = document.getElementById('confirmImportOcrBtn');
  const cancelOcrPreviewBtn = document.getElementById('cancelOcrPreviewBtn');
  const ocrReportBox = document.getElementById('ocrReportBox');
  const ocrRepTotal = document.getElementById('ocrRepTotal');
  const ocrRepSuccess = document.getElementById('ocrRepSuccess');
  const ocrRepFailed = document.getElementById('ocrRepFailed');

  // DOM Elements - Results
  const resultsTableBody = document.getElementById('resultsTableBody');
  const statTotalExamsVal = document.getElementById('statTotalExamsVal');
  const statPassedExamsVal = document.getElementById('statPassedExamsVal');
  const statFailedExamsVal = document.getElementById('statFailedExamsVal');
  const statPassRateVal = document.getElementById('statPassRateVal');
  const filterResultDept = document.getElementById('filterResultDept');
  const filterResultSubject = document.getElementById('filterResultSubject');
  const filterResultStatus = document.getElementById('filterResultStatus');
  const filterResultSearch = document.getElementById('filterResultSearch');
  const resetFiltersBtn = document.getElementById('resetFiltersBtn');

  // DOM Elements - Students
  const studentsTableBody = document.getElementById('studentsTableBody');
  const openAddStudentModalBtn = document.getElementById('openAddStudentModalBtn');
  const studentModal = document.getElementById('studentModal');
  const addStudentForm = document.getElementById('addStudentForm');

  // Helper: Show Alert
  function showAlert(msg, isError = true) {
    adminAlertBox.textContent = msg;
    adminAlertBox.className = isError ? 'alert alert-danger' : 'alert alert-success';
    adminAlertBox.style.display = 'block';
    setTimeout(() => {
      adminAlertBox.style.display = 'none';
    }, 5000);
  }

  // Helper: Authenticated Fetch
  async function authFetch(url, options = {}) {
    const headers = options.headers || {};
    if (adminToken) {
      headers['Authorization'] = `Bearer ${adminToken}`;
    }
    const finalOptions = {
      ...options,
      headers,
    };

    const res = await fetch(url, finalOptions);

    if (res.status === 401) {
      logoutAdmin();
      throw new Error('Session expired. Please log in again.');
    }

    return res;
  }

  // Close modals listener
  document.querySelectorAll('.close-modal-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.modal-overlay').forEach((m) => m.classList.remove('active'));
    });
  });

  // 1. Authentication Handlers
  async function checkAuth() {
    if (!adminToken) {
      showLoginView();
      return;
    }

    try {
      const res = await authFetch('/api/admin/me');
      const data = await res.json();

      if (res.ok && data.success) {
        showDashboardView(data.admin.email);
        loadInitialDashboardData();
      } else {
        showLoginView();
      }
    } catch (err) {
      showLoginView();
    }
  }

  function showLoginView() {
    adminLoginSection.style.display = 'block';
    adminDashboardSection.style.display = 'none';
    adminEmailDisplay.style.display = 'none';
    adminLogoutBtn.style.display = 'none';
    if (openAddAdminModalBtn) openAddAdminModalBtn.style.display = 'none';

    // Clear credential fields so they are never pre-populated
    adminEmailInput.value = '';
    adminPasswordInput.value = '';
  }

  function showDashboardView(email) {
    adminLoginSection.style.display = 'none';
    adminDashboardSection.style.display = 'block';
    adminEmailDisplay.textContent = email;
    adminEmailDisplay.style.display = 'inline-block';
    adminLogoutBtn.style.display = 'inline-block';
    if (openAddAdminModalBtn) openAddAdminModalBtn.style.display = 'inline-flex';
  }

  async function loginAdmin(email, password) {
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Login failed');
      }

      adminToken = data.token;
      sessionStorage.setItem('admin_token', adminToken);
      showDashboardView(data.admin.email);
      loadInitialDashboardData();
      showAlert('Logged in successfully', false);
    } catch (err) {
      showAlert(err.message);
    }
  }

  async function logoutAdmin() {
    try {
      if (adminToken) {
        await authFetch('/api/admin/logout', { method: 'POST' });
      }
    } catch (e) {
      // Ignore
    } finally {
      adminToken = null;
      sessionStorage.removeItem('admin_token');
      showLoginView();
    }
  }

  adminLoginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = adminEmailInput.value.trim();
    const password = adminPasswordInput.value;
    if (email && password) {
      loginAdmin(email, password);
    }
  });

  adminLogoutBtn.addEventListener('click', logoutAdmin);

  // Automatic Logout when intentionally leaving Admin Portal to Student Portal
  leaveToStudentPortalLink.addEventListener('click', async (e) => {
    if (adminToken) {
      e.preventDefault();
      await logoutAdmin();
      window.location.href = 'index.html';
    }
  });

  // Browser lifecycle: terminate session on window close/navigation away
  window.addEventListener('pagehide', () => {
    if (adminToken && !isInternalAction) {
      // Send beacon to revoke server session on tab close
      navigator.sendBeacon('/api/admin/logout');
    }
  });

  // 2. Tab Navigation (Internal switching does not terminate session)
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      isInternalAction = true;
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-pane').forEach((p) => p.classList.remove('active'));

      btn.classList.add('active');
      const targetPane = document.getElementById(btn.getAttribute('data-tab'));
      if (targetPane) targetPane.classList.add('active');
      isInternalAction = false;
    });
  });

  // 3. Initial Dashboard Data Loading
  async function loadInitialDashboardData() {
    await loadSubjects();
    await loadQuestions();
    await loadResults();
    await loadStudents();
  }

  // ================= TAB 1: SUBJECTS =================
  async function loadSubjects(departmentFilter = '') {
    try {
      const url = departmentFilter
        ? `/api/subjects?department=${encodeURIComponent(departmentFilter)}`
        : '/api/subjects';

      const res = await authFetch(url);
      const data = await res.json();

      if (!res.ok || !data.success) throw new Error(data.message);

      cachedSubjects = data.subjects || [];
      renderSubjectsTable(cachedSubjects);
      updateSubjectDropdowns();
    } catch (err) {
      showAlert(`Error loading subjects: ${err.message}`);
    }
  }

  function renderSubjectsTable(subjects) {
    subjectsTableBody.innerHTML = '';
    if (subjects.length === 0) {
      subjectsTableBody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted);">No subjects found for the selected department.</td></tr>`;
      return;
    }

    subjects.forEach((subj) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${subj.code}</strong></td>
        <td>${subj.name}</td>
        <td><span class="badge badge-info">${subj.department}</span></td>
        <td>${subj.passingPercentage}%</td>
        <td>${subj.questionCount || 0}</td>
        <td>${subj.resultCount || 0}</td>
        <td>
          <button type="button" class="btn btn-secondary edit-subj-btn" style="padding: 0.35rem 0.75rem; font-size: 0.8rem; margin-right: 0.35rem;" data-id="${subj._id}">
            ${t('edit')}
          </button>
          <button type="button" class="btn btn-danger delete-subj-btn" style="padding: 0.35rem 0.75rem; font-size: 0.8rem;" data-id="${subj._id}" data-name="${subj.name}">
            ${t('delete')}
          </button>
        </td>
      `;

      tr.querySelector('.edit-subj-btn').addEventListener('click', () => {
        openEditSubjectModal(subj);
      });

      tr.querySelector('.delete-subj-btn').addEventListener('click', () => {
        deleteSubject(subj._id, subj.name);
      });

      subjectsTableBody.appendChild(tr);
    });
  }

  // Department filter for subjects table
  filterSubjectDept.addEventListener('change', () => {
    loadSubjects(filterSubjectDept.value);
  });

  function updateSubjectDropdowns() {
    // Populate manual question subject selector
    if (manualQSubject) {
      manualQSubject.innerHTML = `<option value="">-- Select Subject --</option>`;
      cachedSubjects.forEach((s) => {
        manualQSubject.innerHTML += `<option value="${s._id}">${s.code} - ${s.name} (${s.department})</option>`;
      });
    }

    // Populate question tab filter
    updateQuestionSubjectFilter();

    // Populate results subject filter
    if (filterResultSubject) {
      filterResultSubject.innerHTML = `<option value="">${t('allSubjects')}</option>`;
      cachedSubjects.forEach((s) => {
        filterResultSubject.innerHTML += `<option value="${s._id}">${s.code} - ${s.name} (${s.department})</option>`;
      });
    }
  }

  openAddSubjectModalBtn.addEventListener('click', () => {
    editSubjectId.value = '';
    subjectModalTitle.textContent = t('addNewSubjectTitle');
    subDepartment.value = 'CS';
    subCode.value = '';
    subName.value = '';
    subPassingPercentage.value = '50';
    subjectModal.classList.add('active');
  });

  function openEditSubjectModal(subj) {
    editSubjectId.value = subj._id;
    subjectModalTitle.textContent = t('editSubjectTitle');
    subDepartment.value = subj.department;
    subCode.value = subj.code;
    subName.value = subj.name;
    subPassingPercentage.value = subj.passingPercentage;
    subjectModal.classList.add('active');
  }

  subjectForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = editSubjectId.value;
    const payload = {
      department: subDepartment.value,
      code: subCode.value.trim().toUpperCase(),
      name: subName.value.trim(),
      passingPercentage: Number(subPassingPercentage.value),
    };

    try {
      const url = id ? `/api/subjects/${id}` : '/api/subjects';
      const method = id ? 'PUT' : 'POST';

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await parseJsonResponse(res);
      if (!res.ok || !data.success) throw new Error(data.error || data.message);

      subjectModal.classList.remove('active');
      showAlert(data.message, false);
      loadSubjects(filterSubjectDept.value);
    } catch (err) {
      showAlert(err.message);
    }
  });

  async function deleteSubject(id, name) {
    if (!confirm(`${t('deleteSubjectConfirm')} (${name})`)) return;

    try {
      const res = await authFetch(`/api/subjects/${id}`, { method: 'DELETE' });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message);
      }

      showAlert(data.message, false);
      loadSubjects(filterSubjectDept.value);
    } catch (err) {
      showAlert(err.message);
    }
  }

  // ================= TAB 2: QUESTIONS =================
  function updateQuestionSubjectFilter() {
    const selectedDept = questionDeptFilter ? questionDeptFilter.value : '';
    const filteredSubjects = selectedDept
      ? cachedSubjects.filter((s) => s.department === selectedDept)
      : cachedSubjects;

    questionSubjectFilter.innerHTML = `<option value="">${t('allSubjects')}</option>`;
    filteredSubjects.forEach((s) => {
      questionSubjectFilter.innerHTML += `<option value="${s._id}">${s.code} - ${s.name} (${s.department})</option>`;
    });
  }

  if (questionDeptFilter) {
    questionDeptFilter.addEventListener('change', () => {
      updateQuestionSubjectFilter();
      loadQuestions();
    });
  }

  async function loadQuestions() {
    const dept = questionDeptFilter ? questionDeptFilter.value : '';
    const subjectId = questionSubjectFilter ? questionSubjectFilter.value : '';

    const queryParams = new URLSearchParams();
    if (subjectId) {
      queryParams.set('subjectId', subjectId);
    } else if (dept) {
      queryParams.set('department', dept);
    }

    try {
      const url = `/api/questions?${queryParams.toString()}`;
      const res = await authFetch(url);
      const data = await res.json();

      if (!res.ok || !data.success) throw new Error(data.message);
      renderQuestionsTable(data.questions || []);
    } catch (err) {
      showAlert(`Error loading questions: ${err.message}`);
    }
  }

  function renderQuestionsTable(questions) {
    questionsTableBody.innerHTML = '';
    if (questions.length === 0) {
      questionsTableBody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--text-muted);">No questions found for the selected department/subject.</td></tr>`;
      return;
    }

    const lang = getLang();

    questions.forEach((q) => {
      const tr = document.createElement('tr');
      const subjText = q.subject ? `${q.subject.code} (${q.subject.name})` : '-';
      const localizedQText = getLocalizedText(q.text, lang);
      const localizedOptions = getLocalizedOptions(q.options, lang);
      const correctOptText = localizedOptions[q.correctIndex] ? `${localizedOptions[q.correctIndex]} (${q.correctIndex})` : `Index ${q.correctIndex}`;

      tr.innerHTML = `
        <td><strong>${localizedQText}</strong></td>
        <td>${subjText}</td>
        <td><span class="badge badge-success">${correctOptText}</span></td>
        <td>
          <button type="button" class="btn btn-danger delete-q-btn" style="padding: 0.35rem 0.75rem; font-size: 0.8rem;" data-id="${q._id}">
            ${t('delete')}
          </button>
        </td>
      `;

      tr.querySelector('.delete-q-btn').addEventListener('click', () => {
        deleteQuestion(q._id);
      });

      questionsTableBody.appendChild(tr);
    });
  }

  questionSubjectFilter.addEventListener('change', loadQuestions);

  // Manual Question Creation (Bilingual)
  openAddQuestionModalBtn.addEventListener('click', () => {
    manualQuestionForm.reset();
    if (questionSubjectFilter.value) {
      manualQSubject.value = questionSubjectFilter.value;
    }
    questionModal.classList.add('active');
  });

  manualQuestionForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      subjectId: manualQSubject.value,
      text_ar: document.getElementById('manualQTextAr').value.trim(),
      text_en: document.getElementById('manualQTextEn').value.trim(),
      options_ar: [
        document.getElementById('manualOptAr0').value.trim(),
        document.getElementById('manualOptAr1').value.trim(),
        document.getElementById('manualOptAr2').value.trim(),
        document.getElementById('manualOptAr3').value.trim(),
      ],
      options_en: [
        document.getElementById('manualOptEn0').value.trim(),
        document.getElementById('manualOptEn1').value.trim(),
        document.getElementById('manualOptEn2').value.trim(),
        document.getElementById('manualOptEn3').value.trim(),
      ],
      correctIndex: Number(document.getElementById('manualQCorrectIndex').value),
    };

    try {
      const res = await authFetch('/api/questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await parseJsonResponse(res);
      if (!res.ok || !data.success) throw new Error(data.error || data.message);

      questionModal.classList.remove('active');
      showAlert(data.message, false);
      loadQuestions();
      loadSubjects(filterSubjectDept.value);
    } catch (err) {
      showAlert(err.message);
    }
  });

  async function deleteQuestion(id) {
    if (!confirm('Are you sure you want to delete this question?')) return;

    try {
      const res = await authFetch(`/api/questions/${id}`, { method: 'DELETE' });
      const data = await res.json();

      if (!res.ok || !data.success) throw new Error(data.message);
      showAlert(data.message, false);
      loadQuestions();
      loadSubjects(filterSubjectDept.value);
    } catch (err) {
      showAlert(err.message);
    }
  }

  // Helper: Safely parse fetch responses (prevents "Unexpected token ... is not valid JSON" errors)
  async function parseJsonResponse(res) {
    const contentType = res.headers.get('content-type') || '';
    const rawText = await res.text();
    if (!rawText || !rawText.trim()) {
      return {
        success: false,
        message: `Empty response from server (HTTP ${res.status})`,
      };
    }

    try {
      return JSON.parse(rawText);
    } catch (_) {
      const preview = rawText.trim().slice(0, 200);
      return {
        success: false,
        message: contentType.includes('application/json')
          ? `Malformed JSON response (HTTP ${res.status}): ${preview}`
          : `Server returned non-JSON error (HTTP ${res.status}): ${preview}`,
      };
    }
  }

  // Helper: Escape HTML strings for safe inputs
  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // Reusable Question Cards Renderer for Preview & Edit
  function renderEditableQuestionCards(container, questions, onStatsChange, mode = 'json') {
    container.innerHTML = '';
    const optionLetters = ['A', 'B', 'C', 'D'];

    questions.forEach((q, idx) => {
      const card = document.createElement('div');
      card.className = `ocr-question-card ${q.needsReview ? 'flagged' : ''}`;
      card.dataset.index = idx;

      const qTextStr = typeof q.text === 'object' ? (q.text.ar || q.text.en || '') : String(q.text || '');
      let opt0 = '', opt1 = '', opt2 = '', opt3 = '';
      if (Array.isArray(q.options)) {
        opt0 = q.options[0] || '';
        opt1 = q.options[1] || '';
        opt2 = q.options[2] || '';
        opt3 = q.options[3] || '';
      } else if (q.options && typeof q.options === 'object') {
        const arr = q.options.ar || q.options.en || [];
        opt0 = arr[0] || '';
        opt1 = arr[1] || '';
        opt2 = arr[2] || '';
        opt3 = arr[3] || '';
      }

      const rawC = q.correctIndex !== undefined && q.correctIndex !== null ? q.correctIndex : q.correct;
      const cIndex = (rawC !== undefined && rawC !== null && !isNaN(Number(rawC))) ? Number(rawC) : null;
      const confidencePct = typeof q.confidence === 'number' ? Math.round(q.confidence * 100) : 0;
      const isLowConfidence = Boolean(q.lowConfidence || (cIndex !== null && confidencePct > 0 && confidencePct < 75));
      const answerSourceText = q.source || (cIndex !== null ? 'AI Solved' : 'Manual Review Required');
      const confidenceLevelText = q.confidenceLabel || (confidencePct >= 85 ? 'High' : confidencePct >= 75 ? 'Medium' : 'Low');

      const statusBadgeHtml = q.needsReview
        ? `<span class="badge badge-danger status-badge">${t('statusReview')}${q.reviewReason ? ': ' + escapeHtml(q.reviewReason) : ''}</span>`
        : isLowConfidence
          ? `<span class="badge badge-warning status-badge" style="background-color: rgba(245, 158, 11, 0.2); color: #fbbf24; border: 1px solid #f59e0b;">${t('pleaseReviewBadge')} (${confidencePct}%)</span>`
          : `<span class="badge badge-success status-badge">${t('statusReady')}</span>`;

      const isOcrMode = mode === 'ocr';
      const optsArr = [opt0, opt1, opt2, opt3];
      const correctOptionPreview = (cIndex !== null && cIndex >= 0 && cIndex <= 3 && optsArr[cIndex])
        ? `${optionLetters[cIndex]}) ${escapeHtml(optsArr[cIndex])}`
        : `<span style="color: #ff9e9e;">${t('unableToDetermineAnswer')}</span>`;

      const confidenceDisplayHtml = cIndex !== null
        ? `<span class="ocr-confidence-badge ${isLowConfidence ? 'low' : ''}">
             ${t('confidenceLabel')}: <strong class="ai-confidence-val">${confidencePct}% (${escapeHtml(confidenceLevelText)})</strong>
             ${isLowConfidence ? `<span style="margin-inline-start: 4px;">${t('pleaseReviewBadge')}</span>` : ''}
           </span>`
        : `<span class="ocr-confidence-badge low">${t('confidenceLabel')}: <strong>0%</strong></span>`;

      const ocrPreviewHtml = isOcrMode ? `
        <div class="ocr-ai-preview-block">
          <div class="ocr-preview-label">Question</div>
          <div class="ocr-preview-question">${escapeHtml(qTextStr)}</div>

          <div class="ocr-preview-options">
            ${optsArr.map((optVal, oIdx) => `
              <div class="ocr-option-pill ${cIndex === oIdx ? 'is-correct' : ''}">
                <strong>${optionLetters[oIdx]})</strong>
                <span>${escapeHtml(optVal)}</span>
                ${optVal === 'قانون' ? '<span class="ocr-fallback-tag">Fallback</span>' : ''}
              </div>
            `).join('')}
          </div>

          <div class="ocr-ai-meta">
            <div class="ocr-ai-answer-box">
              <span class="ocr-preview-label">${t('aiCorrectAnswerLabel')}</span>
              <span class="ai-answer-display" style="color: ${cIndex !== null ? 'var(--card-green)' : '#ff9e9e'}; font-weight: 700;">
                ${correctOptionPreview}
              </span>
              <span class="ai-source-display" style="font-size: 0.78rem; color: var(--text-muted); margin-top: 2px;">
                ${t('answerSourceLabel')}: <strong style="color: var(--cyan-primary);">${escapeHtml(answerSourceText)}</strong>
              </span>
            </div>
            <div>
              ${confidenceDisplayHtml}
            </div>
          </div>

          ${q.explanation ? `
            <div class="ocr-ai-explanation">
              <strong>${t('aiExplanationLabel')}:</strong> ${escapeHtml(q.explanation)}
            </div>
          ` : ''}
        </div>
      ` : '';

      const editPanelStartVisible = !isOcrMode || q.needsReview || q._isEditing;

      card.innerHTML = `
        <div class="ocr-question-card-header">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <strong style="color: var(--cyan-primary); font-size: 0.95rem;">${t('questionCardNumber')} ${idx + 1}</strong>
            <span class="badge-slot">${statusBadgeHtml}</span>
          </div>
          <div style="display: flex; align-items: center; gap: 6px;">
            ${isOcrMode ? `
              <button type="button" class="btn btn-secondary btn-sm toggle-edit-q-btn" style="padding: 4px 10px; font-size: 0.78rem;">
                ${editPanelStartVisible ? t('doneEditingBtn') : t('editBtn')}
              </button>
            ` : ''}
            <button type="button" class="btn btn-danger btn-sm remove-q-btn" style="padding: 4px 10px; font-size: 0.78rem;">
              ${t('removeQuestion')}
            </button>
          </div>
        </div>

        ${ocrPreviewHtml}

        <div class="ocr-edit-panel" style="display: ${editPanelStartVisible ? 'block' : 'none'};">
          <div class="form-group" style="margin-bottom: 12px;">
            <textarea class="form-control q-text-input" rows="2" placeholder="${t('questionTextLabel')}" required>${escapeHtml(qTextStr)}</textarea>
          </div>

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px;">
            <div class="opt-input-group">
              <span class="opt-badge">A</span>
              <input type="text" class="form-control q-opt-0" placeholder="Option A" value="${escapeHtml(opt0)}" required>
            </div>
            <div class="opt-input-group">
              <span class="opt-badge">B</span>
              <input type="text" class="form-control q-opt-1" placeholder="Option B" value="${escapeHtml(opt1)}" required>
            </div>
            <div class="opt-input-group">
              <span class="opt-badge">C</span>
              <input type="text" class="form-control q-opt-2" placeholder="Option C" value="${escapeHtml(opt2)}" required>
            </div>
            <div class="opt-input-group">
              <span class="opt-badge">D</span>
              <input type="text" class="form-control q-opt-3" placeholder="Option D" value="${escapeHtml(opt3)}" required>
            </div>
          </div>

          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
            <label style="font-size: 0.82rem; font-weight: 700; color: var(--cyan-primary);">${t('correctOptionLabel')}:</label>
            <select class="form-control correct-answer-select" style="width: auto; min-width: 240px; ${cIndex === null ? 'border-color: var(--card-red);' : ''}">
              <option value="" ${cIndex === null ? 'selected' : ''}>-- ${t('selectCorrectOption')} --</option>
              <option value="0" ${cIndex === 0 ? 'selected' : ''}>A) ${escapeHtml(opt0 || 'Option A')}</option>
              <option value="1" ${cIndex === 1 ? 'selected' : ''}>B) ${escapeHtml(opt1 || 'Option B')}</option>
              <option value="2" ${cIndex === 2 ? 'selected' : ''}>C) ${escapeHtml(opt2 || 'Option C')}</option>
              <option value="3" ${cIndex === 3 ? 'selected' : ''}>D) ${escapeHtml(opt3 || 'Option D')}</option>
            </select>
          </div>
        </div>
      `;

      // Live update listener
      const qTextInput = card.querySelector('.q-text-input');
      const optInputs = [
        card.querySelector('.q-opt-0'),
        card.querySelector('.q-opt-1'),
        card.querySelector('.q-opt-2'),
        card.querySelector('.q-opt-3'),
      ];
      const correctSelect = card.querySelector('.correct-answer-select');
      const badgeSlot = card.querySelector('.badge-slot');
      const editPanel = card.querySelector('.ocr-edit-panel');
      const toggleEditBtn = card.querySelector('.toggle-edit-q-btn');

      if (toggleEditBtn && editPanel) {
        toggleEditBtn.addEventListener('click', () => {
          const willOpen = editPanel.style.display === 'none';
          editPanel.style.display = willOpen ? 'block' : 'none';
          q._isEditing = willOpen;
          toggleEditBtn.textContent = willOpen ? t('doneEditingBtn') : t('editBtn');
        });
      }

      function syncOcrPreviewDisplay(textVal, optsVals, selectedIdx) {
        if (!isOcrMode) return;
        const previewQ = card.querySelector('.ocr-preview-question');
        const previewPills = card.querySelectorAll('.ocr-option-pill');
        const aiDisplay = card.querySelector('.ai-answer-display');

        if (previewQ) previewQ.textContent = textVal;
        previewPills.forEach((pill, i) => {
          const val = optsVals[i] || '';
          const span = pill.querySelector('span:not(.ocr-fallback-tag)');
          if (span) span.textContent = val;
          let fallbackTag = pill.querySelector('.ocr-fallback-tag');
          if (val === 'قانون') {
            if (!fallbackTag) {
              fallbackTag = document.createElement('span');
              fallbackTag.className = 'ocr-fallback-tag';
              fallbackTag.textContent = 'Fallback';
              pill.appendChild(fallbackTag);
            }
          } else if (fallbackTag) {
            fallbackTag.remove();
          }
          pill.classList.toggle('is-correct', selectedIdx === i);
        });
        if (aiDisplay) {
          if (selectedIdx !== null && selectedIdx >= 0 && selectedIdx <= 3 && optsVals[selectedIdx]) {
            aiDisplay.style.color = 'var(--card-green)';
            aiDisplay.textContent = `${optionLetters[selectedIdx]}) ${optsVals[selectedIdx]}`;
          } else {
            aiDisplay.style.color = '#ff9e9e';
            aiDisplay.textContent = t('unableToDetermineAnswer');
          }
        }
      }

      function revalidateCard() {
        const textVal = qTextInput.value.trim();
        const o0 = optInputs[0].value.trim();
        const o1 = optInputs[1].value.trim();
        const o2 = optInputs[2].value.trim();
        const o3 = optInputs[3].value.trim();
        const cVal = correctSelect.value;

        const hasText = textVal.length > 0;
        const allOpts = o0 && o1 && o2 && o3;
        const hasCorrect = cVal !== '';

        const isValid = hasText && allOpts && hasCorrect;
        const resolvedIdx = hasCorrect ? Number(cVal) : null;

        q.text = textVal;
        q.options = [o0, o1, o2, o3];
        q.correct = resolvedIdx;
        q.correctIndex = resolvedIdx;
        q.needsReview = !isValid;

        // Update select option labels dynamically
        [o0, o1, o2, o3].forEach((val, i) => {
          if (correctSelect.options[i + 1]) {
            correctSelect.options[i + 1].textContent = `${optionLetters[i]}) ${val || `Option ${optionLetters[i]}`}`;
          }
        });

        syncOcrPreviewDisplay(textVal, [o0, o1, o2, o3], resolvedIdx);

        if (isValid) {
          card.classList.remove('flagged');
          badgeSlot.innerHTML = `<span class="badge badge-success status-badge">${t('statusReady')}</span>`;
          correctSelect.style.borderColor = '';
        } else {
          card.classList.add('flagged');
          let reason = '';
          if (!hasText) reason = 'Question text missing';
          else if (!allOpts) reason = 'Incomplete options';
          else if (!hasCorrect) reason = 'Select correct answer';
          badgeSlot.innerHTML = `<span class="badge badge-danger status-badge">${t('statusReview')}: ${reason}</span>`;
          if (!hasCorrect) correctSelect.style.borderColor = 'var(--card-red)';
        }

        if (typeof onStatsChange === 'function') {
          onStatsChange();
        }
      }

      qTextInput.addEventListener('input', revalidateCard);
      optInputs.forEach((inp) => inp.addEventListener('input', revalidateCard));
      correctSelect.addEventListener('change', revalidateCard);

      // Remove card
      card.querySelector('.remove-q-btn').addEventListener('click', () => {
        const cIdx = questions.indexOf(q);
        if (cIdx !== -1) {
          questions.splice(cIdx, 1);
          renderEditableQuestionCards(container, questions, onStatsChange, mode);
          if (typeof onStatsChange === 'function') {
            onStatsChange();
          }
        }
      });

      container.appendChild(card);
    });
  }

  // ================= METHOD 2: BULK JSON IMPORT =================
  let parsedJsonQuestions = [];

  openImportJsonModalBtn.addEventListener('click', () => {
    importJsonForm.reset();
    parsedJsonQuestions = [];
    jsonPreviewSection.style.display = 'none';
    importReportBox.style.display = 'none';
    importDeptSelect.value = '';
    importSubjectSelect.innerHTML = `<option value="">-- اختر المادة --</option>`;
    importJsonModal.classList.add('active');
  });

  importDeptSelect.addEventListener('change', () => {
    const dept = importDeptSelect.value;
    const filtered = dept ? cachedSubjects.filter((s) => s.department === dept) : cachedSubjects;
    importSubjectSelect.innerHTML = `<option value="">-- اختر المادة --</option>`;
    filtered.forEach((s) => {
      importSubjectSelect.innerHTML += `<option value="${s._id}">${s.code} - ${s.name}</option>`;
    });
  });

  // Preview JSON Button click
  previewJsonBtn.addEventListener('click', () => {
    const file = jsonFileInput.files[0];
    const rawText = jsonTextArea.value.trim();

    if (!file && !rawText) {
      alert('Please either choose a JSON file or paste JSON content to preview.');
      return;
    }

    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const parsed = JSON.parse(e.target.result);
          processJsonDataForPreview(parsed);
        } catch (err) {
          alert('Failed to parse JSON file: ' + err.message);
        }
      };
      reader.readAsText(file);
    } else {
      try {
        const parsed = JSON.parse(rawText);
        processJsonDataForPreview(parsed);
      } catch (err) {
        alert('Failed to parse JSON text: ' + err.message);
      }
    }
  });

  function processJsonDataForPreview(jsonData) {
    let rawList = [];
    if (Array.isArray(jsonData)) rawList = jsonData;
    else if (jsonData && Array.isArray(jsonData.questions)) rawList = jsonData.questions;
    else {
      alert('Invalid JSON structure: Expected an array of questions or an object with a "questions" array.');
      return;
    }

    if (rawList.length === 0) {
      alert('The questions array in the JSON is empty.');
      return;
    }

    parsedJsonQuestions = rawList.map((item, idx) => {
      const text = typeof item.text === 'object' ? (item.text.ar || item.text.en || '') : String(item.text || '');
      let opts = ['', '', '', ''];
      if (Array.isArray(item.options)) {
        opts = item.options.slice(0, 4);
        while (opts.length < 4) opts.push('');
      } else if (item.options && typeof item.options === 'object') {
        const arr = item.options.ar || item.options.en || [];
        opts = arr.slice(0, 4);
        while (opts.length < 4) opts.push('');
      }

      const rawC = item.correctIndex !== undefined ? item.correctIndex : item.correct;
      const cIndex = (rawC !== undefined && rawC !== null && !isNaN(Number(rawC))) ? Number(rawC) : null;
      const isValid = text.trim().length > 0 && opts.every((o) => o && o.trim().length > 0) && cIndex !== null && cIndex >= 0 && cIndex <= 3;

      return {
        itemNumber: idx + 1,
        text,
        options: opts,
        correctIndex: cIndex,
        needsReview: !isValid,
        reviewReason: !isValid ? 'Incomplete text, options, or correct answer' : null,
      };
    });

    jsonPreviewSection.style.display = 'block';
    updateJsonStats();
    renderEditableQuestionCards(jsonQuestionsList, parsedJsonQuestions, updateJsonStats);
  }

  function updateJsonStats() {
    const total = parsedJsonQuestions.length;
    const valid = parsedJsonQuestions.filter((q) => !q.needsReview).length;
    const invalid = total - valid;

    jsonStatTotal.textContent = total;
    jsonStatValid.textContent = valid;
    jsonStatInvalid.textContent = invalid;
  }

  // Submit JSON Import (Save to DB)
  importJsonForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const subjectId = importSubjectSelect.value;
    if (!subjectId) {
      alert('Please select a subject for the imported questions.');
      return;
    }

    if (parsedJsonQuestions.length === 0) {
      alert('Please preview questions first or provide valid JSON data.');
      return;
    }

    // Validate that all questions in preview are complete
    const hasUnresolved = parsedJsonQuestions.some((q) => q.needsReview || !q.text || q.options.some((o) => !o) || q.correctIndex === null);
    if (hasUnresolved) {
      alert('Some questions require review or are incomplete. Please fix all highlighted questions before importing.');
      return;
    }

    try {
      const payload = {
        subjectId,
        jsonData: {
          version: 1,
          questions: parsedJsonQuestions.map((q) => ({
            text: q.text,
            options: q.options,
            correctIndex: q.correctIndex,
          })),
        },
      };

      const res = await authFetch('/api/questions/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await parseJsonResponse(res);
      if (!res.ok || !data.success) throw new Error(data.error || data.message);

      const rep = data.report || {};
      repTotal.textContent = rep.totalReceived || 0;
      repSuccess.textContent = rep.importedCount || 0;
      repFailed.textContent = rep.failedCount || 0;

      importReportBox.style.display = 'block';
      jsonPreviewSection.style.display = 'none';
      parsedJsonQuestions = [];
      showAlert(data.message, false);
      loadQuestions();
      loadSubjects(filterSubjectDept.value);
    } catch (err) {
      alert(`Import Error: ${err.message}`);
    }
  });

  // ================= METHOD 3: UPLOAD IMAGE & OCR EXTRACTION =================
  let selectedImageFile = null;
  let ocrExtractedQuestions = [];

  // Open Image Modal
  openImportImageModalBtn.addEventListener('click', () => {
    importImageForm.reset();
    selectedImageFile = null;
    ocrExtractedQuestions = [];
    imgPreviewContainer.style.display = 'none';
    imgPreviewThumb.src = '';
    imgFileNameDisplay.textContent = '';
    ocrLoadingBox.style.display = 'none';
    ocrPreviewSection.style.display = 'none';
    ocrReportBox.style.display = 'none';
    rawOcrContainer.style.display = 'none';
    rawOcrTextArea.value = '';
    if (generatedJsonContainer) generatedJsonContainer.style.display = 'none';
    if (generatedJsonTextArea) generatedJsonTextArea.value = '';

    imgImportDeptSelect.value = '';
    imgImportSubjectSelect.innerHTML = `<option value="">-- اختر المادة --</option>`;
    importImageModal.classList.add('active');
  });

  // Department filter for Image Modal
  imgImportDeptSelect.addEventListener('change', () => {
    const dept = imgImportDeptSelect.value;
    const filtered = dept ? cachedSubjects.filter((s) => s.department === dept) : cachedSubjects;
    imgImportSubjectSelect.innerHTML = `<option value="">-- اختر المادة --</option>`;
    filtered.forEach((s) => {
      imgImportSubjectSelect.innerHTML += `<option value="${s._id}">${s.code} - ${s.name}</option>`;
    });
  });

  // Dropzone file handling
  imgDropzone.addEventListener('click', () => {
    imgFileInput.click();
  });

  imgDropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    imgDropzone.classList.add('dragover');
  });

  imgDropzone.addEventListener('dragleave', () => {
    imgDropzone.classList.remove('dragover');
  });

  imgDropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    imgDropzone.classList.remove('dragover');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleSelectedImageFile(e.dataTransfer.files[0]);
    }
  });

  imgFileInput.addEventListener('change', () => {
    if (imgFileInput.files && imgFileInput.files[0]) {
      handleSelectedImageFile(imgFileInput.files[0]);
    }
  });

  function handleSelectedImageFile(file) {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (!allowed.includes(file.type)) {
      alert('Unsupported image format. Please select a JPG, PNG, or WebP image file.');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      alert('Image file size exceeds 10 MB limit.');
      return;
    }

    selectedImageFile = file;
    const reader = new FileReader();
    reader.onload = (e) => {
      imgPreviewThumb.src = e.target.result;
      imgFileNameDisplay.textContent = `${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
      imgPreviewContainer.style.display = 'block';
    };
    reader.readAsDataURL(file);
  }

  // Execute OCR
  executeOcrBtn.addEventListener('click', async () => {
    const subjectId = imgImportSubjectSelect.value;
    if (!subjectId) {
      alert('Please select an academic subject before processing the image.');
      return;
    }

    if (!selectedImageFile) {
      alert('Please select or upload an image file first.');
      return;
    }

    try {
      ocrLoadingBox.style.display = 'block';
      ocrPreviewSection.style.display = 'none';
      ocrReportBox.style.display = 'none';
      executeOcrBtn.disabled = true;

      const formData = new FormData();
      formData.append('image', selectedImageFile);

      const res = await authFetch('/api/questions/extract-image', {
        method: 'POST',
        body: formData,
      });

      const data = await parseJsonResponse(res);
      if (!res.ok || !data.success) {
        const errDetail = data.error && data.error !== data.message
          ? `${data.message}: ${data.error}`
          : (data.message || `Failed to extract questions from image (HTTP ${res.status})`);
        throw new Error(errDetail);
      }

      ocrExtractedQuestions = data.questions || [];
      rawOcrTextArea.value = data.rawOcrText || '';
      syncGeneratedJsonPreview();

      if (ocrPipelineInfoBox) {
        ocrPipelineInfoBox.style.display = 'none';
        ocrPipelineInfoBox.innerHTML = '';
      }

      if (ocrExtractedQuestions.length === 0) {
        alert('No distinct questions could be extracted from this image. You can inspect the Raw OCR text below.');
        rawOcrContainer.style.display = 'block';
        return;
      }

      // Client-side defense-in-depth normalization for missing options ("قانون")
      ocrExtractedQuestions = ocrExtractedQuestions.map((q) => {
        const opts = Array.isArray(q.options) ? q.options.slice(0, 4) : ['', '', '', ''];
        while (opts.length < 4) opts.push('');
        const normalizedOpts = opts.map((opt) => (opt && String(opt).trim() ? String(opt).trim() : 'قانون'));
        const cVal = q.correctIndex !== undefined && q.correctIndex !== null ? q.correctIndex : q.correct;
        const safeCorrect = (cVal !== null && cVal !== undefined && normalizedOpts[cVal] !== 'قانون') ? Number(cVal) : null;
        return {
          ...q,
          options: normalizedOpts,
          correct: safeCorrect,
          correctIndex: safeCorrect,
          needsReview: !q.text || !String(q.text).trim() || safeCorrect === null,
        };
      });

      if (ocrPipelineInfoBox && data.pipeline) {
        const pInfo = data.pipeline.processedImage || {};
        const dims = pInfo.originalWidth && pInfo.processedWidth
          ? `${pInfo.originalWidth}x${pInfo.originalHeight} → ${pInfo.processedWidth}x${pInfo.processedHeight}`
          : 'Preprocessed';
        const srcCounts = data.pipeline.answerSources || {};
        const sheetBadge = data.pipeline.answerSheetDetected
          ? `<span>Answer Sheet (${Object.keys(data.pipeline.answerSheetMap || {}).length} keys)</span> →`
          : '';
        ocrPipelineInfoBox.innerHTML = `
          <strong style="color: var(--cyan-primary);">Pipeline:</strong>
          <span>Original Image</span> →
          <span>Processed (${escapeHtml(dims)})</span> →
          <span>Raw OCR (${data.pipeline.rawOcrTextLength || 0} chars)</span> →
          ${sheetBadge}
          <span>Marked: ${srcCounts.visualMarkedCount || 0}</span> |
          <span>Sheet: ${srcCounts.answerSheetCount || 0}</span> |
          <span>AI Solved: ${srcCounts.aiSolvedCount || 0}</span> →
          <span>Preview</span>
        `;
        ocrPipelineInfoBox.style.display = 'flex';
      }

      ocrPreviewSection.style.display = 'block';
      updateOcrStats();
      renderEditableQuestionCards(ocrQuestionsList, ocrExtractedQuestions, updateOcrStats, 'ocr');
    } catch (err) {
      alert('OCR Extraction Error: ' + err.message);
    } finally {
      ocrLoadingBox.style.display = 'none';
      executeOcrBtn.disabled = false;
    }
  });

  function syncGeneratedJsonPreview() {
    if (!generatedJsonTextArea) return;
    const standardPayload = {
      version: 1,
      questions: ocrExtractedQuestions.map((q) => ({
        text: q.text,
        options: q.options,
        correct: q.correctIndex !== undefined ? q.correctIndex : (q.correct !== undefined ? q.correct : null),
      })),
    };
    generatedJsonTextArea.value = JSON.stringify(standardPayload, null, 2);
  }

  function updateOcrStats() {
    const total = ocrExtractedQuestions.length;
    const valid = ocrExtractedQuestions.filter((q) => !q.needsReview).length;
    const needsReview = total - valid;

    ocrStatTotal.textContent = total;
    ocrStatValid.textContent = valid;
    ocrStatReview.textContent = needsReview;

    if (needsReview > 0) {
      ocrReviewAlert.style.display = 'block';
    } else {
      ocrReviewAlert.style.display = 'none';
    }
    syncGeneratedJsonPreview();
  }

  // Toggle Raw OCR button
  toggleRawOcrBtn.addEventListener('click', () => {
    rawOcrContainer.style.display = rawOcrContainer.style.display === 'none' ? 'block' : 'none';
  });

  // Toggle Standard Generated JSON button
  if (toggleGeneratedJsonBtn && generatedJsonContainer) {
    toggleGeneratedJsonBtn.addEventListener('click', () => {
      syncGeneratedJsonPreview();
      generatedJsonContainer.style.display = generatedJsonContainer.style.display === 'none' ? 'block' : 'none';
    });
  }

  // Cancel OCR Preview without importing to MongoDB
  if (cancelOcrPreviewBtn) {
    cancelOcrPreviewBtn.addEventListener('click', () => {
      ocrExtractedQuestions = [];
      ocrPreviewSection.style.display = 'none';
      rawOcrContainer.style.display = 'none';
      if (generatedJsonContainer) generatedJsonContainer.style.display = 'none';
      ocrQuestionsList.innerHTML = '';
    });
  }

  // Confirm Import OCR Questions into DB
  confirmImportOcrBtn.addEventListener('click', async () => {
    const subjectId = imgImportSubjectSelect.value;
    if (!subjectId) {
      alert('Please select a subject.');
      return;
    }

    if (ocrExtractedQuestions.length === 0) {
      alert('No questions to import.');
      return;
    }

    // Check if any question still has needsReview or missing fields
    const unverified = ocrExtractedQuestions.find((q) => q.needsReview || !q.text || q.options.some((o) => !o) || q.correctIndex === null);
    if (unverified) {
      alert(`Question #${unverified.itemNumber} is not ready: ${unverified.reviewReason || 'Missing text, options, or correct answer'}. Please resolve all flagged items before importing.`);
      return;
    }

    try {
      confirmImportOcrBtn.disabled = true;

      const payload = {
        subjectId,
        jsonData: {
          version: 1,
          questions: ocrExtractedQuestions.map((q) => ({
            text: q.text,
            options: q.options,
            correct: q.correctIndex !== undefined ? q.correctIndex : q.correct,
          })),
        },
      };

      const res = await authFetch('/api/questions/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await parseJsonResponse(res);
      if (!res.ok || !data.success) {
        throw new Error(data.error || data.message || `Import failed (HTTP ${res.status})`);
      }

      const rep = data.report || {};
      ocrRepTotal.textContent = rep.totalReceived || 0;
      ocrRepSuccess.textContent = rep.importedCount || 0;
      ocrRepFailed.textContent = rep.failedCount || 0;

      ocrReportBox.style.display = 'block';
      ocrPreviewSection.style.display = 'none';
      showAlert(data.message, false);
      loadQuestions();
      loadSubjects(filterSubjectDept.value);
    } catch (err) {
      alert(`Failed to save OCR questions: ${err.message}`);
    } finally {
      confirmImportOcrBtn.disabled = false;
    }
  });

  // ================= TAB 3: RESULTS & ANALYTICS =================
  async function loadResults() {
    const dept = filterResultDept.value;
    const subj = filterResultSubject.value;
    const status = filterResultStatus.value;
    const search = filterResultSearch.value.trim();

    const queryParams = new URLSearchParams();
    if (dept) queryParams.set('department', dept);
    if (subj) queryParams.set('subjectId', subj);
    if (status) queryParams.set('status', status);
    if (search) queryParams.set('search', search);

    try {
      const res = await authFetch(`/api/admin/results?${queryParams.toString()}`);
      const data = await res.json();

      if (!res.ok || !data.success) throw new Error(data.message);

      const stats = data.stats || {};
      statTotalExamsVal.textContent = stats.totalExams || 0;
      statPassedExamsVal.textContent = stats.passedCount || 0;
      statFailedExamsVal.textContent = stats.failedCount || 0;
      statPassRateVal.textContent = `${stats.passRate || 0}%`;

      renderResultsTable(data.results || []);
    } catch (err) {
      showAlert(`Error loading results: ${err.message}`);
    }
  }

  function renderResultsTable(results) {
    resultsTableBody.innerHTML = '';
    if (results.length === 0) {
      resultsTableBody.innerHTML = `<tr><td colspan="10" style="text-align: center; color: var(--text-muted);">No examination results match the selected filters.</td></tr>`;
      return;
    }

    results.forEach((r) => {
      const tr = document.createElement('tr');
      const isPass = r.status === 'Pass';
      const statusBadge = isPass ? '<span class="badge badge-success">Pass</span>' : '<span class="badge badge-danger">Fail</span>';
      const dateStr = r.createdAt ? new Date(r.createdAt).toLocaleString() : '-';

      tr.innerHTML = `
        <td><strong>${r.studentId}</strong></td>
        <td>${r.studentName}</td>
        <td><span class="badge badge-info">${r.department}</span></td>
        <td>${r.subjectCode} - ${r.subjectName}</td>
        <td><strong>${r.score}</strong> / ${r.total}</td>
        <td>${r.percentage}%</td>
        <td>${statusBadge}</td>
        <td><span style="font-size: 0.8rem; color: var(--text-muted);">${r.submissionType || 'Manual'}</span></td>
        <td style="font-size: 0.8rem;">${dateStr}</td>
        <td>
          <a href="result.html?resultId=${r._id}&studentId=${encodeURIComponent(r.studentId)}" target="_blank" class="btn btn-secondary" style="padding: 0.35rem 0.75rem; font-size: 0.8rem;">
            ${t('viewResult')}
          </a>
        </td>
      `;

      resultsTableBody.appendChild(tr);
    });
  }

  filterResultDept.addEventListener('change', () => {
    // Dynamically filter subjects in Results tab
    const dept = filterResultDept.value;
    const filtered = dept ? cachedSubjects.filter((s) => s.department === dept) : cachedSubjects;
    filterResultSubject.innerHTML = `<option value="">${t('allSubjects')}</option>`;
    filtered.forEach((s) => {
      filterResultSubject.innerHTML += `<option value="${s._id}">${s.code} - ${s.name} (${s.department})</option>`;
    });
    loadResults();
  });

  filterResultSubject.addEventListener('change', loadResults);
  filterResultStatus.addEventListener('change', loadResults);

  let searchTimeout = null;
  filterResultSearch.addEventListener('input', () => {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(loadResults, 300);
  });

  resetFiltersBtn.addEventListener('click', () => {
    filterResultDept.value = '';
    filterResultSubject.value = '';
    filterResultStatus.value = '';
    filterResultSearch.value = '';
    loadResults();
  });

  // ================= TAB 4: STUDENTS =================
  async function loadStudents() {
    try {
      const res = await authFetch('/api/students');
      const data = await res.json();

      if (!res.ok || !data.success) throw new Error(data.message);
      renderStudentsTable(data.students || []);
    } catch (err) {
      showAlert(`Error loading students: ${err.message}`);
    }
  }

  function renderStudentsTable(students) {
    studentsTableBody.innerHTML = '';
    if (students.length === 0) {
      studentsTableBody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--text-muted);">No student records found. Click "Add Student Record" to add one.</td></tr>`;
      return;
    }

    students.forEach((s) => {
      const tr = document.createElement('tr');
      const dateStr = s.createdAt ? new Date(s.createdAt).toLocaleDateString() : '-';

      tr.innerHTML = `
        <td><strong>${s.studentId}</strong></td>
        <td>${s.fullName}</td>
        <td><span class="badge badge-info">${s.department}</span></td>
        <td style="font-size: 0.85rem;">${dateStr}</td>
      `;

      studentsTableBody.appendChild(tr);
    });
  }

  openAddStudentModalBtn.addEventListener('click', () => {
    addStudentForm.reset();
    studentModal.classList.add('active');
  });

  addStudentForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      studentId: document.getElementById('newStudentId').value.trim().toUpperCase(),
      fullName: document.getElementById('newStudentFullName').value.trim(),
      department: document.getElementById('newStudentDept').value,
    };

    try {
      const res = await authFetch('/api/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await parseJsonResponse(res);
      if (!res.ok || !data.success) throw new Error(data.error || data.message);

      studentModal.classList.remove('active');
      showAlert(data.message, false);
      loadStudents();
    } catch (err) {
      showAlert(err.message);
    }
  });

  // ================= ADMIN MANAGEMENT & PASSWORD TOGGLE =================
  // Generic Password Visibility Toggle
  document.querySelectorAll('.password-toggle-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const targetId = btn.getAttribute('data-target');
      const input = document.getElementById(targetId);
      if (!input) return;

      const isPassword = input.type === 'password';
      input.type = isPassword ? 'text' : 'password';

      const eyeIcon = btn.querySelector('.eye-icon');
      const eyeOffIcon = btn.querySelector('.eye-off-icon');

      if (eyeIcon && eyeOffIcon) {
        eyeIcon.style.display = isPassword ? 'none' : 'block';
        eyeOffIcon.style.display = isPassword ? 'block' : 'none';
      }
    });
  });

  // Open Add Admin Modal
  if (openAddAdminModalBtn) {
    openAddAdminModalBtn.addEventListener('click', () => {
      if (addAdminForm) addAdminForm.reset();
      if (addAdminModal) {
        addAdminModal.querySelectorAll('input[type="text"]').forEach((inp) => {
          if (inp.id === 'newAdminPassword' || inp.id === 'newAdminConfirmPassword') {
            inp.type = 'password';
          }
        });
        addAdminModal.querySelectorAll('.password-toggle-btn').forEach((btn) => {
          const eyeIcon = btn.querySelector('.eye-icon');
          const eyeOffIcon = btn.querySelector('.eye-off-icon');
          if (eyeIcon) eyeIcon.style.display = 'block';
          if (eyeOffIcon) eyeOffIcon.style.display = 'none';
        });
        addAdminModal.classList.add('active');
      }
    });
  }

  // Submit Add Admin Form
  if (addAdminForm) {
    addAdminForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = newAdminEmail.value.trim().toLowerCase();
      const password = newAdminPassword.value;
      const confirmPassword = newAdminConfirmPassword.value;

      if (!email || !password || !confirmPassword) {
        showAlert('All fields (email, password, confirm password) are required');
        return;
      }

      if (password !== confirmPassword) {
        showAlert(t('passwordMismatch') || 'Password and confirm password do not match');
        return;
      }

      if (password.length < 6) {
        showAlert('Password must be at least 6 characters long');
        return;
      }

      try {
        const res = await authFetch('/api/admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, confirmPassword }),
        });

        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.message || 'Failed to create new administrator');
        }

        if (addAdminModal) addAdminModal.classList.remove('active');
        showAlert(data.message || t('adminCreatedSuccess') || 'Administrator created successfully', false);
        addAdminForm.reset();
      } catch (err) {
        showAlert(err.message);
      }
    });
  }

  // Re-render tables if language switched
  window.addEventListener('app_language_changed', () => {
    loadQuestions();
    loadResults();
    if (filterSubjectDept) {
      loadSubjects(filterSubjectDept.value);
    }
  });

  // Start initialization
  checkAuth();
});
