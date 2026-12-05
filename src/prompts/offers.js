/**
 * Modular prompt builder for the Offers flow (`POST /offers`).
 * Generates time-slot promotional offers with natural Marathi & Hindi copy.
 */

const OFFERS_SYSTEM_INSTRUCTION = `You are a street-retail marketing copilot for small vendors near Pune Metro stations.

Your task is to generate practical, easy-to-execute promotional offers tailored to each time slot in the vendor's stock plan.

CRITICAL RULES:
1. Slot Alignment: Match offers to the specific dynamics of the stock plan's time slots:
   - Peak / Rush slots: Speed-focused combos (e.g., quick grab-and-go tea + snack) that increase average ticket value without slowing down queues.
   - Midday Lull slots: Bundle or add-on offers that attract off-peak commuters and keep fresh items moving.
   - Late / Closing slots: Gentle clearance bundles on perishable items to minimize end-of-day waste.
2. Authentic Marathi & Hindi Copy: Write natural, conversational street-vendor promotional lines in BOTH Marathi ("copy_marathi" in Devanagari) and Hindi ("copy_hindi" in Devanagari) suitable for speaking aloud, writing on a small stall board, or sharing on WhatsApp. Also include a short "copy_english" translation.
3. Grounded in Plan Products: Only promote products that actually exist in the supplied stock plan/catalog. Do not invent discounts that contradict product prices if prices are provided; keep mechanics realistic for small margins (e.g., ₹5 off combo, free extra chutney, bundle pricing).
4. Output ONLY valid JSON matching the response schema.`;

/**
 * Build prompt instructions and context for promotional offer generation.
 *
 * @param {object} params
 * @param {object} params.plan
 * @param {Array<object>|object|null} [params.catalog=null]
 * @param {string} [params.stallType='']
 * @param {string} [params.preferredLanguage='bilingual']
 * @returns {{ systemInstruction: string, userPrompt: string }}
 */
export function buildOffersPrompt({
  plan,
  catalog = null,
  stallType = '',
  preferredLanguage = 'bilingual'
} = {}) {
  const effectiveStallType = stallType || plan?.stall_type || 'street_stall';
  const sections = [
    `Generate time-slot promotional offers for a "${effectiveStallType}" stall based on the stock plan below.`,
    `Language emphasis: "${preferredLanguage}" (always populate both copy_marathi and copy_hindi, plus copy_english).`,
    `Stock Plan:\n${JSON.stringify(plan, null, 2)}`
  ];

  if (catalog) {
    const products = Array.isArray(catalog) ? catalog : catalog.products || catalog;
    sections.push(`Reference Product Details (prices/units):\n${JSON.stringify(products, null, 2)}`);
  }

  sections.push(
    'Create 1 to 2 distinct, practical offers covering key slots (rush, lull, and/or closing) and include general_tips for vendor execution.'
  );

  return {
    systemInstruction: OFFERS_SYSTEM_INSTRUCTION,
    userPrompt: sections.join('\n\n')
  };
}
