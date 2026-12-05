/**
 * In-memory application state for Footfall-Synced Stall Copilot.
 * No external database is used; state resets on server restart unless
 * PRELOAD_DEMO_STATE=true is configured for hackathon demos.
 */

const ALLOWED_KEYS = new Set([
  'catalog',
  'stall_type',
  'rush_source',
  'plan',
  'offers',
  'step_log',
  'vendor_busy_window',
]);

function createInitialState() {
  return {
    catalog: [],
    stall_type: null,
    rush_source: null,
    plan: null,
    offers: null,
    step_log: [],
    vendor_busy_window: null,
  };
}

function createDemoState() {
  const now = new Date().toISOString();
  const time_blocks = [
    {
      window: '08:00-10:30',
      label: 'Morning Office Rush',
      rush_level: 'peak',
      estimated_customers: 130,
      demand_multiplier: 1.85,
      is_estimate: true,
      recommended_stock: [
        {
          item_id: 'masala_chai',
          item: 'Masala Chai',
          unit: 'cup',
          recommended_qty_estimate: 75,
          action: 'prep_high',
          is_estimate: true,
          reasoning: 'High morning commuter demand before office hours.',
        },
        {
          item_id: 'aloo_samosa',
          item: 'Aloo Samosa',
          unit: 'piece',
          recommended_qty_estimate: 40,
          action: 'maintain',
          is_estimate: true,
          reasoning: 'Morning snack pairing with masala chai.',
        },
        {
          item_id: 'bun_maska',
          item: 'Bun Maska',
          unit: 'piece',
          recommended_qty_estimate: 25,
          action: 'maintain',
          is_estimate: true,
          reasoning: 'Quick grab-and-go commuter breakfast.',
        },
      ],
      prep_note: 'Keep fresh chai batch ready by 07:50 for morning metro commuters.',
    },
    {
      window: '17:30-20:30',
      label: 'Evening Return Rush',
      rush_level: 'peak',
      estimated_customers: 174,
      demand_multiplier: 2.0,
      is_estimate: true,
      recommended_stock: [
        {
          item_id: 'masala_chai',
          item: 'Masala Chai',
          unit: 'cup',
          recommended_qty_estimate: 95,
          action: 'prep_high',
          is_estimate: true,
          reasoning: 'Strong evening return rush outside metro exit.',
        },
        {
          item_id: 'aloo_samosa',
          item: 'Aloo Samosa',
          unit: 'piece',
          recommended_qty_estimate: 65,
          action: 'prep_high',
          is_estimate: true,
          reasoning: 'Peak evening hot snack demand.',
        },
        {
          item_id: 'bun_maska',
          item: 'Bun Maska',
          unit: 'piece',
          recommended_qty_estimate: 20,
          action: 'prep_light',
          is_estimate: true,
          reasoning: 'Lower bun demand compared to fried evening snacks.',
        },
      ],
      prep_note: 'Fry samosas in staggered hot batches every 20 minutes during exit rush.',
    },
  ];

  const slots = time_blocks.map((block) => ({
    time: block.window,
    label: block.label,
    intensity: block.rush_level === 'peak' || block.rush_level === 'high' ? 'busy' : 'slow',
    is_estimate: true,
    stock: block.recommended_stock.map((rec) => ({
      item: rec.item,
      qty: rec.recommended_qty_estimate,
      unit: rec.unit,
      is_estimate: true,
    })),
    action: block.prep_note,
  }));

  return {
    catalog: [
      {
        id: 'masala_chai',
        name: 'Masala Chai',
        local_name: 'मसाला चहा',
        category: 'beverage',
        unit: 'cup',
        price_estimate: 15,
        price_inr: 15,
        current_stock_estimate: 120,
        est_stock: 120,
        quantity_source: 'vendor_voice',
        is_estimate: true,
      },
      {
        id: 'aloo_samosa',
        name: 'Aloo Samosa',
        local_name: 'आलू समोसा',
        category: 'snack',
        unit: 'piece',
        price_estimate: 20,
        price_inr: 20,
        current_stock_estimate: 80,
        est_stock: 80,
        quantity_source: 'visual_estimate',
        is_estimate: true,
      },
      {
        id: 'bun_maska',
        name: 'Bun Maska',
        local_name: 'बन मस्का',
        category: 'snack',
        unit: 'piece',
        price_estimate: 25,
        price_inr: 25,
        current_stock_estimate: 40,
        est_stock: 40,
        quantity_source: 'visual_estimate',
        is_estimate: true,
      },
    ],
    stall_type: 'tea_snacks',
    rush_source: 'profile',
    vendor_busy_window: '17:30-20:30',
    plan: {
      stall_type: 'tea_snacks',
      rush_source: 'profile',
      vendor_busy_window: '17:30-20:30',
      is_estimate: true,
      estimate_disclaimer: 'All demand and stock quantities are planning estimates based on fallback metro rush profiles.',
      time_blocks,
      slots,
    },
    offers: {
      vendor_language: 'Hindi',
      is_estimate: true,
      promotions: [
        {
          offer_id: 'evening_chai_samosa',
          title: 'Metro Exit Chai + Samosa Combo',
          target_window: '17:30-20:30',
          offer_type: 'combo',
          mechanic: 'CHAI + SAMOSA ₹30',
          copy: 'शाम का मेट्रो स्पेशल! गरमागरम मसाला चाय + समोसा सिर्फ ₹30 में।',
          copy_marathi: 'संध्याकाळचा मेट्रो स्पेशल! गरमागरम मसाला चहा + समोसा फक्त ₹३० मध्ये.',
          copy_hindi: 'शाम का मेट्रो स्पेशल! गरमागरम मसाला चाय + समोसा सिर्फ ₹30 में।',
          copy_english: 'Evening Metro Special! Hot Masala Chai + Samosa for ₹30.',
          expected_uplift_estimate: '10-15% faster evening queue conversion (estimate)',
          is_estimate: true,
        },
      ],
    },
    step_log: [
      {
        step: 'preload_demo_state',
        timestamp: now,
        summary: 'Loaded preconfigured demo state for tea_snacks stall (all figures labelled as estimates).',
        details: { stall_type: 'tea_snacks', item_count: 3 },
      },
    ],
  };
}

const state =
  process.env.PRELOAD_DEMO_STATE === 'true'
    ? createDemoState()
    : createInitialState();

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function getState() {
  return clone(state);
}

function updateState(partial = {}) {
  if (!partial || typeof partial !== 'object') {
    return getState();
  }
  for (const [key, value] of Object.entries(partial)) {
    if (ALLOWED_KEYS.has(key) && value !== undefined) {
      state[key] = clone(value);
    }
  }
  return getState();
}

function resetState({ demo = false } = {}) {
  const next = demo ? createDemoState() : createInitialState();
  for (const key of ALLOWED_KEYS) {
    state[key] = next[key];
  }
  return getState();
}

function appendStepLog(step, summary, details = {}) {
  const entry = {
    step: String(step || 'unknown_step'),
    timestamp: new Date().toISOString(),
    summary: String(summary || ''),
    details: clone(details) || {},
  };
  if (!Array.isArray(state.step_log)) {
    state.step_log = [];
  }
  state.step_log.push(entry);
  if (state.step_log.length > 200) {
    state.step_log = state.step_log.slice(-200);
  }
  return clone(entry);
}

module.exports = {
  state,
  getState,
  updateState,
  resetState,
  appendStepLog,
  createInitialState,
  createDemoState,
};
