/**
 * Image Preprocessing Utility for OCR
 * Enhances uploaded MCQ question images before Tesseract OCR:
 * - EXIF auto-orientation / deskewing alignment
 * - Dark-background inversion (light text on dark screenshots -> black text on white)
 * - Upscaling low-resolution images for clearer A/B/C/D label detection
 * - Grayscale conversion & contrast enhancement (normalise)
 * - Light noise reduction & sharpening
 */

let sharpLib = null;
try {
  sharpLib = require('sharp');
} catch (_) {
  sharpLib = null;
}

const TARGET_MIN_WIDTH = 1800;
const TARGET_MAX_WIDTH = 2800;

/**
 * Preprocesses an uploaded image buffer for higher OCR accuracy.
 * Gracefully falls back to the original buffer if sharp is unavailable.
 * @param {Buffer} inputBuffer
 * @returns {Promise<{ buffer: Buffer, info: object }>}
 */
async function preprocessImageForOcr(inputBuffer) {
  if (!Buffer.isBuffer(inputBuffer) || inputBuffer.length === 0) {
    return {
      buffer: inputBuffer,
      info: {
        preprocessed: false,
        reason: 'Empty image buffer',
        stepsApplied: [],
      },
    };
  }

  if (!sharpLib) {
    return {
      buffer: inputBuffer,
      info: {
        preprocessed: false,
        reason: 'sharp library not available; used original image',
        stepsApplied: [],
      },
    };
  }

  try {
    const stepsApplied = [];

    // 1. Auto-orient based on EXIF & convert to baseline sRGB for inspection
    const baseImage = sharpLib(inputBuffer, { failOn: 'none' }).rotate();
    stepsApplied.push('auto-orient');

    const metadata = await baseImage.metadata();
    const origWidth = metadata.width || 0;
    const origHeight = metadata.height || 0;

    // 2. Flatten transparent backgrounds onto pure white (PNG screenshots with alpha)
    let colorPipeline = baseImage.clone().flatten({ background: { r: 255, g: 255, b: 255 } });
    stepsApplied.push('white-background-flatten');

    // Inspect brightness on grayscale copy to detect dark-mode screenshots (light text on dark bg)
    let grayPipeline = colorPipeline.clone().grayscale();
    stepsApplied.push('grayscale');

    const statsBuffer = await grayPipeline.clone().toBuffer();
    const stats = await sharpLib(statsBuffer).stats();
    const meanBrightness = stats && stats.channels && stats.channels[0] ? stats.channels[0].mean : 200;
    let invertedDarkBackground = false;

    if (meanBrightness < 115) {
      grayPipeline = grayPipeline.negate({ alpha: false });
      invertedDarkBackground = true;
      stepsApplied.push('dark-mode-inversion');
    }

    // 5. Upscale low-resolution images so option markers like A), B), C), D) are crisp
    let targetWidth = origWidth;
    let needsResize = false;
    if (origWidth > 0 && origWidth < TARGET_MIN_WIDTH) {
      const scaleFactor = Math.min(3, Math.max(1.5, TARGET_MIN_WIDTH / origWidth));
      targetWidth = Math.min(TARGET_MAX_WIDTH, Math.round(origWidth * scaleFactor));
      needsResize = true;
      grayPipeline = grayPipeline.resize({
        width: targetWidth,
        kernel: sharpLib.kernel.lanczos3,
        withoutEnlargement: false,
      });
      colorPipeline = colorPipeline.resize({
        width: targetWidth,
        kernel: sharpLib.kernel.lanczos3,
        withoutEnlargement: false,
      });
      stepsApplied.push(`upscale-${origWidth}px-to-${targetWidth}px`);
    }

    // 6. Contrast enhancement, light noise reduction, and sharpening for OCR
    grayPipeline = grayPipeline
      .normalise()
      .median(1)
      .sharpen({ sigma: 1.1, m1: 1.0, m2: 2.0 });
    stepsApplied.push('contrast-normalise', 'noise-reduction', 'sharpen');

    // Add quiet white border padding around edges (same geometry for both OCR and color mark inspection)
    grayPipeline = grayPipeline.extend({
      top: 24,
      bottom: 24,
      left: 24,
      right: 24,
      background: { r: 255, g: 255, b: 255 },
    });
    colorPipeline = colorPipeline.extend({
      top: 24,
      bottom: 24,
      left: 24,
      right: 24,
      background: invertedDarkBackground
        ? { r: 20, g: 26, b: 36 }
        : { r: 255, g: 255, b: 255 },
    });
    stepsApplied.push('edge-padding');

    const [{ data: processedBuffer, info: outInfo }, alignedColorBuffer] = await Promise.all([
      grayPipeline.png({ compressionLevel: 6 }).toBuffer({ resolveWithObject: true }),
      colorPipeline.png({ compressionLevel: 6 }).toBuffer(),
    ]);

    return {
      buffer: processedBuffer,
      alignedColorBuffer,
      info: {
        preprocessed: true,
        originalWidth: origWidth,
        originalHeight: origHeight,
        processedWidth: outInfo.width,
        processedHeight: outInfo.height,
        invertedDarkBackground,
        stepsApplied,
      },
    };
  } catch (err) {
    console.warn('Image Preprocessing Warning (falling back to original buffer):', err.message);
    return {
      buffer: inputBuffer,
      info: {
        preprocessed: false,
        reason: err.message,
        stepsApplied: [],
      },
    };
  }
}

module.exports = {
  preprocessImageForOcr,
};
