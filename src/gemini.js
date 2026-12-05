/**
 * Google Gemini AI integration for Footfall-Synced Stall Copilot.
 * Uses the official `@google/genai` SDK (`GoogleGenAI`) with ESM exports
 * compatible with Developer B's `server.js` and `src/tools.js`.
 *
 * Exported flow functions:
 * - `generateCatalog` (alias: `analyzeCatalog`)
 * - `generatePlan` (alias: `generateStockPlan`)
 * - `generateOffers` (alias: `generatePromotionalOffers`)
 * - `generateUpdate` (alias: `updatePlanFromFeedback`)
 *
 * Environment variables:
 * - `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) [required at runtime]
 * - `GEMINI_MODEL` (default: "gemini-3.8-flash")
 * - `GEMINI_TIMEOUT_MS` (default: "45000")
 * - `GEMINI_MAX_RETRIES` (default: "2")
 */

import { GoogleGenAI } from '@google/genai';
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
  'audio/opus',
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
   * @param {{ code?: string, statusCode?: number, status?: number, retryable?: boolean, details?: unknown }} [options]
   */
  constructor(message, options = {}) {
    super(message);
    this.name = 'GeminiError';
    this.code = options.code || 'GEMINI_ERROR';
    const resolvedStatus =
      typeof options.statusCode === 'number'
        ? options.statusCode
        : typeof options.status === 'number'
          ? options.status
          : 500;
    this.statusCode = resolvedStatus;
    this.status = resolvedStatus;
    this.retryable = Boolean(options.retryable);
    this.details = options.details ?? null;
  }
}

function parsePositiveInt(value, fallback) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : fallback;
}

function parseNonNegativeInt(value, fallback) {
  const num = Number(value);
  return Number.isInteger(num) && num >= 0 ? num : fallback;
}

/**
 * Read runtime Gemini configuration from environment variables.
 * Never exposes the raw API key.
 * @param {object} [overrides]
 */
export function getGeminiConfig(overrides = {}) {
  const apiKey = overrides.apiKey ?? process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY ?? '';
  const model = overrides.model || process.env.GEMINI_MODEL || DEFAULT_MODEL;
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
    timeoutMs,
    maxRetries
  };
}

function normalizeMimeType(rawMime, kind) {
  const stripped = String(rawMime || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const canonical = MIME_ALIASES[stripped] || stripped;

  if (!canonical || canonical === 'application/octet-stream') {
    if (kind === 'image') return 'image/jpeg';
    if (kind === 'audio') return 'audio/webm';
    throw new GeminiError(`Missing MIME type for ${kind} input.`, {
      code: 'INVALID_INPUT',
      statusCode: 400
    });
  }

  if (kind === 'audio' && canonical === 'video/webm') {
    return 'audio/webm';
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
      statusCode: 400,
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
      statusCode: 400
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
      { code: 'INVALID_INPUT', statusCode: 400 }
    );
  }

  if (!base64Data) {
    throw new GeminiError(`Empty ${kind} payload provided.`, {
      code: 'INVALID_INPUT',
      statusCode: 400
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

function extractTextFromSdkResponse(response) {
  if (response?.promptFeedback?.blockReason) {
    throw new GeminiError(
      `Gemini blocked the request (${response.promptFeedback.blockReason}).`,
      {
        code: 'SAFETY_BLOCKED',
        statusCode: 400,
        details: response.promptFeedback
      }
    );
  }

  const candidate = response?.candidates?.[0];
  if (candidate && (candidate.finishReason === 'SAFETY' || candidate.finishReason === 'RECITATION')) {
    throw new GeminiError(`Gemini stopped output due to ${candidate.finishReason}.`, {
      code: 'SAFETY_BLOCKED',
      statusCode: 400,
      details: candidate
    });
  }

  let rawText = typeof response?.text === 'string' ? response.text.trim() : '';
  if (!rawText && Array.isArray(candidate?.content?.parts)) {
    rawText = candidate.content.parts
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('')
      .trim();
  }

  if (!rawText) {
    throw new GeminiError('Gemini returned empty text output.', {
      code: 'EMPTY_RESPONSE',
      statusCode: 502,
      retryable: true,
      details: response ?? null
    });
  }

  return rawText;
}

function isRetryableHttpStatus(status) {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

function mapSdkError(err, timeoutMs) {
  if (err instanceof GeminiError || err instanceof SchemaValidationError) {
    return err;
  }

  if (err?.name === 'AbortError') {
    return new GeminiError(`Gemini request timed out after ${timeoutMs}ms.`, {
      code: 'TIMEOUT',
      statusCode: 504,
      retryable: true,
      details: err.message
    });
  }

  const status = typeof err?.status === 'number'
    ? err.status
    : typeof err?.statusCode === 'number'
      ? err.statusCode
      : null;

  const message = err?.message || 'Gemini API request failed.';

  if (status === 429) {
    return new GeminiError(message, {
      code: 'RATE_LIMITED',
      statusCode: 429,
      retryable: true,
      details: err?.error ?? err?.body ?? null
    });
  }

  if (status === 401 || status === 403) {
    return new GeminiError(message, {
      code: 'AUTH_ERROR',
      statusCode: status,
      retryable: false,
      details: err?.error ?? err?.body ?? null
    });
  }

  if (status !== null && status >= 400 && status < 500) {
    return new GeminiError(message, {
      code: 'BAD_REQUEST',
      statusCode: 400,
      retryable: false,
      details: err?.error ?? err?.body ?? null
    });
  }

  if (status !== null && status >= 500) {
    return new GeminiError(message, {
      code: 'UPSTREAM_ERROR',
      statusCode: 502,
      retryable: isRetryableHttpStatus(status),
      details: err?.error ?? err?.body ?? null
    });
  }

  return new GeminiError(`Gemini SDK/network error: ${message}`, {
    code: 'NETWORK_ERROR',
    statusCode: 502,
    retryable: true,
    details: err?.cause ? String(err.cause) : null
  });
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Create a GoogleGenAI SDK client from environment variables or explicit options.
 * @param {object} [options]
 */
export function createGeminiClient(options = {}) {
  if (options.client) {
    return options.client;
  }

  const apiKey = String(
    options.apiKey ?? process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY ?? ''
  ).trim();

  if (!apiKey) {
    throw new GeminiError(
      'Missing GEMINI_API_KEY environment variable. Set GEMINI_API_KEY before calling Gemini.',
      {
        code: 'MISSING_API_KEY',
        statusCode: 500,
        retryable: false
      }
    );
  }

  return new GoogleGenAI({ apiKey });
}

/**
 * Reusable Gemini SDK wrapper for structured JSON generation with optional
 * multimodal (image/audio) parts and runtime schema validation.
 *
 * @param {object} params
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
      statusCode: 400
    });
  }

  const client = createGeminiClient(options);
  const config = getGeminiConfig(options);
  const schema = responseSchema || (flowName ? RESPONSE_SCHEMAS[flowName] : null);

  const parts = [...mediaParts, { text: String(prompt) }];
  const retryBaseMs = parseNonNegativeInt(options.retryDelayMs, DEFAULT_RETRY_BASE_MS);
  let lastError = null;

  for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);

    try {
      const sdkConfig = {
        temperature,
        responseMimeType: 'application/json',
        abortSignal: controller.signal,
        ...(schema ? { responseSchema: schema } : {}),
        ...(systemInstruction && String(systemInstruction).trim()
          ? { systemInstruction: String(systemInstruction).trim() }
          : {})
      };

      const response = await client.models.generateContent({
        model: config.model,
        contents: [{ role: 'user', parts }],
        config: sdkConfig
      });

      const rawText = extractTextFromSdkResponse(response);
      const cleanedJson = stripMarkdownJsonFences(rawText);

      let parsedContent;
      try {
        parsedContent = JSON.parse(cleanedJson);
      } catch (parseErr) {
        throw new GeminiError('Gemini returned non-JSON model output.', {
          code: 'INVALID_JSON',
          statusCode: 502,
          retryable: false,
          details: { parseError: parseErr.message, rawText: rawText.slice(0, 500) }
        });
      }

      return flowName ? validateResponse(flowName, parsedContent) : parsedContent;
    } catch (err) {
      const mapped = mapSdkError(err, config.timeoutMs);
      if (mapped instanceof GeminiError && mapped.retryable && attempt < config.maxRetries) {
        lastError = mapped;
        await delay(retryBaseMs * Math.pow(2, attempt));
        continue;
      }
      throw mapped;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError || new GeminiError('Gemini request failed after retries.');
}

// ---------------------------------------------------------------------------
// Four Required Gemini Flow Functions (and Developer B Aliases)
// ---------------------------------------------------------------------------

/**
 * Flow 1 (`POST /catalog`):
 * Identify products from stall photograph(s) and/or Marathi/Hindi/English vendor voice input.
 *
 * @param {object} input
 * @param {object} [options]
 */
export async function generateCatalog(input = {}, options = {}) {
  const imageList = [];
  if (input.photoBuffer) {
    imageList.push({
      data: input.photoBuffer,
      mimeType: input.photoMimeType || 'image/jpeg'
    });
  } else if (Array.isArray(input.images)) {
    imageList.push(...input.images.filter(Boolean));
  } else if (input.image) {
    imageList.push(input.image);
  }

  const audioInput = input.audioBuffer
    ? { data: input.audioBuffer, mimeType: input.audioMimeType || 'audio/webm' }
    : input.audio || null;

  const voiceText = typeof input.voiceText === 'string' ? input.voiceText.trim() : '';

  if (imageList.length === 0 && !audioInput && !voiceText) {
    throw new GeminiError(
      'Catalog analysis requires at least one input: stall image, voice audio, or voiceText.',
      { code: 'INVALID_INPUT', statusCode: 400 }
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
    language: input.language || input.vendorLanguage || 'auto'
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
 * @param {object} [options]
 */
export async function generatePlan(input = {}, options = {}) {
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
      statusCode: 400
    });
  }

  const rushProfile = input.rushProfile || input.rush_profile;
  if (!rushProfile || typeof rushProfile !== 'object') {
    throw new GeminiError('Stock plan generation requires a rushProfile object.', {
      code: 'INVALID_INPUT',
      statusCode: 400
    });
  }

  const { systemInstruction, userPrompt } = buildPlanPrompt({
    catalog: products,
    stallType: input.stallType || input.stall_type || input.catalog?.stall_type_guess || 'street_stall',
    rushProfile,
    currentStock: input.currentStock ?? null,
    constraints: input.constraints ?? null,
    language: input.language || input.vendor_language || input.vendorLanguage || 'en'
  });

  const validated = await generateStructuredJson(
    {
      systemInstruction,
      prompt: userPrompt,
      flowName: 'plan',
      temperature: 0.2
    },
    options
  );

  const time_blocks = validated.time_slots.map((slot) => {
    const windowStr =
      slot.start_time && slot.end_time
        ? `${slot.start_time}-${slot.end_time}`
        : slot.label || slot.slot_id;
    const rushLevel = slot.rush_level === 'moderate' ? 'medium' : slot.rush_level;
    const multiplierMap = { low: 0.65, medium: 1.0, high: 1.4, peak: 1.85 };
    const customersMap = { low: 14, medium: 24, high: 38, peak: 52 };

    return {
      window: windowStr,
      label: slot.label,
      rush_level: rushLevel,
      estimated_customers: customersMap[rushLevel] ?? 24,
      demand_multiplier: multiplierMap[rushLevel] ?? 1.0,
      is_estimate: true,
      recommended_stock: slot.stock_recommendations.map((rec) => ({
        item_id: rec.product_id,
        item: rec.product_name,
        unit: rec.unit,
        recommended_qty_estimate: rec.recommended_quantity,
        action: rec.action,
        is_estimate: rec.is_estimate,
        reasoning: rec.reasoning
      })),
      prep_note: slot.slot_reasoning
    };
  });

  return {
    ...validated,
    time_blocks,
    estimate_disclaimer: validated.estimation_disclaimer,
    is_estimate: true
  };
}

/**
 * Flow 3 (`POST /offers`):
 * Generate time-slot promotional offers and Marathi/Hindi copy from a stock plan.
 *
 * @param {object} input
 * @param {object} [options]
 */
export async function generateOffers(input = {}, options = {}) {
  const plan = input.plan;
  const hasSlots =
    plan &&
    ((Array.isArray(plan.time_slots) && plan.time_slots.length > 0) ||
      (Array.isArray(plan.time_blocks) && plan.time_blocks.length > 0) ||
      (Array.isArray(plan.slots) && plan.slots.length > 0));

  if (!hasSlots) {
    throw new GeminiError('Offer generation requires a valid plan with time_slots.', {
      code: 'INVALID_INPUT',
      statusCode: 400
    });
  }

  const preferredLanguage =
    input.preferredLanguage || input.vendor_language || input.language || 'bilingual';

  const { systemInstruction, userPrompt } = buildOffersPrompt({
    plan,
    catalog: input.catalog ?? null,
    stallType: input.stallType || input.stall_type || plan.stall_type || '',
    preferredLanguage
  });

  const validated = await generateStructuredJson(
    {
      systemInstruction,
      prompt: userPrompt,
      flowName: 'offers',
      temperature: 0.4
    },
    options
  );

  const promotions = validated.offers.map((offer) => {
    const lang = String(preferredLanguage || '').toLowerCase();
    const localizedCopy =
      lang.startsWith('mr') || lang === 'marathi'
        ? offer.copy_marathi || offer.copy_english
        : lang.startsWith('hi') || lang === 'hindi'
          ? offer.copy_hindi || offer.copy_english
          : offer.copy_english || offer.copy_marathi || offer.copy_hindi;

    return {
      offer_id: offer.offer_id,
      title: offer.title,
      target_window: offer.slot_label || offer.slot_id,
      offer_type: offer.offer_type,
      mechanic: offer.mechanic,
      copy: localizedCopy,
      copy_marathi: offer.copy_marathi,
      copy_hindi: offer.copy_hindi,
      copy_english: offer.copy_english,
      expected_uplift_estimate: offer.goal || 'Estimated commuter conversion lift',
      is_estimate: true,
      reasoning: offer.reasoning
    };
  });

  return {
    ...validated,
    promotions,
    vendor_language: preferredLanguage,
    stall_type: input.stallType || input.stall_type || plan.stall_type || 'general',
    is_estimate: true
  };
}

function applySuggestedChangesToPlan(currentPlan, suggestedChanges) {
  const cloned = JSON.parse(JSON.stringify(currentPlan));
  if (!Array.isArray(suggestedChanges) || suggestedChanges.length === 0) {
    return cloned;
  }

  const normalizeName = (s) => String(s || '').trim().toLowerCase();

  if (Array.isArray(cloned.time_blocks)) {
    cloned.time_blocks = cloned.time_blocks.map((block) => {
      const toSlug = (val) => normalizeName(val).replace(/[^a-z0-9]+/g, '_');
      const blockKeys = [
        toSlug(block.slot_id),
        toSlug(block.label),
        toSlug(block.window)
      ].filter(Boolean);

      const nextStock = Array.isArray(block.recommended_stock)
        ? block.recommended_stock.map((entry) => {
            const match = suggestedChanges.find((c) => {
              const nameMatch = normalizeName(c.product_name) === normalizeName(entry.item);
              const targetSlot = toSlug(c.slot_id);
              const slotMatch =
                !targetSlot ||
                targetSlot === 'all_slots' ||
                blockKeys.some((k) => k.includes(targetSlot) || targetSlot.includes(k));
              return nameMatch && slotMatch;
            });
            if (!match) return entry;
            const updatedQty =
              typeof match.suggested_quantity === 'number'
                ? match.suggested_quantity
                : typeof match.delta === 'number'
                  ? Math.max(0, Number(entry.recommended_qty_estimate || 0) + match.delta)
                  : entry.recommended_qty_estimate;
            return {
              ...entry,
              recommended_qty_estimate: updatedQty,
              is_estimate: true,
              reasoning: match.reason || entry.reasoning
            };
          })
        : [];
      return { ...block, recommended_stock: nextStock, is_estimate: true };
    });
  }

  if (Array.isArray(cloned.time_slots)) {
    cloned.time_slots = cloned.time_slots.map((slot) => {
      const nextRecs = Array.isArray(slot.stock_recommendations)
        ? slot.stock_recommendations.map((rec) => {
            const match = suggestedChanges.find(
              (c) =>
                normalizeName(c.product_name) === normalizeName(rec.product_name) &&
                (!c.slot_id || c.slot_id === 'all_slots' || c.slot_id === slot.slot_id)
            );
            if (!match) return rec;
            const updatedQty =
              typeof match.suggested_quantity === 'number'
                ? match.suggested_quantity
                : typeof match.delta === 'number'
                  ? Math.max(0, Number(rec.recommended_quantity || 0) + match.delta)
                  : rec.recommended_quantity;
            return {
              ...rec,
              recommended_quantity: updatedQty,
              reasoning: match.reason || rec.reasoning
            };
          })
        : [];
      return { ...slot, stock_recommendations: nextRecs };
    });
  }

  return cloned;
}

/**
 * Flow 4 (`POST /update`):
 * Process day-end Marathi/Hindi/English vendor feedback and suggest plan updates.
 *
 * @param {object} input
 * @param {object} [options]
 */
export async function generateUpdate(input = {}, options = {}) {
  const currentPlan = input.currentPlan || input.plan;
  const hasSlots =
    currentPlan &&
    ((Array.isArray(currentPlan.time_slots) && currentPlan.time_slots.length > 0) ||
      (Array.isArray(currentPlan.time_blocks) && currentPlan.time_blocks.length > 0) ||
      (Array.isArray(currentPlan.slots) && currentPlan.slots.length > 0));

  if (!hasSlots) {
    throw new GeminiError('Plan update requires currentPlan with time_slots.', {
      code: 'INVALID_INPUT',
      statusCode: 400
    });
  }

  const audioInput = input.audioBuffer
    ? { data: input.audioBuffer, mimeType: input.audioMimeType || 'audio/webm' }
    : input.audio || null;
  const feedbackText = typeof input.feedbackText === 'string' ? input.feedbackText.trim() : '';

  if (!audioInput && !feedbackText) {
    throw new GeminiError(
      'Plan update requires vendor feedback via audio or feedbackText.',
      { code: 'INVALID_INPUT', statusCode: 400 }
    );
  }

  const mediaParts = audioInput ? [normalizeMediaPart(audioInput, 'audio')] : [];

  const { systemInstruction, userPrompt } = buildUpdatePrompt({
    currentPlan,
    currentCatalog: input.currentCatalog ?? input.catalog ?? null,
    feedbackText,
    hasAudio: Boolean(audioInput),
    language: input.language || input.vendorLanguage || 'auto'
  });

  const validated = await generateStructuredJson(
    {
      systemInstruction,
      prompt: userPrompt,
      mediaParts,
      flowName: 'update',
      temperature: 0.2
    },
    options
  );

  const updatedPlan = applySuggestedChangesToPlan(currentPlan, validated.suggested_changes);

  return {
    ...validated,
    plan: updatedPlan,
    changes_summary: validated.updated_plan_summary,
    is_estimate: true
  };
}

// Aliases matching Developer B's `server.js` and `src/tools.js`
export const analyzeCatalog = generateCatalog;
export const generateStockPlan = generatePlan;
export const generatePromotionalOffers = generateOffers;
export const updatePlanFromFeedback = generateUpdate;

/**
 * Convert any GeminiError / SchemaValidationError / unexpected Error into a
 * clean HTTP status code and predictable JSON error response for Express routes.
 *
 * @param {unknown} err
 */
export function toHttpErrorResponse(err) {
  if (err instanceof GeminiError) {
    return {
      statusCode: err.statusCode,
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
      statusCode: err.statusCode,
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
