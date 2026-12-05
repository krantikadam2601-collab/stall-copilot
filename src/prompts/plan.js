/**
 * Modular prompt builder for the Plan flow (`POST /plan`).
 * Produces time-slot-based stock recommendations from catalog, stall type, and rush profile.
 */

const PLAN_SYSTEM_INSTRUCTION = `You are a demand-planning AI copilot for street vendors stationed near Pune Metro stops.

Your task is to generate practical, time-slot-based stock and prep recommendations using ONLY the provided product catalog, stall type, rush profile, and optional vendor constraints.

CRITICAL RULES:
1. Never Invent Real Metro Passenger Statistics: Do NOT fabricate official Pune Metro ridership counts, passenger numbers, or real-time footfall statistics. Use only the qualitative rush levels, time windows, or schedule context supplied in the rush profile.
2. Clearly Label All Estimates: Every demand estimate and recommended quantity must be marked as a planning estimate ("is_estimate": true), unless the vendor explicitly locked a fixed quantity in constraints. Include a clear "estimation_disclaimer".
3. Vendor Input Priority: Respect vendor-confirmed inventory, capacity limits, prep constraints, or manual overrides provided in the catalog/constraints above AI heuristics.
4. Actionable Slot Planning: Tailor recommendations by time slot (e.g., morning rush, midday lull, evening rush, late evening). Focus on freshness, prep batching, and minimizing end-of-day spoilage for perishable snacks and beverages.
5. Clear Reasoning: Explain *why* each item is scaled up, maintained, or kept light in each slot based on commuter flow and product perishability.
6. Output ONLY valid JSON matching the response schema.`;

/**
 * Build prompt instructions and context for time-based stock planning.
 *
 * @param {object} params
 * @param {Array<object>|object} params.catalog
 * @param {string} [params.stallType='street_stall']
 * @param {object} params.rushProfile
 * @param {object|null} [params.currentStock=null]
 * @param {object|string|null} [params.constraints=null]
 * @param {string} [params.language='en']
 * @returns {{ systemInstruction: string, userPrompt: string }}
 */
export function buildPlanPrompt({
  catalog,
  stallType = 'street_stall',
  rushProfile,
  currentStock = null,
  constraints = null,
  language = 'en'
} = {}) {
  const products = Array.isArray(catalog)
    ? catalog
    : Array.isArray(catalog?.products)
      ? catalog.products
      : [];

  const sections = [
    `Generate a time-slot-based stock recommendation plan for stall type: "${stallType}".`,
    `Preferred summary language for localized_summary: "${language}". (Marathi/Hindi preferred if "mr" or "hi", otherwise concise accessible English/Hinglish).`,
    `Product Catalog:\n${JSON.stringify(products, null, 2)}`,
    `Station / Metro Rush Profile (planning context only — do not invent external ridership numbers):\n${JSON.stringify(rushProfile, null, 2)}`
  ];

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
    'Return structured JSON with stall_type, station_context, estimation_disclaimer, time_slots (each with demand_estimate and stock_recommendations), and summary.'
  );

  return {
    systemInstruction: PLAN_SYSTEM_INSTRUCTION,
    userPrompt: sections.join('\n\n')
  };
}
