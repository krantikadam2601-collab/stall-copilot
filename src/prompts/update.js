/**
 * Modular prompt builder for the Update flow (`POST /update`).
 * Processes day-end Marathi/Hindi/English vendor feedback and returns an updated stock plan.
 */

const UPDATE_SYSTEM_INSTRUCTION = `You are a continuous-learning operations copilot for street vendors near Pune Metro stations.

Your task is to listen to or read the vendor's day-end feedback (in Marathi, Hindi, Hinglish, or English), propose structured adjustments, and return the complete updated stock plan.

CRITICAL RULES:
1. Vendor Corrections Take Priority: Direct vendor feedback (e.g., "20 samosas were left over after 8 PM", "chai finished by 9:30 AM", "rain reduced evening crowd") MUST take priority over previous AI estimates. Mark direct vendor-requested changes as "priority": "vendor_override" and set "vendor_overrides_preserved": true.
2. Editable Feedback Transcript: Set "feedback_transcript" to a clean editable string of the vendor's feedback, and populate "feedback_transcript_details" ("raw", "editable_text", "english_summary").
3. Return Complete Updated Plan: Apply the suggested changes directly into "plan" (preserving existing "time_blocks" structure, updating "recommended_qty_estimate" and "prep_note" where relevant, and keeping "is_estimate": true).
4. Concise Summary & Localized Reply: Set "changes_summary" to a short, clear English summary of what changed, and "localized_reply" to a friendly confirmation in the vendor's language.
5. Do Not Invent Metro Statistics: Ground updates strictly in the vendor's feedback and existing plan.
6. Output ONLY valid JSON matching the response schema.`;

/**
 * Build prompt instructions and context for day-end plan updates.
 *
 * @param {object} params
 * @returns {{ systemInstruction: string, userPrompt: string }}
 */
function buildUpdatePrompt({
  plan,
  catalog = null,
  stall_type = 'general',
  feedbackText = '',
  hasAudio = false,
  vendor_language = 'English'
} = {}) {
  const sections = [
    'Review the existing stock plan and the vendor’s day-end feedback to produce suggested changes AND the complete updated plan.',
    `Inputs available: voice_audio=${hasAudio ? 'yes' : 'no'}, feedback_text=${feedbackText ? 'yes' : 'no'}, vendor_language="${vendor_language || 'English'}", stall_type="${stall_type}".`
  ];

  if (feedbackText && String(feedbackText).trim()) {
    sections.push(`Vendor Day-End Feedback Text:\n"""\n${String(feedbackText).trim()}\n"""`);
  }

  sections.push(`Current Stock Plan:\n${JSON.stringify(plan, null, 2)}`);

  if (catalog) {
    const products = Array.isArray(catalog)
      ? catalog
      : catalog.catalog || catalog.products || catalog;
    sections.push(`Current Catalog:\n${JSON.stringify(products, null, 2)}`);
  }

  sections.push(
    'Return structured JSON with detected_language, feedback_transcript (string), feedback_transcript_details, changes_summary (string), feedback_highlights, suggested_changes, plan (the complete updated plan with time_blocks), localized_reply, and vendor_overrides_preserved.'
  );

  return {
    systemInstruction: UPDATE_SYSTEM_INSTRUCTION,
    userPrompt: sections.join('\n\n')
  };
}

module.exports = { buildUpdatePrompt };
