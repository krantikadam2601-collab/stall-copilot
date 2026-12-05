const fs = require('fs');
const path = require('path');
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
  } catch {
    return fallback;
  }
}

function getGeminiModule() {
  try {
    const mod = require('./gemini');
    return mod && typeof mod === 'object' ? mod : {};
  } catch (err) {
    if (err.code !== 'MODULE_NOT_FOUND') {
      console.warn('[tools] Failed to load src/gemini.js:', err.message);
    }
    return {};
  }
}

function resolveGeminiFn(gemini, candidateNames) {
  for (const name of candidateNames) {
    if (gemini && typeof gemini[name] === 'function') {
      return { fn: gemini[name], name };
    }
  }
  return { fn: null, name: null };
}

function shouldFallbackOnGeminiError() {
  return process.env.GEMINI_FALLBACK_ON_ERROR === 'true';
}

async function invokeGeminiOrFallback(candidateNames, payload, fallbackFn) {
  const gemini = getGeminiModule();
  const { fn, name } = resolveGeminiFn(gemini, candidateNames);

  if (!fn) {
    const result = await fallbackFn();
    return { result, gemini_mode: 'fallback_stub_gemini_unmerged', gemini_fn: null };
  }

  try {
    const result = await fn(payload);
    return { result, gemini_mode: 'gemini_live', gemini_fn: name };
  } catch (err) {
    if (shouldFallbackOnGeminiError()) {
      const result = await fallbackFn();
      return {
        result,
        gemini_mode: 'fallback_after_error',
        gemini_fn: name,
        gemini_error: err.message,
      };
    }
    if (err instanceof AppError) {
      throw err;
    }
    if (typeof gemini.toHttpErrorResponse === 'function') {
      const mapped = gemini.toHttpErrorResponse(err);
      throw new AppError(
        mapped.statusCode || 502,
        mapped.body?.error?.code || 'GEMINI_ERROR',
        mapped.body?.error?.message || `Gemini error in ${name}`,
        mapped.body?.error?.details ?? null
      );
    }
    throw new AppError(
      err.statusCode || err.status || 502,
      err.code || 'GEMINI_ERROR',
      `Gemini integration error in ${name}: ${err.message}`,
      err.details || null
    );
  }
}

function resolveStallType(inputType, rushProfilesData) {
  const raw = String(inputType || '')
    .trim()
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[\s-]+/g, '_');
  const profiles = (rushProfilesData && rushProfilesData.profiles) || {};
  const aliases = (rushProfilesData && rushProfilesData.aliases) || {};

  if (raw && profiles[raw]) {
    return raw;
  }
  if (raw && aliases[raw] && profiles[aliases[raw]]) {
    return aliases[raw];
  }
  for (const [aliasKey, target] of Object.entries(aliases)) {
    const normalizedAlias = aliasKey.replace(/&/g, 'and');
    if (raw && raw.includes(normalizedAlias) && profiles[target]) {
      return target;
    }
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
      const rawPrice =
        item.price_estimate ?? item.unit_price_inr ?? item.price_inr ?? item.price ?? null;
      const rawStock =
        item.current_stock_estimate ??
        item.estimated_quantity ??
        item.est_stock ??
        item.stock ??
        item.quantity ??
        null;
      const numericPrice =
        rawPrice !== null && rawPrice !== '' && !Number.isNaN(Number(rawPrice))
          ? Number(rawPrice)
          : null;
      const numericStock =
        rawStock !== null && rawStock !== '' && !Number.isNaN(Number(rawStock))
          ? Number(rawStock)
          : null;
      const quantitySource = item.quantity_source || 'unknown';
      const isEstimate =
        typeof item.is_estimate === 'boolean'
          ? item.is_estimate
          : quantitySource !== 'vendor_voice';

      return {
        id: item.id || `item-${idx + 1}`,
        name,
        local_name: item.local_name ? String(item.local_name).trim() : '',
        category: item.category ? String(item.category).trim() : 'general',
        unit: item.unit ? String(item.unit).trim() : 'unit',
        price_estimate: numericPrice,
        price_inr: numericPrice,
        current_stock_estimate: numericStock,
        est_stock: numericStock,
        quantity_source: quantitySource,
        is_estimate: isEstimate,
        confidence: item.confidence || 'medium',
        notes: item.notes ? String(item.notes).trim() : '',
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

function toFrontendSlots(timeBlocks) {
  if (!Array.isArray(timeBlocks)) {
    return [];
  }
  return timeBlocks.map((block) => {
    const rush = String(block.rush_level || block.intensity || '').toLowerCase();
    const intensity = rush === 'peak' || rush === 'high' || rush === 'busy' ? 'busy' : 'slow';
    const recs = Array.isArray(block.recommended_stock)
      ? block.recommended_stock
      : Array.isArray(block.stock)
        ? block.stock
        : [];

    return {
      time: block.window || block.time || '08:00-10:30',
      label: block.label || 'Time Slot',
      intensity,
      is_estimate: true,
      stock: recs.map((r) => ({
        item: r.item || r.product_name || 'Item',
        qty: Number(r.recommended_qty_estimate ?? r.recommended_quantity ?? r.qty ?? 0),
        unit: r.unit || 'unit',
        is_estimate: typeof r.is_estimate === 'boolean' ? r.is_estimate : true,
      })),
      action: block.prep_note || block.action || 'Adjust batch preparation based on commuter rush.',
    };
  });
}

function ensurePlanHasTimeBlocks(plan) {
  if (!plan || typeof plan !== 'object') {
    return null;
  }
  if (Array.isArray(plan.time_blocks) && plan.time_blocks.length > 0) {
    return plan;
  }
  if (!Array.isArray(plan.slots) || plan.slots.length === 0) {
    return plan;
  }

  const time_blocks = plan.slots.map((slot, idx) => {
    const rush_level = slot.intensity === 'busy' ? 'peak' : 'low';
    const recommended_stock = Array.isArray(slot.stock)
      ? slot.stock.map((s, sIdx) => ({
          item_id: `item-${sIdx + 1}`,
          item: s.item || s.product_name || `Item ${sIdx + 1}`,
          unit: s.unit || 'unit',
          recommended_qty_estimate: Number(s.qty ?? s.recommended_qty_estimate ?? 0),
          action: rush_level === 'peak' ? 'prep_high' : 'prep_light',
          is_estimate: true,
          reasoning: slot.action || 'Planning estimate from vendor schedule.',
        }))
      : [];

    return {
      window: slot.time || slot.window || `slot-${idx + 1}`,
      label: slot.label || `Slot ${idx + 1}`,
      rush_level,
      estimated_customers: rush_level === 'peak' ? 120 : 40,
      demand_multiplier: rush_level === 'peak' ? 1.8 : 0.8,
      is_estimate: true,
      recommended_stock,
      prep_note: slot.action || '',
    };
  });

  return {
    ...plan,
    time_blocks,
  };
}

function computeBusyWindow(slots, vendorBusyWindow) {
  if (vendorBusyWindow && String(vendorBusyWindow).trim()) {
    return String(vendorBusyWindow).trim();
  }
  if (!Array.isArray(slots) || slots.length === 0) {
    return '17:30-20:30';
  }
  const ranked = [...slots].sort((a, b) => {
    const scoreA = Number(a.estimated_footfall_index ?? a.demand_multiplier ?? 0);
    const scoreB = Number(b.estimated_footfall_index ?? b.demand_multiplier ?? 0);
    return scoreB - scoreA;
  });
  return ranked[0].window || ranked[0].slot || '17:30-20:30';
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
    const priceMatch = part.match(/(?:rs\.?|inr|₹)\s*(\d+)/i) || part.match(/(\d+)\s*(?:rs|rupees|रुपये)/i);
    const qtyMatch = part.match(/(\d+)\s*(?:pcs|pieces|cups|plates|kg|units|packets)/i);
    const name = part
      .replace(/(?:rs\.?|inr|₹)\s*\d+/gi, '')
      .replace(/\d+\s*(?:rs|rupees|रुपये|pcs|pieces|cups|plates|kg|units|packets)/gi, '')
      .trim();

    return {
      id: `item-${idx + 1}`,
      name: name || `Item ${idx + 1}`,
      local_name: '',
      category: 'stall_item',
      unit: 'unit',
      price_estimate: priceMatch ? Number(priceMatch[1]) : 20,
      current_stock_estimate: qtyMatch ? Number(qtyMatch[1]) : 30,
      quantity_source: priceMatch || qtyMatch ? 'vendor_voice' : 'visual_estimate',
      is_estimate: !(priceMatch || qtyMatch),
      confidence: 'medium',
      notes: 'Parsed via backend structural fallback (src/gemini.js not yet merged).',
    };
  });
}

function buildFallbackCatalog({ voiceText, stallType, hasPhoto, hasAudio, vendorLanguage }) {
  const parsed = parseCatalogFromText(voiceText);
  const catalog =
    parsed.length > 0
      ? parsed
      : [
          {
            id: 'item-1',
            name: 'Masala Chai',
            local_name: 'मसाला चहा',
            category: 'beverage',
            unit: 'cup',
            price_estimate: 15,
            current_stock_estimate: 80,
            quantity_source: 'visual_estimate',
            is_estimate: true,
            confidence: 'medium',
            notes: 'Structural fallback while Gemini module is unmerged.',
          },
          {
            id: 'item-2',
            name: 'Samosa',
            local_name: 'समोसा',
            category: 'snack',
            unit: 'piece',
            price_estimate: 20,
            current_stock_estimate: 50,
            quantity_source: 'visual_estimate',
            is_estimate: true,
            confidence: 'medium',
            notes: 'Structural fallback while Gemini module is unmerged.',
          },
        ];

  const transcript = voiceText
    ? String(voiceText).trim()
    : hasAudio
      ? 'Audio received; connect src/gemini.js for live transcription.'
      : hasPhoto
        ? 'Photo received; connect src/gemini.js for live visual extraction.'
        : 'Catalog saved.';

  return {
    detected_language: vendorLanguage || 'unknown',
    transcript,
    transcript_details: {
      raw: transcript,
      editable_text: transcript,
      english_summary: transcript,
    },
    stall_type: stallType || 'tea_snacks',
    catalog,
    vendor_corrections_applied: [],
    warnings: ['src/gemini.js is not yet merged on this branch; using structural fallback.'],
  };
}

function buildFallbackStockPlan({ catalog, stall_type, rush_profile, rush_source, vendor_busy_window }) {
  const slots = Array.isArray(rush_profile && rush_profile.slots) ? rush_profile.slots : [];
  const time_blocks = slots.map((slot) => {
    const multiplier = Number(slot.demand_multiplier || 1);
    const recommended_stock = catalog.map((item) => {
      const base = Number(item.current_stock_estimate ?? item.est_stock ?? 30);
      const qty = Math.max(5, Math.round((base / Math.max(1, slots.length)) * multiplier * 1.4));
      return {
        item_id: item.id,
        item: item.name,
        unit: item.unit || 'unit',
        recommended_qty_estimate: qty,
        action: slot.rush_level === 'peak' || slot.rush_level === 'high' ? 'prep_high' : 'prep_light',
        is_estimate: true,
        reasoning: `Estimated ${multiplier}x demand multiplier for ${slot.label}.`,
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
      prep_note:
        vendor_busy_window && slot.window === vendor_busy_window
          ? `Vendor-highlighted busy window (${vendor_busy_window}). ${slot.notes || ''}`.trim()
          : slot.notes || 'Prepare stock ahead of rush window.',
    };
  });

  return {
    stall_type,
    rush_source,
    vendor_busy_window,
    is_estimate: true,
    estimate_disclaimer: 'All customer counts and stock quantities are planning estimates.',
    time_blocks,
    summary: {
      top_priority_items: catalog.slice(0, 3).map((c) => c.name),
      prep_notes: ['Batch-prepare perishable snacks shortly before peak windows (estimate).'],
      localized_summary: 'Fallback stock plan generated from metro stall rush profile.',
    },
  };
}

function buildFallbackOffers({ plan, vendor_language, stall_type }) {
  const firstBlock = Array.isArray(plan && plan.time_blocks) && plan.time_blocks[0];
  const peakBlock =
    (Array.isArray(plan && plan.time_blocks) &&
      plan.time_blocks.find((b) => b.rush_level === 'peak' || b.rush_level === 'high')) ||
    firstBlock;
  const topItem = peakBlock?.recommended_stock?.[0]?.item || 'Masala Chai';
  const busyWindow = peakBlock?.window || plan?.vendor_busy_window || '17:30-20:30';

  return {
    vendor_language: String(vendor_language || 'English'),
    stall_type: stall_type || (plan && plan.stall_type) || 'general',
    is_estimate: true,
    promotions: [
      {
        offer_id: 'offer-peak',
        title: `Metro Rush ${topItem} Combo`,
        target_window: busyWindow,
        offer_type: 'rush_speed',
        mechanic: `METRO RUSH: ${topItem.toUpperCase()} SPECIAL`,
        copy: `Fresh ${topItem} ready right outside the metro exit during ${busyWindow}!`,
        copy_marathi: `मेट्रोच्या गर्दीत झटपट सेवा! गरमागरम ${topItem} खास कॉम्बो दरात (${busyWindow}).`,
        copy_hindi: `मेट्रो की भीड़ में झटपट सेवा! गरमागरम ${topItem} खास कॉम्बो ऑफर (${busyWindow}).`,
        copy_english: `Fresh ${topItem} ready right outside the metro exit during ${busyWindow}!`,
        expected_uplift_estimate: '10-15% faster queue conversion (estimate)',
        is_estimate: true,
        reasoning: 'Targets peak metro commuter turnover.',
      },
    ],
    general_tips: ['Display short board line facing the metro exit gate.'],
  };
}

function buildFallbackUpdatedPlan({ feedbackText, plan }) {
  const feedback = String(feedbackText || '').trim();
  const lower = feedback.toLowerCase();
  const isDecrease = /(leftover|left over|extra|unsold|wasted|slow|rain|less|decrease|शिल्लक|बचा)/i.test(lower);
  const factor = isDecrease ? 0.85 : 1.2;

  const nextPlan = JSON.parse(JSON.stringify(plan));
  const suggested_changes = [];
  if (Array.isArray(nextPlan.time_blocks)) {
    nextPlan.time_blocks = nextPlan.time_blocks.map((block, bIdx) => ({
      ...block,
      is_estimate: true,
      recommended_stock: Array.isArray(block.recommended_stock)
        ? block.recommended_stock.map((entry, eIdx) => {
            const prevQty = Number(entry.recommended_qty_estimate || 10);
            const nextQty = Math.max(1, Math.round(prevQty * factor));
            if (bIdx === 0 && eIdx < 2) {
              suggested_changes.push({
                window: block.window,
                item: entry.item,
                previous_qty_estimate: prevQty,
                suggested_qty_estimate: nextQty,
                delta: nextQty - prevQty,
                unit: entry.unit || 'unit',
                change_type: isDecrease ? 'decrease' : 'increase',
                priority: 'vendor_override',
                reason: isDecrease
                  ? 'Adjusted downward from reported leftovers/slow demand.'
                  : 'Adjusted upward from reported sell-out/high rush.',
              });
            }
            return {
              ...entry,
              recommended_qty_estimate: nextQty,
              is_estimate: true,
            };
          })
        : [],
    }));
  }
  nextPlan.is_estimate = true;
  nextPlan.last_feedback_applied = feedback || 'Voice feedback processed';

  return {
    detected_language: 'mixed',
    feedback_transcript: feedback || 'Audio feedback received (src/gemini.js not yet merged).',
    feedback_transcript_details: {
      raw: feedback,
      editable_text: feedback,
      english_summary: feedback,
    },
    changes_summary: isDecrease
      ? 'Reduced estimated stock quantities by ~15% due to reported leftovers/slower demand.'
      : 'Increased estimated stock quantities by ~20% due to reported sell-out / higher rush.',
    feedback_highlights: feedback ? [feedback] : [],
    suggested_changes,
    plan: nextPlan,
    localized_reply: 'Stock plan adjusted from day-end feedback.',
    vendor_overrides_preserved: true,
  };
}

/**
 * 1. save_catalog
 * Coordinates photo + voice input with Developer A's extractCatalog/generateCatalog and saves to state.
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
      detected_language: vendorLanguage || 'unknown',
      catalog: normalizeCatalogItems(providedCatalog),
      transcript: hasVoiceText ? String(voiceText).trim() : '',
      transcript_details: {
        raw: hasVoiceText ? String(voiceText).trim() : '',
        editable_text: hasVoiceText ? String(voiceText).trim() : '',
        english_summary: '',
      },
      stall_type: stallType || getState().stall_type || 'general',
      vendor_corrections_applied: [],
      warnings: [],
    };
  } else {
    const invoked = await invokeGeminiOrFallback(
      ['extractCatalog', 'generateCatalog', 'analyzeCatalog'],
      {
        photoBuffer,
        photoMimeType,
        audioBuffer,
        audioMimeType,
        voiceText: hasVoiceText ? String(voiceText).trim() : '',
        stallType,
        vendorLanguage,
        stationName,
        existingCatalog: getState().catalog?.length ? getState().catalog : undefined,
      },
      () => buildFallbackCatalog({ voiceText, stallType, hasPhoto, hasAudio, vendorLanguage })
    );
    result = invoked.result;
    gemini_mode = invoked.gemini_mode;
  }

  const normalizedCatalog = normalizeCatalogItems(
    result.catalog || result.products || result.items || []
  );
  const rushProfilesData = loadJsonFile(RUSH_PROFILES_PATH, { profiles: {}, aliases: {} });
  const resolvedStallType = resolveStallType(
    stallType || result.stall_type || result.stall_type_guess || getState().stall_type,
    rushProfilesData
  );
  const transcriptText =
    typeof result.transcript === 'string'
      ? result.transcript.trim()
      : String(result.transcript?.editable_text || result.transcript?.raw || voiceText || '').trim();

  updateState({
    catalog: normalizedCatalog,
    stall_type: resolvedStallType,
  });

  appendStepLog(
    'save_catalog',
    `Saved ${normalizedCatalog.length} catalog item(s) for stall_type="${resolvedStallType}".`,
    {
      item_count: normalizedCatalog.length,
      stall_type: resolvedStallType,
      has_photo: hasPhoto,
      has_audio: hasAudio,
      has_transcript: Boolean(transcriptText),
      gemini_mode,
    }
  );

  return {
    catalog: normalizedCatalog,
    items: normalizedCatalog,
    transcript: transcriptText,
    transcript_details: result.transcript_details || {
      raw: transcriptText,
      editable_text: transcriptText,
      english_summary: '',
    },
    stall_type: resolvedStallType,
    language: result.detected_language || vendorLanguage,
    vendor_language: vendorLanguage,
    vendor_corrections_applied: result.vendor_corrections_applied || [],
    warnings: result.warnings || [],
    gemini_mode,
    is_estimate: true,
    step_log: getState().step_log,
  };
}

/**
 * 2. get_rush_profile
 * Resolves demand rush profile from Pink Line timetable (only if verified) or fallback rush_profiles.json.
 */
async function get_rush_profile({
  stallType = null,
  stationName = null,
  rushProfile = null,
  vendorBusyWindow = null,
} = {}) {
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
  let rush_source = 'profile';

  if (rushProfile && (Array.isArray(rushProfile) || Array.isArray(rushProfile.slots))) {
    const customSlots = Array.isArray(rushProfile) ? rushProfile : rushProfile.slots;
    selectedProfile = {
      display_name: rushProfile.display_name || `Custom Profile (${resolvedStallType})`,
      is_estimate: true,
      peak_windows: rushProfile.peak_windows || undefined,
      slots: ensureSlotsAreEstimates(customSlots),
    };
    rush_source = 'vendor';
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
      rush_source = 'timetable';
    } else {
      selectedProfile = {
        ...fallbackProfile,
        is_estimate: true,
        slots: ensureSlotsAreEstimates(fallbackProfile.slots),
      };
      rush_source = vendorBusyWindow && String(vendorBusyWindow).trim() ? 'vendor' : 'profile';
    }
  }

  const resolvedBusyWindow = computeBusyWindow(selectedProfile.slots, vendorBusyWindow);

  updateState({
    stall_type: resolvedStallType,
    rush_source,
    vendor_busy_window: resolvedBusyWindow,
  });

  appendStepLog(
    'get_rush_profile',
    `Loaded rush_source="${rush_source}" for stall_type="${resolvedStallType}"; busy window=${resolvedBusyWindow} (estimate).`,
    {
      stall_type: resolvedStallType,
      rush_source,
      station_name: stationName || null,
      vendor_busy_window: resolvedBusyWindow,
    }
  );

  return {
    stall_type: resolvedStallType,
    rush_source,
    vendor_busy_window: resolvedBusyWindow,
    rush_profile: selectedProfile,
    metro_reference: timetableData.general_operational_estimates || null,
    is_estimate: true,
    step_log: getState().step_log,
  };
}

/**
 * Generates time-based demand and stock plan using get_rush_profile + Developer A's generateStockPlan/generatePlan.
 */
async function generate_stock_plan({
  catalog = null,
  stallType = null,
  rushProfile = null,
  stationName = null,
  vendorBusyWindow = null,
  vendorLanguage = 'English',
} = {}) {
  const currentState = getState();
  const effectiveCatalog =
    Array.isArray(catalog) && catalog.length > 0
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
    vendorBusyWindow: vendorBusyWindow ?? currentState.vendor_busy_window,
  });

  const { result: generatedPlan, gemini_mode } = await invokeGeminiOrFallback(
    ['generateStockPlan', 'generatePlan'],
    {
      catalog: effectiveCatalog,
      stall_type: rushInfo.stall_type,
      rush_profile: rushInfo.rush_profile,
      rush_source: rushInfo.rush_source,
      vendor_busy_window: rushInfo.vendor_busy_window,
      station_name: stationName || null,
      vendor_language: vendorLanguage,
      constraints: vendorBusyWindow
        ? `Vendor explicitly noted busy window: ${vendorBusyWindow}.`
        : null,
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

  const time_blocks = Array.isArray(generatedPlan.time_blocks) ? generatedPlan.time_blocks : [];
  const slots = toFrontendSlots(time_blocks);

  const normalizedPlan = {
    ...generatedPlan,
    stall_type: generatedPlan.stall_type || rushInfo.stall_type,
    rush_source: rushInfo.rush_source,
    vendor_busy_window: rushInfo.vendor_busy_window,
    is_estimate: true,
    time_blocks,
    slots,
  };

  updateState({
    catalog: effectiveCatalog,
    plan: normalizedPlan,
  });

  appendStepLog(
    'generate_plan',
    `Generated time-based stock plan with ${time_blocks.length} time block(s) using ${rushInfo.rush_source}.`,
    {
      stall_type: normalizedPlan.stall_type,
      rush_source: normalizedPlan.rush_source,
      block_count: time_blocks.length,
      gemini_mode,
    }
  );

  return {
    ...normalizedPlan,
    plan: normalizedPlan,
    rush_profile: rushInfo.rush_profile,
    gemini_mode,
    is_estimate: true,
    step_log: getState().step_log,
  };
}

/**
 * 3. create_offer
 * Generates localized promotional offers from the stock plan via Developer A's generateOffers.
 */
async function create_offer({
  plan = null,
  vendorLanguage = 'bilingual',
  catalog = null,
  stallType = null,
} = {}) {
  const currentState = getState();
  const effectivePlan = ensurePlanHasTimeBlocks(plan || currentState.plan);

  if (
    !effectivePlan ||
    !Array.isArray(effectivePlan.time_blocks) ||
    effectivePlan.time_blocks.length === 0
  ) {
    throw new AppError(
      400,
      'MISSING_PLAN',
      'Stock plan is required to create offers. Call POST /plan first or provide plan in request body.'
    );
  }

  const effectiveCatalog =
    Array.isArray(catalog) && catalog.length > 0
      ? normalizeCatalogItems(catalog)
      : currentState.catalog;
  const effectiveStallType =
    stallType || effectivePlan.stall_type || currentState.stall_type || 'general';
  const lang = String(vendorLanguage || 'bilingual').trim() || 'bilingual';

  const { result: offersResult, gemini_mode } = await invokeGeminiOrFallback(
    ['generateOffers', 'generatePromotionalOffers'],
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

  const promotions = Array.isArray(offersResult.promotions) ? offersResult.promotions : [];
  const offers = promotions.map((promo, idx) => ({
    offer_id: promo.offer_id || `offer-${idx + 1}`,
    slot: promo.target_window || `Slot ${idx + 1}`,
    item: promo.title || 'Special Combo',
    title: promo.title || 'Special Combo',
    text_mr: promo.copy_marathi || promo.copy || '',
    text_hi: promo.copy_hindi || promo.copy || '',
    text_en: promo.copy_english || promo.copy || '',
    board_line: promo.mechanic || promo.title || 'SPECIAL COMBO',
    offer_type: promo.offer_type || 'combo',
    expected_uplift_estimate: promo.expected_uplift_estimate || '',
    is_estimate: true,
  }));

  const normalizedOffers = {
    ...offersResult,
    vendor_language: offersResult.vendor_language || lang,
    promotions,
    offers,
    is_estimate: true,
  };

  updateState({
    plan: effectivePlan,
    offers: normalizedOffers,
  });

  appendStepLog(
    'create_offer',
    `Created ${promotions.length} promotional offer(s) in "${normalizedOffers.vendor_language}".`,
    {
      vendor_language: normalizedOffers.vendor_language,
      promotion_count: promotions.length,
      gemini_mode,
    }
  );

  return {
    offers,
    promotions,
    general_tips: offersResult.general_tips || [],
    offers_detail: normalizedOffers,
    vendor_language: normalizedOffers.vendor_language,
    gemini_mode,
    is_estimate: true,
    step_log: getState().step_log,
  };
}

/**
 * 4. update_plan
 * Applies day-end voice/text feedback via Developer A's updatePlan/generateUpdate.
 */
async function update_plan({
  audioBuffer = null,
  audioMimeType = null,
  feedbackText = '',
  plan = null,
  vendorLanguage = 'English',
} = {}) {
  const currentState = getState();
  const effectivePlan = ensurePlanHasTimeBlocks(plan || currentState.plan);

  if (
    !effectivePlan ||
    !Array.isArray(effectivePlan.time_blocks) ||
    effectivePlan.time_blocks.length === 0
  ) {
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
    ['updatePlan', 'generateUpdate', 'updatePlanFromFeedback'],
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

  const rawUpdatedPlan = updateResult.plan || effectivePlan;
  const time_blocks = Array.isArray(rawUpdatedPlan.time_blocks)
    ? rawUpdatedPlan.time_blocks
    : effectivePlan.time_blocks;
  const updatedPlan = {
    ...rawUpdatedPlan,
    time_blocks,
    slots: toFrontendSlots(time_blocks),
    is_estimate: true,
  };

  const feedback_transcript =
    typeof updateResult.feedback_transcript === 'string'
      ? updateResult.feedback_transcript.trim()
      : String(
          updateResult.feedback_transcript?.editable_text ||
            updateResult.feedback_transcript?.raw ||
            feedbackText ||
            ''
        ).trim();

  const suggested_changes = Array.isArray(updateResult.suggested_changes)
    ? updateResult.suggested_changes
    : [];

  const plan_changes = suggested_changes.map((chg) => {
    const delta =
      chg.delta !== null && chg.delta !== undefined
        ? Number(chg.delta)
        : chg.suggested_qty_estimate !== null && chg.previous_qty_estimate !== null
          ? Number(chg.suggested_qty_estimate) - Number(chg.previous_qty_estimate)
          : 0;
    const sign = delta >= 0 ? `+${delta}` : `${delta}`;
    return {
      item: chg.item,
      change: `${sign} qty for ${chg.window || 'Next Day'}`,
      window: chg.window,
      previous_qty_estimate: chg.previous_qty_estimate,
      suggested_qty_estimate: chg.suggested_qty_estimate,
      delta,
      unit: chg.unit,
      change_type: chg.change_type,
      priority: chg.priority,
      reason: chg.reason,
      is_estimate: true,
    };
  });

  const sold_out = suggested_changes
    .filter((c) => c.change_type === 'increase' || Number(c.delta) > 0)
    .map((c) => c.item);
  const leftover = suggested_changes
    .filter((c) => c.change_type === 'decrease' || Number(c.delta) < 0)
    .map((c) => `${c.item} (${Math.abs(Number(c.delta || 0))})`);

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
    change_count: plan_changes.length,
    gemini_mode,
  });

  return {
    plan: updatedPlan,
    transcript: feedback_transcript,
    feedback_transcript,
    feedback_transcript_details: updateResult.feedback_transcript_details || null,
    feedback_highlights: updateResult.feedback_highlights || [],
    sold_out,
    leftover,
    vendor_busy_window: updatedPlan.vendor_busy_window || currentState.vendor_busy_window || '',
    plan_changes,
    suggested_changes,
    changes_summary,
    localized_reply: updateResult.localized_reply || '',
    vendor_overrides_preserved: updateResult.vendor_overrides_preserved ?? true,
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
