const http = require('http');
const fs = require('fs');
const path = require('path');

async function testVercelEntrypoint() {
  console.log('========================================================');
  console.log('VERCEL ENTRYPOINT & CONFIGURATION VERIFICATION');
  console.log('========================================================');

  // 1. Verify package.json
  console.log('\n[1] Verifying package.json configuration...');
  const pkgPath = path.join(__dirname, '../../package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

  if (pkg.main !== 'api/index.js') {
    throw new Error(`Expected pkg.main to be 'api/index.js', found: '${pkg.main}'`);
  }
  console.log('  PASSED: package.json "main" correctly points to "api/index.js"');

  if (pkg.scripts && pkg.scripts.build && pkg.scripts.build.includes('cd backend')) {
    throw new Error('package.json still contains "cd backend && npm install" build script!');
  }
  console.log('  PASSED: package.json does NOT force "cd backend && npm install"');

  // 2. Verify vercel.json
  console.log('\n[2] Verifying vercel.json configuration...');
  const vercelPath = path.join(__dirname, '../../vercel.json');
  const vercelConfig = JSON.parse(fs.readFileSync(vercelPath, 'utf8'));

  if (!vercelConfig.builds || !Array.isArray(vercelConfig.builds) || vercelConfig.builds.length === 0) {
    throw new Error('vercel.json is missing "builds" definition');
  }
  const mainBuild = vercelConfig.builds.find(b => b.src === 'api/index.js');
  if (!mainBuild || mainBuild.use !== '@vercel/node') {
    throw new Error(`Invalid build entrypoint in vercel.json: ${JSON.stringify(mainBuild)}`);
  }
  console.log('  PASSED: vercel.json explicitly configures @vercel/node builder for "api/index.js"');

  const mainRoute = (vercelConfig.routes || []).find(r => r.dest === '/api/index.js' || r.dest === 'api/index.js');
  if (!mainRoute) {
    throw new Error('vercel.json is missing route destination for api/index.js');
  }
  console.log('  PASSED: vercel.json routes all requests to /api/index.js');

  // 3. Verify api/index.js loads backend/server.js
  console.log('\n[3] Verifying api/index.js loads backend/server.js...');
  const app = require('../../api/index.js');
  if (typeof app !== 'function' || typeof app.handle !== 'function') {
    throw new Error('api/index.js did not export a valid Express application instance');
  }
  console.log('  PASSED: api/index.js successfully exported Express application instance');

  // 4. Test Live HTTP requests through the exported app
  console.log('\n[4] Testing HTTP requests through the exported Express app...');
  const server = http.createServer(app);
  const TEST_PORT = 5098;

  await new Promise((resolve, reject) => {
    server.listen(TEST_PORT, async () => {
      try {
        // Health route
        const healthRes = await fetch(`http://127.0.0.1:${TEST_PORT}/api/health`);
        const healthData = await healthRes.json();
        if (healthRes.status !== 200 || healthData.status !== 'ok') {
          throw new Error('Health check failed through api/index.js');
        }
        console.log('  PASSED: GET /api/health returned 200 OK');

        // Root HTML
        const rootRes = await fetch(`http://127.0.0.1:${TEST_PORT}/`);
        if (rootRes.status !== 200) {
          throw new Error(`GET / returned status ${rootRes.status}`);
        }
        console.log('  PASSED: GET / returned 200 OK (HTML entrypoint)');

        // Admin page
        const adminRes = await fetch(`http://127.0.0.1:${TEST_PORT}/admin`);
        if (adminRes.status !== 200) {
          throw new Error(`GET /admin returned status ${adminRes.status}`);
        }
        console.log('  PASSED: GET /admin returned 200 OK');

        server.close(resolve);
      } catch (err) {
        server.close();
        reject(err);
      }
    });
  });

  console.log('\n========================================================');
  console.log('ALL VERCEL ENTRYPOINT VERIFICATIONS PASSED 100%!');
  console.log('========================================================\n');
  process.exit(0);
}

testVercelEntrypoint().catch(err => {
  console.error('\nVERIFICATION FAILED:', err.message);
  process.exit(1);
});
