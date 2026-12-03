const fs = require('fs');
const path = require('path');
const assert = require('assert');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const {
  MISSING_OPTION_FALLBACK,
  parseQuestionsFromText,
  parseQuestionsFromOcrResult,
  extractAnswerSheetRegion,
  normalizeMcqQuestion,
} = require('../utils/questionParser');
const { preprocessImageForOcr } = require('../utils/imagePreprocessor');
const {
  analyzeExtractedQuestions,
  validateAndNormalizeAiResult,
} = require('../services/aiAnswerService');

const BASE_URL = 'http://127.0.0.1:5000';
const SCRATCH = 'C:\\Users\\Dell\\.gemini\\antigravity\\brain\\8ec27e7b-d0ca-4ae7-9f9e-25ee8ec28f46\\scratch';
const IMG_CPP = path.join(SCRATCH, 'cpp_unsolved_question.png');
const IMG_IPV4_DARK = path.join(SCRATCH, 'ipv4_merged_dark_3opts.png');
const IMG_MARKED_B = path.join(SCRATCH, 'marked_circled_b.png');
const IMG_SHEET_BW_MARK = path.join(SCRATCH, 'answer_sheet_and_bw_mark.png');
const IMG_SHEET_P2 = path.join(SCRATCH, 'answer_sheet_priority2.png');

async function runFullVerificationSuite() {
  console.log('========================================================');
  console.log('SPATIAL MCQ, VISUAL MARK, ANSWER SHEET & AI PRIORITY SUITE');
  console.log('========================================================');

  // 1. Answer Sheet separation & empty row fallthrough
  console.log('\n[Test 1] Answer Sheet region separation...');
  const sheetTest = extractAnswerSheetRegion([
    'Q   Answer',
    '1   B',
    '2   C',
    '3',
    '4',
    '1. First question?',
    'A) Opt1',
    'B) Opt2',
  ]);
  assert.deepStrictEqual(sheetTest.answerSheetMap, { 1: 'B', 2: 'C' });
  assert.strictEqual(sheetTest.questionLines.length, 3);
  console.log('  PASSED: Answer sheet parsed {1:B, 2:C}, empty rows 3 & 4 ignored, question area separated.');

  // 2. Merged Option A splitting & "قانون" fallback
  console.log('\n[Test 2] Merged Option A splitting & missing option "قانون"...');
  const merged = normalizeMcqQuestion({
    question: 'To what are IPv4 addresses assigned?',
    optionA: 'Files C) Folders B) Network Interfaces',
    optionB: '',
    optionC: '',
    optionD: '',
  });
  assert.deepStrictEqual(merged.options, ['Files', 'Network Interfaces', 'Folders', MISSING_OPTION_FALLBACK]);
  console.log('  PASSED:', merged.options);

  // 3. Priority Verification (Marked > Answer Sheet > AI Solved, and Low Confidence still populates)
  console.log('\n[Test 3] Priority Resolver (Marked > Sheet > AI) & Low Confidence check...');
  const origKey = process.env.OPENAI_API_KEY;
  const origFetch = global.fetch;
  try {
    process.env.OPENAI_API_KEY = 'sk-mock-priority-check';
    global.fetch = async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        choices: [{
          message: {
            content: JSON.stringify({
              marked: null,
              correct: 3,
              confidence: 0.61,
              explanation: 'TCP protocol number in IPv4 header is 6.',
            }),
          },
        }],
      }),
    });

    const priorityQuestions = [
      // Q1 has visualMark=2 (C), even though sheet says B and AI would say D -> Priority 1 MUST WIN!
      {
        questionNumber: 1,
        question: 'Sample Q1',
        options: ['OptA', 'OptB', 'OptC', 'OptD'],
        visualMark: { markedIndex: 2, markedOption: 'C', confidence: 0.96, markType: 'circled-option' },
      },
      // Q2 has no visualMark, sheet says 2 -> B -> Priority 2 MUST WIN!
      {
        questionNumber: 2,
        question: 'Sample Q2',
        options: ['OptA', 'OptB', 'OptC', 'OptD'],
        visualMark: { markedIndex: null, markedOption: null, confidence: 0 },
      },
      // Q3 has no visualMark and no sheet entry -> Priority 3 AI solves & populates even at 61% confidence!
      {
        questionNumber: 3,
        question: 'Which protocol-field value directs the payload to TCP?',
        options: ['17', '8', '20', '6'],
        visualMark: { markedIndex: null, markedOption: null, confidence: 0 },
      },
    ];

    const resolved = await analyzeExtractedQuestions(priorityQuestions, {
      answerSheetMap: { 1: 'B', 2: 'B' },
    });

    assert.strictEqual(resolved[0].correctAnswer, 'C');
    assert.strictEqual(resolved[0].source, 'Detected marked answer');

    assert.strictEqual(resolved[1].correctAnswer, 'B');
    assert.strictEqual(resolved[1].source, 'Answer sheet');

    assert.strictEqual(resolved[2].correctAnswer, 'D');
    assert.strictEqual(resolved[2].source, 'AI Solved');
    assert.strictEqual(resolved[2].confidence, 0.61);
    assert.strictEqual(resolved[2].lowConfidence, true);
    assert.strictEqual(resolved[2].needsReview, false, 'Low-confidence AI answer is still pre-populated, not blocking');
    console.log('  PASSED: Priority 1 (Marked C) > Priority 2 (Sheet B) > Priority 3 (AI Solved D @ 61% lowConfidence).');
  } finally {
    global.fetch = origFetch;
    if (origKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = origKey;
  }

  // 4. Live Server HTTP Tests
  console.log('\n[Test 4] Logging into live server...');
  const loginRes = await fetch(`${BASE_URL}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: process.env.INITIAL_ADMIN_EMAIL || 'admin@college.com',
      password: process.env.INITIAL_ADMIN_PASSWORD || 'Admin@12345',
    }),
  });
  const loginData = await loginRes.json();
  assert.ok(loginRes.ok && loginData.token);
  const token = loginData.token;

  // Test 4a: Unmarked control image (cpp_unsolved_question.png) MUST NOT false-detect any visual mark!
  const fCpp = new FormData();
  fCpp.append('image', new Blob([fs.readFileSync(IMG_CPP)], { type: 'image/png' }), 'cpp.png');
  const rCpp = await (await fetch(`${BASE_URL}/api/questions/extract-image`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: fCpp,
  })).json();
  assert.strictEqual(rCpp.success, true);
  assert.notStrictEqual(rCpp.questions[0].source, 'Detected marked answer', 'Unmarked image must never false-trigger visual mark');
  console.log('  PASSED [4a] Unmarked control image: zero false-positive visual marks.');

  // Test 4b: Marked blue circle on B) (marked_circled_b.png) -> Priority 1 MUST detect B!
  const fMarked = new FormData();
  fMarked.append('image', new Blob([fs.readFileSync(IMG_MARKED_B)], { type: 'image/png' }), 'marked_b.png');
  const rMarked = await (await fetch(`${BASE_URL}/api/questions/extract-image`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: fMarked,
  })).json();
  assert.strictEqual(rMarked.success, true);
  assert.strictEqual(rMarked.questions.length, 1);
  console.log('  Marked Image Q1:', {
    question: rMarked.questions[0].question,
    options: rMarked.questions[0].options,
    correctAnswer: rMarked.questions[0].correctAnswer,
    source: rMarked.questions[0].source,
    confidence: rMarked.questions[0].confidence,
  });
  assert.strictEqual(rMarked.questions[0].correctAnswer, 'B');
  assert.strictEqual(rMarked.questions[0].source, 'Detected marked answer');
  console.log('  PASSED [4b] Circled B visually detected -> correctAnswer = B, source = Detected marked answer.');

  // Test 4c: B&W circled C overrides Answer Sheet saying Q1=B, plus Q2 spatial 2-column layout (A/B row 1, C/D row 2)
  const fSheetMark = new FormData();
  fSheetMark.append('image', new Blob([fs.readFileSync(IMG_SHEET_BW_MARK)], { type: 'image/png' }), 'sheet_bw.png');
  const rSheetMark = await (await fetch(`${BASE_URL}/api/questions/extract-image`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: fSheetMark,
  })).json();
  assert.strictEqual(rSheetMark.success, true);
  assert.strictEqual(rSheetMark.pipeline.answerSheetDetected, true);
  assert.strictEqual(rSheetMark.questions.length, 2, 'Answer sheet must not create a 3rd fake question');
  console.log('  Sheet+BW Mark Q1:', {
    correctAnswer: rSheetMark.questions[0].correctAnswer,
    source: rSheetMark.questions[0].source,
  });
  console.log('  2-Column Spatial Q2:', {
    question: rSheetMark.questions[1].question,
    options: rSheetMark.questions[1].options,
  });
  assert.strictEqual(rSheetMark.questions[0].correctAnswer, 'C', 'B&W circled C must override Answer Sheet B');
  assert.strictEqual(rSheetMark.questions[0].source, 'Detected marked answer');
  assert.deepStrictEqual(rSheetMark.questions[1].options, ['17', '8', '20', '6']);
  console.log('  PASSED [4c] Priority 1 B&W visual mark overrode Answer Sheet + 2-column options extracted cleanly!');

  // Test 4d: Priority 2 Answer Sheet used when Q1 is unmarked, while Q2 (empty in sheet) falls through cleanly
  const fSheetP2 = new FormData();
  fSheetP2.append('image', new Blob([fs.readFileSync(IMG_SHEET_P2)], { type: 'image/png' }), 'sheet_p2.png');
  const rSheetP2 = await (await fetch(`${BASE_URL}/api/questions/extract-image`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: fSheetP2,
  })).json();
  assert.strictEqual(rSheetP2.success, true);
  assert.strictEqual(rSheetP2.questions.length, 2);
  assert.strictEqual(rSheetP2.questions[0].correctAnswer, 'B');
  assert.strictEqual(rSheetP2.questions[0].source, 'Answer sheet');
  console.log('  PASSED [4d] Priority 2 Answer Sheet populated unmarked Q1 = B (Source: Answer sheet).');

  // Test 4e: Dark-mode 3-option inline merged (ipv4_merged_dark_3opts.png)
  const fDark = new FormData();
  fDark.append('image', new Blob([fs.readFileSync(IMG_IPV4_DARK)], { type: 'image/png' }), 'dark.png');
  const rDark = await (await fetch(`${BASE_URL}/api/questions/extract-image`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: fDark,
  })).json();
  assert.strictEqual(rDark.success, true);
  assert.deepStrictEqual(rDark.questions[0].options, ['Files', 'Network Interfaces', 'Folders', MISSING_OPTION_FALLBACK]);
  assert.notStrictEqual(rDark.questions[0].correctAnswer, 'D');
  console.log('  PASSED [4e] Dark-mode 3-option image split cleanly with "قانون" fallback.');

  console.log('\n========================================================');
  console.log('ALL SPATIAL, VISUAL MARK, ANSWER SHEET & AI PRIORITY TESTS PASSED!');
  console.log('========================================================');
}

runFullVerificationSuite().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
