const path = require('path');
const fs = require('fs');
const { getState, updateState, appendStepLog } = require('./state');

const RUSH_PROFILES_PATH = path.join(__dirname, 'data', 'rush_profiles.json');
const TIMETABLE_PATH = path.join(__dirname, 'data', 'pink_line_timetable.json');

class AppError extends Error {
  constructor(statusCode, code, message, details = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function loadJsonFile(filePath, fallback) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return raw.trim() ? JSON.parse(raw) : fallback;
  } catch (err) {
    return fallback;
  }
}

function getGeminiModule() {
  try {
    // Dynamically require so an empty src/gemini.js never crashes startup.
    const mod = require('./gemini');
    return mod && typeof mod === 'object' ? mod : {};
  } catch (err) {
    if (err.code !== 'MODULE_NOT_FOUND') {
      console.warn('[tools] Failed to load src/gemini.js:', err.message);
    }
    return {};
  }
}

function shouldFallbackOnGeminiError() {
  return process.env.GEMINI_FALLBACK_ON_ERROR === 'true';
}

async function invokeGeminiOrFallback(fnName, payload, fallbackFn) {
  const gemini = getGeminiModule();
  const fn = gemini && typeof gemini[fnName] === 'function' ? gemini[fnName] : null;

  if (!fn) {
    const result = await fallbackFn();
    return { result, gemini_mode: 'fallback_stub' };
  }

  try {
    const result = await fn(payload);
    return { result, gemini_mode: 'gemini_live' };
  } catch (err) {
    if (shouldFallbackOnGeminiError()) {
      const result = await fallbackFn();
      return {
        result,
        gemini_mode: 'fallback_after_error',
        gemini_error: err.message,
      };
    }
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(
      err.statusCode || 502,
      err.code || 'GEMINI_ERROR',
      `Gemini integration error in ${fnName}: ${err.message}`,
      err.details || null
    );
  }
}

function resolveStallType(inputType, rushProfilesData) {
  const raw = String(inputType || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const profiles = (rushProfilesData && rushProfilesData.profiles) || {};
  const aliases = (rushProfilesData && rushProfilesData.aliases) || {};

  if (raw && profiles[raw]) {
    return raw;
  }
  if (raw && aliases[raw] && profiles[aliases[raw]]) {
    return aliases[raw];
  }
  return profiles.general ? 'general' : Object.keys(profiles)[0] || 'general';
}

function normalizeCatalogItems(items) {
  if (!Array.isArray(items)) {
    return [];
  }
  return items
    .filter((item) => item && (item.name || item.item || item.title))
    .map((item, idx) => {
      const name = String(item.name || item.item || item.title).trim();
      const price = item.price_estimate ?? item.price ?? item.unit_price ?? null;
      const stock = item.current_stock_estimate ?? item.stock ?? item.quantity ?? null;
      return {
        id: item.id || `item-${idx + 1}`,
        name,
        category: item.category ? String(item.category).trim() : 'general',
        unit: item.unit ? String(item.unit).trim() : 'unit',
        price_estimate: typeof price === 'number' && !Number.isNaN(price) ? price : null,
        current_stock_estimate: typeof stock === 'number' && !Number.isNaN(stock) ? stock : null,
        notes: item.notes ? String(item.notes).trim() : undefined,
        is_estimate: true,
      };
    });
}

function ensureSlotsAreEstimates(slots) {
  if (!Array.isArray(slots)) {
    return [];
  }
  return slots.map((slot) => ({
    ...slot,
    is_estimate: true,
  }));
}

function computeBusyWindow(slots) {
  if (!Array.isArray(slots) || slots.length === 0) {
    return {
      primary_window: '17:30-20:30',
      secondary_window: '08:00-10:30',
      label: 'Estimated Metro Peak Rush',
      is_estimate: true,
    };
  }

  const ranked = [...slots].sort((a, b) => {
    const scoreA = Number(a.estimated_footfall_index ?? a.demand_multiplier ?? 0);
    const scoreB = Number(b.estimated_footfall_index ?? b.demand_multiplier ?? 0);
    return scoreB - scoreA;
  });

  const primary = ranked[0];
  const secondary = ranked[1] || null;
  return {
    primary_window: primary.window || primary.slot || '17:30-20:30',
    secondary_window: secondary ? (secondary.window || secondary.slot || null) : null,
    label: secondary
      ? `${primary.label || 'Primary Peak'} & ${secondary.label || 'Secondary Peak'}`
      : primary.label || 'Primary Peak',
    is_estimate: true,
  };
}

function parseCatalogFromText(text) {
  const cleaned = String(text || '').trim();
  if (!cleaned) {
    return [];
  }
  const parts = cleaned
    .split(/[,;\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  return parts.map((part, idx) => {
    const priceMatch = part.match(/(?:rs\.?|inr|₹)\s*(\d+)/i) || part.match(/(\d+)\s*(?:rs|rupees)/i);
    const qtyMatch = part.match(/(\d+)\s*(?:pcs|pieces|cups|plates|kg|units|packets)/i);
    const name = part
      .replace(/(?:rs\.?|inr|₹)\s*\d+/gi, '')
      .replace(/\d+\s*(?:rs|rupees|pcs|pieces|cups|plates|kg|units|packets)/gi, '')
      .trim();

    return {
      id: `item-${idx + 1}`,
      name: name || `Item ${idx + 1}`,
      category: 'stall_item',
      unit: 'unit',
      price_estimate: priceMatch ? Number(priceMatch[1]) : 20,
      current_stock_estimate: qtyMatch ? Number(qtyMatch[1]) : 30,
      is_estimate: true,
    };
  });
}

function buildFallbackCatalog({ voiceText, stallType, hasPhoto, hasAudio }) {
  const parsed = parseCatalogFromText(voiceText);
  const catalog = parsed.length > 0
    ? parsed
    : [
        {
          id: 'item-1',
          name: 'Masala Chai',
          category: 'beverage',
          unit: 'cup',
          price_estimate: 15,
          current_stock_estimate: 80,
          is_estimate: true,
        },
        {
          id: 'item-2',
          name: 'Samosa',
          category: 'snack',
          unit: 'piece',
          price_estimate: 20,
          current_stock_estimate: 50,
          is_estimate: true,
        },
      ];

  const transcript = voiceText
    ? String(voiceText).trim()
    : hasAudio
      ? 'Audio received; fallback stub cannot transcribe raw audio without Developer A Gemini module.'
      : hasPhoto
        ? 'Photo received; fallback stub inferred sample items because Developer A Gemini module is not yet active.'
        : 'Fallback sample catalog.';

  return {
    catalog,
    transcript,
    stall_type: stallType || 'tea_snacks',
    is_estimate: true,
  };
}

function buildFallbackStockPlan({ catalog, stall_type, rush_profile, rush_source, vendor_busy_window }) {
  const slots = Array.isArray(rush_profile && rush_profile.slots) ? rush_profile.slots : [];
  const time_blocks = slots.map((slot) => {
    const multiplier = Number(slot.demand_multiplier || 1);
    const recommended_stock = catalog.map((item) => {
      const base = Number(item.current_stock_estimate || 30);
      const qty = Math.max(5, Math.round((base / Math.max(1, slots.length)) * multiplier * 1.4));
      return {
        item_id: item.id,
        item: item.name,
        unit: item.unit || 'unit',
        recommended_qty_estimate: qty,
        is_estimate: true,
      };
    });

    return {
      window: slot.window,
      label: slot.label,
      rush_level: slot.rush_level,
      estimated_customers: Math.round(Number(slot.estimated_customers_per_hour || 20) * 2),
      demand_multiplier: multiplier,
      is_estimate: true,
      recommended_stock,
      prep_note: slot.notes || 'Prepare stock ahead of rush window.',
    };
  });

  return {
    stall_type,
    rush_source,
    vendor_busy_window,
    is_estimate: true,
    estimate_disclaimer: 'All customer counts and stock quantities are estimates.',
    time_blocks,
  };
}

function buildFallbackOffers({ plan, vendor_language, stall_type }) {
  const lang = String(vendor_language || 'English').trim();
  const isHindi = /^(hi|hindi|hinglish)$/i.test(lang);
  const busyWindow = (plan && plan.vendor_busy_window && plan.vendor_busy_window.primary_window) || '17:30-20:30';
  const firstBlock = Array.isArray(plan && plan.time_blocks) && plan.time_blocks[0];
  const topItem = firstBlock && Array.isArray(firstBlock.recommended_stock) && firstBlock.recommended_stock[0]
    ? firstBlock.recommended_stock[0].item
    : 'Special Stall Combo';

  return {
    vendor_language: lang,
    stall_type: stall_type || (plan && plan.stall_type) || 'general',
    is_estimate: true,
    promotions: [
      {
        title: isHindi ? 'मेट्रो रश स्पेशल कॉम्बो' : 'Metro Rush Quick Combo',
        target_window: busyWindow,
        copy: isHindi
          ? `मेट्रो से उतरते ही तुरंत पाएं ताज़ा ${topItem}! तेज़ सर्विस और खास कॉम्बो ऑफर सिर्फ शाम ${busyWindow} तक।`
          : `Fresh ${topItem} ready right outside the metro exit! Grab our fast commuter combo during ${busyWindow}.`,
        expected_uplift_estimate: '10-15% faster queue conversion (estimate)',
        is_estimate: true,
      },
      {
        title: isHindi ? 'ऑफ-पीक बचत ऑफर' : 'Midday Value Saver',
        target_window: '13:00-16:00',
        copy: isHindi
          ? `दोपहर ${topItem} के साथ अतिरिक्त बचत — ताज़ा और किफायती स्नैक!`
          : `Afternoon saver deal on ${topItem} to keep midday stock moving smoothly.`,
        expected_uplift_estimate: '8-12% off-peak volume lift (estimate)',
        is_estimate: true,
      },
    ],
  };
}

function buildFallbackUpdatedPlan({ feedbackText, plan }) {
  const feedback = String(feedbackText || '').trim();
  const lower = feedback.toLowerCase();
  let factor = 1.0;
  let adjustmentReason = 'Applied minor balancing adjustment based on vendor feedback.';

  if (/(leftover|left over|extra|unsold|wasted|slow|rain|less|decrease|bacha)/i.test(lower)) {
    factor = 0.85;
    adjustmentReason = 'Reduced estimated stock quantities by ~15% due to reported leftovers/slower demand.';
  } else if (/(sold out|finished|shortage|more|increase|high|rush|khatam|jyada)/i.test(lower)) {
    factor = 1.2;
    adjustmentReason = 'Increased estimated stock quantities by ~20% due to reported sell-out / higher rush.';
  }

  const nextPlan = JSON.parse(JSON.stringify(plan));
  if (Array.isArray(nextPlan.time_blocks)) {
    nextPlan.time_blocks = nextPlan.time_blocks.map((block) => ({
      ...block,
      is_estimate: true,
      recommended_stock: Array.isArray(block.recommended_stock)
        ? block.recommended_stock.map((entry) => ({
            ...entry,
            recommended_qty_estimate: Math.max(
              1,
              Math.round(Number(entry.recommended_qty_estimate || 10) * factor)
            ),
            is_estimate: true,
          }))
        : [],
    }));
  }
  nextPlan.is_estimate = true;
  nextPlan.last_feedback_applied = feedback || 'Voice feedback processed';

  return {
    plan: nextPlan,
    feedback_transcript: feedback || 'Audio feedback received (fallback stub).',
    changes_summary: adjustmentReason,
    is_estimate: true,
  };
}

/**
 * 1. save_catalog
 * Coordinates photo + voice input with Gemini catalog extraction and saves to state.
 */
async function save_catalog({
  photoBuffer = null,
  photoMimeType = null,
  audioBuffer = null,
  audioMimeType = null,
  voiceText = '',
  catalog: providedCatalog = null,
  stallType = null,
  vendorLanguage = 'English',
  stationName = null,
} = {}) {
  const hasPhoto = Boolean(photoBuffer);
  const hasAudio = Boolean(audioBuffer);
  const hasVoiceText = Boolean(voiceText && String(voiceText).trim());
  const hasProvidedCatalog = Array.isArray(providedCatalog) && providedCatalog.length > 0;

  if (!hasPhoto && !hasAudio && !hasVoiceText && !hasProvidedCatalog) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Provide at least a stall photograph, voice audio, voice_text/transcript, or catalog items.'
    );
  }

  let result;
  let gemini_mode = 'direct_input';

  if (hasProvidedCatalog && !hasPhoto && !hasAudio) {
    result = {
      catalog: normalizeCatalogItems(providedCatalog),
      transcript: hasVoiceText ? String(voiceText).trim() : '',
      stall_type: stallType || getState().stall_type || 'general',
    };
  } else {
    const invoked = await invokeGeminiOrFallback(
      'extractCatalog',
      {
        photoBuffer,
        photoMimeType,
        audioBuffer,
        audioMimeType,
        voiceText: hasVoiceText ? String(voiceText).trim() : '',
        stallType,
        vendorLanguage,
        stationName,
      },
      () => buildFallbackCatalog({ voiceText, stallType, hasPhoto, hasAudio })
    );
    result = invoked.result;
    gemini_mode = invoked.gemini_mode;
  }

  const normalizedCatalog = normalizeCatalogItems(result.catalog || []);
  const rushProfilesData = loadJsonFile(RUSH_PROFILES_PATH, { profiles: {}, aliases: {} });
  const resolvedStallType = resolveStallType(
    stallType || result.stall_type || getState().stall_type,
    rushProfilesData
  );
  const transcript = String(result.transcript ?? voiceText ?? '').trim();

  updateState({
    catalog: normalizedCatalog,
    stall_type: resolvedStallType,
  });

  appendStepLog('save_catalog', `Saved ${normalizedCatalog.length} catalog item(s) for stall_type="${resolvedStallType}".`, {
    item_count: normalizedCatalog.length,
    stall_type: resolvedStallType,
    has_photo: hasPhoto,
    has_audio: hasAudio,
    has_transcript: Boolean(transcript),
    gemini_mode,
  });

  return {
    catalog: normalizedCatalog,
    transcript,
    stall_type: resolvedStallType,
    vendor_language: vendorLanguage,
    gemini_mode,
    is_estimate: true,
    step_log: getState().step_log,
  };
}

/**
 * 2. get_rush_profile
 * Resolves demand rush profile from Pink Line timetable (if reliable) or fallback rush_profiles.json.
 */
async function get_rush_profile({ stallType = null, stationName = null, rushProfile = null } = {}) {
  const rushProfilesData = loadJsonFile(RUSH_PROFILES_PATH, { profiles: {}, aliases: {} });
  const timetableData = loadJsonFile(TIMETABLE_PATH, {
    reliable_station_timetable_available: false,
    stations: [],
  });

  const resolvedStallType = resolveStallType(
    stallType || getState().stall_type || 'general',
    rushProfilesData
  );

  let selectedProfile = null;
  let rush_source = 'fallback_rush_profile';

  if (rushProfile && (Array.isArray(rushProfile) || Array.isArray(rushProfile.slots))) {
    const customSlots = Array.isArray(rushProfile) ? rushProfile : rushProfile.slots;
    selectedProfile = {
      display_name: rushProfile.display_name || `Custom Profile (${resolvedStallType})`,
      is_estimate: true,
      peak_windows: rushProfile.peak_windows || undefined,
      slots: ensureSlotsAreEstimates(customSlots),
    };
    rush_source = 'custom_input_estimate';
  } else {
    const stations = Array.isArray(timetableData.stations) ? timetableData.stations : [];
    const matchedStation =
      timetableData.reliable_station_timetable_available === true && stationName
        ? stations.find(
            (s) => String(s.name || '').toLowerCase() === String(stationName).trim().toLowerCase()
          )
        : null;

    const fallbackProfile =
      (rushProfilesData.profiles && rushProfilesData.profiles[resolvedStallType]) ||
      (rushProfilesData.profiles && rushProfilesData.profiles.general) ||
      { display_name: resolvedStallType, is_estimate: true, slots: [] };

    if (matchedStation && Array.isArray(matchedStation.slots)) {
      selectedProfile = {
        display_name: `${fallbackProfile.display_name} @ ${matchedStation.name}`,
        station: matchedStation.name,
        is_estimate: true,
        slots: ensureSlotsAreEstimates(matchedStation.slots),
      };
      rush_source = 'pink_line_timetable';
    } else {
      selectedProfile = {
        ...fallbackProfile,
        is_estimate: true,
        slots: ensureSlotsAreEstimates(fallbackProfile.slots),
      };
      rush_source = 'fallback_rush_profile';
    }
  }

  const vendor_busy_window = computeBusyWindow(selectedProfile.slots);

  updateState({
    stall_type: resolvedStallType,
    rush_source,
    vendor_busy_window,
  });

  appendStepLog(
    'get_rush_profile',
    `Loaded ${rush_source} for stall_type="${resolvedStallType}"; primary busy window=${vendor_busy_window.primary_window} (estimate).`,
    {
      stall_type: resolvedStallType,
      rush_source,
      station_name: stationName || null,
      primary_busy_window: vendor_busy_window.primary_window,
    }
  );

  return {
    stall_type: resolvedStallType,
    rush_source,
    vendor_busy_window,
    rush_profile: selectedProfile,
    metro_reference: timetableData.general_operational_estimates || null,
    is_estimate: true,
    step_log: getState().step_log,
  };
}

/**
 * Generates time-based demand and stock plan using get_rush_profile + Gemini integration.
 */
async function generate_stock_plan({
  catalog = null,
  stallType = null,
  rushProfile = null,
  stationName = null,
} = {}) {
  const currentState = getState();
  const effectiveCatalog = Array.isArray(catalog) && catalog.length > 0
    ? normalizeCatalogItems(catalog)
    : currentState.catalog;

  if (!Array.isArray(effectiveCatalog) || effectiveCatalog.length === 0) {
    throw new AppError(
      400,
      'MISSING_CATALOG',
      'Product catalog is required to generate a stock plan. Call POST /catalog first or provide catalog in request body.'
    );
  }

  const rushInfo = await get_rush_profile({
    stallType: stallType || currentState.stall_type,
    stationName,
    rushProfile,
  });

  const { result: generatedPlan, gemini_mode } = await invokeGeminiOrFallback(
    'generateStockPlan',
    {
      catalog: effectiveCatalog,
      stall_type: rushInfo.stall_type,
      rush_profile: rushInfo.rush_profile,
      rush_source: rushInfo.rush_source,
      vendor_busy_window: rushInfo.vendor_busy_window,
      station_name: stationName || null,
    },
    () =>
      buildFallbackStockPlan({
        catalog: effectiveCatalog,
        stall_type: rushInfo.stall_type,
        rush_profile: rushInfo.rush_profile,
        rush_source: rushInfo.rush_source,
        vendor_busy_window: rushInfo.vendor_busy_window,
      })
  );

  const normalizedPlan = {
    ...generatedPlan,
    stall_type: generatedPlan.stall_type || rushInfo.stall_type,
    rush_source: generatedPlan.rush_source || rushInfo.rush_source,
    vendor_busy_window: generatedPlan.vendor_busy_window || rushInfo.vendor_busy_window,
    is_estimate: true,
  };

  updateState({
    catalog: effectiveCatalog,
    plan: normalizedPlan,
  });

  const blockCount = Array.isArray(normalizedPlan.time_blocks) ? normalizedPlan.time_blocks.length : 0;
  appendStepLog(
    'generate_plan',
    `Generated time-based stock plan with ${blockCount} time block(s) using ${rushInfo.rush_source}.`,
    {
      stall_type: normalizedPlan.stall_type,
      rush_source: normalizedPlan.rush_source,
      block_count: blockCount,
      gemini_mode,
    }
  );

  return {
    plan: normalizedPlan,
    stall_type: normalizedPlan.stall_type,
    rush_source: normalizedPlan.rush_source,
    vendor_busy_window: normalizedPlan.vendor_busy_window,
    rush_profile: rushInfo.rush_profile,
    gemini_mode,
    is_estimate: true,
    step_log: getState().step_log,
  };
}

/**
 * 3. create_offer
 * Generates localized promotional offers and vendor copy from the stock plan.
 */
async function create_offer({
  plan = null,
  vendorLanguage = 'English',
  catalog = null,
  stallType = null,
} = {}) {
  const currentState = getState();
  const effectivePlan = plan || currentState.plan;

  if (!effectivePlan || typeof effectivePlan !== 'object') {
    throw new AppError(
      400,
      'MISSING_PLAN',
      'Stock plan is required to create offers. Call POST /plan first or provide plan in request body.'
    );
  }

  const effectiveCatalog = Array.isArray(catalog) && catalog.length > 0
    ? normalizeCatalogItems(catalog)
    : currentState.catalog;
  const effectiveStallType = stallType || effectivePlan.stall_type || currentState.stall_type || 'general';
  const lang = String(vendorLanguage || 'English').trim() || 'English';

  const { result: offersResult, gemini_mode } = await invokeGeminiOrFallback(
    'generateOffers',
    {
      plan: effectivePlan,
      vendor_language: lang,
      catalog: effectiveCatalog,
      stall_type: effectiveStallType,
      vendor_busy_window: effectivePlan.vendor_busy_window || currentState.vendor_busy_window,
    },
    () =>
      buildFallbackOffers({
        plan: effectivePlan,
        vendor_language: lang,
        stall_type: effectiveStallType,
      })
  );

  const normalizedOffers = {
    ...offersResult,
    vendor_language: offersResult.vendor_language || lang,
    is_estimate: true,
  };

  updateState({
    plan: effectivePlan,
    offers: normalizedOffers,
  });

  const promoCount = Array.isArray(normalizedOffers.promotions) ? normalizedOffers.promotions.length : 0;
  appendStepLog(
    'create_offer',
    `Created ${promoCount} promotional offer(s) in "${normalizedOffers.vendor_language}".`,
    {
      vendor_language: normalizedOffers.vendor_language,
      promotion_count: promoCount,
      gemini_mode,
    }
  );

  return {
    offers: normalizedOffers,
    vendor_language: normalizedOffers.vendor_language,
    gemini_mode,
    is_estimate: true,
    step_log: getState().step_log,
  };
}

/**
 * 4. update_plan
 * Applies day-end voice/text feedback to adjust the existing stock plan.
 */
async function update_plan({
  audioBuffer = null,
  audioMimeType = null,
  feedbackText = '',
  plan = null,
  vendorLanguage = 'English',
} = {}) {
  const currentState = getState();
  const effectivePlan = plan || currentState.plan;

  if (!effectivePlan || typeof effectivePlan !== 'object') {
    throw new AppError(
      400,
      'MISSING_PLAN',
      'An existing plan is required to update. Call POST /plan first or provide plan in request body.'
    );
  }

  const hasAudio = Boolean(audioBuffer);
  const hasFeedbackText = Boolean(feedbackText && String(feedbackText).trim());

  if (!hasAudio && !hasFeedbackText) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Provide day-end voice audio or feedback_text/transcript to update the plan.'
    );
  }

  const { result: updateResult, gemini_mode } = await invokeGeminiOrFallback(
    'updatePlan',
    {
      audioBuffer,
      audioMimeType,
      feedbackText: hasFeedbackText ? String(feedbackText).trim() : '',
      plan: effectivePlan,
      catalog: currentState.catalog,
      stall_type: effectivePlan.stall_type || currentState.stall_type,
      vendor_language: vendorLanguage,
    },
    () => buildFallbackUpdatedPlan({ feedbackText, plan: effectivePlan })
  );

  const updatedPlan = {
    ...(updateResult.plan || updateResult),
    is_estimate: true,
  };
  const feedback_transcript = String(
    updateResult.feedback_transcript ?? feedbackText ?? ''
  ).trim();
  const changes_summary = String(
    updateResult.changes_summary || 'Updated plan based on day-end vendor feedback.'
  ).trim();

  updateState({
    plan: updatedPlan,
    vendor_busy_window: updatedPlan.vendor_busy_window || currentState.vendor_busy_window,
  });

  appendStepLog('update_plan', `Updated stock plan from day-end feedback: ${changes_summary}`, {
    has_audio: hasAudio,
    has_feedback_text: hasFeedbackText,
    changes_summary,
    gemini_mode,
  });

  return {
    plan: updatedPlan,
    feedback_transcript,
    changes_summary,
    gemini_mode,
    is_estimate: true,
    step_log: getState().step_log,
  };
}

module.exports = {
  AppError,
  save_catalog,
  get_rush_profile,
  generate_stock_plan,
  create_offer,
  update_plan,
};
