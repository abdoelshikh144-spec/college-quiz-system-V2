/**
 * Robust OCR & Spatial MCQ Question Parser + Normalization Layer
 * Pipeline:
 *   OCR Blocks/Text -> extractSpatialLines() -> extractAnswerSheetRegion()
 *   -> parseQuestion() -> extractOptions() -> splitMergedOptions()
 *   -> normalizeOptions() -> fillMissingOptionsWithFallback() -> validateQuestion()
 *
 * Key Guarantees:
 * - Preserves 2D spatial layout (multi-column options A/B on row 1, C/D on row 2)
 * - Separates Answer Sheet / Key table (Q | Answer) cleanly from actual question blocks
 * - Tracks exact pixel bounding boxes (labelBbox & optionBbox) for visual mark detection
 * - Splits merged options inside Option A (or any slot)
 * - Uses "قانون" ONLY as fallback placeholder for genuinely missing options
 * - Never selects "قانون" automatically as the correct answer
 */

const MISSING_OPTION_FALLBACK = 'قانون';
const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

const LETTER_TO_INDEX_MAP = {
  A: 0, B: 1, C: 2, D: 3,
  '1': 0, '2': 1, '3': 2, '4': 3,
  'أ': 0, 'ا': 0, 'ب': 1, 'ج': 2, 'د': 3,
};

/**
 * Extracts flattened spatial line objects `{ text, bbox, words }` from Tesseract `blocks` data,
 * sorted top-to-bottom and left-to-right when lines share the same vertical band.
 */
function extractSpatialLinesFromOcrData(ocrData) {
  if (!ocrData || !Array.isArray(ocrData.blocks)) {
    return [];
  }

  const rawLines = [];
  for (const block of ocrData.blocks) {
    if (!Array.isArray(block.paragraphs)) continue;
    for (const para of block.paragraphs) {
      if (!Array.isArray(para.lines)) continue;
      for (const line of para.lines) {
        const text = String(line.text || '').replace(/\r?\n/g, ' ').trim();
        if (!text) continue;
        const bbox = line.bbox || { x0: 0, y0: 0, x1: 0, y1: 0 };
        const words = Array.isArray(line.words)
          ? line.words.map((w) => ({
              text: String(w.text || '').trim(),
              bbox: w.bbox || bbox,
            }))
          : [];
        rawLines.push({
          text,
          bbox,
          midY: (bbox.y0 + bbox.y1) / 2,
          height: Math.max(12, bbox.y1 - bbox.y0),
          words,
        });
      }
    }
  }

  if (rawLines.length === 0) return [];

  // Sort spatially: group lines on same horizontal band (within ~55% of line height), then order left-to-right
  rawLines.sort((a, b) => a.midY - b.midY);

  const rowGroups = [];
  for (const line of rawLines) {
    const lastGroup = rowGroups[rowGroups.length - 1];
    if (lastGroup) {
      const avgY = lastGroup.reduce((s, l) => s + l.midY, 0) / lastGroup.length;
      const avgH = lastGroup.reduce((s, l) => s + l.height, 0) / lastGroup.length;
      if (Math.abs(line.midY - avgY) <= Math.max(12, avgH * 0.55)) {
        lastGroup.push(line);
        continue;
      }
    }
    rowGroups.push([line]);
  }

  const orderedLines = [];
  for (const group of rowGroups) {
    group.sort((a, b) => a.bbox.x0 - b.bbox.x0);
    // If two spatially separate columns share the same row (e.g. A) left   B) right), keep each as a line OR merge with wide gap
    orderedLines.push(...group);
  }

  return orderedLines;
}

/**
 * Recognizes and separates an Answer Sheet / Key table (e.g. "Q  Answer\n1 B\n2 C\n3\n4")
 * from actual MCQ question lines so they are never confused.
 * Returns { answerSheetMap: { [qNumber]: 'A'|'B'|'C'|'D' }, questionLines: LineObj[] }.
 */
function extractAnswerSheetRegion(linesInput) {
  const answerSheetMap = {};
  if (!Array.isArray(linesInput) || linesInput.length === 0) {
    return { answerSheetMap, questionLines: linesInput || [], detectedSheetRows: 0 };
  }

  const normalizeLine = (l) => (typeof l === 'string' ? { text: l.trim(), words: [], bbox: null } : l);
  const lines = linesInput.map(normalizeLine).filter((l) => l && l.text);

  const sheetHeaderRegex = /^(?:Q(?:uestion)?|No\.?|#)\s*[|\-:\t ]*\s*(?:Answer|Ans|Key|Correct|الإجابة)\b/i;
  const filledRowRegex = /^(?:Q\s*)?(\d{1,3})(?:[\.\)\-:\s]+|(?=[A-Da-d]$))[\(\[]?([A-Da-d])[\)\]]?\s*$/i;
  const emptyRowRegex = /^(?:Q\s*)?(\d{1,3})[\.\)\-:]?\s*$/;

  const removedIndices = new Set();
  let inSheet = false;
  let emptyStreak = 0;

  for (let i = 0; i < lines.length; i++) {
    const txt = lines[i].text.trim();

    if (sheetHeaderRegex.test(txt)) {
      inSheet = true;
      removedIndices.add(i);
      emptyStreak = 0;
      continue;
    }

    // Check inline multi-pair answer rows like "1) B   2) C   3)   4) D"
    const multiPairMatches = [...txt.matchAll(/(?:^|\s)(\d{1,3})[\.\)\-:\s]+([A-Da-d])(?=\s|$)/g)];
    if (multiPairMatches.length >= 2 && txt.length < 60 && !/[?]/.test(txt)) {
      removedIndices.add(i);
      multiPairMatches.forEach((m) => {
        answerSheetMap[Number(m[1])] = m[2].toUpperCase();
      });
      inSheet = true;
      continue;
    }

    const filledMatch = txt.match(filledRowRegex);
    if (filledMatch) {
      // Confirm this is a table row (either we saw header OR adjacent row is also sheet-like, and not a normal question)
      const prevIsSheetLike = i > 0 && (removedIndices.has(i - 1) || sheetHeaderRegex.test(lines[i - 1].text));
      const nextIsSheetLike =
        i + 1 < lines.length &&
        (filledRowRegex.test(lines[i + 1].text.trim()) || emptyRowRegex.test(lines[i + 1].text.trim()));

      if (inSheet || prevIsSheetLike || nextIsSheetLike) {
        inSheet = true;
        removedIndices.add(i);
        answerSheetMap[Number(filledMatch[1])] = filledMatch[2].toUpperCase();
        emptyStreak = 0;
        continue;
      }
    }

    const emptyMatch = txt.match(emptyRowRegex);
    if (inSheet && emptyMatch) {
      removedIndices.add(i);
      emptyStreak++;
      continue;
    }

    // Stop answer sheet scan once a real question line starts
    if (inSheet) {
      inSheet = false;
    }
  }

  const questionLines = lines.filter((_, idx) => !removedIndices.has(idx));
  return {
    answerSheetMap,
    questionLines,
    detectedSheetRows: removedIndices.size,
  };
}

/**
 * Finds embedded option markers like B), C), D), B., (B), b) inside a text block.
 */
function findEmbeddedOptionMarkers(text, options = {}) {
  if (!text || typeof text !== 'string') return [];

  const allowStartLetterA = Boolean(options.allowStartLetterA);
  const primaryRegex = /(?:^|\s)(?:\(([A-Da-dأ-د])\)\s*|\[([A-Da-dأ-د])\]\s*|([A-Da-dأ-د])\s*\)\s*|([A-Dأ-د])\.\s+)/g;

  const markers = [];
  let match;
  while ((match = primaryRegex.exec(text)) !== null) {
    const rawLetter = (match[1] || match[2] || match[3] || match[4] || '').toUpperCase();
    const mappedIdx = LETTER_TO_INDEX_MAP[rawLetter];
    if (mappedIdx === undefined) continue;

    if (mappedIdx === 0 && !allowStartLetterA && match.index > 0) {
      continue;
    }

    const leadingSpaceLen = /^\s/.test(match[0]) ? 1 : 0;
    markers.push({
      letter: OPTION_LETTERS[mappedIdx],
      index: mappedIdx,
      markerStart: match.index + leadingSpaceLen,
      contentStart: match.index + match[0].length,
    });
  }

  if (markers.length === 0) {
    const lowerDotRegex = /(?:^|\s)([b-d])\.\s+/g;
    const lowerMarkers = [];
    while ((match = lowerDotRegex.exec(text)) !== null) {
      const rawLetter = match[1].toUpperCase();
      const mappedIdx = LETTER_TO_INDEX_MAP[rawLetter];
      if (mappedIdx !== undefined) {
        const leadingSpaceLen = /^\s/.test(match[0]) ? 1 : 0;
        lowerMarkers.push({
          letter: OPTION_LETTERS[mappedIdx],
          index: mappedIdx,
          markerStart: match.index + leadingSpaceLen,
          contentStart: match.index + match[0].length,
        });
      }
    }
    const distinctIndices = new Set(lowerMarkers.map((m) => m.index));
    if (distinctIndices.size >= 2) {
      return lowerMarkers;
    }
  }

  return markers;
}

function cleanOptionText(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/^(?:\(?([A-Da-dأ-د])\s*[\.\)\-:]+|\(([A-Da-dأ-د])\)|\[([A-Da-dأ-د])\])\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Post-Processing Layer: splits any merged options embedded inside Option A (or any slot).
 */
function splitMergedOptions(rawOptions) {
  const slots = Array.isArray(rawOptions)
    ? [
        String(rawOptions[0] || ''),
        String(rawOptions[1] || ''),
        String(rawOptions[2] || ''),
        String(rawOptions[3] || ''),
      ]
    : [
        String((rawOptions && rawOptions.optionA) || ''),
        String((rawOptions && rawOptions.optionB) || ''),
        String((rawOptions && rawOptions.optionC) || ''),
        String((rawOptions && rawOptions.optionD) || ''),
      ];

  const reconstructed = ['', '', '', ''];

  for (let slotIdx = 0; slotIdx < 4; slotIdx++) {
    const slotText = slots[slotIdx].trim();
    if (!slotText) continue;

    const markers = findEmbeddedOptionMarkers(slotText, { allowStartLetterA: true });
    const hasForeignMarkers = markers.some(
      (m) => m.index !== slotIdx || m.markerStart > 0
    );

    if (!hasForeignMarkers) {
      const cleaned = cleanOptionText(slotText);
      if (cleaned && !reconstructed[slotIdx]) {
        reconstructed[slotIdx] = cleaned;
      }
      continue;
    }

    const firstMarker = markers[0];
    if (firstMarker.markerStart > 0) {
      const prefixText = cleanOptionText(slotText.slice(0, firstMarker.markerStart));
      if (prefixText && !reconstructed[slotIdx]) {
        reconstructed[slotIdx] = prefixText;
      }
    }

    for (let mIdx = 0; mIdx < markers.length; mIdx++) {
      const currentMarker = markers[mIdx];
      const nextMarker = markers[mIdx + 1];
      const sliceEnd = nextMarker ? nextMarker.markerStart : slotText.length;
      const extractedValue = cleanOptionText(slotText.slice(currentMarker.contentStart, sliceEnd));

      if (extractedValue) {
        if (!reconstructed[currentMarker.index] || currentMarker.index === slotIdx) {
          reconstructed[currentMarker.index] = extractedValue;
        }
      }
    }
  }

  return {
    optionA: reconstructed[0],
    optionB: reconstructed[1],
    optionC: reconstructed[2],
    optionD: reconstructed[3],
  };
}

function normalizeOptions(optionsObj) {
  const a = cleanOptionText(optionsObj.optionA || '');
  const b = cleanOptionText(optionsObj.optionB || '');
  const c = cleanOptionText(optionsObj.optionC || '');
  const d = cleanOptionText(optionsObj.optionD || '');

  return {
    optionA: a,
    optionB: b,
    optionC: c,
    optionD: d,
    options: [a, b, c, d],
  };
}

function fillMissingOptionsWithFallback(normalizedObj, fallback = MISSING_OPTION_FALLBACK) {
  const keys = ['optionA', 'optionB', 'optionC', 'optionD'];
  const fallbackIndices = [];
  const filled = { ...normalizedObj };

  keys.forEach((key, idx) => {
    const val = String(filled[key] || '').trim();
    if (!val) {
      filled[key] = fallback;
      fallbackIndices.push(idx);
    } else {
      filled[key] = val;
    }
  });

  filled.options = [filled.optionA, filled.optionB, filled.optionC, filled.optionD];
  filled.fallbackIndices = fallbackIndices;
  filled.usedFallback = fallbackIndices.length > 0;

  return filled;
}

/**
 * Helper: given a spatial line `{ text, words, bbox }` and a target option letter ('A'..'D'),
 * computes `{ labelBbox, optionBbox }` from matching words in that line.
 */
function findOptionBboxInLine(lineObj, optionIdx, markerStartChar = 0, sliceEndChar = null) {
  if (!lineObj || !lineObj.bbox) return null;

  const letter = OPTION_LETTERS[optionIdx];
  const words = Array.isArray(lineObj.words) ? lineObj.words : [];

  if (words.length === 0) {
    return {
      labelBbox: lineObj.bbox,
      optionBbox: lineObj.bbox,
    };
  }

  // Locate the word containing the label (e.g. "B)", "(B)", "B.", "[B]", "b)")
  const labelWordRegex = new RegExp(`^[\\(\\[]?${letter}[\\)\\].:-]*$`, 'i');
  let labelWordIdx = -1;

  for (let wi = 0; wi < words.length; wi++) {
    const wt = words[wi].text.trim();
    if (labelWordRegex.test(wt) || new RegExp(`^[\\(\\[]?${letter}[\\)\\].]`, 'i').test(wt)) {
      // If inline line has multiple labels, pick the one matching letter
      if (new RegExp(`^[\\(\\[]?${letter}(?:[\\)\\].]|$)`, 'i').test(wt)) {
        labelWordIdx = wi;
        break;
      }
    }
  }

  if (labelWordIdx === -1) {
    return {
      labelBbox: lineObj.bbox,
      optionBbox: lineObj.bbox,
    };
  }

  const labelBbox = { ...words[labelWordIdx].bbox };

  // Extend optionBbox until the next option label word (if inline) or end of line
  const nextOptionLabelRegex = /^[\(\[]?[A-Da-dأ-د][\)\].]$/;
  let endWordIdx = words.length - 1;
  for (let wi = labelWordIdx + 1; wi < words.length; wi++) {
    if (nextOptionLabelRegex.test(words[wi].text.trim())) {
      endWordIdx = wi - 1;
      break;
    }
  }

  const sliceWords = words.slice(labelWordIdx, Math.max(labelWordIdx + 1, endWordIdx + 1));
  const optionBbox = {
    x0: Math.min(...sliceWords.map((w) => w.bbox.x0)),
    y0: Math.min(...sliceWords.map((w) => w.bbox.y0)),
    x1: Math.max(...sliceWords.map((w) => w.bbox.x1)),
    y1: Math.max(...sliceWords.map((w) => w.bbox.y1)),
  };

  return { labelBbox, optionBbox };
}

/**
 * Extracts question lines, A/B/C/D options, and spatial option bounding boxes.
 * Supports string lines OR spatial `{ text, bbox, words }` lines.
 */
function extractOptions(linesInput) {
  const lines = (linesInput || []).map((l) =>
    typeof l === 'string' ? { text: l.trim(), bbox: null, words: [] } : l
  );

  const questionTextLines = [];
  const rawSlots = ['', '', '', ''];
  const optionBboxes = {};
  // Track appended continuation segments in case an occluded/circled option (e.g. circled "B)" read as "Go")
  // was momentarily treated as a continuation of the previous option right before jumping to "C)".
  const slotSegments = [[], [], [], []];
  const letterLineRegex = /^(?:\(?([A-Da-dأ-د])\s*[\.\)\-:]+|\(([A-Da-dأ-د])\)|\[([A-Da-dأ-د])\])\s*(.*)$/;

  let currentOptionIdx = -1;

  for (let i = 0; i < lines.length; i++) {
    const lineObj = lines[i];
    const line = (lineObj.text || '').trim();
    if (!line) continue;

    const lineMatch = line.match(letterLineRegex);

    if (lineMatch) {
      const letter = (lineMatch[1] || lineMatch[2] || lineMatch[3]).toUpperCase();
      const targetIdx = LETTER_TO_INDEX_MAP[letter];
      const remainder = (lineMatch[4] || '').trim();

      if (targetIdx !== undefined) {
        // Spatial Gap Recovery: if we jumped over an option (e.g. A -> C, skipping B) and the previous slot
        // accumulated a standalone line segment positioned like a separate option row, recover it as the skipped slot!
        if (currentOptionIdx >= 0 && targetIdx > currentOptionIdx + 1) {
          const skippedIdx = currentOptionIdx + 1;
          const prevSegs = slotSegments[currentOptionIdx];
          if (!rawSlots[skippedIdx] && prevSegs.length >= 2) {
            const candidateSeg = prevSegs[prevSegs.length - 1];
            const firstSeg = prevSegs[0];
            const looksLikeSeparateRow =
              !candidateSeg.lineObj.bbox ||
              !firstSeg.lineObj.bbox ||
              candidateSeg.lineObj.bbox.x0 <= firstSeg.lineObj.bbox.x0 + 15 ||
              candidateSeg.lineObj.height > firstSeg.lineObj.height * 1.35 ||
              candidateSeg.lineObj.bbox.y0 - firstSeg.lineObj.bbox.y1 > firstSeg.lineObj.height * 0.6;

            if (looksLikeSeparateRow && candidateSeg.text) {
              prevSegs.pop();
              rawSlots[currentOptionIdx] = prevSegs.map((s) => s.text).join(' ').trim();
              rawSlots[skippedIdx] = candidateSeg.text;
              if (candidateSeg.lineObj.bbox) {
                const lb = candidateSeg.lineObj.bbox;
                const estLabelW = Math.max(45, Math.round((lb.y1 - lb.y0) * 0.85));
                optionBboxes[OPTION_LETTERS[skippedIdx]] = {
                  labelBbox: {
                    x0: lb.x0,
                    y0: lb.y0,
                    x1: Math.min(lb.x1, lb.x0 + estLabelW),
                    y1: lb.y1,
                  },
                  optionBbox: lb,
                };
              }
            }
          }
        }

        const inlineMarkers = findEmbeddedOptionMarkers(line, { allowStartLetterA: true });
        if (inlineMarkers.length > 1) {
          for (let mIdx = 0; mIdx < inlineMarkers.length; mIdx++) {
            const cur = inlineMarkers[mIdx];
            const nxt = inlineMarkers[mIdx + 1];
            const endPos = nxt ? nxt.markerStart : line.length;
            const seg = cleanOptionText(line.slice(cur.contentStart, endPos));
            if (seg) {
              rawSlots[cur.index] = rawSlots[cur.index] ? `${rawSlots[cur.index]} ${seg}` : seg;
              slotSegments[cur.index].push({ text: seg, lineObj });
            }
            if (!optionBboxes[OPTION_LETTERS[cur.index]]) {
              const box = findOptionBboxInLine(lineObj, cur.index);
              if (box) optionBboxes[OPTION_LETTERS[cur.index]] = box;
            }
            currentOptionIdx = cur.index;
          }
        } else {
          currentOptionIdx = targetIdx;
          if (remainder) {
            rawSlots[targetIdx] = rawSlots[targetIdx] ? `${rawSlots[targetIdx]} ${remainder}` : remainder;
            slotSegments[targetIdx].push({ text: remainder, lineObj });
          }
          if (!optionBboxes[OPTION_LETTERS[targetIdx]]) {
            const box = findOptionBboxInLine(lineObj, targetIdx);
            if (box) optionBboxes[OPTION_LETTERS[targetIdx]] = box;
          }
        }
        continue;
      }
    }

    if (currentOptionIdx === -1) {
      const inlineOptionStart = line.search(/(?:^|\s)(?:\(?[Aa]\)|[A]\.\s+|\[[Aa]\])\s*\S+/);
      if (inlineOptionStart !== -1) {
        const beforePart = line.slice(0, inlineOptionStart).trim();
        const optionPart = line.slice(inlineOptionStart).trim();
        const inlineMarkers = findEmbeddedOptionMarkers(optionPart, { allowStartLetterA: true });

        if (inlineMarkers.length >= 2) {
          if (beforePart) questionTextLines.push(beforePart);
          for (let mIdx = 0; mIdx < inlineMarkers.length; mIdx++) {
            const cur = inlineMarkers[mIdx];
            const nxt = inlineMarkers[mIdx + 1];
            const endPos = nxt ? nxt.markerStart : optionPart.length;
            const seg = cleanOptionText(optionPart.slice(cur.contentStart, endPos));
            if (seg) {
              rawSlots[cur.index] = seg;
              slotSegments[cur.index].push({ text: seg, lineObj });
            }
            if (!optionBboxes[OPTION_LETTERS[cur.index]]) {
              const box = findOptionBboxInLine(lineObj, cur.index);
              if (box) optionBboxes[OPTION_LETTERS[cur.index]] = box;
            }
            currentOptionIdx = cur.index;
          }
          continue;
        }
      }
      questionTextLines.push(line);
    } else {
      const inlineContMarkers = findEmbeddedOptionMarkers(line, { allowStartLetterA: false });
      if (inlineContMarkers.length > 0) {
        const firstM = inlineContMarkers[0];
        if (firstM.markerStart > 0) {
          const prefix = line.slice(0, firstM.markerStart).trim();
          if (prefix) {
            rawSlots[currentOptionIdx] = `${rawSlots[currentOptionIdx]} ${prefix}`.trim();
            slotSegments[currentOptionIdx].push({ text: prefix, lineObj });
          }
        }
        for (let mIdx = 0; mIdx < inlineContMarkers.length; mIdx++) {
          const cur = inlineContMarkers[mIdx];
          const nxt = inlineContMarkers[mIdx + 1];
          const endPos = nxt ? nxt.markerStart : line.length;
          const seg = cleanOptionText(line.slice(cur.contentStart, endPos));
          if (seg) {
            rawSlots[cur.index] = rawSlots[cur.index] ? `${rawSlots[cur.index]} ${seg}` : seg;
            slotSegments[cur.index].push({ text: seg, lineObj });
          }
          if (!optionBboxes[OPTION_LETTERS[cur.index]]) {
            const box = findOptionBboxInLine(lineObj, cur.index);
            if (box) optionBboxes[OPTION_LETTERS[cur.index]] = box;
          }
          currentOptionIdx = cur.index;
        }
      } else {
        rawSlots[currentOptionIdx] = `${rawSlots[currentOptionIdx]} ${line}`.trim();
        slotSegments[currentOptionIdx].push({ text: line, lineObj });
      }
    }
  }

  return {
    questionTextLines,
    rawOptions: {
      optionA: rawSlots[0],
      optionB: rawSlots[1],
      optionC: rawSlots[2],
      optionD: rawSlots[3],
    },
    optionBboxes,
  };
}

function validateQuestion(candidate) {
  const questionText = String(candidate.question || candidate.text || '').trim();
  const optionsArr = [
    String(candidate.optionA || ''),
    String(candidate.optionB || ''),
    String(candidate.optionC || ''),
    String(candidate.optionD || ''),
  ];
  const fallbackIndices = Array.isArray(candidate.fallbackIndices) ? candidate.fallbackIndices : [];

  let correctIndex = null;
  if (candidate.correctIndex !== undefined && candidate.correctIndex !== null) {
    const num = Number(candidate.correctIndex);
    if (Number.isInteger(num) && num >= 0 && num <= 3) {
      correctIndex = num;
    }
  } else if (typeof candidate.correctAnswer === 'string' && candidate.correctAnswer.trim()) {
    const mapped = LETTER_TO_INDEX_MAP[candidate.correctAnswer.trim().toUpperCase()];
    if (mapped !== undefined) {
      correctIndex = mapped;
    }
  }

  // Never allow fallback placeholder "قانون" to be automatically chosen as correct answer
  if (
    correctIndex !== null &&
    (fallbackIndices.includes(correctIndex) || optionsArr[correctIndex] === MISSING_OPTION_FALLBACK)
  ) {
    correctIndex = null;
  }

  const hasReadableQuestionText =
    questionText.length > 0 && /[A-Za-z0-9\u0600-\u06FF]{2,}/.test(questionText);

  const reviewReasons = [];
  let isCriticalFailure = false;

  if (!hasReadableQuestionText) {
    isCriticalFailure = true;
    reviewReasons.push('Question text missing or could not be detected');
  }

  if (correctIndex === null) {
    reviewReasons.push('Correct answer not found or ambiguous');
  }

  const needsReview = isCriticalFailure || correctIndex === null;

  return {
    itemNumber: candidate.itemNumber || 1,
    questionNumber: candidate.questionNumber || candidate.itemNumber || 1,
    question: questionText,
    text: questionText,
    optionA: optionsArr[0],
    optionB: optionsArr[1],
    optionC: optionsArr[2],
    optionD: optionsArr[3],
    options: optionsArr,
    fallbackIndices,
    usedFallback: fallbackIndices.length > 0,
    correctIndex,
    correct: correctIndex,
    correctAnswer: correctIndex !== null ? OPTION_LETTERS[correctIndex] : null,
    optionBboxes: candidate.optionBboxes || {},
    blockBbox: candidate.blockBbox || null,
    isCriticalFailure,
    needsReview,
    reviewReason: reviewReasons.join('; '),
    rawText: candidate.rawText || '',
  };
}

function normalizeMcqQuestion(rawInput, itemNumber = 1) {
  if (!rawInput || typeof rawInput !== 'object') {
    return validateQuestion({
      itemNumber,
      question: '',
      optionA: '',
      optionB: '',
      optionC: '',
      optionD: '',
      fallbackIndices: [0, 1, 2, 3],
    });
  }

  const question = String(rawInput.question || rawInput.text || '').trim();
  const baseOptions = Array.isArray(rawInput.options)
    ? {
        optionA: rawInput.options[0] || '',
        optionB: rawInput.options[1] || '',
        optionC: rawInput.options[2] || '',
        optionD: rawInput.options[3] || '',
      }
    : {
        optionA: rawInput.optionA || '',
        optionB: rawInput.optionB || '',
        optionC: rawInput.optionC || '',
        optionD: rawInput.optionD || '',
      };

  const split = splitMergedOptions(baseOptions);
  const normalized = normalizeOptions(split);
  const withFallback = fillMissingOptionsWithFallback(normalized, MISSING_OPTION_FALLBACK);

  return validateQuestion({
    itemNumber,
    questionNumber: rawInput.questionNumber || itemNumber,
    question,
    ...withFallback,
    correctIndex: rawInput.correctIndex !== undefined ? rawInput.correctIndex : rawInput.correct,
    correctAnswer: rawInput.correctAnswer,
    optionBboxes: rawInput.optionBboxes || {},
    blockBbox: rawInput.blockBbox || null,
    visualMark: rawInput.visualMark,
    rawText: rawInput.rawText || '',
  });
}

function extractLeadingQuestionNumber(text) {
  const m = String(text || '').trim().match(/^(?:(?:Question|سؤال|Q)\s*(\d+)|(\d+)[\.\)\-:]|\((\d+)\))/i);
  if (!m) return null;
  const num = Number(m[1] || m[2] || m[3]);
  return Number.isInteger(num) ? num : null;
}

/**
 * Parses either a plain text block OR an array of spatial line objects into a normalized MCQ object.
 */
function parseQuestion(blockInput, blockIdx = 0) {
  const isSpatialBlock = Array.isArray(blockInput);
  const blockText = isSpatialBlock
    ? blockInput.map((l) => l.text).join('\n')
    : String(blockInput || '');

  const answerRegex = /(?:(?:\n|^)\s*(?:Answer(?:\s*is)?|Ans|Correct(?:\s*Answer)?|Key|الإجابة(?:\s*الصحيحة)?|الحل|الجواب)\s*[:=\-–]?\s*[\(\[]?([A-Da-d1-4أ-د])[\)\]]?\s*(?:\n|$))/i;

  let detectedAnswerChar = null;
  let workingLines;

  if (isSpatialBlock) {
    workingLines = blockInput.filter((l) => {
      const m = l.text.trim().match(answerRegex);
      if (m && !detectedAnswerChar) {
        detectedAnswerChar = m[1].trim();
        return false;
      }
      return true;
    });
  } else {
    let blockWithoutAnswer = blockText;
    const answerMatch = blockText.match(answerRegex);
    if (answerMatch) {
      detectedAnswerChar = answerMatch[1].trim();
      blockWithoutAnswer = blockText.replace(answerMatch[0], '\n').trim();
    }
    workingLines = blockWithoutAnswer.split('\n').map((l) => l.trim()).filter(Boolean);
  }

  const questionNumber = extractLeadingQuestionNumber(
    isSpatialBlock && workingLines[0] ? workingLines[0].text : blockText
  ) || blockIdx + 1;

  const { questionTextLines, rawOptions, optionBboxes } = extractOptions(workingLines);

  let rawQText = questionTextLines.join(' ').trim();
  rawQText = rawQText
    .replace(/^(?:(?:Question|سؤال|Q)\s*(?:\d+)?\s*[:.\-–]+|(?:Question|سؤال|Q)\s+\d+[\.:\-–]?|\d+[\.\)\-:]|\(\d+\))\s*/i, '')
    .trim();

  let detectedCorrectIndex = null;
  if (detectedAnswerChar) {
    const upperChar = detectedAnswerChar.toUpperCase();
    if (LETTER_TO_INDEX_MAP[upperChar] !== undefined) {
      detectedCorrectIndex = LETTER_TO_INDEX_MAP[upperChar];
    }
  }

  let blockBbox = null;
  if (isSpatialBlock) {
    const boxes = blockInput.map((l) => l.bbox).filter(Boolean);
    if (boxes.length > 0) {
      blockBbox = {
        x0: Math.min(...boxes.map((b) => b.x0)),
        y0: Math.min(...boxes.map((b) => b.y0)),
        x1: Math.max(...boxes.map((b) => b.x1)),
        y1: Math.max(...boxes.map((b) => b.y1)),
      };
    }
  }

  return normalizeMcqQuestion(
    {
      question: rawQText,
      questionNumber,
      ...rawOptions,
      correctIndex: detectedCorrectIndex,
      optionBboxes,
      blockBbox,
      rawText: blockText,
    },
    blockIdx + 1
  );
}

/**
 * Spatial-aware MCQ Extraction Entry Point.
 * Takes Tesseract `ocrData` (containing `blocks` + `text`) OR fallback raw string.
 * Separates Answer Sheet region first, groups spatial question blocks, extracts A/B/C/D + bboxes.
 */
function parseQuestionsFromOcrResult(ocrDataOrText) {
  if (typeof ocrDataOrText === 'string') {
    const lines = ocrDataOrText
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const { answerSheetMap, questionLines, detectedSheetRows } = extractAnswerSheetRegion(lines);
    const cleanedText = questionLines.map((l) => l.text).join('\n');
    const questions = parseQuestionsFromText(cleanedText);
    return { questions, answerSheetMap, detectedSheetRows };
  }

  const spatialLines = extractSpatialLinesFromOcrData(ocrDataOrText);
  if (spatialLines.length === 0) {
    const fallbackText = ocrDataOrText && typeof ocrDataOrText.text === 'string' ? ocrDataOrText.text : '';
    return parseQuestionsFromOcrResult(fallbackText);
  }

  const { answerSheetMap, questionLines, detectedSheetRows } = extractAnswerSheetRegion(spatialLines);

  // Split spatial lines into question blocks
  const questionStartRegex = /^(?:(?:Question|سؤال|Q)\s*(?:\d+[\.:\-–]?|[:\-–])|\d+[\.\)\-:]|\(\d+\))(?:\s+|$)/i;
  const optionStartRegex = /^(?:\(?[A-Da-dأ-د]\s*[\.\)\-:]|\([A-Da-dأ-د]\)|\[[A-Da-dأ-د]\])\s*/i;

  const blocks = [];
  let currentBlock = [];
  let currentBlockSawOptions = false;

  for (const lineObj of questionLines) {
    const isQStart = questionStartRegex.test(lineObj.text);
    const isOpt = optionStartRegex.test(lineObj.text);

    if (isQStart && currentBlock.length > 0 && currentBlockSawOptions) {
      blocks.push(currentBlock);
      currentBlock = [lineObj];
      currentBlockSawOptions = false;
      continue;
    }

    if (isOpt) {
      currentBlockSawOptions = true;
    }

    currentBlock.push(lineObj);
  }

  if (currentBlock.length > 0) {
    blocks.push(currentBlock);
  }

  // Filter out introductory headers without options when multiple blocks exist
  let filteredBlocks = blocks;
  if (blocks.length > 1) {
    const hasOptsOrNum = blocks.filter((b) =>
      b.some((l) => questionStartRegex.test(l.text) || optionStartRegex.test(l.text))
    );
    if (hasOptsOrNum.length > 0) {
      filteredBlocks = hasOptsOrNum;
    }
  }

  const questions = filteredBlocks.map((b, idx) => parseQuestion(b, idx));
  return {
    questions,
    answerSheetMap,
    detectedSheetRows,
  };
}

/**
 * Backward-compatible text-only entry point.
 */
function parseQuestionsFromText(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    return [];
  }

  const cleanText = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim();

  if (!cleanText) return [];

  const questionBoundaryRegex = /(?:^|\n)(?=(?:(?:Question|سؤال|Q)\s*(?:\d+[\.:\-–]?|[:\-–])|\d+[\.\)\-:]|\(\d+\))(?:\s+|\n|$))/i;
  let rawBlocks = cleanText.split(questionBoundaryRegex).map((b) => b.trim()).filter(Boolean);

  if (rawBlocks.length === 0) {
    rawBlocks = [cleanText];
  } else if (rawBlocks.length > 1) {
    const isQuestionStart = (b) => /^(?:(?:Question|سؤال|Q)\s*(?:\d+|[:\-–])|\d+[\.\)\-:]|\(\d+\))/i.test(b);
    const hasOptionsPattern = (b) => /(?:^|\s)(?:\(?[A-Da-dأ-د]\s*[\.\)\-:]|\([A-Da-dأ-د]\)|\[[A-Da-dأ-د]\])\s*/i.test(b);
    const filtered = rawBlocks.filter((b) => isQuestionStart(b) || hasOptionsPattern(b));
    if (filtered.length > 0) {
      rawBlocks = filtered;
    }
  }

  return rawBlocks.map((block, idx) => parseQuestion(block, idx));
}

module.exports = {
  MISSING_OPTION_FALLBACK,
  OPTION_LETTERS,
  extractSpatialLinesFromOcrData,
  extractAnswerSheetRegion,
  parseQuestion,
  extractOptions,
  splitMergedOptions,
  normalizeOptions,
  fillMissingOptionsWithFallback,
  validateQuestion,
  normalizeMcqQuestion,
  parseQuestionsFromOcrResult,
  parseQuestionsFromText,
};
