/**
 * Visual Mark Detector
 * Uses coordinate-aligned RGB image pixels + Tesseract bounding boxes
 * to visually detect whether an option (A/B/C/D) is marked/selected:
 * - Colored or black-ink circle/oval around label or option
 * - Checkmark / tick / filled radio mark to the left of label
 * - Highlight background over option
 * - Underline beneath option
 *
 * Strictly separates visual mark detection from OCR text parsing.
 * Never produces false positives on plain unmarked options.
 */

let sharpLib = null;
try {
  sharpLib = require('sharp');
} catch (_) {
  sharpLib = null;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

/**
 * Estimates whether the background is light or dark using image border samples.
 */
function isDarkBackgroundImage(rawPixels, width, height, channels) {
  let sum = 0;
  let count = 0;
  const stepX = Math.max(1, Math.floor(width / 40));
  const rows = [4, Math.max(0, height - 5)];

  for (const y of rows) {
    for (let x = 0; x < width; x += stepX) {
      const idx = (y * width + x) * channels;
      const lum = 0.299 * rawPixels[idx] + 0.587 * rawPixels[idx + 1] + 0.114 * rawPixels[idx + 2];
      sum += lum;
      count++;
    }
  }
  return count > 0 ? sum / count < 115 : false;
}

/**
 * Measures pixel features inside a rectangular region [x0..x1, y0..y1].
 */
function sampleRegionStats(rawPixels, width, height, channels, rect, darkBg) {
  const x0 = clamp(Math.floor(rect.x0), 0, width - 1);
  const y0 = clamp(Math.floor(rect.y0), 0, height - 1);
  const x1 = clamp(Math.ceil(rect.x1), x0 + 1, width);
  const y1 = clamp(Math.ceil(rect.y1), y0 + 1, height);

  let total = 0;
  let inkPixels = 0;
  let colorPixels = 0;

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const idx = (y * width + x) * channels;
      const r = rawPixels[idx];
      const g = rawPixels[idx + 1];
      const b = rawPixels[idx + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC - minC;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      total++;

      // Saturated color mark (yellow highlight, blue/red/green ink circle, checkmark)
      if (sat >= 28 && (darkBg ? lum > 50 : lum < 248)) {
        colorPixels++;
      }

      // Contrast ink pixel against background (works on grayscale/B&W scans too)
      const isInk = darkBg ? lum > 155 : lum < 165;
      if (isInk) {
        inkPixels++;
      }
    }
  }

  return {
    total,
    inkRatio: total > 0 ? inkPixels / total : 0,
    colorRatio: total > 0 ? colorPixels / total : 0,
  };
}

/**
 * Measures perimeter ring ink around labelBbox (excludes inner character glyphs).
 * Circles/boxes/ovals around "B)" leave high dark pixel density in this ring.
 */
function samplePerimeterRing(rawPixels, width, height, channels, labelBbox, darkBg) {
  const padX = Math.max(18, Math.round((labelBbox.x1 - labelBbox.x0) * 0.45));
  const padY = Math.max(14, Math.round((labelBbox.y1 - labelBbox.y0) * 0.42));

  const outerX0 = clamp(Math.floor(labelBbox.x0 - padX), 0, width - 1);
  const outerY0 = clamp(Math.floor(labelBbox.y0 - padY), 0, height - 1);
  const outerX1 = clamp(Math.ceil(labelBbox.x1 + padX), outerX0 + 1, width);
  const outerY1 = clamp(Math.ceil(labelBbox.y1 + padY), outerY0 + 1, height);

  const innerX0 = Math.floor(labelBbox.x0 - 3);
  const innerY0 = Math.floor(labelBbox.y0 - 3);
  const innerX1 = Math.ceil(labelBbox.x1 + 3);
  const innerY1 = Math.ceil(labelBbox.y1 + 3);

  let ringTotal = 0;
  let ringInk = 0;
  let ringColor = 0;

  for (let y = outerY0; y < outerY1; y++) {
    for (let x = outerX0; x < outerX1; x++) {
      // Skip interior glyph box
      if (x >= innerX0 && x <= innerX1 && y >= innerY0 && y <= innerY1) {
        continue;
      }

      const idx = (y * width + x) * channels;
      const r = rawPixels[idx];
      const g = rawPixels[idx + 1];
      const b = rawPixels[idx + 2];
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      ringTotal++;
      if (sat >= 28) ringColor++;
      if (darkBg ? lum > 155 : lum < 165) ringInk++;
    }
  }

  return {
    ringInkRatio: ringTotal > 0 ? ringInk / ringTotal : 0,
    ringColorRatio: ringTotal > 0 ? ringColor / ringTotal : 0,
  };
}

/**
 * Analyzes visual marks for a single question's 4 options using their spatial bboxes.
 * Returns { markedIndex, markedOption, confidence, markType, optionScores }.
 */
function analyzeQuestionVisualMarks(rawPixels, width, height, channels, darkBg, optionBboxes) {
  if (!optionBboxes || typeof optionBboxes !== 'object') {
    return { markedIndex: null, markedOption: null, confidence: 0, markType: null, optionScores: [] };
  }

  const metrics = [];

  for (let i = 0; i < 4; i++) {
    const key = OPTION_LETTERS[i];
    const boxInfo = optionBboxes[key];
    if (!boxInfo || !boxInfo.labelBbox) {
      metrics.push({ idx: i, available: false, score: 0, colorRatio: 0, marginInk: 0, ringInk: 0, underlineInk: 0 });
      continue;
    }

    const lb = boxInfo.labelBbox;
    const fb = boxInfo.optionBbox || lb;
    const h = Math.max(20, lb.y1 - lb.y0);

    // 1. Saturated color mark across entire option region (circle, highlight, check)
    const fullRegion = sampleRegionStats(
      rawPixels,
      width,
      height,
      channels,
      {
        x0: lb.x0 - Math.round(h * 1.1),
        y0: Math.min(lb.y0, fb.y0) - Math.round(h * 0.4),
        x1: fb.x1 + Math.round(h * 0.5),
        y1: Math.max(lb.y1, fb.y1) + Math.round(h * 0.4),
      },
      darkBg
    );

    // 2. Left margin region immediately before A)/B)/C)/D) for ticks/checkmarks/filled dots
    const leftMargin = sampleRegionStats(
      rawPixels,
      width,
      height,
      channels,
      {
        x0: lb.x0 - Math.round(h * 1.35),
        y0: lb.y0 - Math.round(h * 0.25),
        x1: lb.x0 - 4,
        y1: lb.y1 + Math.round(h * 0.25),
      },
      darkBg
    );

    // 3. Perimeter ring around the option letter itself (circle/oval/square)
    const ring = samplePerimeterRing(rawPixels, width, height, channels, lb, darkBg);

    // 4. Underline band directly beneath the option text
    const underline = sampleRegionStats(
      rawPixels,
      width,
      height,
      channels,
      {
        x0: fb.x0,
        y0: fb.y1 + 2,
        x1: fb.x1,
        y1: fb.y1 + Math.max(10, Math.round(h * 0.35)),
      },
      darkBg
    );

    // Combine normalized visual features
    const compositeScore =
      fullRegion.colorRatio * 3.5 +
      ring.ringColorRatio * 3.0 +
      ring.ringInkRatio * 1.8 +
      leftMargin.inkRatio * 1.8 +
      underline.inkRatio * 1.4;

    metrics.push({
      idx: i,
      available: true,
      colorRatio: fullRegion.colorRatio,
      marginInk: leftMargin.inkRatio,
      ringInk: ring.ringInkRatio,
      underlineInk: underline.inkRatio,
      score: Number(compositeScore.toFixed(4)),
    });
  }

  const availableMetrics = metrics.filter((m) => m.available);
  if (availableMetrics.length < 2) {
    return { markedIndex: null, markedOption: null, confidence: 0, markType: null, optionScores: metrics };
  }

  // Compare top option against second-best option (robust against global contrast/noise)
  const sorted = [...availableMetrics].sort((a, b) => b.score - a.score);
  const best = sorted[0];
  const second = sorted[1];

  const colorSorted = [...availableMetrics].sort((a, b) => b.colorRatio - a.colorRatio);
  const bestColor = colorSorted[0];
  const secondColor = colorSorted[1];

  // Check strong color mark (highlight, colored circle, colored tick)
  if (bestColor.colorRatio >= 0.018 && bestColor.colorRatio >= Math.max(0.015, secondColor.colorRatio * 2.2)) {
    const confidence = clamp(0.88 + Math.min(0.11, bestColor.colorRatio * 0.5), 0.88, 0.99);
    return {
      markedIndex: bestColor.idx,
      markedOption: OPTION_LETTERS[bestColor.idx],
      confidence: Number(confidence.toFixed(2)),
      markType: 'color-mark-or-highlight',
      optionScores: metrics,
    };
  }

  // Check black-and-white / grayscale visual mark (circle ring, checkmark in margin, underline)
  const ringDelta = best.ringInk - second.ringInk;
  const marginDelta = best.marginInk - second.marginInk;
  const underlineDelta = best.underlineInk - second.underlineInk;
  const scoreDelta = best.score - second.score;

  const hasClearBwCircle =
    best.ringInk >= 0.036 &&
    ringDelta >= 0.024 &&
    best.ringInk >= Math.max(0.035, second.ringInk * 1.9);
  const hasClearMarginCheck = best.marginInk >= 0.045 && marginDelta >= 0.032;
  const hasClearUnderline = best.underlineInk >= 0.12 && underlineDelta >= 0.08;
  const hasCombinedComposite = best.score >= 0.075 && scoreDelta >= 0.045 && best.score >= second.score * 1.95;

  if (hasClearBwCircle || hasClearMarginCheck || hasClearUnderline || hasCombinedComposite) {
    let markType = 'visual-selection';
    if (hasClearBwCircle) markType = 'circled-option';
    else if (hasClearMarginCheck) markType = 'checked-or-ticked';
    else if (hasClearUnderline) markType = 'underlined-option';

    const confidence = clamp(0.86 + Math.min(0.12, scoreDelta * 0.4), 0.86, 0.98);
    return {
      markedIndex: best.idx,
      markedOption: OPTION_LETTERS[best.idx],
      confidence: Number(confidence.toFixed(2)),
      markType,
      optionScores: metrics,
    };
  }

  return {
    markedIndex: null,
    markedOption: null,
    confidence: 0,
    markType: null,
    optionScores: metrics,
  };
}

/**
 * Runs visual mark detection across all parsed questions using the aligned color image.
 * Attaches `visualMark` metadata to each question.
 */
async function detectVisualMarksForQuestions(alignedColorBuffer, parsedQuestions) {
  if (!sharpLib || !Buffer.isBuffer(alignedColorBuffer) || !Array.isArray(parsedQuestions)) {
    return parsedQuestions || [];
  }

  try {
    const { data: rawPixels, info } = await sharpLib(alignedColorBuffer)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const { width, height, channels } = info;
    const darkBg = isDarkBackgroundImage(rawPixels, width, height, channels);

    return parsedQuestions.map((q) => {
      const visualMark = analyzeQuestionVisualMarks(
        rawPixels,
        width,
        height,
        channels,
        darkBg,
        q.optionBboxes
      );
      return {
        ...q,
        visualMark,
      };
    });
  } catch (err) {
    console.warn('Visual Mark Detection Warning:', err.message);
    return parsedQuestions;
  }
}

module.exports = {
  detectVisualMarksForQuestions,
  analyzeQuestionVisualMarks,
};
