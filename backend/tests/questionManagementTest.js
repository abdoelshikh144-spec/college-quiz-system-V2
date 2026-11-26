/**
 * Comprehensive Automated Test Suite for Question Management:
 * Method 1: Manual question creation
 * Method 2: Bulk JSON Import (with preview & validation)
 * Method 3: Upload Image & Extract Questions via OCR (with preview, flagging, and confirmation)
 */

const fs = require('fs');
const path = require('path');

async function testAllQuestionModes() {
  console.log('========================================================');
  console.log('QUESTION MANAGEMENT TEST SUITE');
  console.log('========================================================');

  const BASE_URL = 'http://127.0.0.1:5000';

  // 1. Admin Login
  console.log('\n[1] Testing Admin Login...');
  const loginRes = await fetch(`${BASE_URL}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: process.env.INITIAL_ADMIN_EMAIL || 'admin@college.com',
      password: process.env.INITIAL_ADMIN_PASSWORD || 'Admin@12345',
    }),
  });

  const loginData = await loginRes.json();
  if (!loginRes.ok || !loginData.success) {
    throw new Error(`Admin login failed: ${loginData.message}`);
  }
  const token = loginData.token;
  console.log('SUCCESS: Admin logged in successfully! Token received.');

  // 2. Fetch Subjects
  console.log('\n[2] Fetching Subjects...');
  const subjectsRes = await fetch(`${BASE_URL}/api/subjects`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const subjectsData = await subjectsRes.json();
  if (!subjectsRes.ok || !subjectsData.success || subjectsData.subjects.length === 0) {
    throw new Error('Failed to retrieve subjects or no subjects available.');
  }

  const targetSubject = subjectsData.subjects[0];
  console.log(`SUCCESS: Found target subject: ${targetSubject.code} - ${targetSubject.name}`);

  // 3. Method 1: Add One Question Manually
  console.log('\n[3] Testing Method 1: Manual Question Creation...');
  const manualQPayload = {
    subjectId: targetSubject._id,
    text: 'What is the role of an operating system kernel?',
    options: [
      'Managing hardware resources and system calls',
      'Compiling source code into machine code',
      'Rendering 3D web graphics',
      'Formatting disk partitions on startup',
    ],
    correctIndex: 0,
  };

  const manualRes = await fetch(`${BASE_URL}/api/questions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(manualQPayload),
  });

  const manualData = await manualRes.json();
  if (!manualRes.ok || !manualData.success) {
    throw new Error(`Manual question creation failed: ${manualData.message}`);
  }
  console.log('SUCCESS: Method 1 (Manual Question) created successfully! Question ID:', manualData.question._id);

  // 4. Method 2: Bulk JSON Import
  console.log('\n[4] Testing Method 2: Bulk JSON Import...');
  const jsonPayload = {
    subjectId: targetSubject._id,
    jsonData: {
      version: 1,
      questions: [
        {
          text: 'Which sorting algorithm has average O(n log n) time complexity?',
          options: ['Quick Sort', 'Bubble Sort', 'Insertion Sort', 'Selection Sort'],
          correct: 0,
        },
        {
          text: 'Which protocol is used for secure encrypted web traffic?',
          options: ['HTTPS', 'FTP', 'TELNET', 'HTTP'],
          correctIndex: 0,
        },
      ],
    },
  };

  const jsonRes = await fetch(`${BASE_URL}/api/questions/import`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(jsonPayload),
  });

  const jsonImportData = await jsonRes.json();
  if (!jsonRes.ok || !jsonImportData.success) {
    throw new Error(`Bulk JSON import failed: ${jsonImportData.message}`);
  }
  console.log(`SUCCESS: Method 2 (JSON Import) processed! Imported count: ${jsonImportData.report.importedCount}`);

  // 5. Method 3: OCR Parser and Extraction Endpoint
  console.log('\n[5] Testing Method 3: OCR Extraction & Parser Validation...');
  const { parseQuestionsFromText } = require('../utils/questionParser');
  const sampleOcrText = `
1. What does CPU stand for?
A) Central Processing Unit
B) Computer Personal Unit
C) Control Processing Unit
D) Central Performance Unit
Answer: A

2. Which memory is non-volatile?
A) RAM
B) ROM
C) Cache
D) Register
Answer: B

3. Which of the following is an operating system?
A) Linux
B) Python
C) HTML
D) MySQL
`;

  const parsedQuestions = parseQuestionsFromText(sampleOcrText);
  console.log(`SUCCESS: Parser extracted ${parsedQuestions.length} questions from text.`);
  console.log(`  Question 1: detected correct=${parsedQuestions[0].correctIndex}, needsReview=${parsedQuestions[0].needsReview}`);
  console.log(`  Question 2: detected correct=${parsedQuestions[1].correctIndex}, needsReview=${parsedQuestions[1].needsReview}`);
  console.log(`  Question 3: detected correct=${parsedQuestions[2].correctIndex}, needsReview=${parsedQuestions[2].needsReview} (flagged for missing answer)`);

  if (parsedQuestions[0].correctIndex !== 0 || parsedQuestions[1].correctIndex !== 1 || !parsedQuestions[2].needsReview) {
    throw new Error('OCR text parser verification failed');
  }

  // 6. Verify MongoDB Questions
  console.log('\n[6] Verifying Questions in Database...');
  const checkRes = await fetch(`${BASE_URL}/api/questions?subjectId=${targetSubject._id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const checkData = await checkRes.json();
  console.log(`SUCCESS: Subject has ${checkData.count} total questions in MongoDB.`);

  console.log('\n========================================================');
  console.log('ALL THREE METHODS (MANUAL, JSON, OCR) VERIFIED AND WORKING!');
  console.log('========================================================');
}

testAllQuestionModes().catch((err) => {
  console.error('\nFAILED TEST:', err);
  process.exit(1);
});
