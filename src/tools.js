import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getState, updateState, appendStepLog } from './state.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const RUSH_PROFILES_PATH = path.join(__dirname, 'data', 'rush_profiles.json');
const TIMETABLE_PATH = path.join(__dirname, 'data', 'pink_line_timetable.json');

export class AppError extends Error {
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

async function getGeminiModule() {
  try {
    const mod = await import('./gemini.js');
    return mod && typeof mod === 'object' ? mod : {};
  } catch (err) {
    if (err?.code !== 'ERR_MODULE_NOT_FOUND' && err?.code !== 'MODULE_NOT_FOUND') {
      console.warn('[tools] Failed to load src/gemini.js:', err.message);
    }
    return {};
  }
}

function shouldFallbackOnGeminiError() {
  return process.env.GEMINI_FALLBACK_ON_ERROR === 'true';
}

async function invokeGeminiOrFallback(fnName, payload, fallbackFn) {
  const gemini = await getGeminiModule();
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
        gemini_error: err?.message || 'Unknown error',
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
        mapped.body?.error?.message || `Gemini error in ${fnName}`,
        mapped.body?.error?.details ?? null
      );
    }
    throw new AppError(
      err?.status || err?.statusCode || 502,
      err?.code || 'GEMINI_ERROR',
      `Gemini integration error in ${fnName}: ${err?.message || 'Unknown error'}`,
      err?.details || null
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
      const price = item.unit_price_inr ?? item.price_inr ?? item.price_estimate ?? item.price ?? null;
      const stock =
        item.estimated_quantity ??
        item.est_stock ??
        item.current_stock_estimate ??
        item.stock ??
        item.quantity ??
        null;
      const numericPrice = price !== null && price !== '' && !Number.isNaN(Number(price)) ? Number(price) : null;
      const numericStock = stock !== null && stock !== '' && !Number.isNaN(Number(stock)) ? Number(stock) : null;
      const quantitySource = item.quantity_source || 'unknown';
      const isEstimate =
        typeof item.is_estimate === 'boolean'
          ? item.is_estimate
          : quantitySource !== 'vendor_voice';

      return {
        id: item.id || `item_${idx + 1}`,
        name,
        local_name: item.local_name ? String(item.local_name).trim() : '',
        category: item.category ? String(item.category).trim() : 'general',
        unit: item.unit ? String(item.unit).trim() : 'units',
        price_inr: numericPrice,
        unit_price_inr: numericPrice,
        est_stock: numericStock,
        estimated_quantity: numericStock,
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

function parseSlotTimes(windowStr) {
  const parts = String(windowStr || '')
    .split('-')
    .map((s) => s.trim());
  return {
    start_time: parts[0] || '08:00',
    end_time: parts[1] || '10:30',
  };
}

function mapRushLevel(level) {
  const normalized = String(level || '').toLowerCase();
  if (normalized === 'peak') return 'peak';
  if (normalized === 'high' || normalized === 'busy') return 'high';
  if (normalized === 'medium' || normalized === 'moderate') return 'moderate';
  return 'low';
}

function toFrontendSlots(timeSlots) {
  if (!Array.isArray(timeSlots)) {
    return [];
  }
  return timeSlots.map((slot) => {
    const time =
      slot.time ||
      (slot.start_time && slot.end_time ? `${slot.start_time} - ${slot.end_time}` : slot.window || '08:00 - 10:30');
    const rush = String(slot.rush_level || slot.intensity || '').toLowerCase();
    const intensity = rush === 'peak' || rush === 'high' || rush === 'busy' ? 'busy' : 'slow';
    const recs = Array.isArray(slot.stock_recommendations)
      ? slot.stock_recommendations
      : Array.isArray(slot.stock)
        ? slot.stock
        : [];

    return {
      slot_id: slot.slot_id || undefined,
      time,
      label: slot.label || 'Time Slot',
      intensity,
      is_estimate: true,
      stock: recs.map((r) => ({
        item: r.product_name || r.item || 'Item',
        qty: Number(r.recommended_quantity ?? r.qty ?? 0),
        unit: r.unit || 'units',
        is_estimate: typeof r.is_estimate === 'boolean' ? r.is_estimate : true,
      })),
      action: slot.slot_reasoning || slot.action || 'Adjust batch preparation based on commuter rush.',
    };
  });
}

function ensurePlanHasTimeSlots(plan) {
  if (!plan || typeof plan !== 'object') {
    return null;
  }
  if (Array.isArray(plan.time_slots) && plan.time_slots.length > 0) {
    return plan;
  }
  if (!Array.isArray(plan.slots) || plan.slots.length === 0) {
    return plan;
  }

  const time_slots = plan.slots.map((slot, idx) => {
    const { start_time, end_time } = parseSlotTimes(slot.time || slot.window);
    const rush_level = slot.intensity === 'busy' ? 'peak' : 'low';
    const stock_recommendations = Array.isArray(slot.stock)
      ? slot.stock.map((s, sIdx) => ({
          product_id: `item_${sIdx + 1}`,
          product_name: s.item || s.product_name || `Item ${sIdx + 1}`,
          recommended_quantity: Number(s.qty ?? s.recommended_quantity ?? 0),
          unit: s.unit || 'units',
          action: rush_level === 'peak' ? 'prep_high' : 'prep_light',
          is_estimate: true,
          reasoning: slot.action || 'Planning estimate from vendor schedule.',
        }))
      : [];

    return {
      slot_id: slot.slot_id || `slot_${idx + 1}`,
      label: slot.label || `Slot ${idx + 1}`,
      start_time,
      end_time,
      rush_level,
      demand_estimate: {
        level: rush_level,
        estimated_total_orders_range: rush_level === 'peak' ? '40-65 orders (estimate)' : '10-25 orders (estimate)',
        is_estimate: true,
        basis: 'Planning estimate derived from stall profile.',
      },
      stock_recommendations,
      slot_reasoning: slot.action || '',
    };
  });

  return {
    ...plan,
    time_slots,
  };
}

function computeBusyWindowLabel(slots, vendorBusyWindow) {
  if (vendorBusyWindow && String(vendorBusyWindow).trim()) {
    return String(vendorBusyWindow).trim();
  }
  if (!Array.isArray(slots) || slots.length === 0) {
    return '17:30 - 20:30';
  }
  const ranked = [...slots].sort((a, b) => {
    const scoreA = Number(a.estimated_footfall_index ?? a.demand_multiplier ?? 0);
    const scoreB = Number(b.estimated_footfall_index ?? b.demand_multiplier ?? 0);
    return scoreB - scoreA;
  });
  return ranked[0].window || ranked[0].slot || '17:30 - 20:30';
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
      id: `item_${idx + 1}`,
      name: name || `Item ${idx + 1}`,
      local_name: '',
      category: 'stall_item',
      unit: 'units',
      unit_price_inr: priceMatch ? Number(priceMatch[1]) : 20,
      estimated_quantity: qtyMatch ? Number(qtyMatch[1]) : 30,
      quantity_source: priceMatch || qtyMatch ? 'vendor_voice' : 'visual_estimate',
      is_estimate: !(priceMatch || qtyMatch),
      confidence: 'medium',
      notes: 'Parsed via backend fallback stub.',
    };
  });
}

function buildFallbackCatalog({ voiceText, stallType, hasImage, hasAudio, language }) {
  const parsed = parseCatalogFromText(voiceText);
  const products =
    parsed.length > 0
      ? parsed
      : [
          {
            id: 'masala_chai',
            name: 'Masala Chai',
            local_name: 'मसाला चहा',
            category: 'beverage',
            unit: 'cups',
            unit_price_inr: 15,
            estimated_quantity: 80,
            quantity_source: 'visual_estimate',
            is_estimate: true,
            confidence: 'medium',
            notes: 'Fallback sample item while Gemini module is unavailable.',
          },
          {
            id: 'aloo_samosa',
            name: 'Aloo Samosa',
            local_name: 'आलू समोसा',
            category: 'hot_snack',
            unit: 'pieces',
            unit_price_inr: 20,
            estimated_quantity: 50,
            quantity_source: 'visual_estimate',
            is_estimate: true,
            confidence: 'medium',
            notes: 'Fallback sample item while Gemini module is unavailable.',
          },
        ];

  const editable = voiceText
    ? String(voiceText).trim()
    : hasAudio
      ? 'Audio received; fallback stub cannot transcribe raw audio without Developer A Gemini module.'
      : hasImage
        ? 'Photo received; fallback stub inferred sample items.'
        : 'Fallback sample catalog.';

  return {
    detected_language: language || 'unknown',
    transcript: {
      raw: editable,
      editable_text: editable,
      english_summary: editable,
    },
    stall_type_guess: stallType || 'tea_snacks',
    products,
    vendor_corrections_applied: [],
    warnings: ['Generated using backend fallback stub (src/gemini.js not yet active).'],
  };
}

function buildFallbackStockPlan({ catalog, stallType, rushProfile, vendorBusyWindow }) {
  const slots = Array.isArray(rushProfile?.slots) ? rushProfile.slots : [];
  const time_slots = slots.map((slot, idx) => {
    const { start_time, end_time } = parseSlotTimes(slot.window);
    const rush_level = mapRushLevel(slot.rush_level);
    const multiplier = Number(slot.demand_multiplier || 1);
    const stock_recommendations = catalog.map((item) => {
      const base = Number(item.estimated_quantity ?? item.est_stock ?? 30);
      const qty = Math.max(5, Math.round((base / Math.max(1, slots.length)) * multiplier * 1.4));
      return {
        product_id: item.id,
        product_name: item.name,
        recommended_quantity: qty,
        unit: item.unit || 'units',
        action: rush_level === 'peak' || rush_level === 'high' ? 'prep_high' : 'prep_light',
        is_estimate: true,
        reasoning: `Estimated ${multiplier}x demand multiplier for ${slot.label}.`,
      };
    });

    return {
      slot_id: `slot_${idx + 1}`,
      label: slot.label,
      start_time,
      end_time,
      rush_level,
      demand_estimate: {
        level: rush_level,
        estimated_total_orders_range: `${Math.round(Number(slot.estimated_customers_per_hour || 20) * 1.5)}-${Math.round(Number(slot.estimated_customers_per_hour || 20) * 2.2)} orders (estimate)`,
        is_estimate: true,
        basis: slot.notes || 'Fallback stall rush profile estimate.',
      },
      stock_recommendations,
      slot_reasoning:
        vendorBusyWindow && slot.window === vendorBusyWindow
          ? `Vendor-highlighted busy window (${vendorBusyWindow}). ${slot.notes || ''}`.trim()
          : slot.notes || 'Prepare stock ahead of rush window.',
    };
  });

  return {
    stall_type: stallType,
    station_context: rushProfile?.station || 'Pune Metro Stop (Fallback Profile)',
    estimation_disclaimer: 'All demand and stock quantities are planning estimates.',
    time_slots,
    summary: {
      top_priority_items: catalog.slice(0, 3).map((c) => c.name),
      prep_notes: ['Batch-fry snacks shortly before peak commuter arrival windows (estimate).'],
      localized_summary: 'Fallback stock plan generated from metro stall rush profile.',
    },
  };
}

function buildFallbackOffers({ plan, stallType }) {
  const firstSlot = Array.isArray(plan?.time_slots) && plan.time_slots[0];
  const peakSlot =
    (Array.isArray(plan?.time_slots) &&
      plan.time_slots.find((s) => s.rush_level === 'peak' || s.rush_level === 'high')) ||
    firstSlot;

  const topItem =
    peakSlot?.stock_recommendations?.[0]?.product_name || 'Masala Chai + Snack';
  const slotTime = peakSlot ? `${peakSlot.start_time} - ${peakSlot.end_time}` : '17:30 - 20:30';

  return {
    offers: [
      {
        offer_id: 'offer_peak_combo',
        slot_id: peakSlot?.slot_id || 'peak_slot',
        slot_label: slotTime,
        target_products: [topItem],
        offer_type: 'rush_speed',
        title: 'Metro Rush Quick Combo',
        mechanic: `METRO RUSH: ${topItem.toUpperCase()} SPECIAL`,
        copy_marathi: `मेट्रोच्या गर्दीत झटपट सेवा! गरमागरम ${topItem} खास कॉम्बो दरात (${slotTime}).`,
        copy_hindi: `मेट्रो की भीड़ में झटपट सेवा! गरमागरम ${topItem} खास कॉम्बो ऑफर (${slotTime}).`,
        copy_english: `Quick metro commuter special on ${topItem} during ${slotTime}!`,
        goal: 'Speed up peak-hour queue conversion',
        reasoning: `Targets ${stallType || 'stall'} peak rush window.`,
      },
      {
        offer_id: 'offer_lull_saver',
        slot_id: 'midday_lull',
        slot_label: '13:00 - 16:00',
        target_products: [topItem],
        offer_type: 'lull_discount',
        title: 'Afternoon Saver Offer',
        mechanic: `AFTERNOON SAVER ON ${topItem.toUpperCase()}`,
        copy_marathi: `दुपारची खास बचत! ${topItem} वर झटपट सवलत मिळवा.`,
        copy_hindi: `दोपहर की खास बचत! ${topItem} पर तुरंत छूट पाएं।`,
        copy_english: `Midday value saver on ${topItem} to keep fresh stock moving.`,
        goal: 'Boost off-peak afternoon turnover',
        reasoning: 'Reduces midday lull inventory carry-over.',
      },
    ],
    general_tips: ['Display the short board line visibly facing the metro exit gate.'],
  };
}

function buildFallbackUpdate({ currentPlan, feedbackText }) {
  const feedback = String(feedbackText || '').trim();
  const lower = feedback.toLowerCase();
  const isDecrease = /(leftover|left over|extra|unsold|wasted|slow|rain|less|decrease|शिल्लक|बचा)/i.test(lower);
  const delta = isDecrease ? -10 : 15;
  const changeType = isDecrease ? 'decrease' : 'increase';

  const firstSlot = currentPlan?.time_slots?.[0];
  const firstRec = firstSlot?.stock_recommendations?.[0];
  const prevQty = Number(firstRec?.recommended_quantity ?? 30);
  const nextQty = Math.max(0, prevQty + delta);

  const suggested_changes = firstRec
    ? [
        {
          slot_id: firstSlot.slot_id || 'slot_1',
          product_name: firstRec.product_name,
          previous_quantity: prevQty,
          suggested_quantity: nextQty,
          delta,
          unit: firstRec.unit || 'units',
          change_type: changeType,
          priority: 'vendor_override',
          reason: isDecrease
            ? 'Adjusted downward based on reported leftover/slow demand.'
            : 'Adjusted upward based on reported rush/sell-out feedback.',
        },
      ]
    : [];

  return {
    detected_language: 'mixed',
    feedback_transcript: {
      raw: feedback || 'Audio feedback received (fallback stub).',
      editable_text: feedback || 'Audio feedback received (fallback stub).',
      english_summary: feedback || 'Vendor day-end feedback.',
    },
    feedback_highlights: feedback ? [feedback] : [],
    suggested_changes,
    updated_plan_summary: isDecrease
      ? 'Reduced stock quantities slightly based on vendor day-end feedback (estimate).'
      : 'Increased peak stock quantities based on vendor day-end feedback (estimate).',
    localized_reply: 'Plan adjusted using your day-end feedback.',
    vendor_overrides_preserved: true,
  };
}

/**
 * 1. save_catalog
 * Connects to Developer A's analyzeCatalog() and returns Developer C + spec-compatible JSON.
 */
export async function save_catalog({
  photoBuffer = null,
  photoMimeType = null,
  audioBuffer = null,
  audioMimeType = null,
  voiceText = '',
  catalog: providedCatalog = null,
  stallType = null,
  vendorLanguage = 'mr',
} = {}) {
  const hasPhoto = Boolean(photoBuffer);
  const hasAudio = Boolean(audioBuffer);
  const hasVoiceText = Boolean(voiceText && String(voiceText).trim());
  const hasProvidedCatalog = Array.isArray(providedCatalog) && providedCatalog.length > 0;

  if (!hasPhoto && !hasAudio && !hasVoiceText && !hasProvidedCatalog) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Provide at least a stall photograph, voice audio, transcript/voice_text, or catalog items.'
    );
  }

  let rawResult;
  let gemini_mode = 'direct_input';

  if (hasProvidedCatalog && !hasPhoto && !hasAudio) {
    rawResult = {
      detected_language: vendorLanguage || 'unknown',
      transcript: {
        raw: hasVoiceText ? String(voiceText).trim() : '',
        editable_text: hasVoiceText ? String(voiceText).trim() : '',
        english_summary: hasVoiceText ? String(voiceText).trim() : '',
      },
      stall_type_guess: stallType || getState().stall_type || 'general',
      products: providedCatalog,
      vendor_corrections_applied: [],
      warnings: [],
    };
  } else {
    const invoked = await invokeGeminiOrFallback(
      'analyzeCatalog',
      {
        image: hasPhoto ? { data: photoBuffer, mimeType: photoMimeType || 'image/jpeg' } : undefined,
        audio: hasAudio ? { data: audioBuffer, mimeType: audioMimeType || 'audio/webm' } : undefined,
        voiceText: hasVoiceText ? String(voiceText).trim() : undefined,
        existingCatalog: getState().catalog?.length ? getState().catalog : undefined,
        language: vendorLanguage,
      },
      () =>
        buildFallbackCatalog({
          voiceText,
          stallType,
          hasImage: hasPhoto,
          hasAudio,
          language: vendorLanguage,
        })
    );
    rawResult = invoked.result;
    gemini_mode = invoked.gemini_mode;
  }

  const normalizedItems = normalizeCatalogItems(rawResult.products || rawResult.items || rawResult.catalog || []);
  const rushProfilesData = loadJsonFile(RUSH_PROFILES_PATH, { profiles: {}, aliases: {} });
  const rawStallType = stallType || rawResult.stall_type_guess || getState().stall_type || 'general';
  const stallTypeKey = resolveStallType(rawStallType, rushProfilesData);
  const displayStallType =
    rushProfilesData.profiles?.[stallTypeKey]?.display_name || String(rawStallType);

  const transcriptDetail =
    rawResult.transcript && typeof rawResult.transcript === 'object'
      ? rawResult.transcript
      : {
          raw: String(rawResult.transcript ?? voiceText ?? '').trim(),
          editable_text: String(rawResult.transcript ?? voiceText ?? '').trim(),
          english_summary: '',
        };
  const transcriptText = String(
    transcriptDetail.editable_text || transcriptDetail.raw || voiceText || ''
  ).trim();

  updateState({
    catalog: normalizedItems,
    stall_type: stallTypeKey,
  });

  appendStepLog(
    'save_catalog',
    `Saved ${normalizedItems.length} catalog item(s) for stall_type="${stallTypeKey}".`,
    {
      item_count: normalizedItems.length,
      stall_type: stallTypeKey,
      has_photo: hasPhoto,
      has_audio: hasAudio,
      has_transcript: Boolean(transcriptText),
      gemini_mode,
    }
  );

  return {
    stall_type: displayStallType,
    stall_type_key: stallTypeKey,
    language: rawResult.detected_language || vendorLanguage || 'unknown',
    transcript: transcriptText,
    transcript_detail: transcriptDetail,
    items: normalizedItems,
    catalog: normalizedItems,
    products: normalizedItems,
    vendor_corrections_applied: rawResult.vendor_corrections_applied || [],
    warnings: rawResult.warnings || [],
    gemini_mode,
    is_estimate: true,
    step_log: getState().step_log,
  };
}

/**
 * 2. get_rush_profile
 * Resolves demand rush profile from Pink Line timetable (only if verified) or fallback rush_profiles.json.
 */
export async function get_rush_profile({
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

  const stallTypeKey = resolveStallType(
    stallType || getState().stall_type || 'general',
    rushProfilesData
  );

  let selectedProfile = null;
  let rush_source = 'profile';

  if (rushProfile && (Array.isArray(rushProfile) || Array.isArray(rushProfile.slots))) {
    const customSlots = Array.isArray(rushProfile) ? rushProfile : rushProfile.slots;
    selectedProfile = {
      display_name: rushProfile.display_name || `Custom Profile (${stallTypeKey})`,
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
      rushProfilesData.profiles?.[stallTypeKey] ||
      rushProfilesData.profiles?.general ||
      { display_name: stallTypeKey, is_estimate: true, slots: [] };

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

  const busyWindow = computeBusyWindowLabel(selectedProfile.slots, vendorBusyWindow);

  updateState({
    stall_type: stallTypeKey,
    rush_source,
    vendor_busy_window: busyWindow,
  });

  appendStepLog(
    'get_rush_profile',
    `Resolved rush_source="${rush_source}" for stall_type="${stallTypeKey}"; busy window=${busyWindow} (estimate).`,
    {
      stall_type: stallTypeKey,
      rush_source,
      station_name: stationName || null,
      vendor_busy_window: busyWindow,
    }
  );

  return {
    stall_type: stallTypeKey,
    display_stall_type: selectedProfile.display_name || stallTypeKey,
    rush_source,
    vendor_busy_window: busyWindow,
    rush_profile: selectedProfile,
    metro_reference: timetableData.general_operational_estimates || null,
    is_estimate: true,
    step_log: getState().step_log,
  };
}

/**
 * Generates time-based demand and stock plan using get_rush_profile + Developer A's generateStockPlan().
 */
export async function generate_stock_plan({
  catalog = null,
  stallType = null,
  rushProfile = null,
  stationName = null,
  vendorBusyWindow = null,
  language = 'mr',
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

  const constraints = vendorBusyWindow
    ? `Vendor explicitly noted busy window: ${vendorBusyWindow}. Prioritize stock readiness in this window.`
    : null;

  const { result: geminiPlan, gemini_mode } = await invokeGeminiOrFallback(
    'generateStockPlan',
    {
      catalog: effectiveCatalog,
      stallType: rushInfo.display_stall_type,
      rushProfile: {
        rush_source: rushInfo.rush_source,
        vendor_busy_window: rushInfo.vendor_busy_window,
        ...rushInfo.rush_profile,
        metro_reference: rushInfo.metro_reference,
      },
      constraints,
      language,
    },
    () =>
      buildFallbackStockPlan({
        catalog: effectiveCatalog,
        stallType: rushInfo.display_stall_type,
        rushProfile: rushInfo.rush_profile,
        vendorBusyWindow: rushInfo.vendor_busy_window,
      })
  );

  const time_slots = Array.isArray(geminiPlan.time_slots) ? geminiPlan.time_slots : [];
  const slots = toFrontendSlots(time_slots);
  const fullPlan = {
    ...geminiPlan,
    stall_type: geminiPlan.stall_type || rushInfo.display_stall_type,
    stall_type_key: rushInfo.stall_type,
    rush_source: rushInfo.rush_source,
    vendor_busy_window: rushInfo.vendor_busy_window,
    is_estimate: true,
    time_slots,
    slots,
  };

  updateState({
    catalog: effectiveCatalog,
    plan: fullPlan,
  });

  appendStepLog(
    'generate_plan',
    `Generated stock plan across ${slots.length} time slot(s) via ${rushInfo.rush_source}.`,
    {
      stall_type: fullPlan.stall_type,
      rush_source: fullPlan.rush_source,
      slot_count: slots.length,
      gemini_mode,
    }
  );

  return {
    ...fullPlan,
    plan: fullPlan,
    rush_profile: rushInfo.rush_profile,
    gemini_mode,
    step_log: getState().step_log,
  };
}

/**
 * 3. create_offer
 * Calls Developer A's generatePromotionalOffers() and formats offers for Developer C + API consumers.
 */
export async function create_offer({
  plan = null,
  vendorLanguage = 'bilingual',
  catalog = null,
  stallType = null,
} = {}) {
  const currentState = getState();
  const candidatePlan = ensurePlanHasTimeSlots(plan || currentState.plan);

  if (!candidatePlan || !Array.isArray(candidatePlan.time_slots) || candidatePlan.time_slots.length === 0) {
    throw new AppError(
      400,
      'MISSING_PLAN',
      'Stock plan with time slots is required to create offers. Call POST /plan first or provide plan in request body.'
    );
  }

  const effectiveCatalog =
    Array.isArray(catalog) && catalog.length > 0
      ? normalizeCatalogItems(catalog)
      : currentState.catalog;
  const effectiveStallType = stallType || candidatePlan.stall_type || currentState.stall_type || 'general';
  const preferredLanguage = String(vendorLanguage || 'bilingual').trim() || 'bilingual';

  const { result: offersResult, gemini_mode } = await invokeGeminiOrFallback(
    'generatePromotionalOffers',
    {
      plan: candidatePlan,
      catalog: effectiveCatalog,
      stallType: effectiveStallType,
      preferredLanguage,
    },
    () =>
      buildFallbackOffers({
        plan: candidatePlan,
        stallType: effectiveStallType,
      })
  );

  const normalizedOffers = (Array.isArray(offersResult.offers) ? offersResult.offers : []).map((offer, idx) => {
    const targetProducts = Array.isArray(offer.target_products) ? offer.target_products : [];
    const matchedSlot = candidatePlan.time_slots.find((s) => s.slot_id === offer.slot_id);
    const slotWindow = matchedSlot
      ? `${matchedSlot.start_time} - ${matchedSlot.end_time}`
      : offer.slot_label || offer.slot || `Slot ${idx + 1}`;

    return {
      offer_id: offer.offer_id || `offer_${idx + 1}`,
      slot: slotWindow,
      slot_id: offer.slot_id || `slot_${idx + 1}`,
      slot_label: offer.slot_label || slotWindow,
      item: targetProducts.length > 0 ? targetProducts.join(' + ') : offer.item || offer.title || 'Combo',
      target_products: targetProducts,
      offer_type: offer.offer_type || 'combo',
      title: offer.title || 'Special Offer',
      mechanic: offer.mechanic || '',
      text_mr: offer.copy_marathi || offer.text_mr || '',
      text_hi: offer.copy_hindi || offer.text_hi || '',
      text_en: offer.copy_english || offer.text_en || '',
      board_line: offer.mechanic || offer.board_line || offer.title || 'SPECIAL COMBO',
      goal: offer.goal || '',
      reasoning: offer.reasoning || '',
      is_estimate: true,
    };
  });

  const savedOffers = {
    offers: normalizedOffers,
    general_tips: offersResult.general_tips || [],
    vendor_language: preferredLanguage,
    is_estimate: true,
  };

  updateState({
    plan: candidatePlan,
    offers: savedOffers,
  });

  appendStepLog(
    'create_offer',
    `Created ${normalizedOffers.length} promotional offer(s) (language="${preferredLanguage}").`,
    {
      vendor_language: preferredLanguage,
      offer_count: normalizedOffers.length,
      gemini_mode,
    }
  );

  return {
    offers: normalizedOffers,
    general_tips: savedOffers.general_tips,
    vendor_language: preferredLanguage,
    gemini_mode,
    is_estimate: true,
    step_log: getState().step_log,
  };
}

function applyChangesToPlan(plan, suggestedChanges) {
  const nextPlan = JSON.parse(JSON.stringify(plan));
  if (!Array.isArray(nextPlan.time_slots)) {
    return nextPlan;
  }

  for (const chg of suggestedChanges) {
    const targetName = String(chg.product_name || '').trim().toLowerCase();
    if (!targetName) continue;

    let applied = false;
    for (const slot of nextPlan.time_slots) {
      if (chg.slot_id && chg.slot_id !== 'all_slots' && slot.slot_id && slot.slot_id !== chg.slot_id) {
        continue;
      }
      const rec = Array.isArray(slot.stock_recommendations)
        ? slot.stock_recommendations.find(
            (r) => String(r.product_name || '').trim().toLowerCase() === targetName
          )
        : null;
      if (rec) {
        const nextQty =
          chg.suggested_quantity !== null && chg.suggested_quantity !== undefined
            ? Number(chg.suggested_quantity)
            : Math.max(0, Number(rec.recommended_quantity || 0) + Number(chg.delta || 0));
        rec.recommended_quantity = Math.max(0, Math.round(nextQty));
        rec.is_estimate = true;
        applied = true;
      }
    }

    if (!applied && nextPlan.time_slots[0]?.stock_recommendations) {
      const rec = nextPlan.time_slots[0].stock_recommendations.find(
        (r) => String(r.product_name || '').trim().toLowerCase() === targetName
      );
      if (rec && chg.suggested_quantity !== null && chg.suggested_quantity !== undefined) {
        rec.recommended_quantity = Math.max(0, Math.round(Number(chg.suggested_quantity)));
        rec.is_estimate = true;
      }
    }
  }

  nextPlan.slots = toFrontendSlots(nextPlan.time_slots);
  nextPlan.is_estimate = true;
  return nextPlan;
}

/**
 * 4. update_plan
 * Calls Developer A's updatePlanFromFeedback() and returns updated plan + Developer C fields.
 */
export async function update_plan({
  audioBuffer = null,
  audioMimeType = null,
  feedbackText = '',
  plan = null,
  vendorLanguage = 'auto',
} = {}) {
  const currentState = getState();
  const currentPlan = ensurePlanHasTimeSlots(plan || currentState.plan);

  if (!currentPlan || !Array.isArray(currentPlan.time_slots) || currentPlan.time_slots.length === 0) {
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
      'Provide day-end voice audio or feedback text to update the plan.'
    );
  }

  const { result: updateResult, gemini_mode } = await invokeGeminiOrFallback(
    'updatePlanFromFeedback',
    {
      currentPlan,
      currentCatalog: currentState.catalog,
      audio: hasAudio ? { data: audioBuffer, mimeType: audioMimeType || 'audio/webm' } : undefined,
      feedbackText: hasFeedbackText ? String(feedbackText).trim() : undefined,
      language: vendorLanguage,
    },
    () =>
      buildFallbackUpdate({
        currentPlan,
        feedbackText,
      })
  );

  const suggestedChanges = Array.isArray(updateResult.suggested_changes)
    ? updateResult.suggested_changes
    : [];
  const updatedPlan = applyChangesToPlan(currentPlan, suggestedChanges);

  const transcriptObj =
    updateResult.feedback_transcript && typeof updateResult.feedback_transcript === 'object'
      ? updateResult.feedback_transcript
      : {
          raw: String(feedbackText || ''),
          editable_text: String(feedbackText || ''),
          english_summary: '',
        };
  const transcriptText = String(
    transcriptObj.editable_text || transcriptObj.raw || feedbackText || ''
  ).trim();

  const plan_changes = suggestedChanges.map((chg) => {
    const delta =
      chg.delta !== null && chg.delta !== undefined
        ? Number(chg.delta)
        : chg.suggested_quantity !== null && chg.previous_quantity !== null
          ? Number(chg.suggested_quantity) - Number(chg.previous_quantity)
          : 0;
    const sign = delta >= 0 ? `+${delta}` : `${delta}`;
    const slotMatch = updatedPlan.time_slots?.find((s) => s.slot_id === chg.slot_id);
    const slotLabel = slotMatch ? slotMatch.label : chg.slot_id || 'Next Day';
    return {
      item: chg.product_name,
      change: `${sign} qty for ${slotLabel}`,
      slot_id: chg.slot_id,
      previous_quantity: chg.previous_quantity,
      suggested_quantity: chg.suggested_quantity,
      delta,
      unit: chg.unit,
      change_type: chg.change_type,
      priority: chg.priority,
      reason: chg.reason,
      is_estimate: true,
    };
  });

  const sold_out = suggestedChanges
    .filter((c) => c.change_type === 'increase' || Number(c.delta) > 0)
    .map((c) => c.product_name);

  const leftover = suggestedChanges
    .filter((c) => c.change_type === 'decrease' || Number(c.delta) < 0)
    .map((c) => `${c.product_name} (${Math.abs(Number(c.delta || 0))})`);

  const busyWindow = currentPlan.vendor_busy_window || currentState.vendor_busy_window || '';

  updateState({
    plan: updatedPlan,
    vendor_busy_window: busyWindow || null,
  });

  const summaryMsg =
    updateResult.updated_plan_summary ||
    `Applied ${plan_changes.length} adjustment(s) from day-end feedback.`;

  appendStepLog('update_plan', `Updated stock plan: ${summaryMsg}`, {
    has_audio: hasAudio,
    has_feedback_text: hasFeedbackText,
    change_count: plan_changes.length,
    gemini_mode,
  });

  return {
    transcript: transcriptText,
    feedback_transcript: transcriptObj,
    feedback_highlights: updateResult.feedback_highlights || [],
    sold_out,
    leftover,
    vendor_busy_window: busyWindow,
    plan_changes,
    suggested_changes: suggestedChanges,
    updated_plan_summary: summaryMsg,
    localized_reply: updateResult.localized_reply || '',
    vendor_overrides_preserved: updateResult.vendor_overrides_preserved ?? true,
    changes_summary: summaryMsg,
    plan: updatedPlan,
    gemini_mode,
    is_estimate: true,
    step_log: getState().step_log,
  };
}
