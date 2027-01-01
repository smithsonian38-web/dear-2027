/**
 * Dear 2027 — client-side engine / localStorage persistence layer.
 *
 * Drop this file into the front-end page BEFORE the app script:
 *   <script src="/engine.js"></script>
 *
 * It exposes four async functions matching the front-end placeholder names:
 *   generateVisionBoard(options)
 *   futureSelfChat(options)
 *   dailyMission(options)
 *   sealLetter(options)
 *
 * Plus:
 *   Dear2027Store   — localStorage persistence (resolution, missions, check-ins, sealed letter)
 *   Dear2027        — namespace containing all of the above
 *
 * All Gemini calls go to the same-origin Node API server. The API key NEVER
 * enters browser code or localStorage.
 */

(function (global) {
  'use strict';

  const KEY = 'dear2027.state.v1';

  const DEFAULT_STATE = {
    resolution: '',
    why: '',
    createdAt: null,
    visionBoard: null,
    missions: [],        // [{ date, title, status, ... }]
    checkIns: [],        // [{ date, note, mood, slipReported }]
    sealedLetter: null,  // { title, salutation, body, closing, signature, openOn, sealedAt }
    chatHistory: [],     // [{ role: 'user' | 'assistant', text, date }]
  };

  function todayIso() {
    return new Date().toISOString().slice(0, 10);
  }

  function storage() {
    try {
      return global.localStorage || null;
    } catch (_) {
      return null;
    }
  }

  function load() {
    const store = storage();
    if (!store) return { ...DEFAULT_STATE };
    try {
      const raw = store.getItem(KEY);
      if (!raw) return { ...DEFAULT_STATE };
      const parsed = JSON.parse(raw);
      const state = { ...DEFAULT_STATE, ...parsed };
      state.missions = Array.isArray(state.missions) ? state.missions : [];
      state.checkIns = Array.isArray(state.checkIns) ? state.checkIns : [];
      state.chatHistory = Array.isArray(state.chatHistory) ? state.chatHistory : [];
      return state;
    } catch (_) {
      return { ...DEFAULT_STATE };
    }
  }

  function save(state) {
    const store = storage();
    if (!store) return false;
    try {
      store.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (_) {
      return false;
    }
  }

  function update(mutator) {
    const state = load();
    const result = mutator(state);
    save(state);
    return result === undefined ? state : result;
  }

  function upsertByDate(list, entry, date) {
    const idx = list.findIndex((item) => item && item.date === date);
    if (idx >= 0) list[idx] = { ...list[idx], ...entry };
    else list.push(entry);
    return list;
  }

  const Store = {
    KEY,
    load,
    save,
    update,
    getResolution() {
      return load().resolution;
    },
    setResolution(resolution, why) {
      return update((state) => {
        state.resolution = String(resolution || '').trim();
        if (why !== undefined) state.why = String(why || '').trim();
        if (!state.createdAt) state.createdAt = new Date().toISOString();
      });
    },
    getVisionBoard() {
      return load().visionBoard;
    },
    setVisionBoard(board) {
      return update((state) => {
        state.visionBoard = board;
      });
    },
    getMissions() {
      return load().missions;
    },
    getMissionForDate(date) {
      const day = date || todayIso();
      return load().missions.find((m) => m && m.date === day) || null;
    },
    saveMission(mission) {
      return update((state) => {
        const entry = { ...mission, date: mission.date || todayIso() };
        upsertByDate(state.missions, entry, entry.date);
      });
    },
    setMissionStatus(date, status) {
      const day = date || todayIso();
      return update((state) => {
        const existing = state.missions.find((m) => m && m.date === day);
        if (existing) existing.status = status;
        else state.missions.push({ date: day, status });
      });
    },
    getCheckIns() {
      return load().checkIns;
    },
    addCheckIn(note, options = {}) {
      return update((state) => {
        const entry = {
          date: options.date || todayIso(),
          note: String(note || '').trim(),
          mood: options.mood || '',
          slipReported: Boolean(options.slipReported),
          at: new Date().toISOString(),
        };
        state.checkIns.push(entry);
        return entry;
      });
    },
    getSealedLetter() {
      return load().sealedLetter;
    },
    setSealedLetter(letter) {
      return update((state) => {
        state.sealedLetter = letter
          ? { ...letter, sealedAt: new Date().toISOString() }
          : null;
      });
    },
    sealLetter(letter) {
      return this.setSealedLetter(letter);
    },
    getChatHistory() {
      return load().chatHistory;
    },
    appendChat(role, text) {
      return update((state) => {
        const entry = { role, text: String(text || ''), date: todayIso() };
        state.chatHistory.push(entry);
        state.chatHistory = state.chatHistory.slice(-40);
        return entry;
      });
    },
    clearChatHistory() {
      return update((state) => {
        state.chatHistory = [];
      });
    },
    exportState() {
      return load();
    },
    importState(json) {
      const parsed = typeof json === 'string' ? JSON.parse(json) : json;
      if (!parsed || typeof parsed !== 'object') throw new Error('Invalid Dear 2027 state.');
      return save({ ...DEFAULT_STATE, ...parsed });
    },
    reset() {
      const store = storage();
      if (store) store.removeItem(KEY);
      return load();
    },
  };

  let API_BASE = '/api';
  function setApiBase(base) {
    API_BASE = String(base || '/api').replace(/\/$/, '');
  }

  async function request(path, body = {}) {
    const response = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    let data = {};
    try {
      data = await response.json();
    } catch (_) {
      throw new Error(`Dear 2027 server returned a non-JSON response (${response.status}).`);
    }
    if (!response.ok) {
      throw new Error(data.error || `Dear 2027 request failed (${response.status}).`);
    }
    return data;
  }

  function stateContext(extra = {}) {
    const state = load();
    return {
      resolution: extra.resolution !== undefined ? extra.resolution : state.resolution,
      why: extra.why !== undefined ? extra.why : state.why,
      date: extra.date || todayIso(),
      recentMissions: extra.recentMissions || state.missions.slice(-5),
      checkIns: extra.checkIns || state.checkIns.slice(-5),
      ...extra,
    };
  }

  async function generateVisionBoard(options = {}) {
    const result = await request('/vision-board', stateContext(options));
    if (options.persist !== false) Store.setVisionBoard(result);
    return result;
  }

  async function futureSelfChat(options = {}) {
    const state = load();
    const message = typeof options === 'string'
      ? options
      : (options.message || '');
    const extra = typeof options === 'string' ? {} : options;
    const body = stateContext({
      ...extra,
      message,
      slipReported: extra.slipReported || Boolean(extra.slip),
      history: extra.history || state.chatHistory.slice(-12).map((h) => ({ role: h.role, text: h.text })),
    });
    if (message && extra.persist !== false) Store.appendChat('user', message);
    const result = await request('/chat', body);
    if (extra.persist !== false && result.reply) Store.appendChat('assistant', result.reply);
    return result;
  }

  async function dailyMission(options = {}) {
    const state = load();
    const date = options.date || todayIso();
    if (options.persist !== false) {
      const existing = state.missions.find((m) => m && m.date === date);
      if (existing && options.refresh !== true) return existing;
    }
    const result = await request('/daily-mission', stateContext({ ...options, date }));
    if (options.persist !== false) Store.saveMission(result);
    return result;
  }

  async function sealLetter(options = {}) {
    const result = await request('/seal-letter', stateContext(options));
    if (options.persist !== false) Store.setSealedLetter(result);
    return result;
  }

  const Dear2027 = {
    setApiBase,
    Store,
    generateVisionBoard,
    futureSelfChat,
    dailyMission,
    sealLetter,
  };

  global.Dear2027 = Dear2027;
  global.Dear2027Store = Store;
  global.generateVisionBoard = generateVisionBoard;
  global.futureSelfChat = futureSelfChat;
  global.dailyMission = dailyMission;
  global.sealLetter = sealLetter;

  if (typeof module !== 'undefined' && module.exports) module.exports = Dear2027;
})(typeof window !== 'undefined' ? window : globalThis);
