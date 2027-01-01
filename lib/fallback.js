'use strict';

/**
 * Deterministic, hand-written offline fallback used ONLY when GEMINI_API_KEY is
 * absent or when the caller explicitly requests offline mode for front-end
 * development. Every response is tagged mode: "offline-fallback" so the UI can
 * be honest about what produced it. No API calls, no costs.
 */

const prompts = require('./prompts');

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function safeResolution(resolution) {
  return typeof resolution === 'string' && resolution.trim()
    ? resolution.trim()
    : 'the change you want to carry into 2027';
}

function visionBoard(payload = {}) {
  const r = safeResolution(payload.resolution);
  return {
    operation: 'visionBoard',
    mode: 'offline-fallback',
    title: 'A year you can actually live in',
    affirmation: 'I do not have to be perfect to keep going.',
    noteFromFutureYou: `I made it to ${prompts.FUTURE_DATE}. Holding onto "${r}" mattered less than coming back to it on ordinary days. There were pauses, and there were small starts, and both count.`,
    tiles: [
      { category: 'identity', title: 'Still showing up', caption: 'On December 31, 2027 you are someone who returns, even after a quiet week.', affirmation: 'I come back without making a spectacle of it.', imagePrompt: 'sunlit open notebook on a wooden desk, calm minimal illustration', accent: 'amber' },
      { category: 'daily life', title: 'One small ritual', caption: 'A five-minute practice that fits into real life rather than a perfect one.', affirmation: 'Small and steady is enough.', imagePrompt: 'mug of tea beside a window in early morning light, soft illustration', accent: 'sage' },
      { category: 'milestones', title: 'Kept the promise', caption: `Looking back at "${r}", the milestones are ordinary moments you did not skip.`, affirmation: 'I kept the parts that mattered.', imagePrompt: 'handwritten calendar with a few gentle circled dates, paper texture', accent: 'sky' },
      { category: 'relationships', title: 'People I stayed close to', caption: 'You let people in and asked for help instead of disappearing.', affirmation: 'I am allowed to lean on people.', imagePrompt: 'two chairs by a table with warm lamplight, cozy editorial illustration', accent: 'rose' },
      { category: 'courage', title: 'Tried the hard thing', caption: 'You took one honest step before you felt ready.', affirmation: 'I can begin before I am certain.', imagePrompt: 'a path opening between tall grasses at dawn, gentle landscape art', accent: 'sand' },
      { category: 'rest', title: 'Rest without guilt', caption: 'You learned that resting is part of the year, not a detour from it.', affirmation: 'Rest is part of the work.', imagePrompt: 'quiet hammock or soft blanket in afternoon light, muted illustration', accent: 'slate' },
    ],
    milestones: [
      'Revisited your resolution once a month, even if only for two minutes.',
      'Finished one small thing you had been putting off.',
      'Asked for help or company instead of going quiet.',
    ],
  };
}

function chat(payload = {}) {
  const r = safeResolution(payload.resolution);
  const slip = Boolean(payload.slipReported);
  const msg = typeof payload.message === 'string' ? payload.message.trim() : '';
  const reply = slip
    ? `Hey. I am glad you told me. A missed day does not undo "${r}" — it is just a day that went differently than planned.\n\nFrom where I am on ${prompts.FUTURE_DATE}, I can tell you the thing that helped most was never the perfect streak. It was lowering the bar until I could pick it back up.\n\nWant to try the tiniest possible version today, or take today off and start again tomorrow? Both are fine with me.`
    : `Hey, it's Future You, writing from ${prompts.FUTURE_DATE}. I remember "${r}" — not as a test you have to pass, but as something you chose to care about.\n\n${msg ? 'Thank you for checking in. ' : ''}You do not need a dramatic day today. One small, honest step is plenty, and a quiet day is allowed too.\n\nWhat feels doable for you right now?`;
  return {
    operation: 'chat',
    mode: 'offline-fallback',
    reply,
    gentlePrompt: slip ? 'Shall we pick the smallest next step together?' : 'What is one small thing you could do today?',
  };
}

function dailyMission(payload = {}) {
  const r = safeResolution(payload.resolution);
  return {
    operation: 'dailyMission',
    mode: 'offline-fallback',
    date: typeof payload.date === 'string' ? payload.date : todayIso(),
    title: 'Write one honest sentence about today',
    whyItMatters: `It keeps your connection to "${r}" alive without asking you to be anyone other than yourself today.`,
    estimatedMinutes: 5,
    steps: [
      'Open a notebook, note, or blank page.',
      'Write one sentence: what matters to me about my resolution today?',
      'Put the date on it and close the page.',
    ],
    hardDayVersion: 'Say the one sentence out loud, to yourself, in under a minute.',
    encouragement: `I am proud you showed up, whether you did five minutes or just read this. — Future You, ${prompts.FUTURE_DATE}`,
  };
}

function sealLetter(payload = {}) {
  const r = safeResolution(payload.resolution);
  const why = typeof payload.why === 'string' && payload.why.trim() ? payload.why.trim() : '';
  return {
    operation: 'sealLetter',
    mode: 'offline-fallback',
    title: 'A letter to open on December 31, 2027',
    salutation: 'Dear you,',
    body: [
      `Today you are choosing to carry "${r}" into 2027.${why ? ` You told me it matters because: ${why}.` : ''} I am writing back from ${prompts.FUTURE_DATE} to say that I remember how it felt from this side of the year.`,
      'There were ordinary Tuesdays when it felt small and unremarkable. There were weeks you stepped away, and weeks you came back softer and wiser. None of that disqualified you.',
      'You did not become a different person. You became a little more willing to begin again, one small action at a time. That is the whole thing, really.',
      'If you are reading this on December 31, 2027, take a breath and notice that you made it here. Whatever the year looked like, you stayed in the conversation with yourself.',
    ].join('\n\n'),
    closing: 'With warmth, from the end of 2027,',
    signature: `Future You, ${prompts.FUTURE_DATE}`,
    openOn: '2027-12-31',
  };
}

const BUILDERS = { visionBoard, chat, dailyMission, sealLetter };

function fallbackFor(operation, payload) {
  const builder = BUILDERS[operation];
  if (!builder) throw new Error(`Unknown fallback operation: ${operation}`);
  return builder(payload);
}

module.exports = { fallbackFor, BUILDERS };
