'use strict';

const prompts = require('./prompts');

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_TIMEOUT_MS = 25000;

/**
 * Reads the Gemini API key from the environment ONLY.
 * Never logged, never echoed to a response, never written to disk.
 */
function getApiKey(env = process.env) {
  const key = (env.GEMINI_API_KEY || '').trim();
  return key || null;
}

function getModel(env = process.env) {
  return (env.GEMINI_MODEL || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
}

class GeminiError extends Error {
  constructor(message, status = 502, detail = null) {
    super(message);
    this.name = 'GeminiError';
    this.status = status;
    this.detail = detail;
  }
}

function extractJson(text) {
  if (typeof text !== 'string') throw new GeminiError('Gemini returned an empty response.', 502);
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(trimmed);
  } catch (_) {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start === -1 || end <= start) {
      throw new GeminiError('Could not parse JSON from Gemini response.', 502);
    }
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch (e) {
      throw new GeminiError('Could not parse JSON from Gemini response.', 502);
    }
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callGenerateContent({ systemInstruction, userPrompt, temperature = 0.8, maxOutputTokens = 2048, env = process.env, fetchImpl = globalThis.fetch }) {
  const apiKey = getApiKey(env);
  if (!apiKey) throw new GeminiError('GEMINI_API_KEY is not set on the server.', 503);
  if (typeof fetchImpl !== 'function') throw new GeminiError('This Node runtime does not provide fetch (needs Node 18+).', 500);

  const model = getModel(env);
  const url = `${API_BASE}/models/${encodeURIComponent(model)}:generateContent`;
  const body = {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig: {
      temperature,
      maxOutputTokens,
      responseMimeType: 'application/json',
    },
  };

  let lastError = null;
  // Free tier is rate-limited; retry briefly on 429 / 503 only.
  for (let attempt = 0; attempt < 3; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
    try {
      const response = await fetchImpl(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!response.ok) {
        let detail = null;
        try {
          const parsed = await response.json();
          detail = parsed && parsed.error && parsed.error.message ? parsed.error.message : null;
        } catch (_) { /* ignore non-JSON error bodies */ }
        const safeDetail = detail ? detail.replace(apiKey, '[REDACTED]') : null;
        if ((response.status === 429 || response.status === 503) && attempt < 2) {
          await sleep(700 * (attempt + 1));
          lastError = new GeminiError('Gemini is briefly rate-limited; please try again in a moment.', 429, safeDetail);
          continue;
        }
        const friendly = response.status === 400
          ? 'Gemini rejected the request.'
          : response.status === 401 || response.status === 403
            ? 'Gemini rejected the API key. Check GEMINI_API_KEY on the server.'
            : response.status === 404
              ? `Gemini model "${model}" was not found. Set GEMINI_MODEL to a model available on your key's free tier.`
              : 'Gemini request failed.';
        throw new GeminiError(friendly, response.status >= 500 ? 502 : response.status, safeDetail);
      }

      const data = await response.json();
      const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
      const text = Array.isArray(parts) ? parts.map((p) => p.text || '').join('') : '';
      if (!text) {
        const reason = data && data.candidates && data.candidates[0] && data.candidates[0].finishReason;
        throw new GeminiError(`Gemini returned no text (finishReason: ${reason || 'unknown'}).`, 502);
      }
      return extractJson(text);
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof GeminiError) throw err;
      if (err.name === 'AbortError') {
        lastError = new GeminiError('Gemini timed out. Please try again.', 504);
        continue;
      }
      lastError = new GeminiError('Could not reach the Gemini API.', 502, err.message);
    }
  }
  throw lastError || new GeminiError('Gemini request failed.', 502);
}

const TEMPERATURES = {
  visionBoard: 0.85,
  chat: 0.8,
  dailyMission: 0.75,
  sealLetter: 0.85,
};

async function generate(operation, payload = {}, options = {}) {
  const systemInstruction = prompts.buildSystemInstruction(options.extraSystemInstruction);
  const userPrompt = prompts.buildUserPrompt(operation, payload);
  const result = await callGenerateContent({
    systemInstruction,
    userPrompt,
    temperature: TEMPERATURES[operation] || 0.8,
    env: options.env,
    fetchImpl: options.fetchImpl,
  });
  return { operation, mode: 'gemini', model: getModel(options.env), ...result };
}

module.exports = {
  DEFAULT_MODEL,
  GeminiError,
  extractJson,
  getApiKey,
  getModel,
  generate,
  callGenerateContent,
};
