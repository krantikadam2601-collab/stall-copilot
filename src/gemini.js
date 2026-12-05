/**
 * Reusable Google Gemini Flash integration wrapper for Footfall-Synced Stall Copilot.
 *
 * Uses Node.js built-in `fetch` against the Gemini REST v1beta API with zero external
 * npm dependencies, structured JSON output (`responseMimeType` + `responseSchema`),
 * multimodal image/audio support, retry handling, and strict schema validation.
 *
 * Environment variables:
 * - GEMINI_API_KEY (or GOOGLE_API_KEY) [required at runtime]
 * - GEMINI_MODEL (default: "gemini-3.8-flash")
 * - GEMINI_API_BASE_URL (default: "https://generativelanguage.googleapis.com/v1beta")
 * - GEMINI_TIMEOUT_MS (default: "45000")
 * - GEMINI_MAX_RETRIES (default: "2")
 */

import {
  RESPONSE_SCHEMAS,
  SchemaValidationError,
  validateResponse
} from './schemas.js';
import { buildCatalogPrompt } from './prompts/catalog.js';
import { buildPlanPrompt } from './prompts/plan.js';
import { buildOffersPrompt } from './prompts/offers.js';
import { buildUpdatePrompt } from './prompts/update.js';

const DEFAULT_MODEL = 'gemini-3.8-flash';
const DEFAULT_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULT_TIMEOUT_MS = 45000;
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_RETRY_BASE_MS = 400;

const SUPPORTED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif'
]);

const SUPPORTED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/mp3',
  'audio/mpeg',
  'audio/wav',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/aac',
  'audio/flac'
]);

const MIME_ALIASES = {
  'image/jpg': 'image/jpeg',
  'audio/x-wav': 'audio/wav',
  'audio/wave': 'audio/wav',
  'audio/x-m4a': 'audio/m4a'
};

export class GeminiError extends Error {
  /**
   * @param {string} message
   * @param {{ code?: string, status?: number, retryable?: boolean, details?: unknown }} [options]
   */
  constructor(message, options = {}) {
    super(message);
    this.name = 'GeminiError';
    this.code = options.code || 'GEMINI_ERROR';
    this.status = typeof options.status === 'number' ? options.status : 500;
    this.retryable = Boolean(options.retryable);
    this.details = options.details ?? null;
  }
}

/**
 * Read runtime Gemini configuration from environment variables.
 * Never exposes the raw API key.
 * @param {object} [overrides]
 */
export function getGeminiConfig(overrides = {}) {
  const apiKey = overrides.apiKey ?? process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY ?? '';
  const model = overrides.model || process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const baseUrl = (overrides.baseUrl || process.env.GEMINI_API_BASE_URL || DEFAULT_BASE_URL).replace(
    /\/+$/,
    ''
  );
  const timeoutMs = parsePositiveInt(
    overrides.timeoutMs ?? process.env.GEMINI_TIMEOUT_MS,
    DEFAULT_TIMEOUT_MS
  );
  const maxRetries = parseNonNegativeInt(
    overrides.maxRetries ?? process.env.GEMINI_MAX_RETRIES,
    DEFAULT_MAX_RETRIES
  );

  return {
    configured: Boolean(String(apiKey).trim()),
    model,
    baseUrl,
    timeoutMs,
    maxRetries
  };
}

function parsePositiveInt(value, fallback) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : fallback;
}

function parseNonNegativeInt(value, fallback) {
  const num = Number(value);
  return Number.isInteger(num) && num >= 0 ? num : fallback;
}

function normalizeMimeType(rawMime, kind) {
  const stripped = String(rawMime || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const canonical = MIME_ALIASES[stripped] || stripped;

  if (!canonical) {
    throw new GeminiError(`Missing MIME type for ${kind} input.`, {
      code: 'INVALID_INPUT',
      status: 400
    });
  }

  const allowed =
    kind === 'image'
      ? SUPPORTED_IMAGE_MIME_TYPES
      : kind === 'audio'
        ? SUPPORTED_AUDIO_MIME_TYPES
        : null;

  if (allowed && !allowed.has(canonical)) {
    throw new GeminiError(`Unsupported ${kind} MIME type: "${canonical}".`, {
      code: 'INVALID_INPUT',
      status: 400,
      details: { allowed: Array.from(allowed) }
    });
  }

  return canonical;
}

/**
 * Normalize image or audio input (Buffer, Uint8Array, base64 string, or data URI)
 * into a Gemini `inlineData` part.
 *
 * @param {object} media
 * @param {'image'|'audio'} kind
 * @returns {{ inlineData: { mimeType: string, data: string } }}
 */
export function normalizeMediaPart(media, kind) {
  if (!media || typeof media !== 'object') {
    throw new GeminiError(`Invalid ${kind} payload: expected an object with data and mimeType.`, {
      code: 'INVALID_INPUT',
      status: 400
    });
  }

  const rawPayload = media.data ?? media.base64 ?? media.buffer;
  let mimeType = media.mimeType || media.mimetype || '';
  let base64Data = '';

  if (Buffer.isBuffer(rawPayload)) {
    base64Data = rawPayload.toString('base64');
  } else if (rawPayload instanceof Uint8Array) {
    base64Data = Buffer.from(rawPayload).toString('base64');
  } else if (typeof rawPayload === 'string') {
    const trimmed = rawPayload.trim();
    const dataUriMatch = trimmed.match(/^data:([^;]+(?:;[^;,]+)*);base64,(.+)$/i);
    if (dataUriMatch) {
      if (!mimeType) mimeType = dataUriMatch[1];
      base64Data = dataUriMatch[2].replace(/\s+/g, '');
    } else {
      base64Data = trimmed.replace(/\s+/g, '');
    }
  } else {
    throw new GeminiError(
      `Invalid ${kind} data: expected Buffer, Uint8Array, or base64 string.`,
      { code: 'INVALID_INPUT', status: 400 }
    );
  }

  if (!base64Data) {
    throw new GeminiError(`Empty ${kind} payload provided.`, {
      code: 'INVALID_INPUT',
      status: 400
    });
  }

  const normalizedMime = normalizeMimeType(mimeType, kind);
  return {
    inlineData: {
      mimeType: normalizedMime,
      data: base64Data
    }
  };
}

function stripMarkdownJsonFences(text) {
  const trimmed = String(text || '').trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

function extractTextFromGeminiPayload(payload) {
  if (payload?.promptFeedback?.blockReason) {
    throw new GeminiError(
      `Gemini blocked the request (${payload.promptFeedback.blockReason}).`,
      {
        code: 'SAFETY_BLOCKED',
        status: 400,
        details: payload.promptFeedback
      }
    );
  }

  const candidate = payload?.candidates?.[0];
  if (!candidate) {
    throw new GeminiError('Gemini returned no candidates.', {
      code: 'EMPTY_RESPONSE',
      status: 502,
      retryable: true,
      details: payload
    });
  }

  if (candidate.finishReason === 'SAFETY' || candidate.finishReason === 'RECITATION') {
    throw new GeminiError(`Gemini stopped output due to ${candidate.finishReason}.`, {
      code: 'SAFETY_BLOCKED',
      status: 400,
      details: candidate
    });
  }

  const parts = candidate.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) {
    throw new GeminiError('Gemini candidate contained no content parts.', {
      code: 'EMPTY_RESPONSE',
      status: 502,
      retryable: true,
      details: candidate
    });
  }

  const text = parts
    .map((part) => (typeof part?.text === 'string' ? part.text : ''))
    .join('')
    .trim();

  if (!text) {
    throw new GeminiError('Gemini returned empty text output.', {
      code: 'EMPTY_RESPONSE',
      status: 502,
      retryable: true,
      details: candidate
    });
  }

  return text;
}

function isRetryableHttpStatus(status) {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

function mapHttpError(status, bodyText) {
  let parsedBody = null;
  try {
    parsedBody = bodyText ? JSON.parse(bodyText) : null;
  } catch {
    parsedBody = bodyText || null;
  }

  const apiMessage =
    parsedBody?.error?.message ||
    (typeof parsedBody === 'string' ? parsedBody : '') ||
    `Gemini API request failed with status ${status}.`;

  if (status === 429) {
    return new GeminiError(apiMessage, {
      code: 'RATE_LIMITED',
      status: 429,
      retryable: true,
      details: parsedBody
    });
  }

  if (status === 401 || status === 403) {
    return new GeminiError(apiMessage, {
      code: 'AUTH_ERROR',
      status,
      retryable: false,
      details: parsedBody
    });
  }

  if (status >= 400 && status < 500) {
    return new GeminiError(apiMessage, {
      code: 'BAD_REQUEST',
      status: 400,
      retryable: false,
      details: parsedBody
    });
  }

  return new GeminiError(apiMessage, {
    code: 'UPSTREAM_ERROR',
    status: 502,
    retryable: isRetryableHttpStatus(status),
    details: parsedBody
  });
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Low-level reusable Gemini wrapper for structured JSON generation with optional
 * multimodal (image/audio) parts and schema validation.
 *
 * @param {object} params
 * @param {string} [params.systemInstruction]
 * @param {string} params.prompt
 * @param {Array<{ inlineData: { mimeType: string, data: string } }>} [params.mediaParts=[]]
 * @param {object} [params.responseSchema]
 * @param {'catalog'|'plan'|'offers'|'update'} [params.flowName]
 * @param {number} [params.temperature=0.2]
 * @param {object} [options]
 * @returns {Promise<object>}
 */
export async function generateStructuredJson(
  {
    systemInstruction = '',
    prompt,
    mediaParts = [],
    responseSchema = null,
    flowName = null,
    temperature = 0.2
  },
  options = {}
) {
  if (!prompt || !String(prompt).trim()) {
    throw new GeminiError('Prompt text is required.', {
      code: 'INVALID_INPUT',
      status: 400
    });
  }

  const apiKey = (
    options.apiKey ??
    process.env.GEMINI_API_KEY ??
    process.env.GOOGLE_API_KEY ??
    ''
  ).trim();

  if (!apiKey) {
    throw new GeminiError(
      'Missing GEMINI_API_KEY environment variable. Set GEMINI_API_KEY before calling Gemini.',
      {
        code: 'MISSING_API_KEY',
        status: 500,
        retryable: false
      }
    );
  }

  const config = getGeminiConfig(options);
  const fetchFn = options.fetchImpl || globalThis.fetch;
  if (typeof fetchFn !== 'function') {
    throw new GeminiError('Global fetch API is unavailable in this Node.js runtime.', {
      code: 'RUNTIME_UNSUPPORTED',
      status: 500
    });
  }

  const schema = responseSchema || (flowName ? RESPONSE_SCHEMAS[flowName] : null);
  const endpoint = `${config.baseUrl}/models/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const parts = [...mediaParts, { text: String(prompt) }];
  const requestBody = {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature,
      responseMimeType: 'application/json',
      ...(schema ? { responseSchema: schema } : {})
    }
  };

  if (systemInstruction && String(systemInstruction).trim()) {
    requestBody.systemInstruction = {
      parts: [{ text: String(systemInstruction).trim() }]
    };
  }

  const retryBaseMs = parseNonNegativeInt(options.retryDelayMs, DEFAULT_RETRY_BASE_MS);
  let lastError = null;

  for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);

    try {
      const response = await fetchFn(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
        signal: controller.signal
      });

      const rawBody = await response.text();
      if (!response.ok) {
        const httpErr = mapHttpError(response.status, rawBody);
        if (httpErr.retryable && attempt < config.maxRetries) {
          lastError = httpErr;
          await delay(retryBaseMs * Math.pow(2, attempt));
          continue;
        }
        throw httpErr;
      }

      let apiPayload;
      try {
        apiPayload = JSON.parse(rawBody);
      } catch (err) {
        throw new GeminiError('Failed to parse Gemini HTTP response envelope as JSON.', {
          code: 'INVALID_JSON',
          status: 502,
          retryable: false,
          details: err.message
        });
      }

      const rawText = extractTextFromGeminiPayload(apiPayload);
      const cleanedJson = stripMarkdownJsonFences(rawText);

      let parsedContent;
      try {
        parsedContent = JSON.parse(cleanedJson);
      } catch (err) {
        throw new GeminiError('Gemini returned non-JSON model output.', {
          code: 'INVALID_JSON',
          status: 502,
          retryable: false,
          details: { parseError: err.message, rawText: rawText.slice(0, 500) }
        });
      }

      return flowName ? validateResponse(flowName, parsedContent) : parsedContent;
    } catch (err) {
      if (err instanceof GeminiError || err instanceof SchemaValidationError) {
        if (err instanceof GeminiError && err.retryable && attempt < config.maxRetries) {
          lastError = err;
          await delay(retryBaseMs * Math.pow(2, attempt));
          continue;
        }
        throw err;
      }

      const isTimeout = err?.name === 'AbortError';
      const wrapped = new GeminiError(
        isTimeout
          ? `Gemini request timed out after ${config.timeoutMs}ms.`
          : `Network error calling Gemini API: ${err?.message || 'Unknown error'}`,
        {
          code: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
          status: isTimeout ? 504 : 502,
          retryable: true,
          details: err?.message
        }
      );

      if (attempt < config.maxRetries) {
        lastError = wrapped;
        await delay(retryBaseMs * Math.pow(2, attempt));
        continue;
      }
      throw wrapped;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError || new GeminiError('Gemini request failed after retries.');
}

// ---------------------------------------------------------------------------
// High-Level Flow Functions for Developer B's Express Routes
// ---------------------------------------------------------------------------

/**
 * Flow 1 (`POST /catalog`):
 * Identify products from stall photograph(s) and/or Marathi/Hindi/English vendor voice input.
 *
 * @param {object} input
 * @param {object} [input.image] - `{ data: Buffer|string, mimeType: string }`
 * @param {Array<object>} [input.images] - Optional multiple stall photos
 * @param {object} [input.audio] - `{ data: Buffer|string, mimeType: string }`
 * @param {string} [input.voiceText] - Optional text or pre-transcribed vendor speech
 * @param {Array<object>} [input.existingCatalog]
 * @param {Array<string>|string} [input.vendorCorrections]
 * @param {string} [input.language]
 * @param {object} [options]
 */
export async function analyzeCatalog(input = {}, options = {}) {
  const imageList = Array.isArray(input.images)
    ? input.images.filter(Boolean)
    : input.image
      ? [input.image]
      : [];
  const audioInput = input.audio || null;
  const voiceText = typeof input.voiceText === 'string' ? input.voiceText.trim() : '';

  if (imageList.length === 0 && !audioInput && !voiceText) {
    throw new GeminiError(
      'Catalog analysis requires at least one input: stall image, voice audio, or voiceText.',
      { code: 'INVALID_INPUT', status: 400 }
    );
  }

  const mediaParts = [
    ...imageList.map((img) => normalizeMediaPart(img, 'image')),
    ...(audioInput ? [normalizeMediaPart(audioInput, 'audio')] : [])
  ];

  const { systemInstruction, userPrompt } = buildCatalogPrompt({
    hasImage: imageList.length > 0,
    hasAudio: Boolean(audioInput),
    voiceText,
    existingCatalog: input.existingCatalog,
    vendorCorrections: input.vendorCorrections,
    language: input.language
  });

  return generateStructuredJson(
    {
      systemInstruction,
      prompt: userPrompt,
      mediaParts,
      flowName: 'catalog',
      temperature: 0.15
    },
    options
  );
}

/**
 * Flow 2 (`POST /plan`):
 * Generate time-slot-based stock recommendations from catalog, stall type, and rush profile.
 *
 * @param {object} input
 * @param {Array<object>|object} input.catalog - Product list or full catalog object
 * @param {string} [input.stallType]
 * @param {object} input.rushProfile
 * @param {object|null} [input.currentStock]
 * @param {object|string|null} [input.constraints]
 * @param {string} [input.language]
 * @param {object} [options]
 */
export async function generateStockPlan(input = {}, options = {}) {
  const products = Array.isArray(input.catalog)
    ? input.catalog
    : Array.isArray(input.products)
      ? input.products
      : Array.isArray(input.catalog?.products)
        ? input.catalog.products
        : null;

  if (!products || products.length === 0) {
    throw new GeminiError('Stock plan generation requires a non-empty product catalog.', {
      code: 'INVALID_INPUT',
      status: 400
    });
  }

  if (!input.rushProfile || typeof input.rushProfile !== 'object') {
    throw new GeminiError('Stock plan generation requires a rushProfile object.', {
      code: 'INVALID_INPUT',
      status: 400
    });
  }

  const { systemInstruction, userPrompt } = buildPlanPrompt({
    catalog: products,
    stallType: input.stallType || input.catalog?.stall_type_guess || 'street_stall',
    rushProfile: input.rushProfile,
    currentStock: input.currentStock ?? null,
    constraints: input.constraints ?? null,
    language: input.language || 'en'
  });

  return generateStructuredJson(
    {
      systemInstruction,
      prompt: userPrompt,
      flowName: 'plan',
      temperature: 0.2
    },
    options
  );
}

/**
 * Flow 3 (`POST /offers`):
 * Generate time-slot promotional offers and Marathi/Hindi copy from a stock plan.
 *
 * @param {object} input
 * @param {object} input.plan
 * @param {Array<object>|object|null} [input.catalog]
 * @param {string} [input.stallType]
 * @param {string} [input.preferredLanguage]
 * @param {object} [options]
 */
export async function generatePromotionalOffers(input = {}, options = {}) {
  if (!input.plan || !Array.isArray(input.plan.time_slots) || input.plan.time_slots.length === 0) {
    throw new GeminiError('Offer generation requires a valid plan with time_slots.', {
      code: 'INVALID_INPUT',
      status: 400
    });
  }

  const { systemInstruction, userPrompt } = buildOffersPrompt({
    plan: input.plan,
    catalog: input.catalog ?? null,
    stallType: input.stallType || input.plan.stall_type || '',
    preferredLanguage: input.preferredLanguage || 'bilingual'
  });

  return generateStructuredJson(
    {
      systemInstruction,
      prompt: userPrompt,
      flowName: 'offers',
      temperature: 0.4
    },
    options
  );
}

/**
 * Flow 4 (`POST /update`):
 * Process day-end Marathi/Hindi/English vendor feedback and suggest plan updates.
 *
 * @param {object} input
 * @param {object} input.currentPlan
 * @param {Array<object>|object|null} [input.currentCatalog]
 * @param {object|null} [input.audio] - `{ data: Buffer|string, mimeType: string }`
 * @param {string} [input.feedbackText]
 * @param {string} [input.language]
 * @param {object} [options]
 */
export async function updatePlanFromFeedback(input = {}, options = {}) {
  if (
    !input.currentPlan ||
    !Array.isArray(input.currentPlan.time_slots) ||
    input.currentPlan.time_slots.length === 0
  ) {
    throw new GeminiError('Plan update requires currentPlan with time_slots.', {
      code: 'INVALID_INPUT',
      status: 400
    });
  }

  const audioInput = input.audio || null;
  const feedbackText = typeof input.feedbackText === 'string' ? input.feedbackText.trim() : '';

  if (!audioInput && !feedbackText) {
    throw new GeminiError(
      'Plan update requires vendor feedback via audio or feedbackText.',
      { code: 'INVALID_INPUT', status: 400 }
    );
  }

  const mediaParts = audioInput ? [normalizeMediaPart(audioInput, 'audio')] : [];

  const { systemInstruction, userPrompt } = buildUpdatePrompt({
    currentPlan: input.currentPlan,
    currentCatalog: input.currentCatalog ?? null,
    feedbackText,
    hasAudio: Boolean(audioInput),
    language: input.language || 'auto'
  });

  return generateStructuredJson(
    {
      systemInstruction,
      prompt: userPrompt,
      mediaParts,
      flowName: 'update',
      temperature: 0.2
    },
    options
  );
}

/**
 * Convert any GeminiError / SchemaValidationError / unexpected Error into a
 * clean HTTP status code and predictable JSON error response for Express routes.
 *
 * @param {unknown} err
 * @returns {{ statusCode: number, body: { ok: false, error: { code: string, message: string, retryable: boolean, details: unknown } } }}
 */
export function toHttpErrorResponse(err) {
  if (err instanceof GeminiError) {
    return {
      statusCode: err.status,
      body: {
        ok: false,
        error: {
          code: err.code,
          message: err.message,
          retryable: err.retryable,
          details: err.details
        }
      }
    };
  }

  if (err instanceof SchemaValidationError) {
    return {
      statusCode: 502,
      body: {
        ok: false,
        error: {
          code: err.code,
          message: err.message,
          retryable: false,
          details: { flow: err.flow, issues: err.details }
        }
      }
    };
  }

  return {
    statusCode: 500,
    body: {
      ok: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: err instanceof Error ? err.message : 'Unexpected Gemini integration error.',
        retryable: false,
        details: null
      }
    }
  };
}
