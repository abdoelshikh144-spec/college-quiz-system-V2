const assert = require('assert');

async function verifyAdminLogin() {
  console.log('====================================================');
  console.log('ADMIN LOGIN FULL VERIFICATION TEST');
  console.log('====================================================');

  const BASE_URL = 'http://localhost:5000';

  // Step 1: Health check
  console.log('\n[1] Checking /api/health...');
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  const healthData = await healthRes.json();
  console.log('Health Status Code:', healthRes.status);
  console.log('Health Response:', healthData);
  assert.strictEqual(healthRes.status, 200);
  assert.strictEqual(healthData.status, 'ok');

  // Step 2: Valid Admin Login
  console.log('\n[2] Testing /api/admin/login with valid credentials...');
  const validLoginRes = await fetch(`${BASE_URL}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin@college.com',
      password: 'Admin@12345',
    }),
  });

  const validLoginData = await validLoginRes.json();
  console.log('Valid Login Status Code:', validLoginRes.status);
  console.log('Valid Login Response:', validLoginData);
  assert.strictEqual(validLoginRes.status, 200);
  assert.strictEqual(validLoginData.success, true);
  assert.strictEqual(validLoginData.admin.email, 'admin@college.com');
  assert.ok(validLoginData.token, 'Token must be present in response');

  const token = validLoginData.token;

  // Step 3: Verify Admin Session with Token (/api/admin/me)
  console.log('\n[3] Testing /api/admin/me with session token...');
  const meRes = await fetch(`${BASE_URL}/api/admin/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const meData = await meRes.json();
  console.log('/api/admin/me Status Code:', meRes.status);
  console.log('/api/admin/me Response:', meData);
  assert.strictEqual(meRes.status, 200);
  assert.strictEqual(meData.success, true);
  assert.strictEqual(meData.admin.email, 'admin@college.com');

  // Step 4: Invalid Password Rejection
  console.log('\n[4] Testing /api/admin/login with invalid password...');
  const badPassRes = await fetch(`${BASE_URL}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin@college.com',
      password: 'WrongPassword!999',
    }),
  });
  const badPassData = await badPassRes.json();
  console.log('Bad Password Status Code (Expected 401):', badPassRes.status);
  console.log('Bad Password Response:', badPassData);
  assert.strictEqual(badPassRes.status, 401);
  assert.strictEqual(badPassData.success, false);

  // Step 5: Invalid Email Rejection
  console.log('\n[5] Testing /api/admin/login with non-existent email...');
  const badEmailRes = await fetch(`${BASE_URL}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'notfound@college.com',
      password: 'Admin@12345',
    }),
  });
  const badEmailData = await badEmailRes.json();
  console.log('Bad Email Status Code (Expected 401):', badEmailRes.status);
  console.log('Bad Email Response:', badEmailData);
  assert.strictEqual(badEmailRes.status, 401);
  assert.strictEqual(badEmailData.success, false);

  // Step 6: Admin Logout
  console.log('\n[6] Testing /api/admin/logout...');
  const logoutRes = await fetch(`${BASE_URL}/api/admin/logout`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const logoutData = await logoutRes.json();
  console.log('Logout Status Code:', logoutRes.status);
  console.log('Logout Response:', logoutData);
  assert.strictEqual(logoutRes.status, 200);
  assert.strictEqual(logoutData.success, true);

  console.log('\n====================================================');
  console.log('ALL ADMIN AUTHENTICATION TESTS PASSED 100% (SUCCESS)');
  console.log('====================================================');
}

verifyAdminLogin().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
