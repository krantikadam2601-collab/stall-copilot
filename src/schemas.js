/**
 * Shared Gemini response schemas and runtime validators for Footfall-Synced Stall Copilot.
 * Aligned with Developer B's ESM `server.js`, `src/tools.js`, and `docs/SPEC.md`.
 *
 * Exports:
 * - Gemini `responseSchema` definitions (`CATALOG_RESPONSE_SCHEMA`, etc.)
 * - Runtime validation and normalization helpers (`validateCatalogResponse`, etc.)
 * - `SchemaValidationError` with `statusCode: 502`
 */

export class SchemaValidationError extends Error {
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

export const DETECTED_LANGUAGES = ['mr', 'hi', 'en', 'mixed', 'unknown'];
export const QUANTITY_SOURCES = ['vendor_voice', 'visual_estimate', 'voice_and_visual', 'unknown'];
export const CONFIDENCE_LEVELS = ['high', 'medium', 'low'];
export const RUSH_LEVELS = ['low', 'moderate', 'high', 'peak'];
export const STOCK_ACTIONS = ['prep_high', 'maintain', 'prep_light', 'restock', 'hold'];
export const OFFER_TYPES = ['combo', 'rush_speed', 'lull_discount', 'clearance', 'upsell'];
export const CHANGE_TYPES = ['increase', 'decrease', 'add_item', 'remove_item', 'shift_slot', 'keep'];
export const CHANGE_PRIORITIES = ['vendor_override', 'recommended_adjustment'];

// ---------------------------------------------------------------------------
// Gemini responseSchema Definitions
// ---------------------------------------------------------------------------

export const CATALOG_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  description: 'Structured stall inventory extracted from stall photo and/or vendor voice input.',
  properties: {
    detected_language: {
      type: 'STRING',
      enum: DETECTED_LANGUAGES,
      description: 'Primary language detected in vendor voice/text input.'
    },
    transcript: {
      type: 'OBJECT',
      properties: {
        raw: {
          type: 'STRING',
          description: 'Verbatim transcript of vendor voice/text input.'
        },
        editable_text: {
          type: 'STRING',
          description: 'Clean transcript ready for the vendor to review and edit.'
        },
        english_summary: {
          type: 'STRING',
          description: 'Concise English summary of what the vendor said.'
        }
      },
      required: ['raw', 'editable_text', 'english_summary']
    },
    stall_type_guess: {
      type: 'STRING',
      description: 'Inferred stall category (e.g., tea_snacks, breakfast_tiffin, street_food, beverages_juice, fruits_produce, flowers_puja, accessories_mobile, general).'
    },
    products: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          id: { type: 'STRING', description: 'URL/JSON-safe snake_case product identifier.' },
          name: { type: 'STRING', description: 'Standardized product name.' },
          local_name: { type: 'STRING', description: 'Marathi or Hindi product name.' },
          category: { type: 'STRING', description: 'Product category (e.g., hot_snack, beverage, packaged, fresh, other).' },
          estimated_quantity: {
            type: 'NUMBER',
            nullable: true,
            description: 'Estimated or vendor-stated quantity; null when visual counting is not reasonable.'
          },
          unit: { type: 'STRING', description: 'Measurement unit (e.g., pieces, cups, plates, packets, kg).' },
          unit_price_inr: {
            type: 'NUMBER',
            nullable: true,
            description: 'Price per unit in INR if stated or clearly visible; otherwise null.'
          },
          quantity_source: {
            type: 'STRING',
            enum: QUANTITY_SOURCES
          },
          is_estimate: {
            type: 'BOOLEAN',
            description: 'True when quantity is visually estimated; false when directly stated by the vendor.'
          },
          confidence: {
            type: 'STRING',
            enum: CONFIDENCE_LEVELS
          },
          notes: {
            type: 'STRING',
            description: 'Short explanation of visual cues or vendor confirmation.'
          }
        },
        required: [
          'id',
          'name',
          'local_name',
          'category',
          'estimated_quantity',
          'unit',
          'unit_price_inr',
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
    'stall_type_guess',
    'products',
    'vendor_corrections_applied',
    'warnings'
  ]
};

export const PLAN_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  description: 'Time-slot-based stock recommendations grounded in catalog, stall type, and rush profile.',
  properties: {
    stall_type: { type: 'STRING' },
    station_context: { type: 'STRING' },
    estimation_disclaimer: {
      type: 'STRING',
      description: 'Explicit statement that figures are planning estimates, not real metro passenger statistics.'
    },
    time_slots: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          slot_id: { type: 'STRING' },
          label: { type: 'STRING' },
          start_time: { type: 'STRING' },
          end_time: { type: 'STRING' },
          rush_level: { type: 'STRING', enum: RUSH_LEVELS },
          demand_estimate: {
            type: 'OBJECT',
            properties: {
              level: { type: 'STRING', enum: RUSH_LEVELS },
              estimated_total_orders_range: { type: 'STRING' },
              is_estimate: { type: 'BOOLEAN' },
              basis: { type: 'STRING' }
            },
            required: ['level', 'estimated_total_orders_range', 'is_estimate', 'basis']
          },
          stock_recommendations: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                product_id: { type: 'STRING' },
                product_name: { type: 'STRING' },
                recommended_quantity: { type: 'NUMBER' },
                unit: { type: 'STRING' },
                action: { type: 'STRING', enum: STOCK_ACTIONS },
                is_estimate: { type: 'BOOLEAN' },
                reasoning: { type: 'STRING' }
              },
              required: [
                'product_id',
                'product_name',
                'recommended_quantity',
                'unit',
                'action',
                'is_estimate',
                'reasoning'
              ]
            }
          },
          slot_reasoning: { type: 'STRING' }
        },
        required: [
          'slot_id',
          'label',
          'start_time',
          'end_time',
          'rush_level',
          'demand_estimate',
          'stock_recommendations',
          'slot_reasoning'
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
    'station_context',
    'estimation_disclaimer',
    'time_slots',
    'summary'
  ]
};

export const OFFERS_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  description: 'Time-slot promotional offers with Marathi, Hindi, and English copy derived from the stock plan.',
  properties: {
    offers: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          offer_id: { type: 'STRING' },
          slot_id: { type: 'STRING' },
          slot_label: { type: 'STRING' },
          target_products: { type: 'ARRAY', items: { type: 'STRING' } },
          offer_type: { type: 'STRING', enum: OFFER_TYPES },
          title: { type: 'STRING' },
          mechanic: { type: 'STRING' },
          copy_marathi: { type: 'STRING' },
          copy_hindi: { type: 'STRING' },
          copy_english: { type: 'STRING' },
          goal: { type: 'STRING' },
          reasoning: { type: 'STRING' }
        },
        required: [
          'offer_id',
          'slot_id',
          'slot_label',
          'target_products',
          'offer_type',
          'title',
          'mechanic',
          'copy_marathi',
          'copy_hindi',
          'copy_english',
          'goal',
          'reasoning'
        ]
      }
    },
    general_tips: {
      type: 'ARRAY',
      items: { type: 'STRING' }
    }
  },
  required: ['offers', 'general_tips']
};

export const UPDATE_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  description: 'Suggested stock plan adjustments based on vendor day-end voice/text feedback.',
  properties: {
    detected_language: { type: 'STRING', enum: DETECTED_LANGUAGES },
    feedback_transcript: {
      type: 'OBJECT',
      properties: {
        raw: { type: 'STRING' },
        editable_text: { type: 'STRING' },
        english_summary: { type: 'STRING' }
      },
      required: ['raw', 'editable_text', 'english_summary']
    },
    feedback_highlights: {
      type: 'ARRAY',
      items: { type: 'STRING' }
    },
    suggested_changes: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          slot_id: { type: 'STRING' },
          product_name: { type: 'STRING' },
          previous_quantity: { type: 'NUMBER', nullable: true },
          suggested_quantity: { type: 'NUMBER', nullable: true },
          delta: { type: 'NUMBER', nullable: true },
          unit: { type: 'STRING' },
          change_type: { type: 'STRING', enum: CHANGE_TYPES },
          priority: { type: 'STRING', enum: CHANGE_PRIORITIES },
          reason: { type: 'STRING' }
        },
        required: [
          'slot_id',
          'product_name',
          'previous_quantity',
          'suggested_quantity',
          'delta',
          'unit',
          'change_type',
          'priority',
          'reason'
        ]
      }
    },
    updated_plan_summary: { type: 'STRING' },
    localized_reply: { type: 'STRING' },
    vendor_overrides_preserved: { type: 'BOOLEAN' }
  },
  required: [
    'detected_language',
    'feedback_transcript',
    'feedback_highlights',
    'suggested_changes',
    'updated_plan_summary',
    'localized_reply',
    'vendor_overrides_preserved'
  ]
};

export const RESPONSE_SCHEMAS = {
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
  return cleaned || `${fallbackPrefix}_${index + 1}`;
}

function normalizeTranscript(rawTranscript) {
  if (typeof rawTranscript === 'string') {
    const text = rawTranscript.trim();
    return { raw: text, editable_text: text, english_summary: '' };
  }
  const obj = isPlainObject(rawTranscript) ? rawTranscript : {};
  const raw = asString(obj.raw);
  const editable_text = asString(obj.editable_text, raw);
  const english_summary = asString(obj.english_summary);
  return { raw, editable_text, english_summary };
}

/**
 * Validate and normalize Catalog flow JSON output.
 * @param {unknown} data
 */
export function validateCatalogResponse(data) {
  if (!isPlainObject(data)) {
    throw new SchemaValidationError('Catalog response must be a JSON object.', {
      flow: 'catalog',
      details: ['Root payload is not an object']
    });
  }

  const rawProducts = Array.isArray(data.products)
    ? data.products
    : Array.isArray(data.catalog)
      ? data.catalog
      : null;

  if (!rawProducts) {
    throw new SchemaValidationError('Catalog response must contain a "products" array.', {
      flow: 'catalog',
      details: ['Missing or non-array "products" field']
    });
  }

  const errors = [];
  const products = rawProducts
    .map((item, idx) => {
      if (!isPlainObject(item)) {
        errors.push(`products[${idx}] is not an object`);
        return null;
      }

      const name = asString(item.name || item.item);
      if (!name) {
        errors.push(`products[${idx}].name is required`);
      }

      const quantitySource = asEnum(item.quantity_source, QUANTITY_SOURCES, 'unknown');
      const estimatedQuantity = asNullableNumber(
        item.estimated_quantity ?? item.current_stock_estimate
      );
      const isEstimate =
        quantitySource === 'vendor_voice'
          ? false
          : typeof item.is_estimate === 'boolean'
            ? item.is_estimate
            : estimatedQuantity !== null;

      return {
        id: toSlug(item.id || name, 'product', idx),
        name: name || `Product ${idx + 1}`,
        local_name: asString(item.local_name),
        category: asString(item.category, 'other'),
        estimated_quantity: estimatedQuantity,
        unit: asString(item.unit, 'units'),
        unit_price_inr: asNullableNumber(item.unit_price_inr ?? item.price_estimate),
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

  return {
    detected_language: asEnum(data.detected_language, DETECTED_LANGUAGES, 'unknown'),
    transcript: normalizeTranscript(data.transcript),
    stall_type_guess: asString(data.stall_type_guess || data.stall_type, 'general'),
    products,
    vendor_corrections_applied: asStringArray(data.vendor_corrections_applied),
    warnings: asStringArray(data.warnings)
  };
}

/**
 * Validate and normalize Plan flow JSON output.
 * @param {unknown} data
 */
export function validatePlanResponse(data) {
  if (!isPlainObject(data)) {
    throw new SchemaValidationError('Plan response must be a JSON object.', {
      flow: 'plan',
      details: ['Root payload is not an object']
    });
  }

  if (!Array.isArray(data.time_slots) || data.time_slots.length === 0) {
    throw new SchemaValidationError('Plan response must contain a non-empty "time_slots" array.', {
      flow: 'plan',
      details: ['Missing or empty "time_slots" array']
    });
  }

  const errors = [];
  const time_slots = data.time_slots
    .map((slot, sIdx) => {
      if (!isPlainObject(slot)) {
        errors.push(`time_slots[${sIdx}] is not an object`);
        return null;
      }

      const label = asString(slot.label, `Slot ${sIdx + 1}`);
      const slotId = toSlug(slot.slot_id || label, 'slot', sIdx);
      const rawRush = asString(slot.rush_level).toLowerCase();
      const normalizedRush = rawRush === 'medium' ? 'moderate' : rawRush;
      const rushLevel = asEnum(normalizedRush, RUSH_LEVELS, 'moderate');

      const rawDemand = isPlainObject(slot.demand_estimate) ? slot.demand_estimate : {};
      const demand_estimate = {
        level: asEnum(
          asString(rawDemand.level).toLowerCase() === 'medium' ? 'moderate' : rawDemand.level,
          RUSH_LEVELS,
          rushLevel
        ),
        estimated_total_orders_range: asString(
          rawDemand.estimated_total_orders_range,
          'Estimate unavailable'
        ),
        is_estimate: true,
        basis: asString(
          rawDemand.basis,
          'Planning estimate derived from provided rush profile and catalog.'
        )
      };

      if (!Array.isArray(slot.stock_recommendations)) {
        errors.push(`time_slots[${sIdx}].stock_recommendations must be an array`);
        return null;
      }

      const stock_recommendations = slot.stock_recommendations
        .map((rec, rIdx) => {
          if (!isPlainObject(rec)) {
            errors.push(`time_slots[${sIdx}].stock_recommendations[${rIdx}] is not an object`);
            return null;
          }

          const productName = asString(rec.product_name || rec.item);
          if (!productName) {
            errors.push(`time_slots[${sIdx}].stock_recommendations[${rIdx}].product_name is required`);
          }

          const qty = asNumber(rec.recommended_quantity ?? rec.recommended_qty_estimate, 0);
          return {
            product_id: toSlug(rec.product_id || rec.item_id || productName, 'product', rIdx),
            product_name: productName || `Item ${rIdx + 1}`,
            recommended_quantity: qty < 0 ? 0 : qty,
            unit: asString(rec.unit, 'units'),
            action: asEnum(rec.action, STOCK_ACTIONS, 'maintain'),
            is_estimate: typeof rec.is_estimate === 'boolean' ? rec.is_estimate : true,
            reasoning: asString(rec.reasoning, 'Aligned with expected footfall for this slot.')
          };
        })
        .filter(Boolean);

      return {
        slot_id: slotId,
        label,
        start_time: asString(slot.start_time),
        end_time: asString(slot.end_time),
        rush_level: rushLevel,
        demand_estimate,
        stock_recommendations,
        slot_reasoning: asString(slot.slot_reasoning)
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
    stall_type: asString(data.stall_type, 'street_stall'),
    station_context: asString(data.station_context, 'Metro station vicinity'),
    estimation_disclaimer: asString(
      data.estimation_disclaimer,
      'Planning estimates derived from the supplied stall catalog and rush profile; not official Pune Metro ridership statistics.'
    ),
    time_slots,
    summary: {
      top_priority_items: asStringArray(rawSummary.top_priority_items),
      prep_notes: asStringArray(rawSummary.prep_notes),
      localized_summary: asString(rawSummary.localized_summary)
    }
  };
}

/**
 * Validate and normalize Offers flow JSON output.
 * @param {unknown} data
 */
export function validateOffersResponse(data) {
  if (!isPlainObject(data)) {
    throw new SchemaValidationError('Offers response must be a JSON object.', {
      flow: 'offers',
      details: ['Root payload is not an object']
    });
  }

  if (!Array.isArray(data.offers)) {
    throw new SchemaValidationError('Offers response must contain an "offers" array.', {
      flow: 'offers',
      details: ['Missing or non-array "offers" field']
    });
  }

  const errors = [];
  const offers = data.offers
    .map((offer, idx) => {
      if (!isPlainObject(offer)) {
        errors.push(`offers[${idx}] is not an object`);
        return null;
      }

      const title = asString(offer.title);
      const copyMarathi = asString(offer.copy_marathi);
      const copyHindi = asString(offer.copy_hindi);
      if (!title) errors.push(`offers[${idx}].title is required`);
      if (!copyMarathi && !copyHindi) {
        errors.push(`offers[${idx}] requires Marathi or Hindi promotional copy`);
      }

      return {
        offer_id: toSlug(offer.offer_id || title, 'offer', idx),
        slot_id: toSlug(offer.slot_id || offer.slot_label, 'slot', idx),
        slot_label: asString(offer.slot_label, 'General Slot'),
        target_products: asStringArray(offer.target_products),
        offer_type: asEnum(offer.offer_type, OFFER_TYPES, 'combo'),
        title: title || `Offer ${idx + 1}`,
        mechanic: asString(offer.mechanic),
        copy_marathi: copyMarathi,
        copy_hindi: copyHindi,
        copy_english: asString(offer.copy_english),
        goal: asString(offer.goal),
        reasoning: asString(offer.reasoning)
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
    offers,
    general_tips: asStringArray(data.general_tips)
  };
}

/**
 * Validate and normalize Update flow JSON output.
 * @param {unknown} data
 */
export function validateUpdateResponse(data) {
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

  const errors = [];
  const suggested_changes = data.suggested_changes
    .map((change, idx) => {
      if (!isPlainObject(change)) {
        errors.push(`suggested_changes[${idx}] is not an object`);
        return null;
      }

      const productName = asString(change.product_name || change.item);
      if (!productName) {
        errors.push(`suggested_changes[${idx}].product_name is required`);
      }

      const prevQty = asNullableNumber(change.previous_quantity);
      const nextQty = asNullableNumber(change.suggested_quantity);
      let delta = asNullableNumber(change.delta);
      if (delta === null && prevQty !== null && nextQty !== null) {
        delta = Number((nextQty - prevQty).toFixed(2));
      }

      return {
        slot_id: toSlug(change.slot_id, 'all_slots', idx),
        product_name: productName || `Item ${idx + 1}`,
        previous_quantity: prevQty,
        suggested_quantity: nextQty,
        delta,
        unit: asString(change.unit, 'units'),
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

  return {
    detected_language: asEnum(data.detected_language, DETECTED_LANGUAGES, 'unknown'),
    feedback_transcript: normalizeTranscript(data.feedback_transcript),
    feedback_highlights: asStringArray(data.feedback_highlights),
    suggested_changes,
    updated_plan_summary: asString(data.updated_plan_summary),
    localized_reply: asString(data.localized_reply),
    vendor_overrides_preserved:
      typeof data.vendor_overrides_preserved === 'boolean' ? data.vendor_overrides_preserved : true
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
export function validateResponse(flow, data) {
  const validator = VALIDATORS[flow];
  if (!validator) {
    throw new SchemaValidationError(`Unknown schema flow: "${flow}"`, {
      flow,
      details: [`Supported flows: ${Object.keys(VALIDATORS).join(', ')}`]
    });
  }
  return validator(data);
}
