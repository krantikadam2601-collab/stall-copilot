/**
 * Shared Gemini response schemas and runtime validators for Footfall-Synced Stall Copilot.
 * Aligned with Developer B's `src/tools.js`, `server.js`, and `docs/SPEC.md` contracts.
 *
 * Exports (CommonJS):
 * - Gemini v1beta `responseSchema` definitions (`CATALOG_RESPONSE_SCHEMA`, etc.)
 * - Runtime validation & normalization functions (`validateCatalogResponse`, etc.)
 * - `SchemaValidationError` with `statusCode: 502` and `code: 'SCHEMA_VALIDATION_ERROR'`
 */

class SchemaValidationError extends Error {
  /**
   * @param {string} message
   * @param {{ flow?: string, details?: string[] }} [options]
   */
  constructor(message, options = {}) {
    super(message);
    this.name = 'SchemaValidationError';
    this.code = 'SCHEMA_VALIDATION_ERROR';
    this.statusCode = 502;
    this.status = 502;
    this.flow = options.flow || 'unknown';
    this.details = Array.isArray(options.details) ? options.details : [];
  }
}

const DETECTED_LANGUAGES = ['mr', 'hi', 'en', 'mixed', 'unknown'];
const QUANTITY_SOURCES = ['vendor_voice', 'visual_estimate', 'voice_and_visual', 'unknown'];
const CONFIDENCE_LEVELS = ['high', 'medium', 'low'];
const RUSH_LEVELS = ['low', 'medium', 'moderate', 'high', 'peak'];
const STOCK_ACTIONS = ['prep_high', 'maintain', 'prep_light', 'restock', 'hold'];
const OFFER_TYPES = ['combo', 'rush_speed', 'lull_discount', 'clearance', 'upsell'];
const CHANGE_TYPES = ['increase', 'decrease', 'add_item', 'remove_item', 'shift_slot', 'keep'];
const CHANGE_PRIORITIES = ['vendor_override', 'recommended_adjustment'];

const STALL_TYPES = [
  'tea_snacks',
  'breakfast_tiffin',
  'street_food',
  'beverages_juice',
  'fruits_produce',
  'flowers_puja',
  'accessories_mobile',
  'general'
];

// ---------------------------------------------------------------------------
// Gemini v1beta responseSchema Definitions
// ---------------------------------------------------------------------------

const CATALOG_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  description: 'Structured stall inventory extracted from stall photo and/or vendor voice input.',
  properties: {
    detected_language: {
      type: 'STRING',
      enum: DETECTED_LANGUAGES,
      description: 'Primary language detected in vendor voice/text input.'
    },
    transcript: {
      type: 'STRING',
      description: 'Clean editable transcript of the vendor voice/text input in original Marathi/Hindi/Hinglish/English.'
    },
    transcript_details: {
      type: 'OBJECT',
      properties: {
        raw: { type: 'STRING' },
        editable_text: { type: 'STRING' },
        english_summary: { type: 'STRING' }
      },
      required: ['raw', 'editable_text', 'english_summary']
    },
    stall_type: {
      type: 'STRING',
      enum: STALL_TYPES,
      description: 'Best matching stall category.'
    },
    catalog: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          id: { type: 'STRING', description: 'Unique item identifier (e.g., item-1 or snake_case).' },
          name: { type: 'STRING', description: 'Standardized product name.' },
          local_name: { type: 'STRING', description: 'Marathi or Hindi product name.' },
          category: { type: 'STRING', description: 'Category (e.g., beverage, snack, fruit, flower, accessory, general).' },
          unit: { type: 'STRING', description: 'Measurement unit (e.g., cup, piece, plate, packet, kg, bunch, unit).' },
          price_estimate: {
            type: 'NUMBER',
            nullable: true,
            description: 'Estimated or stated unit price in INR; null if unknown.'
          },
          current_stock_estimate: {
            type: 'NUMBER',
            nullable: true,
            description: 'Estimated or vendor-stated quantity; null when visual counting is not reasonable.'
          },
          quantity_source: {
            type: 'STRING',
            enum: QUANTITY_SOURCES
          },
          is_estimate: {
            type: 'BOOLEAN',
            description: 'True for estimates; false only when vendor directly stated an exact count.'
          },
          confidence: {
            type: 'STRING',
            enum: CONFIDENCE_LEVELS
          },
          notes: { type: 'STRING' }
        },
        required: [
          'id',
          'name',
          'local_name',
          'category',
          'unit',
          'price_estimate',
          'current_stock_estimate',
          'quantity_source',
          'is_estimate',
          'confidence',
          'notes'
        ]
      }
    },
    vendor_corrections_applied: {
      type: 'ARRAY',
      items: { type: 'STRING' }
    },
    warnings: {
      type: 'ARRAY',
      items: { type: 'STRING' }
    }
  },
  required: [
    'detected_language',
    'transcript',
    'transcript_details',
    'stall_type',
    'catalog',
    'vendor_corrections_applied',
    'warnings'
  ]
};

const PLAN_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  description: 'Time-block stock recommendations grounded in catalog, stall type, and rush profile.',
  properties: {
    stall_type: { type: 'STRING' },
    rush_source: { type: 'STRING' },
    is_estimate: { type: 'BOOLEAN' },
    estimate_disclaimer: {
      type: 'STRING',
      description: 'Explicit statement that demand and stock quantities are planning estimates, not real metro ridership statistics.'
    },
    time_blocks: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          window: { type: 'STRING', description: 'Time range such as "08:00-10:30".' },
          label: { type: 'STRING' },
          rush_level: { type: 'STRING', enum: RUSH_LEVELS },
          estimated_customers: {
            type: 'NUMBER',
            description: 'Estimated customer count for this block based strictly on supplied rush profile.'
          },
          demand_multiplier: { type: 'NUMBER' },
          is_estimate: { type: 'BOOLEAN' },
          recommended_stock: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                item_id: { type: 'STRING' },
                item: { type: 'STRING' },
                unit: { type: 'STRING' },
                recommended_qty_estimate: { type: 'NUMBER' },
                action: { type: 'STRING', enum: STOCK_ACTIONS },
                is_estimate: { type: 'BOOLEAN' },
                reasoning: { type: 'STRING' }
              },
              required: [
                'item_id',
                'item',
                'unit',
                'recommended_qty_estimate',
                'action',
                'is_estimate',
                'reasoning'
              ]
            }
          },
          prep_note: { type: 'STRING' }
        },
        required: [
          'window',
          'label',
          'rush_level',
          'estimated_customers',
          'demand_multiplier',
          'is_estimate',
          'recommended_stock',
          'prep_note'
        ]
      }
    },
    summary: {
      type: 'OBJECT',
      properties: {
        top_priority_items: { type: 'ARRAY', items: { type: 'STRING' } },
        prep_notes: { type: 'ARRAY', items: { type: 'STRING' } },
        localized_summary: { type: 'STRING' }
      },
      required: ['top_priority_items', 'prep_notes', 'localized_summary']
    }
  },
  required: [
    'stall_type',
    'rush_source',
    'is_estimate',
    'estimate_disclaimer',
    'time_blocks',
    'summary'
  ]
};

const OFFERS_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  description: 'Time-window promotional offers with Marathi, Hindi, and English copy.',
  properties: {
    vendor_language: { type: 'STRING' },
    stall_type: { type: 'STRING' },
    is_estimate: { type: 'BOOLEAN' },
    promotions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          offer_id: { type: 'STRING' },
          title: { type: 'STRING' },
          target_window: { type: 'STRING' },
          offer_type: { type: 'STRING', enum: OFFER_TYPES },
          mechanic: { type: 'STRING' },
          copy: {
            type: 'STRING',
            description: 'Promotional copy in the vendor requested language.'
          },
          copy_marathi: { type: 'STRING' },
          copy_hindi: { type: 'STRING' },
          copy_english: { type: 'STRING' },
          expected_uplift_estimate: { type: 'STRING' },
          is_estimate: { type: 'BOOLEAN' },
          reasoning: { type: 'STRING' }
        },
        required: [
          'offer_id',
          'title',
          'target_window',
          'offer_type',
          'mechanic',
          'copy',
          'copy_marathi',
          'copy_hindi',
          'copy_english',
          'expected_uplift_estimate',
          'is_estimate',
          'reasoning'
        ]
      }
    },
    general_tips: {
      type: 'ARRAY',
      items: { type: 'STRING' }
    }
  },
  required: ['vendor_language', 'stall_type', 'is_estimate', 'promotions', 'general_tips']
};

const UPDATE_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  description: 'Updated stock plan and structured diff based on vendor day-end feedback.',
  properties: {
    detected_language: { type: 'STRING', enum: DETECTED_LANGUAGES },
    feedback_transcript: {
      type: 'STRING',
      description: 'Clean editable transcript of the vendor day-end voice/text feedback.'
    },
    feedback_transcript_details: {
      type: 'OBJECT',
      properties: {
        raw: { type: 'STRING' },
        editable_text: { type: 'STRING' },
        english_summary: { type: 'STRING' }
      },
      required: ['raw', 'editable_text', 'english_summary']
    },
    changes_summary: { type: 'STRING' },
    feedback_highlights: {
      type: 'ARRAY',
      items: { type: 'STRING' }
    },
    suggested_changes: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          window: { type: 'STRING' },
          item: { type: 'STRING' },
          previous_qty_estimate: { type: 'NUMBER', nullable: true },
          suggested_qty_estimate: { type: 'NUMBER', nullable: true },
          delta: { type: 'NUMBER', nullable: true },
          unit: { type: 'STRING' },
          change_type: { type: 'STRING', enum: CHANGE_TYPES },
          priority: { type: 'STRING', enum: CHANGE_PRIORITIES },
          reason: { type: 'STRING' }
        },
        required: [
          'window',
          'item',
          'previous_qty_estimate',
          'suggested_qty_estimate',
          'delta',
          'unit',
          'change_type',
          'priority',
          'reason'
        ]
      }
    },
    plan: PLAN_RESPONSE_SCHEMA,
    localized_reply: { type: 'STRING' },
    vendor_overrides_preserved: { type: 'BOOLEAN' }
  },
  required: [
    'detected_language',
    'feedback_transcript',
    'feedback_transcript_details',
    'changes_summary',
    'feedback_highlights',
    'suggested_changes',
    'plan',
    'localized_reply',
    'vendor_overrides_preserved'
  ]
};

const RESPONSE_SCHEMAS = {
  catalog: CATALOG_RESPONSE_SCHEMA,
  plan: PLAN_RESPONSE_SCHEMA,
  offers: OFFERS_RESPONSE_SCHEMA,
  update: UPDATE_RESPONSE_SCHEMA
};

// ---------------------------------------------------------------------------
// Normalization & Runtime Validation Helpers
// ---------------------------------------------------------------------------

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function asString(value, fallback = '') {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return fallback;
}

function asNullableNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function asNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function asStringArray(value) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => asString(item)).filter(Boolean);
}

function asEnum(value, allowed, fallback) {
  const normalized = asString(value).toLowerCase();
  const match = allowed.find((item) => item.toLowerCase() === normalized);
  return match || fallback;
}

function toSlug(value, fallbackPrefix = 'item', index = 0) {
  const cleaned = asString(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || `${fallbackPrefix}-${index + 1}`;
}

function normalizeTranscriptDetails(rawTranscript, fallbackString = '') {
  if (typeof rawTranscript === 'string') {
    const text = rawTranscript.trim();
    return { raw: text, editable_text: text, english_summary: '' };
  }
  const obj = isPlainObject(rawTranscript) ? rawTranscript : {};
  const raw = asString(obj.raw, fallbackString);
  const editable_text = asString(obj.editable_text, raw);
  const english_summary = asString(obj.english_summary);
  return { raw, editable_text, english_summary };
}

/**
 * Validate and normalize Catalog flow JSON output.
 * Produces `catalog` (array), `transcript` (string), and `stall_type` (string)
 * matching Developer B's `save_catalog()`.
 * @param {unknown} data
 */
function validateCatalogResponse(data) {
  if (!isPlainObject(data)) {
    throw new SchemaValidationError('Catalog response must be a JSON object.', {
      flow: 'catalog',
      details: ['Root payload is not an object']
    });
  }

  const rawItems = Array.isArray(data.catalog)
    ? data.catalog
    : Array.isArray(data.products)
      ? data.products
      : null;

  if (!rawItems) {
    throw new SchemaValidationError('Catalog response must contain a "catalog" array.', {
      flow: 'catalog',
      details: ['Missing or non-array "catalog" field']
    });
  }

  const errors = [];
  const catalog = rawItems
    .map((item, idx) => {
      if (!isPlainObject(item)) {
        errors.push(`catalog[${idx}] is not an object`);
        return null;
      }

      const name = asString(item.name || item.item);
      if (!name) {
        errors.push(`catalog[${idx}].name is required`);
      }

      const quantitySource = asEnum(item.quantity_source, QUANTITY_SOURCES, 'unknown');
      const stockEstimate = asNullableNumber(
        item.current_stock_estimate ?? item.estimated_quantity ?? item.stock
      );
      const priceEstimate = asNullableNumber(
        item.price_estimate ?? item.unit_price_inr ?? item.price
      );

      // Vendor-stated quantities are direct vendor facts rather than visual estimates.
      const isEstimate =
        quantitySource === 'vendor_voice'
          ? false
          : typeof item.is_estimate === 'boolean'
            ? item.is_estimate
            : true;

      return {
        id: asString(item.id) || `item-${idx + 1}`,
        name: name || `Item ${idx + 1}`,
        local_name: asString(item.local_name),
        category: asString(item.category, 'general'),
        unit: asString(item.unit, 'unit'),
        price_estimate: priceEstimate,
        current_stock_estimate: stockEstimate,
        quantity_source: quantitySource,
        is_estimate: isEstimate,
        confidence: asEnum(item.confidence, CONFIDENCE_LEVELS, 'medium'),
        notes: asString(item.notes)
      };
    })
    .filter(Boolean);

  if (errors.length > 0) {
    throw new SchemaValidationError('Catalog response failed schema validation.', {
      flow: 'catalog',
      details: errors
    });
  }

  const transcriptStr =
    typeof data.transcript === 'string'
      ? data.transcript.trim()
      : asString(data.transcript?.editable_text || data.transcript?.raw);
  const transcript_details = normalizeTranscriptDetails(
    data.transcript_details || data.transcript,
    transcriptStr
  );

  return {
    detected_language: asEnum(data.detected_language, DETECTED_LANGUAGES, 'unknown'),
    transcript: transcriptStr || transcript_details.editable_text,
    transcript_details,
    stall_type: asEnum(
      data.stall_type || data.stall_type_guess,
      STALL_TYPES,
      asString(data.stall_type || data.stall_type_guess, 'general')
    ),
    catalog,
    vendor_corrections_applied: asStringArray(data.vendor_corrections_applied),
    warnings: asStringArray(data.warnings),
    is_estimate: true
  };
}

/**
 * Validate and normalize Plan flow JSON output.
 * Produces `time_blocks` matching Developer B's `generate_stock_plan()`.
 * @param {unknown} data
 */
function validatePlanResponse(data) {
  if (!isPlainObject(data)) {
    throw new SchemaValidationError('Plan response must be a JSON object.', {
      flow: 'plan',
      details: ['Root payload is not an object']
    });
  }

  const rawBlocks = Array.isArray(data.time_blocks)
    ? data.time_blocks
    : Array.isArray(data.time_slots)
      ? data.time_slots
      : null;

  if (!rawBlocks || rawBlocks.length === 0) {
    throw new SchemaValidationError('Plan response must contain a non-empty "time_blocks" array.', {
      flow: 'plan',
      details: ['Missing or empty "time_blocks" array']
    });
  }

  const errors = [];
  const time_blocks = rawBlocks
    .map((block, bIdx) => {
      if (!isPlainObject(block)) {
        errors.push(`time_blocks[${bIdx}] is not an object`);
        return null;
      }

      const rawRecs = Array.isArray(block.recommended_stock)
        ? block.recommended_stock
        : Array.isArray(block.stock_recommendations)
          ? block.stock_recommendations
          : null;

      if (!rawRecs) {
        errors.push(`time_blocks[${bIdx}].recommended_stock must be an array`);
        return null;
      }

      const recommended_stock = rawRecs
        .map((rec, rIdx) => {
          if (!isPlainObject(rec)) {
            errors.push(`time_blocks[${bIdx}].recommended_stock[${rIdx}] is not an object`);
            return null;
          }

          const itemName = asString(rec.item || rec.product_name || rec.name);
          if (!itemName) {
            errors.push(`time_blocks[${bIdx}].recommended_stock[${rIdx}].item is required`);
          }

          const qty = asNumber(rec.recommended_qty_estimate ?? rec.recommended_quantity, 0);
          return {
            item_id: asString(rec.item_id || rec.product_id) || `item-${rIdx + 1}`,
            item: itemName || `Item ${rIdx + 1}`,
            unit: asString(rec.unit, 'unit'),
            recommended_qty_estimate: qty < 0 ? 0 : Math.round(qty),
            action: asEnum(rec.action, STOCK_ACTIONS, 'maintain'),
            is_estimate: true,
            reasoning: asString(rec.reasoning, 'Aligned with expected slot demand.')
          };
        })
        .filter(Boolean);

      const windowStr =
        asString(block.window) ||
        (block.start_time && block.end_time ? `${block.start_time}-${block.end_time}` : `Slot ${bIdx + 1}`);

      const multiplier = asNumber(block.demand_multiplier, 1);
      const estCustomers = Math.max(0, Math.round(asNumber(block.estimated_customers, 20)));

      return {
        window: windowStr,
        label: asString(block.label, `Window ${bIdx + 1}`),
        rush_level: asEnum(block.rush_level, RUSH_LEVELS, 'medium'),
        estimated_customers: estCustomers,
        demand_multiplier: multiplier > 0 ? multiplier : 1,
        is_estimate: true,
        recommended_stock,
        prep_note: asString(block.prep_note || block.slot_reasoning, 'Prepare stock ahead of rush window.')
      };
    })
    .filter(Boolean);

  if (errors.length > 0) {
    throw new SchemaValidationError('Plan response failed schema validation.', {
      flow: 'plan',
      details: errors
    });
  }

  const rawSummary = isPlainObject(data.summary) ? data.summary : {};

  return {
    stall_type: asString(data.stall_type, 'general'),
    rush_source: asString(data.rush_source, 'fallback_rush_profile'),
    is_estimate: true,
    estimate_disclaimer: asString(
      data.estimate_disclaimer || data.estimation_disclaimer,
      'All demand and stock quantities are planning estimates derived from the supplied rush profile and catalog, not real metro passenger statistics.'
    ),
    time_blocks,
    summary: {
      top_priority_items: asStringArray(rawSummary.top_priority_items),
      prep_notes: asStringArray(rawSummary.prep_notes),
      localized_summary: asString(rawSummary.localized_summary)
    }
  };
}

/**
 * Validate and normalize Offers flow JSON output.
 * Produces `promotions` matching Developer B's `create_offer()`.
 * @param {unknown} data
 */
function validateOffersResponse(data) {
  if (!isPlainObject(data)) {
    throw new SchemaValidationError('Offers response must be a JSON object.', {
      flow: 'offers',
      details: ['Root payload is not an object']
    });
  }

  const rawPromos = Array.isArray(data.promotions)
    ? data.promotions
    : Array.isArray(data.offers)
      ? data.offers
      : null;

  if (!rawPromos) {
    throw new SchemaValidationError('Offers response must contain a "promotions" array.', {
      flow: 'offers',
      details: ['Missing or non-array "promotions" field']
    });
  }

  const errors = [];
  const promotions = rawPromos
    .map((promo, idx) => {
      if (!isPlainObject(promo)) {
        errors.push(`promotions[${idx}] is not an object`);
        return null;
      }

      const title = asString(promo.title);
      const copyMarathi = asString(promo.copy_marathi);
      const copyHindi = asString(promo.copy_hindi);
      const copyEnglish = asString(promo.copy_english);
      const copyPrimary = asString(promo.copy) || copyHindi || copyMarathi || copyEnglish;

      if (!title) errors.push(`promotions[${idx}].title is required`);
      if (!copyPrimary) errors.push(`promotions[${idx}].copy is required`);

      return {
        offer_id: toSlug(promo.offer_id || title, 'offer', idx),
        title: title || `Offer ${idx + 1}`,
        target_window: asString(promo.target_window || promo.slot_label || promo.slot_id, '17:30-20:30'),
        offer_type: asEnum(promo.offer_type, OFFER_TYPES, 'combo'),
        mechanic: asString(promo.mechanic),
        copy: copyPrimary,
        copy_marathi: copyMarathi || copyPrimary,
        copy_hindi: copyHindi || copyPrimary,
        copy_english: copyEnglish || copyPrimary,
        expected_uplift_estimate: asString(
          promo.expected_uplift_estimate,
          '8-15% conversion lift (estimate)'
        ),
        is_estimate: true,
        reasoning: asString(promo.reasoning || promo.goal)
      };
    })
    .filter(Boolean);

  if (errors.length > 0) {
    throw new SchemaValidationError('Offers response failed schema validation.', {
      flow: 'offers',
      details: errors
    });
  }

  return {
    vendor_language: asString(data.vendor_language, 'English'),
    stall_type: asString(data.stall_type, 'general'),
    is_estimate: true,
    promotions,
    general_tips: asStringArray(data.general_tips)
  };
}

/**
 * Validate and normalize Update flow JSON output.
 * Produces `plan`, `feedback_transcript` (string), and `changes_summary` (string)
 * matching Developer B's `update_plan()`.
 * @param {unknown} data
 */
function validateUpdateResponse(data) {
  if (!isPlainObject(data)) {
    throw new SchemaValidationError('Update response must be a JSON object.', {
      flow: 'update',
      details: ['Root payload is not an object']
    });
  }

  if (!Array.isArray(data.suggested_changes)) {
    throw new SchemaValidationError('Update response must contain a "suggested_changes" array.', {
      flow: 'update',
      details: ['Missing or non-array "suggested_changes" field']
    });
  }

  let validatedPlan;
  try {
    validatedPlan = validatePlanResponse(data.plan);
  } catch (err) {
    throw new SchemaValidationError(`Update response contained an invalid "plan": ${err.message}`, {
      flow: 'update',
      details: err instanceof SchemaValidationError ? err.details : [err.message]
    });
  }

  const errors = [];
  const suggested_changes = data.suggested_changes
    .map((change, idx) => {
      if (!isPlainObject(change)) {
        errors.push(`suggested_changes[${idx}] is not an object`);
        return null;
      }

      const itemName = asString(change.item || change.product_name);
      if (!itemName) {
        errors.push(`suggested_changes[${idx}].item is required`);
      }

      const prevQty = asNullableNumber(change.previous_qty_estimate ?? change.previous_quantity);
      const nextQty = asNullableNumber(change.suggested_qty_estimate ?? change.suggested_quantity);
      let delta = asNullableNumber(change.delta);
      if (delta === null && prevQty !== null && nextQty !== null) {
        delta = Number((nextQty - prevQty).toFixed(2));
      }

      return {
        window: asString(change.window || change.slot_id, 'all_windows'),
        item: itemName || `Item ${idx + 1}`,
        previous_qty_estimate: prevQty,
        suggested_qty_estimate: nextQty,
        delta,
        unit: asString(change.unit, 'unit'),
        change_type: asEnum(change.change_type, CHANGE_TYPES, 'keep'),
        priority: asEnum(change.priority, CHANGE_PRIORITIES, 'vendor_override'),
        reason: asString(change.reason)
      };
    })
    .filter(Boolean);

  if (errors.length > 0) {
    throw new SchemaValidationError('Update response failed schema validation.', {
      flow: 'update',
      details: errors
    });
  }

  const transcriptStr =
    typeof data.feedback_transcript === 'string'
      ? data.feedback_transcript.trim()
      : asString(data.feedback_transcript?.editable_text || data.feedback_transcript?.raw);
  const feedback_transcript_details = normalizeTranscriptDetails(
    data.feedback_transcript_details || data.feedback_transcript,
    transcriptStr
  );

  return {
    detected_language: asEnum(data.detected_language, DETECTED_LANGUAGES, 'unknown'),
    feedback_transcript: transcriptStr || feedback_transcript_details.editable_text,
    feedback_transcript_details,
    changes_summary: asString(
      data.changes_summary,
      'Updated stock plan based on day-end vendor feedback.'
    ),
    feedback_highlights: asStringArray(data.feedback_highlights),
    suggested_changes,
    plan: validatedPlan,
    localized_reply: asString(data.localized_reply),
    vendor_overrides_preserved:
      typeof data.vendor_overrides_preserved === 'boolean' ? data.vendor_overrides_preserved : true,
    is_estimate: true
  };
}

const VALIDATORS = {
  catalog: validateCatalogResponse,
  plan: validatePlanResponse,
  offers: validateOffersResponse,
  update: validateUpdateResponse
};

/**
 * Validate raw parsed JSON against one of the four named flows.
 * @param {'catalog'|'plan'|'offers'|'update'} flow
 * @param {unknown} data
 */
function validateResponse(flow, data) {
  const validator = VALIDATORS[flow];
  if (!validator) {
    throw new SchemaValidationError(`Unknown schema flow: "${flow}"`, {
      flow,
      details: [`Supported flows: ${Object.keys(VALIDATORS).join(', ')}`]
    });
  }
  return validator(data);
}

module.exports = {
  SchemaValidationError,
  DETECTED_LANGUAGES,
  QUANTITY_SOURCES,
  CONFIDENCE_LEVELS,
  RUSH_LEVELS,
  STOCK_ACTIONS,
  OFFER_TYPES,
  CHANGE_TYPES,
  CHANGE_PRIORITIES,
  STALL_TYPES,
  CATALOG_RESPONSE_SCHEMA,
  PLAN_RESPONSE_SCHEMA,
  OFFERS_RESPONSE_SCHEMA,
  UPDATE_RESPONSE_SCHEMA,
  RESPONSE_SCHEMAS,
  validateCatalogResponse,
  validatePlanResponse,
  validateOffersResponse,
  validateUpdateResponse,
  validateResponse
};
