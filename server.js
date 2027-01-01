'use strict';

require('dotenv').config();

const path = require('path');
const express = require('express');
const gemini = require('./lib/gemini');
const fallback = require('./lib/fallback');
const prompts = require('./lib/prompts');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

// No credentials are sent from the browser, so permissive CORS is safe for local dev.
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

function redact(text) {
  if (typeof text !== 'string') return null;
  const key = gemini.getApiKey();
  return key ? text.split(key).join('[REDACTED]') : text;
}

function cleanString(value, max = 2000) {
  if (typeof value !== 'string') return undefined;
  return value.trim().slice(0, max);
}

function normalize(payload = {}) {
  const out = {
    resolution: cleanString(payload.resolution, 600),
    why: cleanString(payload.why, 1000),
    date: cleanString(payload.date, 20),
    message: cleanString(payload.message, 2000),
    slipReported: Boolean(payload.slipReported),
    recentMissions: Array.isArray(payload.recentMissions)
      ? payload.recentMissions.slice(-5).map((m) => ({
          title: cleanString(typeof m === 'string' ? m : m && m.title, 200),
          status: cleanString(m && m.status, 40),
        }))
      : undefined,
    checkIns: Array.isArray(payload.checkIns)
      ? payload.checkIns.slice(-5).map((c) => ({
          note: cleanString(typeof c === 'string' ? c : c && (c.note || c.text || c.mood), 300),
          mood: cleanString(c && c.mood, 60),
        }))
      : undefined,
  };
  if (Array.isArray(payload.history)) {
    out.history = payload.history.slice(-12).map((turn) => ({
      role: turn && turn.role === 'assistant' ? 'assistant' : 'user',
      text: cleanString(turn && turn.text, 1200),
    })).filter((t) => t.text);
  }
  return out;
}

function handleOperation(operation) {
  return async (req, res) => {
    try {
      const payload = normalize(req.body || {});
      const wantsOffline = req.query.offline === '1' || req.body && req.body.offline === true;
      const hasKey = Boolean(gemini.getApiKey());
      let result;

      if (wantsOffline || !hasKey) {
        result = fallback.fallbackFor(operation, payload);
      } else {
        try {
          result = await gemini.generate(operation, payload);
        } catch (err) {
          // Rate limits / transient upstream failures degrade gracefully to the
          // clearly-labeled offline fallback rather than failing the demo.
          if (err instanceof gemini.GeminiError && [429, 502, 503, 504].includes(err.status)) {
            result = {
              ...fallback.fallbackFor(operation, payload),
              degradedFrom: 'gemini',
              degradedReason: redact(err.message),
            };
          } else {
            throw err;
          }
        }
      }
      return res.json(result);
    } catch (err) {
      const status = err && err.status ? err.status : 500;
      return res.status(status).json({
        error: redact(err && err.message ? err.message : 'Unexpected server error.'),
        detail: redact(err && err.detail),
      });
    }
  };
}

app.get('/api/health', (req, res) => {
  const hasKey = Boolean(gemini.getApiKey());
  res.json({
    ok: true,
    app: 'Dear 2027',
    futureDate: prompts.FUTURE_DATE,
    geminiKeyConfigured: hasKey,
    mode: hasKey ? 'gemini' : 'offline-fallback',
    model: gemini.getModel(),
    endpoints: [
      '/api/vision-board',
      '/api/chat',
      '/api/daily-mission',
      '/api/seal-letter',
    ],
  });
});

const ROUTES = {
  visionBoard: ['/api/vision-board', '/api/generateVisionBoard'],
  chat: ['/api/chat', '/api/futureSelfChat'],
  dailyMission: ['/api/daily-mission', '/api/dailyMission'],
  sealLetter: ['/api/seal-letter', '/api/sealLetter'],
};

for (const [operation, paths] of Object.entries(ROUTES)) {
  for (const route of paths) app.post(route, handleOperation(operation));
}

app.use(express.static(path.join(__dirname, 'public')));

app.use((err, req, res, next) => {
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large.' });
  }
  return res.status(400).json({ error: redact(err && err.message) || 'Invalid request.' });
});

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '127.0.0.1';
  app.listen(port, host, () => {
    console.log(`Dear 2027 API listening at http://${host}:${port}`);
    console.log(`Mode: ${gemini.getApiKey() ? 'Gemini' : 'offline-fallback (set GEMINI_API_KEY to enable Gemini)'}`);
  });
}

module.exports = app;
