try {
  require('dotenv').config();
} catch (_) {
  // dotenv is optional when environment variables are injected by the runtime (e.g. Cloud Run).
}

const path = require('path');
const express = require('express');
const multer = require('multer');
const { getState, resetState } = require('./src/state');
const {
  AppError,
  save_catalog,
  generate_stock_plan,
  create_offer,
  update_plan,
} = require('./src/tools');

const app = express();
const PORT = Number(process.env.PORT) || 8080;
const HOST = '0.0.0.0';
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/ogg',
  'audio/opus',
  'audio/flac',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 4,
  },
  fileFilter: (req, file, cb) => {
    const rawMime = String(file.mimetype || '').split(';')[0].trim().toLowerCase();
    const isImageField = file.fieldname === 'photo' || file.fieldname === 'image';
    const isAudioField = file.fieldname === 'audio' || file.fieldname === 'voice';

    if (isImageField && (ALLOWED_IMAGE_MIMES.has(rawMime) || rawMime === 'application/octet-stream')) {
      return cb(null, true);
    }
    if (
      isAudioField &&
      (ALLOWED_AUDIO_MIMES.has(rawMime) ||
        rawMime.startsWith('audio/') ||
        rawMime === 'video/webm' ||
        rawMime === 'application/octet-stream')
    ) {
      return cb(null, true);
    }
    return cb(
      new AppError(
        400,
        'UNSUPPORTED_MEDIA_TYPE',
        `Unsupported file field "${file.fieldname}" or MIME type "${file.mimetype}".`
      )
    );
  },
});

const uploadMedia = upload.fields([
  { name: 'photo', maxCount: 1 },
  { name: 'image', maxCount: 1 },
  { name: 'audio', maxCount: 1 },
  { name: 'voice', maxCount: 1 },
]);

// CORS middleware for local dev and cross-origin frontend requests.
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  return next();
});

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

function pickUploadedFile(files, fieldNames) {
  if (!files || typeof files !== 'object') {
    return null;
  }
  for (const field of fieldNames) {
    if (Array.isArray(files[field]) && files[field].length > 0) {
      return files[field][0];
    }
  }
  return null;
}

function parseMaybeJson(value, fieldName) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value === 'object') {
    return value;
  }
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      throw new AppError(400, 'INVALID_JSON', `Field "${fieldName}" must be valid JSON.`);
    }
  }
  throw new AppError(400, 'INVALID_FIELD', `Field "${fieldName}" has an unsupported format.`);
}

function decodeBase64DataUrl(input, fallbackMime) {
  if (!input || typeof input !== 'string') {
    return null;
  }
  const dataUrlMatch = input.match(/^data:([^;]+(?:;[^;,]+)*);base64,(.+)$/i);
  if (dataUrlMatch) {
    return {
      buffer: Buffer.from(dataUrlMatch[2], 'base64'),
      mimeType: dataUrlMatch[1].split(';')[0].trim(),
    };
  }
  return {
    buffer: Buffer.from(input, 'base64'),
    mimeType: fallbackMime,
  };
}

function normalizeAudioMime(mimetype) {
  const clean = String(mimetype || '').split(';')[0].trim().toLowerCase();
  if (!clean || clean === 'video/webm' || clean === 'application/octet-stream') {
    return 'audio/webm';
  }
  return clean;
}

function checkGeminiReady() {
  try {
    const mod = require('./src/gemini');
    const hasCatalog = typeof mod.extractCatalog === 'function' || typeof mod.generateCatalog === 'function';
    const hasPlan = typeof mod.generateStockPlan === 'function' || typeof mod.generatePlan === 'function';
    const hasOffers = typeof mod.generateOffers === 'function';
    const hasUpdate = typeof mod.updatePlan === 'function' || typeof mod.generateUpdate === 'function';
    return Boolean(mod && hasCatalog && hasPlan && hasOffers && hasUpdate);
  } catch {
    return false;
  }
}

app.get('/health', (req, res) => {
  const current = getState();
  res.json({
    ok: true,
    success: true,
    status: 'ok',
    uptime_seconds: Math.round(process.uptime()),
    gemini_ready: checkGeminiReady(),
    state_summary: {
      catalog_items: Array.isArray(current.catalog) ? current.catalog.length : 0,
      stall_type: current.stall_type,
      rush_source: current.rush_source,
      has_plan: Boolean(current.plan),
      has_offers: Boolean(current.offers),
      step_log_count: Array.isArray(current.step_log) ? current.step_log.length : 0,
    },
  });
});

app.get('/state', (req, res) => {
  res.json({
    ok: true,
    success: true,
    state: getState(),
  });
});

app.post('/reset', (req, res) => {
  const demo = req.query.demo === 'true' || Boolean(req.body && req.body.demo === true);
  const next = resetState({ demo });
  res.json({
    ok: true,
    success: true,
    demo_loaded: demo,
    state: next,
  });
});

/**
 * POST /catalog
 * Receives stall photograph and/or voice input, calls Gemini integration via save_catalog,
 * and returns normalized product catalogue + editable transcript.
 */
app.post('/catalog', uploadMedia, async (req, res, next) => {
  try {
    const photoFile = pickUploadedFile(req.files, ['photo', 'image']);
    const audioFile = pickUploadedFile(req.files, ['audio', 'voice']);
    const body = req.body || {};

    const base64Photo = !photoFile ? decodeBase64DataUrl(body.photo_base64, 'image/jpeg') : null;
    const base64Audio = !audioFile ? decodeBase64DataUrl(body.audio_base64, 'audio/webm') : null;

    const voiceText = body.transcript ?? body.voice_text ?? body.voice_input ?? '';
    const providedCatalog = parseMaybeJson(body.catalog || body.items, 'catalog');

    const result = await save_catalog({
      photoBuffer: photoFile ? photoFile.buffer : base64Photo ? base64Photo.buffer : null,
      photoMimeType: photoFile ? photoFile.mimetype : base64Photo ? base64Photo.mimeType : null,
      audioBuffer: audioFile ? audioFile.buffer : base64Audio ? base64Audio.buffer : null,
      audioMimeType: audioFile
        ? normalizeAudioMime(audioFile.mimetype)
        : base64Audio
          ? normalizeAudioMime(base64Audio.mimeType)
          : null,
      voiceText,
      catalog: providedCatalog,
      stallType: body.stall_type || null,
      vendorLanguage: body.vendor_language || body.language || 'English',
      stationName: body.station_name || null,
    });

    res.json({
      ok: true,
      success: true,
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /plan
 * Receives product catalogue, stall type, and optional rush profile / vendor_busy_window,
 * and returns time-based demand and stock plan (estimates labelled as estimates).
 */
app.post('/plan', async (req, res, next) => {
  try {
    const body = req.body || {};
    const catalog = parseMaybeJson(body.catalog || body.items, 'catalog');
    const rushProfile = parseMaybeJson(body.rush_profile, 'rush_profile');

    const result = await generate_stock_plan({
      catalog,
      stallType: body.stall_type || null,
      rushProfile,
      stationName: body.station_name || null,
      vendorBusyWindow: body.vendor_busy_window || null,
      vendorLanguage: body.vendor_language || body.language || 'English',
    });

    res.json({
      ok: true,
      success: true,
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /offers
 * Receives generated plan (either { plan } or direct plan JSON) and vendor language,
 * and returns promotional offers and localized copy.
 */
app.post('/offers', async (req, res, next) => {
  try {
    const body = req.body || {};
    const explicitPlan = parseMaybeJson(body.plan, 'plan');
    const directPlan =
      !explicitPlan &&
      (Array.isArray(body.time_blocks) || Array.isArray(body.slots) || Array.isArray(body.time_slots))
        ? body
        : null;
    const plan = explicitPlan || directPlan;
    const catalog = parseMaybeJson(body.catalog || body.items, 'catalog');

    const result = await create_offer({
      plan,
      vendorLanguage: body.vendor_language || body.language || 'bilingual',
      catalog,
      stallType: body.stall_type || null,
    });

    res.json({
      ok: true,
      success: true,
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /update
 * Receives day-end voice feedback (audio or text) and existing plan,
 * and returns the updated stock plan and structured change summary.
 */
app.post('/update', uploadMedia, async (req, res, next) => {
  try {
    const audioFile = pickUploadedFile(req.files, ['audio', 'voice']);
    const body = req.body || {};
    const base64Audio = !audioFile ? decodeBase64DataUrl(body.audio_base64, 'audio/webm') : null;

    const feedbackText =
      body.text ?? body.feedback_text ?? body.transcript ?? body.voice_input ?? body.feedback ?? '';
    const plan = parseMaybeJson(body.plan, 'plan');

    const result = await update_plan({
      audioBuffer: audioFile ? audioFile.buffer : base64Audio ? base64Audio.buffer : null,
      audioMimeType: audioFile
        ? normalizeAudioMime(audioFile.mimetype)
        : base64Audio
          ? normalizeAudioMime(base64Audio.mimeType)
          : null,
      feedbackText,
      plan,
      vendorLanguage: body.vendor_language || body.language || 'English',
    });

    res.json({
      ok: true,
      success: true,
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

// Structured JSON error handler
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? `Uploaded file exceeds maximum allowed size of ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB.`
        : err.message;
    return res.status(400).json({
      ok: false,
      success: false,
      error: {
        code: `UPLOAD_${err.code || 'ERROR'}`,
        message,
        details: null,
      },
    });
  }

  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      ok: false,
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body.',
        details: null,
      },
    });
  }

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      ok: false,
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
  }

  console.error('[server] Unhandled error:', err);
  return res.status(500).json({
    ok: false,
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: err?.message || 'An unexpected server error occurred.',
      details: null,
    },
  });
});

if (require.main === module) {
  app.listen(PORT, HOST, () => {
    console.log(`Stall Copilot backend listening on http://${HOST}:${PORT}`);
  });
}

module.exports = app;
