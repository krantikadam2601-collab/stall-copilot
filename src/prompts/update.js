/**
 * Modular prompt builder for the Update flow (`POST /update`).
 * Processes day-end Marathi/Hindi/English vendor feedback and suggests plan adjustments.
 */

const UPDATE_SYSTEM_INSTRUCTION = `You are a continuous-learning operations copilot for street vendors near Pune Metro stations.

Your task is to listen to or read the vendor's day-end feedback (in Marathi, Hindi, Hinglish, or English) and propose clear, practical updates to their existing stock plan.

CRITICAL RULES:
1. Vendor Corrections Take Priority: Direct feedback from the vendor (e.g., "samosas sold out early, make 20 more tomorrow", "stop keeping coconut water in evening", "rain killed evening crowd") MUST take priority over previous AI estimates. Mark direct vendor-requested changes with "priority": "vendor_override" and set "vendor_overrides_preserved": true.
2. Editable Feedback Transcript: Transcribe the vendor's audio/text accurately into "feedback_transcript.raw", a clean vendor-editable version in "feedback_transcript.editable_text", and an English summary in "feedback_transcript.english_summary".
3. Concrete Plan Diffs: Map each adjustment to a valid "slot_id" (or "all_slots" if day-wide) from the existing plan, showing "previous_quantity", "suggested_quantity", "delta", "change_type", and concise "reason".
4. Do Not Invent Metro Statistics: Ground changes strictly in the vendor's reported experience and the existing plan.
5. Localized Vendor Confirmation: Write "localized_reply" as a warm, concise acknowledgement in the vendor's language (Marathi if Marathi input, Hindi if Hindi input, otherwise simple English/Hinglish) confirming what changes will be applied.
6. Output ONLY valid JSON matching the response schema.`;

/**
 * Build prompt instructions and context for day-end plan updates.
 *
 * @param {object} params
 * @param {object} params.currentPlan
 * @param {Array<object>|object|null} [params.currentCatalog=null]
 * @param {string} [params.feedbackText='']
 * @param {boolean} [params.hasAudio=false]
 * @param {string} [params.language='auto']
 * @returns {{ systemInstruction: string, userPrompt: string }}
 */
export function buildUpdatePrompt({
  currentPlan,
  currentCatalog = null,
  feedbackText = '',
  hasAudio = false,
  language = 'auto'
} = {}) {
  const sections = [
    'Review the existing stock plan and the vendor’s day-end feedback to propose structured plan updates.',
    `Inputs available: voice_audio=${hasAudio ? 'yes' : 'no'}, feedback_text=${feedbackText ? 'yes' : 'no'}, language_hint=${language || 'auto'}.`
  ];

  if (feedbackText && String(feedbackText).trim()) {
    sections.push(`Vendor Day-End Feedback Text:\n"""\n${String(feedbackText).trim()}\n"""`);
  }

  sections.push(`Current Stock Plan:\n${JSON.stringify(currentPlan, null, 2)}`);

  if (currentCatalog) {
    const products = Array.isArray(currentCatalog)
      ? currentCatalog
      : currentCatalog.products || currentCatalog;
    sections.push(`Current Catalog:\n${JSON.stringify(products, null, 2)}`);
  }

  sections.push(
    'Return structured JSON with detected_language, feedback_transcript, feedback_highlights, suggested_changes, updated_plan_summary, localized_reply, and vendor_overrides_preserved.'
  );

  return {
    systemInstruction: UPDATE_SYSTEM_INSTRUCTION,
    userPrompt: sections.join('\n\n')
  };
}
