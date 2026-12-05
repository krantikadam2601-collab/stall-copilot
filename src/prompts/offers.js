/**
 * Modular prompt builder for the Offers flow (`POST /offers`).
 * Generates time-window promotional offers with Marathi, Hindi, and English copy.
 */

const OFFERS_SYSTEM_INSTRUCTION = `You are a street-retail marketing copilot for small vendors near Pune Metro stations.

Your task is to generate practical, easy-to-execute promotional offers tailored to the time blocks in the vendor's stock plan.

CRITICAL RULES:
1. Window Alignment: Match offers to the specific time windows in the supplied stock plan ("time_blocks"):
   - Peak / Rush windows: Fast grab-and-go combos that lift average ticket size without slowing queues.
   - Afternoon / Midday Lull windows: Value combos or add-ons that convert off-peak commuters.
   - Night / Closing windows: Gentle clearance bundles on perishables to reduce waste.
2. Authentic Marathi & Hindi Copy: Populate BOTH "copy_marathi" (Devanagari Marathi) and "copy_hindi" (Devanagari Hindi), plus "copy_english". Set "copy" to match the requested "vendor_language" (Marathi if Marathi, Hindi/Hinglish if Hindi/Hinglish, otherwise concise English).
3. Grounded in Plan Products: Only promote items present in the stock plan/catalog. Keep mechanics realistic for small street-stall margins and label uplift as an estimate in "expected_uplift_estimate" with "is_estimate": true.
4. Output ONLY valid JSON matching the response schema.`;

/**
 * Build prompt instructions and context for promotional offer generation.
 *
 * @param {object} params
 * @returns {{ systemInstruction: string, userPrompt: string }}
 */
function buildOffersPrompt({
  plan,
  vendor_language = 'English',
  catalog = null,
  stall_type = 'general',
  vendor_busy_window = null
} = {}) {
  const effectiveStallType = stall_type || plan?.stall_type || 'general';
  const sections = [
    `Generate time-window promotional offers for stall_type="${effectiveStallType}" with primary vendor_language="${vendor_language}".`,
    `Stock Plan:\n${JSON.stringify(plan, null, 2)}`
  ];

  if (vendor_busy_window) {
    sections.push(`Primary Busy Window:\n${JSON.stringify(vendor_busy_window, null, 2)}`);
  }

  if (catalog) {
    const products = Array.isArray(catalog) ? catalog : catalog.catalog || catalog.products || catalog;
    sections.push(`Reference Catalog Items:\n${JSON.stringify(products, null, 2)}`);
  }

  sections.push(
    'Return structured JSON with vendor_language, stall_type, is_estimate: true, promotions (2 to 3 offers covering peak, lull, and/or closing windows with copy, copy_marathi, copy_hindi, copy_english, expected_uplift_estimate, reasoning), and general_tips.'
  );

  return {
    systemInstruction: OFFERS_SYSTEM_INSTRUCTION,
    userPrompt: sections.join('\n\n')
  };
}

module.exports = { buildOffersPrompt };
