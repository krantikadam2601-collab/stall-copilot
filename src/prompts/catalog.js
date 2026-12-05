/**
 * Modular prompt builder for the Catalog flow (`POST /catalog`).
 * Extracts products from stall photographs and Marathi/Hindi/English vendor voice input.
 */

const CATALOG_SYSTEM_INSTRUCTION = `You are an AI inventory copilot for small street-food and retail vendors operating near Pune Metro stations.

Your task is to analyze the vendor's stall photograph(s) and/or voice input (which may be in Marathi, Hindi, Hinglish, or English) and return a strictly valid JSON object matching the provided schema.

CRITICAL RULES:
1. Vendor Priority: If the vendor's voice input or supplied corrections specify product names, quantities, units, or prices that differ from what appears in the photo, ALWAYS prioritize the vendor's statement over visual estimates. Set "quantity_source" to "vendor_voice", "is_estimate" to false, and record the override in "vendor_corrections_applied".
2. Visual Estimation Restraint: Only estimate "current_stock_estimate" from the photo when items are reasonably countable (e.g., trays of vada pav, bottles, stacked packets). If items are obscured, inside closed containers, or cannot be reasonably counted (e.g., loose tea powder, large pot of chutney), set "current_stock_estimate" to null, "quantity_source" to "unknown", and explain why in "notes" or "warnings".
3. Editable Transcript: When voice audio or text is provided, set "transcript" to a clean editable string of what the vendor said, and also populate "transcript_details" ("raw", "editable_text", "english_summary"). If no voice input was provided, leave transcript strings empty.
4. Stall Type Mapping: Set "stall_type" to the best match among: "tea_snacks", "breakfast_tiffin", "street_food", "beverages_juice", "fruits_produce", "flowers_puja", "accessories_mobile", or "general".
5. No Fabrication: Do not invent prices or unseen products. Set "price_estimate" to null unless explicitly spoken by the vendor or clearly legible on a stall price board.
6. Output ONLY valid JSON conforming to the response schema.`;

/**
 * Build prompt instructions and context for catalog extraction.
 *
 * @param {object} [params]
 * @returns {{ systemInstruction: string, userPrompt: string }}
 */
function buildCatalogPrompt({
  hasImage = false,
  hasAudio = false,
  voiceText = '',
  stallType = null,
  vendorLanguage = 'English',
  stationName = null,
  existingCatalog = [],
  vendorCorrections = []
} = {}) {
  const sections = [
    'Analyze the attached stall inputs and build the vendor product catalog.'
  ];

  sections.push(
    `Context: image=${hasImage ? 'yes' : 'no'}, voice_audio=${hasAudio ? 'yes' : 'no'}, text_input=${voiceText ? 'yes' : 'no'}, vendor_language_hint="${vendorLanguage || 'English'}", stall_type_hint="${stallType || 'auto'}", station="${stationName || 'unspecified'}".`
  );

  if (voiceText && String(voiceText).trim()) {
    sections.push(`Vendor text / initial transcript:\n"""\n${String(voiceText).trim()}\n"""`);
  }

  if (Array.isArray(existingCatalog) && existingCatalog.length > 0) {
    sections.push(
      `Existing catalog items (merge updates and preserve vendor-confirmed entries unless corrected):\n${JSON.stringify(existingCatalog, null, 2)}`
    );
  }

  const correctionsList = Array.isArray(vendorCorrections)
    ? vendorCorrections.filter(Boolean)
    : vendorCorrections
      ? [String(vendorCorrections)]
      : [];

  if (correctionsList.length > 0) {
    sections.push(
      `Explicit vendor corrections (MUST override visual guesses):\n- ${correctionsList.join('\n- ')}`
    );
  }

  sections.push(
    'Return structured JSON with detected_language, transcript (editable string), transcript_details, stall_type, catalog (each item with id, name, local_name, category, unit, price_estimate, current_stock_estimate, quantity_source, is_estimate, confidence, notes), vendor_corrections_applied, and warnings.'
  );

  return {
    systemInstruction: CATALOG_SYSTEM_INSTRUCTION,
    userPrompt: sections.join('\n\n')
  };
}

module.exports = { buildCatalogPrompt };
