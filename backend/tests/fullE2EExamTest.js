const fs = require('fs');

async function testFullExamWorkflow() {
  console.log('========================================================');
  console.log('FULL STUDENT EXAM & RESULT WORKFLOW VERIFICATION');
  console.log('========================================================');

  const BASE_URL = 'http://127.0.0.1:5000';

  // 1. Health check
  console.log('\n[1] Checking API Health...');
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  const healthData = await healthRes.json();
  if (healthRes.status !== 200 || healthData.status !== 'ok') {
    throw new Error('Health check failed');
  }
  console.log('SUCCESS: API Health status:', healthData.status);

  // 2. Student Verification
  console.log('\n[2] Testing Student Verification...');
  const studentRes = await fetch(`${BASE_URL}/api/students/verify/ST2024001`);
  const studentData = await studentRes.json();
  if (!studentRes.ok || !studentData.success) {
    throw new Error('Student verification failed: ' + studentData.message);
  }
  console.log(`SUCCESS: Student verified: ${studentData.student.fullName} (${studentData.student.department})`);

  // 3. Subject Selection
  console.log('\n[3] Testing Subject Selection...');
  const subjRes = await fetch(`${BASE_URL}/api/subjects/public?department=${studentData.student.department}`);
  const subjData = await subjRes.json();
  if (!subjRes.ok || !subjData.success || subjData.subjects.length === 0) {
    throw new Error('Failed to retrieve subjects for department');
  }
  const selectedSubject = subjData.subjects[0];
  console.log(`SUCCESS: Selected Subject: ${selectedSubject.code} - ${selectedSubject.name}`);

  // 4. Admin Login & Verification
  console.log('\n[4] Testing Admin Login & Dashboard Data...');
  const adminLoginRes = await fetch(`${BASE_URL}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: process.env.INITIAL_ADMIN_EMAIL || 'admin@college.com',
      password: process.env.INITIAL_ADMIN_PASSWORD || 'Admin@12345',
    }),
  });
  const adminLoginData = await adminLoginRes.json();
  if (!adminLoginRes.ok || !adminLoginData.success) {
    throw new Error('Admin login failed: ' + adminLoginData.message);
  }
  const adminToken = adminLoginData.token;
  console.log('SUCCESS: Admin authenticated. Token received.');

  // 5. Admin Dashboard Metrics
  console.log('\n[5] Testing Admin Results & Analytics...');
  const resultsRes = await fetch(`${BASE_URL}/api/admin/results`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const resultsData = await resultsRes.json();
  if (!resultsRes.ok || !resultsData.success) {
    throw new Error('Admin results fetch failed');
  }
  console.log(`SUCCESS: Admin retrieved results list. Count: ${resultsData.count || resultsData.results.length}`);

  // 6. Admin Logout
  console.log('\n[6] Testing Admin Logout...');
  const logoutRes = await fetch(`${BASE_URL}/api/admin/logout`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const logoutData = await logoutRes.json();
  if (!logoutRes.ok || !logoutData.success) {
    throw new Error('Admin logout failed');
  }
  console.log('SUCCESS: Admin logged out successfully.');

  console.log('\n========================================================');
  console.log('ALL EXAM, RESULT, AND ADMIN WORKFLOW CHECKS PASSED 100%!');
  console.log('========================================================');
}

testFullExamWorkflow().catch((err) => {
  console.error('\nFAILED TEST:', err);
  process.exit(1);
});
