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
  return {
    catalog: [
      {
        id: 'item-1',
        name: 'Masala Chai',
        category: 'beverage',
        unit: 'cup',
        price_estimate: 15,
        current_stock_estimate: 120,
        is_estimate: true,
      },
      {
        id: 'item-2',
        name: 'Aloo Samosa',
        category: 'snack',
        unit: 'piece',
        price_estimate: 20,
        current_stock_estimate: 80,
        is_estimate: true,
      },
      {
        id: 'item-3',
        name: 'Bun Maska',
        category: 'snack',
        unit: 'piece',
        price_estimate: 25,
        current_stock_estimate: 40,
        is_estimate: true,
      },
    ],
    stall_type: 'tea_snacks',
    rush_source: 'fallback_rush_profile',
    vendor_busy_window: {
      primary_window: '17:30-20:30',
      secondary_window: '08:00-10:30',
      label: 'Evening Return Rush & Morning Office Rush',
      is_estimate: true,
    },
    plan: {
      stall_type: 'tea_snacks',
      rush_source: 'fallback_rush_profile',
      is_estimate: true,
      estimate_disclaimer: 'All demand and stock quantities are estimates based on fallback metro rush profiles.',
      time_blocks: [
        {
          window: '08:00-10:30',
          label: 'Morning Office Rush',
          rush_level: 'peak',
          estimated_customers: 130,
          is_estimate: true,
          recommended_stock: [
            { item: 'Masala Chai', recommended_qty_estimate: 75, unit: 'cup', is_estimate: true },
            { item: 'Aloo Samosa', recommended_qty_estimate: 40, unit: 'piece', is_estimate: true },
            { item: 'Bun Maska', recommended_qty_estimate: 25, unit: 'piece', is_estimate: true },
          ],
          prep_note: 'Keep fresh chai batch ready by 07:50 for morning metro commuters.',
        },
        {
          window: '17:30-20:30',
          label: 'Evening Return Rush',
          rush_level: 'peak',
          estimated_customers: 174,
          is_estimate: true,
          recommended_stock: [
            { item: 'Masala Chai', recommended_qty_estimate: 95, unit: 'cup', is_estimate: true },
            { item: 'Aloo Samosa', recommended_qty_estimate: 65, unit: 'piece', is_estimate: true },
            { item: 'Bun Maska', recommended_qty_estimate: 20, unit: 'piece', is_estimate: true },
          ],
          prep_note: 'Fry samosas in staggered hot batches every 20 minutes during exit rush.',
        },
      ],
    },
    offers: {
      vendor_language: 'Hindi',
      is_estimate: true,
      promotions: [
        {
          title: 'Metro Exit Chai + Samosa Combo',
          target_window: '17:30-20:30',
          copy: 'शाम की थकान मिटाएं! गरमागरम मसाला चाय + 2 समोसे सिर्फ ₹50 में — मेट्रो से उतरते ही तुरंत पाएं!',
          discount_note: 'Estimated ₹5 bundle saving to speed up evening queue turnover',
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

const state = process.env.PRELOAD_DEMO_STATE === 'true'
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
