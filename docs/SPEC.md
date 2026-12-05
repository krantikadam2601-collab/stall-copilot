# Footfall-Synced Stall Copilot — Backend & Integration Specification

This document defines the HTTP API contracts (Frontend ↔ Backend), the Gemini integration contract (Developer B ↔ Developer A), in-memory application state, data files, and deployment configuration for Developer D.

---

## 1. Architecture Overview

```text
Photo + Voice ──▶ POST /catalog  ──▶ save_catalog()      ──▶ Gemini analyzeCatalog()
Product Catalog ─▶ POST /plan     ──▶ get_rush_profile()  ──▶ Gemini generateStockPlan()
Stock Plan     ──▶ POST /offers   ──▶ create_offer()      ──▶ Gemini generatePromotionalOffers()
Day-end Voice  ──▶ POST /update   ──▶ update_plan()       ──▶ Gemini updatePlanFromFeedback()
```

- **Runtime**: Node.js (ES Modules, `"type": "module"` in `package.json`) + Express + Multer (`memoryStorage`)
- **Persistence**: In-memory only (`src/state.js`); no external database
- **Estimate Policy**: All demand estimates, footfall indices, and recommended quantities are labelled as estimates (`is_estimate: true`), except direct vendor-stated values.

---

## 2. In-Memory State (`src/state.js`)

```json
{
  "catalog": [],
  "stall_type": null,
  "rush_source": null,
  "plan": null,
  "offers": null,
  "step_log": [],
  "vendor_busy_window": null
}
```

Every agent tool (`save_catalog`, `get_rush_profile`, `generate_stock_plan`, `create_offer`, `update_plan`) appends a structured entry to `step_log`:

```json
{
  "step": "save_catalog",
  "timestamp": "2026-12-05T06:15:00.000Z",
  "summary": "Saved 3 catalog item(s) for stall_type=\"tea_snacks\".",
  "details": {}
}
```

### Demo State Preload (Developer D)
Since Cloud Run restarts clear in-memory state:
- Set `PRELOAD_DEMO_STATE=true` to boot with preloaded demo state.
- Or call `POST /reset?demo=true` at any time.

---

## 3. HTTP API Contracts (Frontend ↔ Backend)

All responses use JSON. Successful responses include `"ok": true` and `"success": true`. Error responses return:

```json
{
  "ok": false,
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable explanation",
    "details": null
  }
}
```

### 3.1 `POST /catalog`
Extracts and saves a normalized product catalogue from a stall photograph and/or voice input.

- **Content-Type**: `multipart/form-data` (used by `public/app.js`) or `application/json`
- **Request Fields** (at least one input required):
  - `photo` or `image` (file, max 10 MB; `image/jpeg`, `image/png`, `image/webp`, `image/heic`, `image/heif`) — or `photo_base64`
  - `audio` or `voice` (file, max 10 MB; `audio/webm`, `audio/wav`, `audio/mpeg`, `audio/mp4`, `audio/ogg`, etc.) — or `audio_base64`
  - `transcript` / `voice_text` / `voice_input` (string, optional)
  - `catalog` / `items` (JSON array or JSON string, optional)
  - `stall_type` (string, optional)
  - `language` / `vendor_language` (string, optional, default `"mr"`)

- **Success Response (`200 OK`)**:
```json
{
  "ok": true,
  "success": true,
  "stall_type": "Tea & Snacks Stall (Chai / Samosa / Bun)",
  "stall_type_key": "tea_snacks",
  "language": "mr",
  "transcript": "माझ्याकडे मसाला चहा १५ रुपये, समोसा २० रुपये...",
  "transcript_detail": {
    "raw": "...",
    "editable_text": "...",
    "english_summary": "..."
  },
  "items": [
    {
      "id": "masala_chai",
      "name": "Masala Chai",
      "local_name": "मसाला चहा",
      "category": "beverage",
      "unit": "cups",
      "price_inr": 15,
      "unit_price_inr": 15,
      "est_stock": 120,
      "estimated_quantity": 120,
      "quantity_source": "vendor_voice",
      "is_estimate": false,
      "confidence": "high",
      "notes": ""
    }
  ],
  "catalog": [],
  "products": [],
  "gemini_mode": "gemini_live",
  "is_estimate": true,
  "step_log": []
}
```

---

### 3.2 `POST /plan`
Generates a time-based demand and stock plan using `get_rush_profile()` + Gemini `generateStockPlan()`.

- **Content-Type**: `application/json`
- **Request Body**:
  - `catalog` / `items` (array, optional if already saved in `state.catalog`)
  - `stall_type` (string, optional; defaults to `state.stall_type`)
  - `vendor_busy_window` (string, optional, e.g. `"17:30 - 19:30"`)
  - `rush_profile` (object or array of slots, optional override)
  - `station_name` (string, optional)
  - `language` (string, optional, default `"mr"`)

- **Success Response (`200 OK`)**:
  Includes both `slots` (consumed by `public/app.js`) and `time_slots` (canonical Gemini schema for `/offers` and `/update`), plus `rush_source` (`"timetable" | "profile" | "vendor"`).
```json
{
  "ok": true,
  "success": true,
  "stall_type": "Tea & Snacks Stall (Chai / Samosa / Bun)",
  "stall_type_key": "tea_snacks",
  "rush_source": "profile",
  "vendor_busy_window": "17:30 - 20:30",
  "is_estimate": true,
  "estimation_disclaimer": "All demand and stock quantities are planning estimates.",
  "slots": [
    {
      "slot_id": "morning_office_rush",
      "time": "07:30 - 10:30",
      "label": "Morning Office Rush",
      "intensity": "busy",
      "is_estimate": true,
      "stock": [
        { "item": "Masala Chai", "qty": 55, "unit": "cups", "is_estimate": true }
      ],
      "action": "Morning commuter rush near metro exit."
    }
  ],
  "time_slots": [],
  "gemini_mode": "gemini_live",
  "step_log": []
}
```

---

### 3.3 `POST /offers`
Generates localized Marathi/Hindi/English promotional offers from the stock plan.

- **Content-Type**: `application/json`
- **Request Body**:
  - Accepts either `{ plan, vendor_language, catalog, stall_type }` OR a direct plan object `{ stall_type, rush_source, slots, time_slots }` (as posted by `public/app.js`). Falls back to `state.plan` if omitted.

- **Success Response (`200 OK`)**:
```json
{
  "ok": true,
  "success": true,
  "offers": [
    {
      "offer_id": "offer_evening",
      "slot": "17:00 - 20:30",
      "slot_id": "evening_return_peak",
      "item": "Masala Chai + Aloo Samosa",
      "title": "Metro Rush Quick Combo",
      "text_mr": "संध्याकाळचा मेट्रो स्पेशल! गरमागरम मसाला चहा + समोसा फक्त ₹३० मध्ये.",
      "text_hi": "शाम का मेट्रो स्पेशल! गरमागरम मसाला चाय + समोसा सिर्फ ₹३० में।",
      "text_en": "Evening Metro Special! Hot Masala Chai + Samosa for Rs 30.",
      "board_line": "EVENING RUSH: CHAI + SAMOSA ₹30",
      "is_estimate": true
    }
  ],
  "general_tips": [],
  "vendor_language": "bilingual",
  "gemini_mode": "gemini_live",
  "is_estimate": true,
  "step_log": []
}
```

---

### 3.4 `POST /update`
Updates an existing stock plan from day-end vendor voice or text feedback.

- **Content-Type**: `multipart/form-data` (used by `public/app.js`) or `application/json`
- **Request Fields**:
  - `audio` or `voice` (file, max 10 MB, optional if text feedback is provided) — or `audio_base64`
  - `text` / `feedback_text` / `transcript` / `voice_input` / `feedback` (string, optional if audio is provided)
  - `plan` (JSON object or JSON string, optional if already stored in `state.plan`)
  - `language` / `vendor_language` (string, optional, default `"auto"`)

- **Success Response (`200 OK`)**:
```json
{
  "ok": true,
  "success": true,
  "transcript": "आज संध्याकाळी खूप गर्दी होती...",
  "feedback_transcript": { "raw": "...", "editable_text": "...", "english_summary": "..." },
  "sold_out": ["Vada Pav", "Samosa"],
  "leftover": ["Bun Maska (10)"],
  "vendor_busy_window": "17:30 - 19:30",
  "plan_changes": [
    {
      "item": "Vada Pav",
      "change": "+20 qty for Evening Return Peak",
      "slot_id": "evening_return_peak",
      "previous_quantity": 35,
      "suggested_quantity": 55,
      "delta": 20,
      "unit": "pieces",
      "change_type": "increase",
      "priority": "vendor_override",
      "reason": "Sold out during evening metro peak.",
      "is_estimate": true
    }
  ],
  "plan": {},
  "gemini_mode": "gemini_live",
  "is_estimate": true,
  "step_log": []
}
```

---

### 3.5 Utility Endpoints
- `GET /health` — Returns `{ ok, success, status, uptime_seconds, gemini_ready, state_summary }`.
- `GET /state` — Returns `{ ok: true, success: true, state }`.
- `POST /reset` — Clears in-memory state (`?demo=true` or `{ "demo": true }` loads the prebuilt demo state).

---

## 4. Developer A (`src/gemini.js`) Integration Contract

`src/tools.js` dynamically imports `./gemini.js` (ESM) and invokes Developer A's exported functions:
- `analyzeCatalog({ image, audio, voiceText, existingCatalog, language })`
- `generateStockPlan({ catalog, stallType, rushProfile, constraints, language })`
- `generatePromotionalOffers({ plan, catalog, stallType, preferredLanguage })`
- `updatePlanFromFeedback({ currentPlan, currentCatalog, audio, feedbackText, language })`
- `toHttpErrorResponse(err)`

When `src/gemini.js` is not yet populated on a branch, `src/tools.js` falls back cleanly to deterministic stubs (`gemini_mode: "fallback_stub"`).

---

## 5. Data Files & Estimate Policy

- `src/data/pink_line_timetable.json`:
  - `reliable_station_timetable_available` is `false` because exact station-by-station Pune Metro Line 3 (Maan–District Court) departure schedules vary by station and are not bundled from a live feed.
  - `get_rush_profile()` falls back to `src/data/rush_profiles.json` (`rush_source = "profile"` or `"vendor"` if `vendor_busy_window` is provided).
- `src/data/rush_profiles.json`:
  - Contains 8 stall categories + aliases (`tea_snacks`, `breakfast_tiffin`, `street_food`, `beverages_juice`, `fruits_produce`, `flowers_puja`, `accessories_mobile`, `general`).
  - All demand metrics are explicitly tagged `"is_estimate": true`.

---

## 6. Dependencies & Environment Variables (Developer D)

`package.json` requires:
- `"type": "module"` (required by both Developer A's Gemini modules and Backend ESM files)
- Dependencies: `express`, `multer`, and optional `dotenv`

Environment variables:
- `PORT` (default `8080`, Cloud Run standard)
- `GEMINI_API_KEY` (or `GOOGLE_API_KEY`, used by Developer A's `src/gemini.js`)
- `GEMINI_MODEL` (optional, default `"gemini-3.8-flash"` in `src/gemini.js`)
- `PRELOAD_DEMO_STATE` (`"true"` to preload demo stall state on server boot)
- `GEMINI_FALLBACK_ON_ERROR` (`"true"` to fall back to deterministic stubs if Gemini throws during offline demos; default `"false"`)
