# Footfall-Synced Stall Copilot — Backend & Integration Specification

This document defines the HTTP API contracts (Frontend ↔ Backend), the Gemini module contract (Developer B ↔ Developer A), in-memory application state, data files, and deployment configuration for Developer D.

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
- **Estimate Policy**: All demand indices, customer counts, stock quantities, and uplift projections **must** be labelled as estimates (`is_estimate: true`).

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
- Set `PRELOAD_DEMO_STATE=true` in environment variables to boot with a preloaded demo state (`tea_snacks` stall, catalog, plan, offers, and step log).
- Or call `POST /reset?demo=true` to reset to the demo state at any time.

---

## 3. HTTP API Contracts (Frontend ↔ Backend)

All responses use JSON. Successful responses include `"success": true`. Error responses use:

```json
{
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

- **Content-Type**: `multipart/form-data` (recommended) or `application/json`
- **Request Fields** (at least one of photo, audio, voice_text, or catalog is required):
  - `photo` or `image` (file, max 10 MB; `image/jpeg`, `image/png`, `image/webp`, `image/heic`, `image/heif`) — or `photo_base64` in JSON
  - `audio` or `voice` (file, max 10 MB; `audio/webm`, `audio/wav`, `audio/mpeg`, `audio/mp4`, `audio/ogg`, etc.) — or `audio_base64` in JSON
  - `voice_text` / `transcript` / `voice_input` (string, optional)
  - `catalog` (JSON array or JSON string, optional — allows direct save/edit from UI)
  - `stall_type` (string, optional, e.g. `tea_snacks`, `street_food`, `beverages_juice`, `breakfast_tiffin`, `fruits_produce`, `flowers_puja`, `accessories_mobile`, `general`)
  - `vendor_language` (string, optional, default `"English"`)
  - `station_name` (string, optional)

- **Success Response (`200 OK`)**:
```json
{
  "success": true,
  "catalog": [
    {
      "id": "item-1",
      "name": "Masala Chai",
      "category": "beverage",
      "unit": "cup",
      "price_estimate": 15,
      "current_stock_estimate": 80,
      "is_estimate": true
    }
  ],
  "transcript": "Chai 15 rupees, samosa 20 rupees",
  "stall_type": "tea_snacks",
  "vendor_language": "English",
  "gemini_mode": "gemini_live",
  "is_estimate": true,
  "step_log": []
}
```

---

### 3.2 `POST /plan`
Generates a time-based demand and stock plan using `get_rush_profile()` + Gemini.

- **Content-Type**: `application/json` (or `application/x-www-form-urlencoded`)
- **Request Body**:
  - `catalog` (array, optional if already stored in `state.catalog`)
  - `stall_type` (string, optional; defaults to `state.stall_type` or `"general"`)
  - `rush_profile` (object or array of slots, optional override; if omitted, uses `pink_line_timetable.json` if reliable timings exist, otherwise falls back to `rush_profiles.json`)
  - `station_name` (string, optional)

- **Success Response (`200 OK`)**:
```json
{
  "success": true,
  "plan": {
    "stall_type": "tea_snacks",
    "rush_source": "fallback_rush_profile",
    "vendor_busy_window": {
      "primary_window": "17:30-20:30",
      "secondary_window": "08:00-10:30",
      "label": "Evening Return Rush & Morning Office Rush",
      "is_estimate": true
    },
    "is_estimate": true,
    "estimate_disclaimer": "All customer counts and stock quantities are estimates.",
    "time_blocks": [
      {
        "window": "08:00-10:30",
        "label": "Morning Office Rush",
        "rush_level": "peak",
        "estimated_customers": 104,
        "demand_multiplier": 1.85,
        "is_estimate": true,
        "recommended_stock": [
          {
            "item_id": "item-1",
            "item": "Masala Chai",
            "unit": "cup",
            "recommended_qty_estimate": 45,
            "is_estimate": true
          }
        ],
        "prep_note": "Prepare fresh batch before 08:00."
      }
    ]
  },
  "stall_type": "tea_snacks",
  "rush_source": "fallback_rush_profile",
  "vendor_busy_window": {},
  "rush_profile": {},
  "gemini_mode": "gemini_live",
  "is_estimate": true,
  "step_log": []
}
```

---

### 3.3 `POST /offers`
Generates localized promotional offers and vendor-ready copy from the stock plan.

- **Content-Type**: `application/json`
- **Request Body**:
  - `plan` (object, optional if already stored in `state.plan`)
  - `vendor_language` (string, optional, e.g. `"Hindi"`, `"English"`, `"Hinglish"`, default `"English"`)
  - `catalog` (array, optional)
  - `stall_type` (string, optional)

- **Success Response (`200 OK`)**:
```json
{
  "success": true,
  "offers": {
    "vendor_language": "Hindi",
    "stall_type": "tea_snacks",
    "is_estimate": true,
    "promotions": [
      {
        "title": "मेट्रो रश स्पेशल कॉम्बो",
        "target_window": "17:30-20:30",
        "copy": "गरमागरम मसाला चाय + समोसा कॉम्बो शाम के रश में तुरंत पाएं!",
        "expected_uplift_estimate": "10-15% faster queue conversion (estimate)",
        "is_estimate": true
      }
    ]
  },
  "vendor_language": "Hindi",
  "gemini_mode": "gemini_live",
  "is_estimate": true,
  "step_log": []
}
```

---

### 3.4 `POST /update`
Updates an existing stock plan from day-end vendor voice or text feedback.

- **Content-Type**: `multipart/form-data` or `application/json`
- **Request Fields**:
  - `audio` or `voice` (file, max 10 MB, optional if `feedback_text` is provided) — or `audio_base64` in JSON
  - `feedback_text` / `transcript` / `voice_input` / `feedback` (string, optional if `audio` is provided)
  - `plan` (JSON object or JSON string, optional if already stored in `state.plan`)
  - `vendor_language` (string, optional)

- **Success Response (`200 OK`)**:
```json
{
  "success": true,
  "plan": {},
  "feedback_transcript": "20 samosas were left over after 8 PM",
  "changes_summary": "Reduced estimated evening samosa quantity by ~15%.",
  "gemini_mode": "gemini_live",
  "is_estimate": true,
  "step_log": []
}
```

---

### 3.5 Utility Endpoints
- `GET /health` — Returns `{ success, status, uptime_seconds, gemini_ready, state_summary }`.
- `GET /state` — Returns `{ success: true, state }`.
- `POST /reset` — Clears in-memory state (`?demo=true` or `{ "demo": true }` loads the prebuilt demo state).

---

## 4. Developer A (`src/gemini.js`) Integration Contract

`src/tools.js` imports `./gemini` (CommonJS `module.exports`) and expects the following four `async` functions. While `src/gemini.js` is not yet populated, `src/tools.js` automatically runs a deterministic fallback stub (`gemini_mode: "fallback_stub"`). Once Developer A exports these functions, `src/tools.js` invokes them directly (`gemini_mode: "gemini_live"`).

### 4.1 `extractCatalog(input)`
- **Input**:
  ```js
  {
    photoBuffer,    // Buffer | null
    photoMimeType,  // string | null
    audioBuffer,    // Buffer | null
    audioMimeType,  // string | null
    voiceText,      // string
    stallType,      // string | null
    vendorLanguage, // string
    stationName     // string | null
  }
  ```
- **Expected Return**:
  ```js
  {
    catalog: [
      { id, name, category, unit, price_estimate, current_stock_estimate, is_estimate: true }
    ],
    transcript: "Editable transcript from voice/audio",
    stall_type: "tea_snacks"
  }
  ```

### 4.2 `generateStockPlan(input)`
- **Input**:
  ```js
  {
    catalog,
    stall_type,
    rush_profile,
    rush_source,
    vendor_busy_window,
    station_name
  }
  ```
- **Expected Return**:
  ```js
  {
    stall_type,
    rush_source,
    vendor_busy_window,
    is_estimate: true,
    estimate_disclaimer: "All demand and stock quantities are estimates.",
    time_blocks: [
      {
        window,
        label,
        rush_level,
        estimated_customers,
        demand_multiplier,
        is_estimate: true,
        recommended_stock: [
          { item_id, item, unit, recommended_qty_estimate, is_estimate: true }
        ],
        prep_note
      }
    ]
  }
  ```

### 4.3 `generateOffers(input)`
- **Input**:
  ```js
  {
    plan,
    vendor_language,
    catalog,
    stall_type,
    vendor_busy_window
  }
  ```
- **Expected Return**:
  ```js
  {
    vendor_language,
    stall_type,
    is_estimate: true,
    promotions: [
      { title, target_window, copy, expected_uplift_estimate, is_estimate: true }
    ]
  }
  ```

### 4.4 `updatePlan(input)`
- **Input**:
  ```js
  {
    audioBuffer,    // Buffer | null
    audioMimeType,  // string | null
    feedbackText,   // string
    plan,           // existing plan object
    catalog,
    stall_type,
    vendor_language
  }
  ```
- **Expected Return**:
  ```js
  {
    plan,                // updated plan object with is_estimate: true
    feedback_transcript, // transcribed/cleaned day-end voice feedback
    changes_summary      // short human-readable summary of what changed
  }
  ```

### Error Convention (Developer A → Developer B)
Throw a standard `Error` (optionally with `err.statusCode` and `err.code`). `src/tools.js` converts it to a structured `502 GEMINI_ERROR` JSON response.

---

## 5. Data Files & Estimate Policy

- `src/data/pink_line_timetable.json`:
  - `reliable_station_timetable_available` is `false` because exact station-by-station DMRC departure schedules are not bundled from a live feed; only general corridor operating estimates are included.
  - `get_rush_profile()` automatically falls back to `src/data/rush_profiles.json` and records `rush_source = "fallback_rush_profile"`.
- `src/data/rush_profiles.json`:
  - Contains 8 stall categories (`tea_snacks`, `breakfast_tiffin`, `street_food`, `beverages_juice`, `fruits_produce`, `flowers_puja`, `accessories_mobile`, `general`) plus keyword aliases.
  - Every numerical demand/customer figure is tagged with `"is_estimate": true`.

---

## 6. Dependencies & Environment Variables (Developer D)

Required npm packages for `package.json`:
- `express` (`^4.21.0` or `^5.x`)
- `multer` (`^1.4.5-lts.1` or `^2.x`)
- `dotenv` (optional; loaded safely via `try/catch`)

Environment variables:
- `PORT` (default `8080`, Cloud Run standard)
- `GEMINI_API_KEY` (used by Developer A's `src/gemini.js`)
- `PRELOAD_DEMO_STATE` (`"true"` to preload demo stall state on server boot)
- `GEMINI_FALLBACK_ON_ERROR` (`"true"` to fall back to deterministic stubs if Gemini throws during offline demos; default `"false"`)
