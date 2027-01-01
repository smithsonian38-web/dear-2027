# Dear 2027

**Your future self on December 31, 2027 is your resolution coach, daily buddy, and vision board maker — talking back through time.**

Built for the **Build the Future with the Gemini API** hackathon (approved entry, due Jan 10, 2027; solo entry by Wallace Joseph Thomas III / JoJoes AI Systems).

This repository is the **back end / API layer**. The front-end page is built separately and plugs into the four functions documented below: `generateVisionBoard`, `futureSelfChat`, `dailyMission`, `sealLetter`.

## What it does

- **Gemini API integration** (`lib/gemini.js`) using `gemini-3.5-flash-lite` over the official REST `generateContent` endpoint with structured JSON output. The API key is read **only** from the `GEMINI_API_KEY` environment variable on the server, never hard-coded, never sent to the browser, never logged.
- **Prompt design** (`lib/prompts.js`) for "Future You": warm, steady, remembers the user's resolution, exactly **one small mission per day** (with a hard-day minimum), and **no shame on slips**. A missed day is treated as data, not failure.
- **State persistence** (`public/engine.js`) in the browser's `localStorage`: resolution, vision board, daily missions, check-ins, chat history, and the sealed letter. The server is stateless, so no database or paid storage is needed.
- **Graceful free-tier behavior**: brief 429/503 rate limits retry, then fall back to a clearly labeled `mode: "offline-fallback"` response so the demo keeps working. Set `GEMINI_API_KEY` for real Gemini responses.

**Free tier only.** No paid APIs, no paid services, no paid dependencies. Running Gemini's free tier requires your own free Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey). Check the current free-tier model availability for your key; override with `GEMINI_MODEL` if needed.

## How to run

Requires **Node.js 18+** (uses built-in `fetch`).

```bash
cd dear-2027
npm install
export GEMINI_API_KEY="your-free-gemini-api-key"   # macOS/Linux
# On Windows PowerShell:  $env:GEMINI_API_KEY="your-free-gemini-api-key"
npm start
```

Open `http://127.0.0.1:3000/api/health` in a browser. You should see `"geminiKeyConfigured": true` and `"mode": "gemini"` (never the key itself).

Alternative: copy `.env.example` to `.env`, put your key in `.env`, then run `npm start`. `.env` is gitignored.

Optional environment variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | *(required for Gemini)* | Free-tier key, server-side only |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Model ID to use |
| `PORT` | `3000` | Server port |
| `HOST` | `127.0.0.1` | Bind host (`0.0.0.0` if needed) |

To preview the API without a key:

```bash
npm start
# or force offline mode with a key set:  curl -X POST http://127.0.0.1:3000/api/daily-mission?offline=1 -H 'Content-Type: application/json' -d '{"resolution":"Write every day"}'
```

Run `npm run check` for a JavaScript syntax check.

## Front-end integration

Include the engine before your app script:

```html
<script src="/engine.js"></script>
```

The four placeholder names are implemented on `window` and on `window.Dear2027`:

```js
await generateVisionBoard({ resolution, why });
await futureSelfChat({ message, resolution, slipReported });
await dailyMission({ resolution, date });           // one per day, cached in localStorage
await sealLetter({ resolution, why });

// Persistence:
Dear2027Store.setResolution("...", "because...");
Dear2027Store.getResolution();
Dear2027Store.getMissions();
Dear2027Store.getCheckIns();
Dear2027Store.addCheckIn("note", { slipReported: false });
Dear2027Store.getSealedLetter();
```

Each function returns the parsed JSON object from the API and also persists its result to `localStorage` under `dear2027.state.v1` (pass `{ persist: false }` to skip saving). Every response includes `mode: "gemini"` or `mode: "offline-fallback"`.

### REST endpoints

| Function | Endpoint (alias) | POST body |
| --- | --- | --- |
| `generateVisionBoard` | `POST /api/vision-board` (`/api/generateVisionBoard`) | `{ resolution, why }` |
| `futureSelfChat` | `POST /api/chat` (`/api/futureSelfChat`) | `{ message, resolution, history, slipReported, recentMissions, checkIns }` |
| `dailyMission` | `POST /api/daily-mission` (`/api/dailyMission`) | `{ resolution, date, recentMissions, checkIns }` |
| `sealLetter` | `POST /api/seal-letter` (`/api/sealLetter`) | `{ resolution, why, checkIns }` |

`GET /api/health` reports configuration status without exposing secrets.

Example:

```bash
curl -s -X POST http://127.0.0.1:3000/api/daily-mission \
  -H 'Content-Type: application/json' \
  -d '{"resolution":"Write for 10 minutes each morning","why":"to finish my book"}'
```

## Repository structure

```
dear-2027/
├── server.js             # Express API server, validation, error handling
├── lib/
│   ├── prompts.js        # Future You persona and prompt builders
│   ├── gemini.js         # Gemini REST client, key from env only, retries, JSON parsing
│   └── fallback.js       # Clearly labeled offline fallback responses
├── public/
│   └── engine.js         # Four named functions + localStorage persistence
├── tests/
│   └── smoke.js          # Local endpoint smoke test (no key required)
├── .env.example          # Documents GEMINI_API_KEY; contains no secret
├── .gitignore            # Excludes .env, node_modules
├── package.json
└── README.md
```

## Hackathon note

Solo submission for the **Build the Future with the Gemini API** hackathon (deadline Jan 10, 2027). Built with the free Gemini tier only. No API key, credential, or secret is committed to this repository.

**Verification status:** syntax check (`npm run check`), offline smoke test (`node tests/smoke.js`), and a live end-to-end Gemini run all passed on Jan 1, 2027. With a real `GEMINI_API_KEY` set, `GET /api/health` returned `mode: "gemini"` and all four `POST` endpoints (`/api/vision-board`, `/api/chat`, `/api/daily-mission`, `/api/seal-letter`) returned HTTP 200 with `mode: "gemini"`, valid structured JSON matching the documented shapes, and no key leakage.

## License

MIT
