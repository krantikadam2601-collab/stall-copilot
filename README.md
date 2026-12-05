# Footfall-Synced Stall Copilot

A voice-first, multimodal AI planning assistant for street vendors operating near metro stations. Vendors snap a photo of their stall and speak in Marathi, Hindi, or English to get a structured product catalog, time-slotted stock plans synced to commuter rush windows, ready-to-use promotional copy, and day-end plan adjustments.

---

## 1. Problem Statement & Solution

**Problem:** Street vendors near metro exits experience sharp commuter rush waves followed by slow midday lulls. Without simple planning tools, vendors either run out of fast-moving snacks during peak hours or end the day with perishable leftovers.

**Solution:** Footfall-Synced Stall Copilot uses Google Gemini Flash to:
- Extract an editable product catalog from a stall photograph and/or voice note.
- Build time-based demand and stock recommendations (clearly labelled as planning estimates) using metro/stall rush profiles.
- Generate Marathi, Hindi, and English promotional offers and chalk-board lines.
- Adjust the next day's stock plan from a quick day-end voice or text update.

---

## 2. Key Features

- **Photo + Voice Catalog Setup:** Upload/capture a stall photo and speak item details in Marathi, Hindi, or English; review and edit quantities and prices.
- **Time-Slotted Stock Plan:** Breaks the day into rush and lull windows using fallback stall rush profiles (`src/data/rush_profiles.json`), metro timetable references (`src/data/pink_line_timetable.json`), or a vendor-specified busy window.
- **Multilingual Promotional Offers:** Generates combo ideas, short board headlines, and copy in Marathi, Hindi, and English.
- **Day-End Feedback Loop:** Accepts evening voice/text feedback (sold-out items and leftovers) and updates stock recommendations.
- **In-Memory State & Activity Log:** Tracks `catalog`, `stall_type`, `rush_source`, `plan`, `offers`, `vendor_busy_window`, and `step_log` without requiring an external database.
- **Demo Mode:** Preloadable demo state (`PRELOAD_DEMO_STATE=true` or `POST /reset?demo=true`) and offline demo support in the UI.

---

## 3. Technology Stack

- **Backend:** Node.js, Express, Multer (`memoryStorage` for photo/audio uploads)
- **AI Integration:** Google Gemini Flash (`gemini-3.8-flash` default via `GEMINI_MODEL`, `@google/genai` / Gemini v1beta REST API)
- **Frontend:** Vanilla HTML, CSS, and JavaScript served from `public/`
- **Data & State:** Static JSON files (`src/data/`) + in-memory application state (`src/state.js`, no database)
- **Deployment Target:** Docker / Google Cloud Run (`0.0.0.0`, `PORT` env var defaulting to `8080`)

---

## 4. Project Folder Structure

```text
stall-copilot/
├── server.js                         # Express server, middleware, static hosting & API routes
├── package.json                      # Project manifest & dependencies (populated during deployment setup)
├── Dockerfile                        # Container definition for Cloud Run
├── .env.example                      # Sample environment variables
├── docs/
│   ├── SPEC.md                       # API & Gemini integration specification
│   ├── demo-script.md                # Demo walkthrough notes
│   └── writeup.md                    # Project write-up
├── public/                           # Frontend static files (Developer C)
│   ├── index.html
│   ├── styles.css
│   └── app.js
└── src/
    ├── tools.js                      # Agent workflow: save_catalog, get_rush_profile, generate_stock_plan, create_offer, update_plan
    ├── state.js                      # In-memory state & step_log helpers
    ├── gemini.js                     # Gemini Flash wrapper (Developer A)
    ├── schemas.js                    # Gemini response schemas & validators (Developer A)
    ├── prompts/                      # Flow prompt builders: catalog.js, plan.js, offers.js, update.js
    └── data/
        ├── rush_profiles.json        # Fallback demand profiles across 8 stall types (estimates)
        └── pink_line_timetable.json  # Metro line reference (falls back to rush_profiles.json when station timings are unavailable)
```

---

## 5. Installation Steps

1. Install **Node.js** (v18+ recommended for built-in `fetch`) and **Git**.
2. Clone the repository and install npm packages (`express`, `multer`, `@google/genai`, and optional `dotenv`).

> **Note:** On the current branch, `package.json` and `.env.example` are still empty placeholders pending final deployment packaging. Ensure `package.json` contains `"start": "node server.js"` and the dependencies above before running `npm install` / `npm start`.

---

## 6. How to Run Locally (Step by Step)

1. **Clone the GitHub repository:**
   ```bash
   git clone https://github.com/krantikadam2601-collab/stall-copilot.git
   cd stall-copilot
   ```

2. **Open the project folder in VS Code:**
   ```bash
   code .
   ```

3. **Install dependencies:**
   ```bash
   npm install
   ```

4. **Create a `.env` file in the project root and add your Gemini API key:**
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   PORT=8080
   ```
   Optional flags supported by the backend:
   - `GEMINI_MODEL=gemini-3.8-flash`
   - `PRELOAD_DEMO_STATE=true` (loads a preconfigured demo stall on startup)

5. **Start the server:**
   - Using `package.json` (once `"start": "node server.js"` is configured):
     ```bash
     npm start
     ```
   - Or directly with Node.js:
     ```bash
     node server.js
     ```

6. **Open the app in your browser:**
   Navigate to:
   ```text
   http://localhost:8080
   ```
   (`server.js` reads `process.env.PORT` and defaults to port `8080`.)

---

## 7. Gemini API Key Setup

1. Go to [Google AI Studio](https://aistudio.google.com/) and create a Gemini API key.
2. Add it to your local `.env` file as `GEMINI_API_KEY` (the integration also checks `GOOGLE_API_KEY` as a fallback).
3. Never commit `.env` to Git.

---

## 8. API Endpoints

Full request/response schemas are documented in [docs/SPEC.md](docs/SPEC.md).

| Method & Path | Purpose | Inputs |
| --- | --- | --- |
| `POST /catalog` | Extract and save stall items & editable transcript | `multipart/form-data` (`photo`, `audio`, `transcript`) or JSON |
| `POST /plan` | Build time-slotted demand & stock plan (estimates) | JSON (`catalog`, `stall_type`, `vendor_busy_window`, `rush_profile`) |
| `POST /offers` | Generate Marathi, Hindi, and English promo copy | JSON (`plan` or direct plan fields, `vendor_language`) |
| `POST /update` | Adjust stock plan from day-end voice/text feedback | `multipart/form-data` (`audio`, `text`) or JSON (`feedback_text`, `plan`) |

Utility endpoints: `GET /health`, `GET /state`, and `POST /reset` (`?demo=true` loads demo state).

---

## 9. Team Roles

| Developer | Branch | Responsibilities |
| --- | --- | --- |
| **Developer A** | `gemini-integration` | Gemini Flash wrapper (`src/gemini.js`), response schemas (`src/schemas.js`), and prompt builders (`src/prompts/`) |
| **Developer B** | `backend` | Express server (`server.js`), agent tools (`src/tools.js`), in-memory state (`src/state.js`), rush/timetable data (`src/data/`), API spec (`docs/SPEC.md`) |
| **Developer C** | `frontend` | Mobile-first multilingual UI (`public/index.html`, `public/styles.css`, `public/app.js`) |
| **Developer D** | `deployment` | Dependency manifest (`package.json`), `Dockerfile`, Cloud Run deployment, and end-to-end testing |
