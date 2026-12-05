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

export function createInitialState() {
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

export function createDemoState() {
  const now = new Date().toISOString();
  const time_slots = [
    {
      slot_id: 'morning_office_rush',
      label: 'Morning Office Rush',
      start_time: '07:30',
      end_time: '10:30',
      rush_level: 'peak',
      demand_estimate: {
        level: 'peak',
        estimated_total_orders_range: '45-65 orders (estimate)',
        is_estimate: true,
        basis: 'Estimated morning metro rush profile for tea_snacks stall.',
      },
      stock_recommendations: [
        {
          product_id: 'masala_chai',
          product_name: 'Masala Chai',
          recommended_quantity: 55,
          unit: 'cups',
          action: 'prep_high',
          is_estimate: true,
          reasoning: 'High morning commuter demand before office hours.',
        },
        {
          product_id: 'kanda_poha',
          product_name: 'Kanda Poha',
          recommended_quantity: 35,
          unit: 'plates',
          action: 'prep_high',
          is_estimate: true,
          reasoning: 'Strong quick-breakfast preference near metro station.',
        },
        {
          product_id: 'bun_maska',
          product_name: 'Bun Maska',
          recommended_quantity: 30,
          unit: 'pieces',
          action: 'maintain',
          is_estimate: true,
          reasoning: 'Pairs well with morning masala chai.',
        },
      ],
      slot_reasoning: 'Morning commuter traffic peaks between 08:00 and 10:00 (estimate).',
    },
    {
      slot_id: 'evening_return_peak',
      label: 'Evening Return Peak',
      start_time: '17:00',
      end_time: '20:30',
      rush_level: 'peak',
      demand_estimate: {
        level: 'peak',
        estimated_total_orders_range: '55-80 orders (estimate)',
        is_estimate: true,
        basis: 'Estimated evening metro exit rush profile for tea_snacks stall.',
      },
      stock_recommendations: [
        {
          product_id: 'masala_chai',
          product_name: 'Masala Chai',
          recommended_quantity: 45,
          unit: 'cups',
          action: 'prep_high',
          is_estimate: true,
          reasoning: 'Steady evening tea demand from returning commuters.',
        },
        {
          product_id: 'samosa',
          product_name: 'Aloo Samosa',
          recommended_quantity: 55,
          unit: 'pieces',
          action: 'prep_high',
          is_estimate: true,
          reasoning: 'Hot fried snacks peak during evening exit hours.',
        },
      ],
      slot_reasoning: 'Evening return commuters create sustained demand (estimate).',
    },
  ];

  return {
    catalog: [
      {
        id: 'masala_chai',
        name: 'Masala Chai',
        local_name: 'मसाला चहा',
        category: 'beverage',
        unit: 'cups',
        price_inr: 15,
        unit_price_inr: 15,
        est_stock: 120,
        estimated_quantity: 120,
        quantity_source: 'vendor_voice',
        is_estimate: true,
      },
      {
        id: 'aloo_samosa',
        name: 'Aloo Samosa',
        local_name: 'आलू समोसा',
        category: 'hot_snack',
        unit: 'pieces',
        price_inr: 20,
        unit_price_inr: 20,
        est_stock: 80,
        estimated_quantity: 80,
        quantity_source: 'visual_estimate',
        is_estimate: true,
      },
      {
        id: 'bun_maska',
        name: 'Bun Maska',
        local_name: 'बन मस्का',
        category: 'bakery',
        unit: 'pieces',
        price_inr: 25,
        unit_price_inr: 25,
        est_stock: 40,
        estimated_quantity: 40,
        quantity_source: 'visual_estimate',
        is_estimate: true,
      },
    ],
    stall_type: 'tea_snacks',
    rush_source: 'profile',
    vendor_busy_window: '17:00 - 20:30',
    plan: {
      stall_type: 'tea_snacks',
      rush_source: 'profile',
      is_estimate: true,
      estimation_disclaimer: 'All demand and stock quantities are planning estimates based on fallback metro rush profiles.',
      time_slots,
      slots: time_slots.map((s) => ({
        time: `${s.start_time} - ${s.end_time}`,
        label: s.label,
        intensity: s.rush_level === 'peak' || s.rush_level === 'high' ? 'busy' : 'slow',
        is_estimate: true,
        stock: s.stock_recommendations.map((r) => ({
          item: r.product_name,
          qty: r.recommended_quantity,
          unit: r.unit,
          is_estimate: true,
        })),
        action: s.slot_reasoning,
      })),
    },
    offers: {
      is_estimate: true,
      offers: [
        {
          slot: '17:00 - 20:30',
          item: 'Masala Chai + Aloo Samosa',
          text_mr: 'संध्याकाळचा मेट्रो स्पेशल! गरमागरम मसाला चहा + समोसा फक्त ₹३० मध्ये.',
          text_hi: 'शाम का मेट्रो स्पेशल! गरमागरम मसाला चाय + समोसा सिर्फ ₹३० में।',
          text_en: 'Evening Metro Special! Hot Masala Chai + Samosa for Rs 30.',
          board_line: 'EVENING RUSH: CHAI + SAMOSA ₹30',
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

export const state =
  process.env.PRELOAD_DEMO_STATE === 'true'
    ? createDemoState()
    : createInitialState();

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

export function getState() {
  return clone(state);
}

export function updateState(partial = {}) {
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

export function resetState({ demo = false } = {}) {
  const next = demo ? createDemoState() : createInitialState();
  for (const key of ALLOWED_KEYS) {
    state[key] = next[key];
  }
  return getState();
}

export function appendStepLog(step, summary, details = {}) {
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
