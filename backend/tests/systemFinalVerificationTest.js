const path = require('path');
const dotenv = require('dotenv');
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config();

const BASE_URL = 'http://127.0.0.1:5000';

async function runCompleteSystemVerification() {
  console.log('========================================================');
  console.log('STARTING FINAL SYSTEM VERIFICATION ON MONGODB ATLAS');
  console.log('========================================================');

  // Test 1: Health Check
  console.log('\n[1] Testing GET /api/health ...');
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  const healthData = await healthRes.json();
  if (healthRes.status !== 200 || healthData.status !== 'ok') {
    throw new Error(`Health check failed: ${JSON.stringify(healthData)}`);
  }
  console.log('PASSED: /api/health returned 200 OK');

  // Test 2: Primary Admin Login
  console.log('\n[2] Testing Primary Admin Login (admin@college.com) ...');
  const adminEmail = process.env.INITIAL_ADMIN_EMAIL || 'admin@college.com';
  const adminPass = process.env.INITIAL_ADMIN_PASSWORD || 'Admin@12345';

  const loginRes = await fetch(`${BASE_URL}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: adminEmail, password: adminPass }),
  });
  const loginData = await loginRes.json();
  if (!loginRes.ok || !loginData.success || !loginData.token) {
    throw new Error(`Primary admin login failed: ${JSON.stringify(loginData)}`);
  }
  const primaryToken = loginData.token;
  console.log('PASSED: Primary admin logged in successfully. Token received.');

  // Test 3: Password Mismatch Rejection on Add Admin
  console.log('\n[3] Testing Password Mismatch Rejection on POST /api/admin ...');
  const mismatchRes = await fetch(`${BASE_URL}/api/admin`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${primaryToken}`,
    },
    body: JSON.stringify({
      email: 'mismatch_test@college.com',
      password: 'Password123!',
      confirmPassword: 'DifferentPassword123!',
    }),
  });
  const mismatchData = await mismatchRes.json();
  if (mismatchRes.status !== 400) {
    throw new Error(`Expected 400 for mismatch, got ${mismatchRes.status}`);
  }
  console.log('PASSED: Password mismatch rejected with 400 Bad Request:', mismatchData.message);

  // Test 4: Duplicate Admin Email Rejection
  console.log('\n[4] Testing Duplicate Admin Email Rejection ...');
  const dupRes = await fetch(`${BASE_URL}/api/admin`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${primaryToken}`,
    },
    body: JSON.stringify({
      email: adminEmail,
      password: 'SomeNewPassword123!',
      confirmPassword: 'SomeNewPassword123!',
    }),
  });
  const dupData = await dupRes.json();
  if (dupRes.status !== 409) {
    throw new Error(`Expected 409 for duplicate admin email, got ${dupRes.status}`);
  }
  console.log('PASSED: Duplicate admin email rejected with 409 Conflict:', dupData.message);

  // Test 5: Add New Admin Account
  const testNewAdminEmail = `secondary_admin_${Date.now()}@college.com`;
  const testNewAdminPass = 'SecretAdmin@987';
  console.log(`\n[5] Testing Add New Admin (${testNewAdminEmail}) ...`);
  const createAdminRes = await fetch(`${BASE_URL}/api/admin`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${primaryToken}`,
    },
    body: JSON.stringify({
      email: testNewAdminEmail,
      password: testNewAdminPass,
      confirmPassword: testNewAdminPass,
    }),
  });
  const createAdminData = await createAdminRes.json();
  if (createAdminRes.status !== 201 || !createAdminData.success) {
    throw new Error(`Failed to create new admin: ${JSON.stringify(createAdminData)}`);
  }
  console.log('PASSED: New admin created with 201 Created. Sanitized admin:', createAdminData.admin);

  // Test 6: Primary Admin Logout
  console.log('\n[6] Testing Primary Admin Logout ...');
  const logoutRes = await fetch(`${BASE_URL}/api/admin/logout`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${primaryToken}` },
  });
  const logoutData = await logoutRes.json();
  if (!logoutRes.ok || !logoutData.success) {
    throw new Error(`Logout failed: ${JSON.stringify(logoutData)}`);
  }
  console.log('PASSED: Primary admin logged out successfully.');

  // Test 7: New Admin Login
  console.log(`\n[7] Testing New Admin Login (${testNewAdminEmail}) ...`);
  const newLoginRes = await fetch(`${BASE_URL}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: testNewAdminEmail, password: testNewAdminPass }),
  });
  const newLoginData = await newLoginRes.json();
  if (!newLoginRes.ok || !newLoginData.success || !newLoginData.token) {
    throw new Error(`New admin login failed: ${JSON.stringify(newLoginData)}`);
  }
  const newAdminToken = newLoginData.token;
  console.log('PASSED: New admin logged in successfully. Token received.');

  // Test 8: New Admin Access Protected Admin Routes (/api/admin/me & /api/admin/stats)
  console.log('\n[8] Testing New Admin Access to Protected Endpoints ...');
  const meRes = await fetch(`${BASE_URL}/api/admin/me`, {
    headers: { Authorization: `Bearer ${newAdminToken}` },
  });
  const meData = await meRes.json();
  if (!meRes.ok || !meData.success || meData.admin.email !== testNewAdminEmail) {
    throw new Error(`GET /api/admin/me failed for new admin: ${JSON.stringify(meData)}`);
  }
  console.log(`PASSED: GET /api/admin/me returned authenticated admin: ${meData.admin.email}`);

  const statsRes = await fetch(`${BASE_URL}/api/admin/stats`, {
    headers: { Authorization: `Bearer ${newAdminToken}` },
  });
  const statsData = await statsRes.json();
  if (!statsRes.ok || !statsData.success) {
    throw new Error(`GET /api/admin/stats failed: ${JSON.stringify(statsData)}`);
  }
  console.log('PASSED: GET /api/admin/stats returned metrics:', statsData.stats);

  // Test 9: Student Verification (Seeded Data)
  console.log('\n[9] Testing Student Verification for ST2024001, ST2024002, ST2024003 ...');
  const studentsToTest = ['ST2024001', 'ST2024002', 'ST2024003'];
  for (const stId of studentsToTest) {
    const sRes = await fetch(`${BASE_URL}/api/students/verify/${stId}`);
    const sData = await sRes.json();
    if (!sRes.ok || !sData.success) {
      throw new Error(`Verification failed for ${stId}: ${JSON.stringify(sData)}`);
    }
    console.log(`  PASSED: ${stId} verified -> ${sData.student.fullName} (${sData.student.department})`);
  }

  // Test 10: Subjects Public Retrieval (Seeded Data)
  console.log('\n[10] Testing Public Subjects API for all departments ...');
  const depts = ['CS', 'IS', 'Management'];
  const subjectsMap = {};
  for (const dept of depts) {
    const subRes = await fetch(`${BASE_URL}/api/subjects/public?department=${dept}`);
    const subData = await subRes.json();
    if (!subRes.ok || !subData.success || subData.subjects.length === 0) {
      throw new Error(`No subjects found for department ${dept}`);
    }
    subjectsMap[dept] = subData.subjects[0];
    console.log(`  PASSED: Department [${dept}] has subject: ${subData.subjects[0].code} - ${subData.subjects[0].name}`);
  }

  // Test 11: Examination Workflow for ST2024002 in IS department
  console.log('\n[11] Testing Full Examination Workflow for ST2024002 in IS101 ...');
  const targetSubject = subjectsMap['IS'];
  const startExamRes = await fetch(`${BASE_URL}/api/exams/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      studentId: 'ST2024002',
      subjectId: targetSubject._id,
    }),
  });
  const startExamData = await startExamRes.json();
  if (!startExamRes.ok || !startExamData.success) {
    throw new Error(`Failed to start exam: ${JSON.stringify(startExamData)}`);
  }
  const sessionId = startExamData.sessionId;
  const examQuestions = startExamData.questions;
  console.log(`PASSED: Exam started. Session ID: ${sessionId}, Questions delivered: ${examQuestions.length}`);

  // Test 12: Save Answer during exam
  console.log('\n[12] Testing Save Answer API ...');
  const saveAnsRes = await fetch(`${BASE_URL}/api/exams/save-answer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId,
      questionId: examQuestions[0]._id,
      selectedOption: 0,
    }),
  });
  const saveAnsData = await saveAnsRes.json();
  if (!saveAnsRes.ok || !saveAnsData.success) {
    throw new Error(`Failed to save answer: ${JSON.stringify(saveAnsData)}`);
  }
  console.log('PASSED: Save answer succeeded.');

  // Test 13: Submit Exam
  console.log('\n[13] Testing Exam Submission ...');
  const answers = examQuestions.map((q) => ({
    questionId: q._id,
    selectedOption: 0,
  }));
  const submitRes = await fetch(`${BASE_URL}/api/exams/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId,
      answers,
    }),
  });
  const submitData = await submitRes.json();
  if (!submitRes.ok || !submitData.success || !submitData.result) {
    throw new Error(`Failed to submit exam: ${JSON.stringify(submitData)}`);
  }
  const result = submitData.result;
  console.log(`PASSED: Exam submitted. Result ID: ${result._id}, Score: ${result.score}/${result.total}, Status: ${result.status}`);

  // Test 14: One-Attempt Restriction
  console.log('\n[14] Testing One-Attempt Restriction ...');
  const reattemptRes = await fetch(`${BASE_URL}/api/exams/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      studentId: 'ST2024002',
      subjectId: targetSubject._id,
    }),
  });
  const reattemptData = await reattemptRes.json();
  if (reattemptRes.status !== 403 || !reattemptData.alreadyAttempted) {
    throw new Error(`Expected 403 alreadyAttempted, got ${reattemptRes.status}: ${JSON.stringify(reattemptData)}`);
  }
  console.log('PASSED: Re-attempt strictly rejected with 403 Forbidden.');

  // Test 15: Admin Viewing the Submitted Result
  console.log('\n[15] Testing Admin Results View for the Submitted Exam ...');
  const adminResultsRes = await fetch(`${BASE_URL}/api/admin/results?department=IS`, {
    headers: { Authorization: `Bearer ${newAdminToken}` },
  });
  const adminResultsData = await adminResultsRes.json();
  if (!adminResultsRes.ok || !adminResultsData.success || adminResultsData.results.length === 0) {
    throw new Error(`Admin failed to see submitted result in IS department: ${JSON.stringify(adminResultsData)}`);
  }
  console.log(`PASSED: Admin retrieved IS results. Count: ${adminResultsData.results.length}, Student: ${adminResultsData.results[0].studentName}`);

  console.log('\n========================================================');
  console.log('ALL 15 COMPREHENSIVE SYSTEM VERIFICATION TESTS PASSED 100%!');
  console.log('========================================================');
}

runCompleteSystemVerification().catch((err) => {
  console.error('\nVERIFICATION SUITE FAILED:', err.message);
  process.exit(1);
});
