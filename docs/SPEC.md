# Footfall-Synced Stall Copilot — Backend & Integration Specification

This document defines the HTTP API contracts (Frontend ↔ Backend), the Gemini integration contract (Developer B ↔ Developer A), in-memory application state, data files, and deployment configuration for Developer D.

---

## 1. Architecture Overview

```text
Photo + Voice ──▶ POST /catalog  ──▶ save_catalog()      ──▶ Gemini extractCatalog()
Product Catalog ─▶ POST /plan     ──▶ get_rush_profile()  ──▶ Gemini generateStockPlan()
Stock Plan     ──▶ POST /offers   ──▶ create_offer()      ──▶ Gemini generateOffers()
Day-end Voice  ──▶ POST /update   ──▶ update_plan()       ──▶ Gemini updatePlan()
```

- **Runtime**: Node.js (CommonJS) + Express + Multer (`memoryStorage`)
- **Persistence**: In-memory only (`src/state.js`); no external database
- **Estimate Policy**: All demand estimates, footfall indices, and recommended stock quantities are labelled as estimates (`is_estimate: true`), except direct vendor-stated counts.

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

- **Content-Type**: `multipart/form-data` or `application/json`
- **Request Fields** (at least one input required):
  - `photo` or `image` (file, max 10 MB; `image/jpeg`, `image/png`, `image/webp`, `image/heic`, `image/heif`) — or `photo_base64`
  - `audio` or `voice` (file, max 10 MB; `audio/webm`, `audio/wav`, `audio/mpeg`, `audio/mp4`, `audio/ogg`, etc.) — or `audio_base64`
  - `transcript` / `voice_text` / `voice_input` (string, optional)
  - `catalog` / `items` (JSON array or JSON string, optional)
  - `stall_type` (string, optional)
  - `vendor_language` / `language` (string, optional, default `"English"`)
  - `station_name` (string, optional)

- **Success Response (`200 OK`)**:
  Returns both `catalog` (Developer A schema) and `items` (Developer C frontend schema):
```json
{
  "ok": true,
  "success": true,
  "catalog": [
    {
      "id": "item-1",
      "name": "Masala Chai",
      "local_name": "मसाला चहा",
      "category": "beverage",
      "unit": "cup",
      "price_estimate": 15,
      "price_inr": 15,
      "current_stock_estimate": 80,
      "est_stock": 80,
      "quantity_source": "vendor_voice",
      "is_estimate": false,
      "confidence": "high",
      "notes": ""
    }
  ],
  "items": [],
  "transcript": "माझ्याकडे मसाला चहा १५ रुपये, समोसा २० रुपये",
  "transcript_details": {
    "raw": "...",
    "editable_text": "...",
    "english_summary": "..."
  },
  "stall_type": "tea_snacks",
  "language": "mr",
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
  - `vendor_language` / `language` (string, optional)

- **Success Response (`200 OK`)**:
  Includes both `time_blocks` (Developer A schema) and `slots` (Developer C frontend schema), plus `rush_source` (`"timetable" | "profile" | "vendor"`):
```json
{
  "ok": true,
  "success": true,
  "stall_type": "tea_snacks",
  "rush_source": "profile",
  "vendor_busy_window": "17:30-20:30",
  "is_estimate": true,
  "estimate_disclaimer": "All demand and stock quantities are planning estimates.",
  "time_blocks": [
    {
      "window": "08:00-10:30",
      "label": "Morning Office Rush",
      "rush_level": "peak",
      "estimated_customers": 130,
      "demand_multiplier": 1.85,
      "is_estimate": true,
      "recommended_stock": [
        {
          "item_id": "item-1",
          "item": "Masala Chai",
          "unit": "cup",
          "recommended_qty_estimate": 75,
          "action": "prep_high",
          "is_estimate": true,
          "reasoning": "High morning commuter demand."
        }
      ],
      "prep_note": "Keep fresh chai batch ready by 07:50."
    }
  ],
  "slots": [
    {
      "time": "08:00-10:30",
      "label": "Morning Office Rush",
      "intensity": "busy",
      "is_estimate": true,
      "stock": [{ "item": "Masala Chai", "qty": 75, "unit": "cup", "is_estimate": true }],
      "action": "Keep fresh chai batch ready by 07:50."
    }
  ],
  "plan": {},
  "rush_profile": {},
  "gemini_mode": "gemini_live",
  "step_log": []
}
```

---

### 3.3 `POST /offers`
Generates localized promotional offers from the stock plan via Gemini `generateOffers()`.

- **Content-Type**: `application/json`
- **Request Body**:
  - Accepts either `{ plan, vendor_language, catalog, stall_type }` OR a direct plan object `{ stall_type, rush_source, time_blocks, slots }` (as sent by `public/app.js`). Falls back to `state.plan` if omitted.

- **Success Response (`200 OK`)**:
  Includes both `promotions` (Developer A schema) and `offers` (Developer C frontend schema):
```json
{
  "ok": true,
  "success": true,
  "offers": [
    {
      "offer_id": "offer-1",
      "slot": "17:30-20:30",
      "item": "Metro Rush Chai + Samosa Combo",
      "title": "Metro Rush Chai + Samosa Combo",
      "text_mr": "संध्याकाळचा मेट्रो स्पेशल! गरमागरम मसाला चहा + समोसा फक्त ₹३० मध्ये.",
      "text_hi": "शाम का मेट्रो स्पेशल! गरमागरम मसाला चाय + समोसा सिर्फ ₹30 में।",
      "text_en": "Evening Metro Special! Hot Masala Chai + Samosa for ₹30.",
      "board_line": "EVENING RUSH: CHAI + SAMOSA ₹30",
      "is_estimate": true
    }
  ],
  "promotions": [],
  "general_tips": [],
  "vendor_language": "bilingual",
  "gemini_mode": "gemini_live",
  "is_estimate": true,
  "step_log": []
}
```

---

### 3.4 `POST /update`
Updates an existing stock plan from day-end vendor voice or text feedback via Gemini `updatePlan()`.

- **Content-Type**: `multipart/form-data` or `application/json`
- **Request Fields**:
  - `audio` or `voice` (file, max 10 MB, optional if text feedback is provided) — or `audio_base64`
  - `text` / `feedback_text` / `transcript` / `voice_input` / `feedback` (string, optional if audio is provided)
  - `plan` (JSON object or JSON string, optional if already stored in `state.plan`)
  - `vendor_language` / `language` (string, optional, default `"English"`)

- **Success Response (`200 OK`)**:
  Returns both Developer A's fields (`plan`, `feedback_transcript`, `suggested_changes`, `changes_summary`) and Developer C's frontend fields (`transcript`, `sold_out`, `leftover`, `vendor_busy_window`, `plan_changes`):
```json
{
  "ok": true,
  "success": true,
  "plan": {},
  "transcript": "आज संध्याकाळी खूप गर्दी होती...",
  "feedback_transcript": "आज संध्याकाळी खूप गर्दी होती...",
  "sold_out": ["Vada Pav"],
  "leftover": ["Bun Maska (10)"],
  "vendor_busy_window": "17:30-20:30",
  "plan_changes": [
    { "item": "Vada Pav", "change": "+20 qty for 17:30-20:30", "is_estimate": true }
  ],
  "suggested_changes": [],
  "changes_summary": "Increased evening Vada Pav stock based on sell-out feedback.",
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

`src/tools.js` imports `./gemini` (CommonJS `require('./gemini')`) and resolves Developer A's exported functions:
- `extractCatalog` (aliases: `generateCatalog`, `analyzeCatalog`)
- `generateStockPlan` (alias: `generatePlan`)
- `generateOffers` (alias: `generatePromotionalOffers`)
- `updatePlan` (aliases: `generateUpdate`, `updatePlanFromFeedback`)
- `toHttpErrorResponse(err)`

When `src/gemini.js` is not yet populated on a branch, `src/tools.js` uses a structural fallback (`gemini_mode: "fallback_stub_gemini_unmerged"`) so endpoints remain inspectable; once Developer A's module is merged, live Gemini Flash calls are always executed (`gemini_mode: "gemini_live"`).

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

`package.json` requires (CommonJS — no `"type": "module"` needed):
- Dependencies: `express`, `multer`, and optional `dotenv`

Environment variables:
- `PORT` (default `8080`, Cloud Run standard)
- `GEMINI_API_KEY` (or `GOOGLE_API_KEY`, used by Developer A's `src/gemini.js`)
- `GEMINI_MODEL` (optional, default `"gemini-3.8-flash"` in `src/gemini.js`)
- `PRELOAD_DEMO_STATE` (`"true"` to preload demo stall state on server boot)
- `GEMINI_FALLBACK_ON_ERROR` (`"true"` to fall back to structural stubs if Gemini throws during offline demos; default `"false"`)
