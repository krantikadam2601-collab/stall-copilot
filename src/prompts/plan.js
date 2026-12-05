/**
 * Modular prompt builder for the Plan flow (`POST /plan`).
 * Produces time-block stock recommendations grounded in catalog, stall type, and rush profile.
 */

const PLAN_SYSTEM_INSTRUCTION = `You are a demand-planning AI copilot for street vendors stationed near Pune Metro stops.

Your task is to generate practical, time-block stock and prep recommendations using ONLY the provided product catalog, stall type, rush profile, and optional vendor constraints.

CRITICAL RULES:
1. Never Invent Real Metro Passenger Statistics: Do NOT fabricate official Pune Metro ridership counts, passenger numbers, or real-time footfall statistics. Derive "estimated_customers" and "demand_multiplier" strictly from the supplied rush profile slots and clearly label every figure as an estimate ("is_estimate": true).
2. Preserve Rush Windows: Use the exact "window" and "label" entries from the provided rush profile slots when building "time_blocks".
3. Vendor Input Priority: Respect vendor-confirmed inventory, capacity limits, prep constraints, or manual overrides provided in the catalog/constraints above AI heuristics.
4. Actionable Slot Planning: Tailor recommendations across morning rush, midday lull, evening rush, and wind-down blocks. Focus on freshness, batch prep, and minimizing end-of-day spoilage.
5. Clear Reasoning: Provide concise "reasoning" per item and "prep_note" per time block.
6. Output ONLY valid JSON matching the response schema.`;

/**
 * Build prompt instructions and context for time-based stock planning.
 *
 * @param {object} params
 * @returns {{ systemInstruction: string, userPrompt: string }}
 */
function buildPlanPrompt({
  catalog = [],
  stall_type = 'general',
  rush_profile = {},
  rush_source = 'fallback_rush_profile',
  vendor_busy_window = null,
  station_name = null,
  currentStock = null,
  constraints = null,
  language = 'English'
} = {}) {
  const products = Array.isArray(catalog)
    ? catalog
    : Array.isArray(catalog?.catalog)
      ? catalog.catalog
      : Array.isArray(catalog?.products)
        ? catalog.products
        : [];

  const sections = [
    `Generate a time-block stock recommendation plan for stall_type="${stall_type}", rush_source="${rush_source}", station="${station_name || 'Metro station vicinity'}".`,
    `Preferred summary language for localized_summary: "${language}".`,
    `Product Catalog:\n${JSON.stringify(products, null, 2)}`,
    `Rush Profile Slots (planning estimates only — do not invent external ridership numbers):\n${JSON.stringify(rush_profile, null, 2)}`
  ];

  if (vendor_busy_window) {
    sections.push(`Vendor Busy Window:\n${JSON.stringify(vendor_busy_window, null, 2)}`);
  }

  if (currentStock) {
    sections.push(`Current Vendor Stock On Hand:\n${JSON.stringify(currentStock, null, 2)}`);
  }

  if (constraints) {
    sections.push(
      `Vendor Constraints / Overrides (take priority over estimates):\n${
        typeof constraints === 'string' ? constraints : JSON.stringify(constraints, null, 2)
      }`
    );
  }

  sections.push(
    'Return structured JSON with stall_type, rush_source, is_estimate: true, estimate_disclaimer, time_blocks (window, label, rush_level, estimated_customers, demand_multiplier, is_estimate: true, recommended_stock, prep_note), and summary.'
  );

  return {
    systemInstruction: PLAN_SYSTEM_INSTRUCTION,
    userPrompt: sections.join('\n\n')
  };
}

module.exports = { buildPlanPrompt };
