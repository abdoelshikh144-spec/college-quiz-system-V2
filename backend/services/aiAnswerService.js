/**
 * AI Answer Detection & Priority Resolver Service
 *
 * Exact Priority for EVERY Question:
 *   Priority 1: Explicitly marked/selected answer in the question visually
 *               (circle / check / highlight / underline / filled mark) -> "Detected marked answer"
 *   Priority 2: Explicitly filled answer in separated Answer Sheet table -> "Answer sheet"
 *   Priority 3: AI solves unmarked question from Question + A/B/C/D   -> "AI Solved"
 *
 * Strictly forbids:
 * - Guessing randomly
 * - Allowing "قانون" fallback placeholder to be chosen as correctAnswer
 * - Letting AI overwrite an explicit visual mark or answer-sheet entry
 */

const {
  MISSING_OPTION_FALLBACK,
  OPTION_LETTERS,
  LETTER_TO_INDEX_MAP = { A: 0, B: 1, C: 2, D: 3 },
  normalizeMcqQuestion,
} = require('../utils/questionParser');

const DEFAULT_OPENAI_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const LOW_CONFIDENCE_REVIEW_THRESHOLD = 0.75;

function stripMarkdownFences(rawText) {
  if (typeof rawText !== 'string') return '';
  return rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function buildAnalysisPrompts(text, options, optionsMeta = {}) {
  const hasImage = Boolean(optionsMeta.hasImage);
  const questionNumber = optionsMeta.questionNumber || 1;

  const systemPrompt = [
    'You are an expert Computer Science, Networking, and Programming professor analyzing an MCQ question extracted via OCR.',
    hasImage
      ? `The exam image is attached. First check visually around Question #${questionNumber} for ANY user mark (circle, checkmark, tick, underline, highlight, filled bubble). Note: Ignore any empty rows in an Answer Sheet table.`
      : 'No visual mark was detected in the image. Solve the question directly using your domain knowledge.',
    'Analyze the question and the four options (0 = A, 1 = B, 2 = C, 3 = D).',
    `IMPORTANT: If an option equals "${MISSING_OPTION_FALLBACK}", it is a placeholder for a missing/unreadable option from OCR and must NEVER be selected as the correct answer.`,
    'Determine the single best correct option (0..3) and provide an honest confidence score between 0.0 and 1.0.',
    'If a missing option ("قانون") reduces certainty, still identify the best supported valid option (0..3) with a lower confidence score (e.g. 0.55 - 0.72) rather than leaving it blank, unless the question text itself is completely unreadable.',
    'Return ONLY valid JSON with this exact schema:',
    '{"marked": <integer 0, 1, 2, 3 or null if no visual selection in image>, "correct": <integer 0, 1, 2, or 3, or null only if unreadable>, "confidence": <number between 0 and 1>, "explanation": "<concise 1-2 sentence explanation>"}',
  ].join('\n');

  const userPrompt = [
    `Question #${questionNumber}: ${text}`,
    `0 (A): ${options[0]}`,
    `1 (B): ${options[1]}`,
    `2 (C): ${options[2]}`,
    `3 (D): ${options[3]}`,
  ].join('\n');

  return { systemPrompt, userPrompt };
}

function validateAndNormalizeAiResult(rawContent, options = []) {
  const cleaned = stripMarkdownFences(rawContent);
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    return {
      marked: null,
      correct: null,
      confidence: 0,
      explanation: 'Unable to parse structured response from AI.',
      status: 'error',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      marked: null,
      correct: null,
      confidence: 0,
      explanation: 'Unable to determine the correct answer.',
      status: 'uncertain',
    };
  }

  const rawConfidence = Number(parsed.confidence);
  let confidence = Number.isFinite(rawConfidence)
    ? Math.max(0, Math.min(1, Number(rawConfidence.toFixed(2))))
    : 0;

  const explanation = typeof parsed.explanation === 'string' && parsed.explanation.trim()
    ? parsed.explanation.trim()
    : 'AI analyzed question and options.';

  let marked = null;
  if (
    parsed.marked !== null &&
    parsed.marked !== undefined &&
    Number.isInteger(Number(parsed.marked)) &&
    Number(parsed.marked) >= 0 &&
    Number(parsed.marked) <= 3
  ) {
    const mIdx = Number(parsed.marked);
    if (!Array.isArray(options) || options[mIdx] !== MISSING_OPTION_FALLBACK) {
      marked = mIdx;
    }
  }

  const rawCorrect = parsed.correct;
  if (
    rawCorrect === null ||
    rawCorrect === undefined ||
    !Number.isInteger(Number(rawCorrect)) ||
    Number(rawCorrect) < 0 ||
    Number(rawCorrect) > 3
  ) {
    return {
      marked,
      correct: marked,
      confidence: marked !== null ? Math.max(0.9, confidence) : 0,
      explanation,
      status: marked !== null ? 'detected' : 'uncertain',
    };
  }

  const selectedIdx = Number(rawCorrect);

  // Strictly forbid selecting the fallback placeholder "قانون" as the correct answer
  if (Array.isArray(options) && options[selectedIdx] === MISSING_OPTION_FALLBACK) {
    return {
      marked,
      correct: marked,
      confidence: 0,
      explanation: 'AI candidate pointed to missing placeholder ("قانون"); rejected.',
      status: 'uncertain',
    };
  }

  // If missing options exist, cap max confidence cleanly unless explicitly marked visually
  const hasMissingOptions = Array.isArray(options) && options.includes(MISSING_OPTION_FALLBACK);
  if (hasMissingOptions && marked === null && confidence > 0.85) {
    confidence = 0.72;
  }

  return {
    marked,
    correct: marked !== null ? marked : selectedIdx,
    confidence: marked !== null ? Math.max(0.92, confidence) : confidence,
    explanation,
    status: 'detected',
  };
}

async function callOpenAiJson({ systemPrompt, userPrompt }, cleanOptions, imageBase64 = null) {
  const apiKey = (process.env.OPENAI_API_KEY || '').trim();
  const baseUrl = (process.env.OPENAI_BASE_URL || DEFAULT_OPENAI_BASE_URL).replace(/\/+$/, '');
  const model = (process.env.OPENAI_MODEL || DEFAULT_OPENAI_MODEL).trim();

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 25000);

  const userContent = imageBase64
    ? [
        { type: 'text', text: userPrompt },
        { type: 'image_url', image_url: { url: `data:image/png;base64,${imageBase64}`, detail: 'high' } },
      ]
    : userPrompt;

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 350,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
      }),
      signal: controller.signal,
    });

    const rawBody = await response.text();
    let payload = null;
    try {
      payload = JSON.parse(rawBody);
    } catch (_) {
      throw new Error(`AI provider returned non-JSON HTTP ${response.status}`);
    }

    if (!response.ok) {
      const apiMsg = payload && payload.error && payload.error.message
        ? payload.error.message
        : `HTTP ${response.status}`;
      throw new Error(`OpenAI API error: ${apiMsg}`);
    }

    const content =
      payload &&
      Array.isArray(payload.choices) &&
      payload.choices[0] &&
      payload.choices[0].message &&
      payload.choices[0].message.content;

    if (!content) {
      throw new Error('Empty response from OpenAI API');
    }

    return validateAndNormalizeAiResult(content, cleanOptions);
  } finally {
    clearTimeout(timeoutId);
  }
}

async function callGeminiJson({ systemPrompt, userPrompt }, cleanOptions, imageBase64 = null) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const model = (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 25000);

  const userParts = [{ text: userPrompt }];
  if (imageBase64) {
    userParts.push({
      inlineData: {
        mimeType: 'image/png',
        data: imageBase64,
      },
    });
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: userParts }],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
        },
      }),
      signal: controller.signal,
    });

    const rawBody = await response.text();
    let payload = null;
    try {
      payload = JSON.parse(rawBody);
    } catch (_) {
      throw new Error(`Gemini API returned non-JSON HTTP ${response.status}`);
    }

    if (!response.ok) {
      const apiMsg = payload && payload.error && payload.error.message
        ? payload.error.message
        : `HTTP ${response.status}`;
      throw new Error(`Gemini API error: ${apiMsg}`);
    }

    const content =
      payload &&
      Array.isArray(payload.candidates) &&
      payload.candidates[0] &&
      payload.candidates[0].content &&
      Array.isArray(payload.candidates[0].content.parts) &&
      payload.candidates[0].content.parts[0] &&
      payload.candidates[0].content.parts[0].text;

    if (!content) {
      throw new Error('Empty response from Gemini API');
    }

    return validateAndNormalizeAiResult(content, cleanOptions);
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Calls AI solver (with optional image context) for an unanswered question.
 */
async function detectCorrectAnswer({ text, options, questionNumber = 1, imageBase64 = null }) {
  const cleanText = typeof text === 'string' ? text.trim() : '';
  const cleanOptions = Array.isArray(options)
    ? options.map((opt) => String(opt || '').trim())
    : [];

  const nonFallbackCount = cleanOptions.filter(
    (o) => o.length > 0 && o !== MISSING_OPTION_FALLBACK
  ).length;

  if (!cleanText || cleanOptions.length !== 4 || nonFallbackCount < 1) {
    return {
      marked: null,
      correct: null,
      confidence: 0,
      explanation: 'Question text or answer options are unreadable.',
      status: 'skipped',
    };
  }

  const hasOpenAiKey = Boolean((process.env.OPENAI_API_KEY || '').trim());
  const hasGeminiKey = Boolean((process.env.GEMINI_API_KEY || '').trim());

  if (!hasOpenAiKey && !hasGeminiKey) {
    return {
      marked: null,
      correct: null,
      confidence: 0,
      explanation: 'AI API key (OPENAI_API_KEY) is not configured on server. Add OPENAI_API_KEY to .env for automatic AI solving of unmarked questions.',
      status: 'not_configured',
    };
  }

  const prompts = buildAnalysisPrompts(cleanText, cleanOptions, {
    hasImage: Boolean(imageBase64),
    questionNumber,
  });

  try {
    if (hasOpenAiKey) {
      return await callOpenAiJson(prompts, cleanOptions, imageBase64);
    }
    return await callGeminiJson(prompts, cleanOptions, imageBase64);
  } catch (err) {
    console.warn('AI Answer Detection Warning:', err.message);
    return {
      marked: null,
      correct: null,
      confidence: 0,
      explanation: 'AI service failed to respond. Please review manually.',
      status: 'error',
    };
  }
}

function getConfidenceLabel(confidence, source) {
  if (source === 'Detected marked answer' || source === 'Answer sheet') {
    return confidence >= 0.85 ? 'High' : 'Medium';
  }
  if (confidence >= 0.85) return 'High';
  if (confidence >= LOW_CONFIDENCE_REVIEW_THRESHOLD) return 'Medium';
  if (confidence > 0) return 'Low';
  return 'None';
}

/**
 * Resolves the final answer for every extracted question using exact priority:
 *   Priority 1: Visual mark detected in the question itself -> "Detected marked answer"
 *   Priority 2: Filled answer from Answer Sheet table      -> "Answer sheet"
 *   Priority 3: AI solves the unmarked question            -> "AI Solved"
 */
async function analyzeExtractedQuestions(parsedQuestions, context = {}) {
  if (!Array.isArray(parsedQuestions)) return [];

  const answerSheetMap = context.answerSheetMap || {};
  const imageBase64 = Buffer.isBuffer(context.imageBuffer) && context.imageBuffer.length <= 4 * 1024 * 1024
    ? context.imageBuffer.toString('base64')
    : null;

  const analyzed = await Promise.all(
    parsedQuestions.map(async (rawQ, idx) => {
      const q = normalizeMcqQuestion(rawQ, rawQ.itemNumber || idx + 1);
      const qNum = rawQ.questionNumber || q.questionNumber || idx + 1;
      const visualMark = rawQ.visualMark || null;

      let resolvedCorrect = null;
      let confidence = 0;
      let explanation = '';
      let answerSource = '';
      let aiStatus = 'resolved';
      let visualMarkType = null;

      // PRIORITY 1: Explicit visual selection in the question image (circle/check/highlight/underline)
      if (
        visualMark &&
        visualMark.markedIndex !== null &&
        visualMark.markedIndex !== undefined &&
        !q.fallbackIndices.includes(visualMark.markedIndex) &&
        q.options[visualMark.markedIndex] !== MISSING_OPTION_FALLBACK
      ) {
        resolvedCorrect = visualMark.markedIndex;
        confidence = visualMark.confidence || 0.95;
        visualMarkType = visualMark.markType || 'visual-selection';
        answerSource = 'Detected marked answer';
        explanation = `Visually marked option detected in image (${visualMarkType}).`;
        aiStatus = 'visual_marked';
      } else {
        // PRIORITY 2: Answer Sheet / Table entry for this question number
        const sheetLetter = answerSheetMap[qNum] || answerSheetMap[String(qNum)] || null;
        const sheetIdx = sheetLetter ? { A: 0, B: 1, C: 2, D: 3 }[String(sheetLetter).toUpperCase()] : undefined;

        if (
          sheetIdx !== undefined &&
          !q.fallbackIndices.includes(sheetIdx) &&
          q.options[sheetIdx] !== MISSING_OPTION_FALLBACK
        ) {
          resolvedCorrect = sheetIdx;
          confidence = 0.92;
          answerSource = 'Answer sheet';
          explanation = `Matched Q${qNum} = ${OPTION_LETTERS[sheetIdx]} from the exam answer sheet table.`;
          aiStatus = 'answer_sheet';
        } else {
          // PRIORITY 3: AI solves the unmarked question from Question + Options A/B/C/D (and image if available)
          const aiResult = await detectCorrectAnswer({
            text: q.text,
            options: q.options,
            questionNumber: qNum,
            imageBase64,
          });

          if (aiResult.marked !== null && aiResult.marked !== undefined) {
            resolvedCorrect = aiResult.marked;
            confidence = aiResult.confidence || 0.95;
            answerSource = 'Detected marked answer';
            explanation = aiResult.explanation || 'Visually marked answer detected via Vision AI.';
            aiStatus = 'visual_marked';
          } else if (
            aiResult.correct !== null &&
            aiResult.correct !== undefined &&
            !q.fallbackIndices.includes(aiResult.correct) &&
            q.options[aiResult.correct] !== MISSING_OPTION_FALLBACK
          ) {
            resolvedCorrect = aiResult.correct;
            confidence = aiResult.confidence || 0.75;
            answerSource = 'AI Solved';
            explanation = aiResult.explanation || 'Solved automatically by AI.';
            aiStatus = 'ai_solved';
          } else {
            resolvedCorrect = null;
            confidence = 0;
            answerSource = aiResult.status === 'not_configured' ? 'AI Not Configured' : 'Manual Review Required';
            explanation = aiResult.explanation || 'Unable to determine answer.';
            aiStatus = aiResult.status;
          }
        }
      }

      // Final safeguard: never auto-select "قانون"
      if (
        resolvedCorrect !== null &&
        (q.fallbackIndices.includes(resolvedCorrect) || q.options[resolvedCorrect] === MISSING_OPTION_FALLBACK)
      ) {
        resolvedCorrect = null;
      }

      const lowConfidence = resolvedCorrect !== null && confidence < LOW_CONFIDENCE_REVIEW_THRESHOLD;
      const reviewReasons = [];
      if (q.isCriticalFailure) {
        reviewReasons.push('Question text missing or unreadable');
      }
      if (resolvedCorrect === null) {
        reviewReasons.push(explanation);
      } else if (lowConfidence) {
        reviewReasons.push(`Low confidence (${Math.round(confidence * 100)}%) — Please review`);
      }

      // Only flag needsReview as critical blocker if text missing OR no answer could be determined
      const needsReview = q.isCriticalFailure || resolvedCorrect === null;

      return {
        itemNumber: q.itemNumber,
        questionNumber: qNum,
        question: q.question,
        text: q.text,
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        optionD: q.optionD,
        options: q.options,
        fallbackIndices: q.fallbackIndices,
        usedFallback: q.usedFallback,
        correct: resolvedCorrect,
        correctIndex: resolvedCorrect,
        correctAnswer: resolvedCorrect !== null ? OPTION_LETTERS[resolvedCorrect] : null,
        source: answerSource,
        confidence,
        confidenceLabel: getConfidenceLabel(confidence, answerSource),
        lowConfidence,
        explanation,
        aiStatus,
        visualMarkType,
        isCriticalFailure: q.isCriticalFailure,
        needsReview,
        reviewReason: reviewReasons.join('; '),
        rawText: q.rawText,
      };
    })
  );

  return analyzed;
}

module.exports = {
  detectCorrectAnswer,
  analyzeExtractedQuestions,
  validateAndNormalizeAiResult,
  LOW_CONFIDENCE_REVIEW_THRESHOLD,
};
