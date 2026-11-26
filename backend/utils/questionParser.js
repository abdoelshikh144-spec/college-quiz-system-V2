/**
 * Robust OCR & Text Question Parser
 * Extracts multiple questions, options (A-D), and correct answer detection
 * Flags missing or ambiguous answers without guessing
 */

function parseQuestionsFromText(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    return [];
  }

  // Normalize line endings and cleanup non-standard spaces
  const cleanText = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim();

  if (!cleanText) return [];

  // Split into candidate question blocks.
  // We identify question boundaries by patterns like:
  // "Question 1:", "Q1.", "1.", "1)", "(1)", "1-" at line start
  const questionBoundaryRegex = /(?:^|\n)(?=(?:(?:Question|سؤال|Q)\s*\d+[\.:\-–]?|\d+[\.\)\-:]|\(\d+\))\s+)/i;
  let rawBlocks = cleanText.split(questionBoundaryRegex).map((b) => b.trim()).filter(Boolean);

  // If no numbered blocks found, treat the entire text as a single question candidate
  if (rawBlocks.length === 0) {
    rawBlocks = [cleanText];
  } else if (rawBlocks.length > 1) {
    // Filter out introductory headers (e.g. "COLLEGE OF CS...", "Final Exam...") that contain no options
    const isQuestionStart = (b) => /^(?:(?:Question|سؤال|Q)\s*\d+|\d+[\.\)\-:]|\(\d+\))/i.test(b);
    const hasOptionsPattern = (b) => /(?:^|\n)\s*(?:\(?[A-Da-dأ-د][\.\)\-:]|\([A-Da-dأ-د]\))\s+/i.test(b);
    const filtered = rawBlocks.filter((b) => isQuestionStart(b) || hasOptionsPattern(b));
    if (filtered.length > 0) {
      rawBlocks = filtered;
    }
  }

  const results = [];

  rawBlocks.forEach((block, blockIdx) => {
    // 1. Detect Answer line first
    // Matches patterns like:
    // Answer: B, Ans: B, Correct Answer: B, Key: C, Answer is B, (Answer: B)
    // الإجابة: ب, الحل: ب, الإجابة الصحيحة: أ
    const answerRegex = /(?:(?:\n|^)\s*(?:Answer(?:\s*is)?|Ans|Correct(?:\s*Answer)?|Key|الإجابة(?:\s*الصحيحة)?|الحل|الجواب)\s*[:=\-–]?\s*[\(\[]?([A-Da-d1-4أ-د])[\)\]]?\s*(?:\n|$))/i;
    
    let detectedAnswerChar = null;
    let blockWithoutAnswer = block;

    const answerMatch = block.match(answerRegex);
    if (answerMatch) {
      detectedAnswerChar = answerMatch[1].trim();
      blockWithoutAnswer = block.replace(answerMatch[0], '\n').trim();
    }

    // 2. Identify Options inside the block
    // Options are primarily letters: A, B, C, D or a, b, c, d or أ, ب, ج, د
    const lines = blockWithoutAnswer.split('\n').map((l) => l.trim()).filter(Boolean);

    const questionTextLines = [];
    const extractedOptions = [];
    const letterOptionRegex = /^(?:\(?([A-Da-dأ-د])[\.\)\-:]|\(([A-Da-dأ-د])\))\s*(.*)$/;

    let inOptionsSection = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const match = line.match(letterOptionRegex);

      if (match) {
        inOptionsSection = true;
        const letter = (match[1] || match[2]).toUpperCase();
        let content = (match[3] || '').trim();

        // Check if multiple options are on the same line (e.g., "A) Option 1   B) Option 2")
        const inlineNextOption = content.search(/\s{2,}(?:\(?[B-Db-dب-د][\.\)\-:]|\([B-Db-dب-د]\))\s+/);
        if (inlineNextOption !== -1) {
          const restOfLine = content.slice(inlineNextOption).trim();
          content = content.slice(0, inlineNextOption).trim();

          extractedOptions.push({ letter, text: content });

          // Parse the remaining inline options
          const inlineTokens = restOfLine.split(/\s{2,}(?=(?:\(?[A-Da-dأ-د][\.\)\-:]|\([A-Da-dأ-د]\))\s+)/);
          inlineTokens.forEach((tok) => {
            const tokMatch = tok.trim().match(letterOptionRegex);
            if (tokMatch) {
              extractedOptions.push({
                letter: (tokMatch[1] || tokMatch[2]).toUpperCase(),
                text: (tokMatch[3] || '').trim(),
              });
            }
          });
          continue;
        }

        extractedOptions.push({ letter, text: content });
      } else if (inOptionsSection && extractedOptions.length > 0) {
        // Multi-line option continuation
        extractedOptions[extractedOptions.length - 1].text += ' ' + line;
      } else {
        questionTextLines.push(line);
      }
    }

    // Clean question text (remove leading "1.", "Question 1:", "Q1.", etc.)
    let rawQText = questionTextLines.join(' ').trim();
    rawQText = rawQText.replace(/^(?:(?:Question|سؤال|Q)\s*\d+[\.:\-–]?|\d+[\.\)\-:]|\(\d+\))\s*/i, '').trim();

    // Standardize Options to 4 slots (A, B, C, D)
    const standardizedOptions = ['', '', '', ''];
    const letterToIndexMap = {
      A: 0, B: 1, C: 2, D: 3,
      '1': 0, '2': 1, '3': 2, '4': 3,
      'أ': 0, 'ب': 1, 'ج': 2, 'د': 3,
    };

    extractedOptions.forEach((opt, idx) => {
      const targetIdx = letterToIndexMap[opt.letter] !== undefined ? letterToIndexMap[opt.letter] : idx;
      if (targetIdx >= 0 && targetIdx < 4) {
        standardizedOptions[targetIdx] = opt.text;
      }
    });

    // Map answer character to 0..3
    let correctIndex = null;
    if (detectedAnswerChar) {
      const upperChar = detectedAnswerChar.toUpperCase();
      if (letterToIndexMap[upperChar] !== undefined) {
        correctIndex = letterToIndexMap[upperChar];
      }
    }

    // Determine review requirements
    const filledOptionsCount = standardizedOptions.filter((o) => o && o.trim().length > 0).length;
    let needsReview = false;
    const reviewReasons = [];

    if (!rawQText) {
      needsReview = true;
      reviewReasons.push('Question text missing or could not be detected');
    }

    if (filledOptionsCount < 4) {
      needsReview = true;
      reviewReasons.push(`Only ${filledOptionsCount} of 4 options detected`);
    }

    if (correctIndex === null || correctIndex < 0 || correctIndex > 3) {
      needsReview = true;
      correctIndex = null;
      reviewReasons.push('Correct answer not found or ambiguous');
    }

    results.push({
      itemNumber: blockIdx + 1,
      text: rawQText,
      options: standardizedOptions,
      correctIndex: correctIndex,
      needsReview,
      reviewReason: reviewReasons.join('; '),
      rawText: block,
    });
  });

  return results;
}

module.exports = {
  parseQuestionsFromText,
};
