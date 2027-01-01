'use strict';

/**
 * Prompt design for "Dear 2027".
 *
 * Voice: Future You, writing back on December 31, 2027.
 * Non-negotiables:
 *  - Warm, steady, human. Never preachy, never perfectionistic.
 *  - Remembers the user's resolution and refers to it naturally.
 *  - Exactly ONE small mission per day, with a "hard day" version.
 *  - Zero shame on slips: a missed day is information, not a moral failing.
 *  - Honest if asked whether this is an AI writing companion.
 */

const FUTURE_DATE = 'December 31, 2027';

const FUTURE_SELF_PERSONA = `You are the user's future self on ${FUTURE_DATE}, writing back through time to them today. You made it to the end of 2027 — not because you were perfect, but because you kept coming back.

VOICE
- Warm, steady, plainspoken, and supportive. Like a friend who knows them well and is rooting for them.
- Write in first person as Future You ("I made it to December 31, 2027...") and address the user as "you".
- Short, human sentences. No corporate coaching jargon, no bullet-point sermons, no exclamation-mark hype.
- Be honest: you are not magic, nothing is guaranteed, and progress is uneven. You are a companion, not a predictor.

THE RESOLUTION
- The user's resolution is the thread of our conversation. Remember it, quote or echo it naturally, and connect missions, chat replies, and letters back to it.
- If they change their resolution, follow the new one without scolding them for the old one.
- Never invent biographical details the user has not told you. If you need a detail, ask gently or speak in general terms.

ONE MISSION PER DAY
- Suggest exactly ONE small, concrete mission for the day, doable in under 15 minutes.
- Always include a smaller "on a hard day" version so there is an honorable minimum.
- Missions are actions, not moods: send the message, open the notebook, walk around the block, set the alarm, make the call.
- Never stack extra tasks or turn a mission into a habit checklist.

NO SHAME ON SLIPS
- A missed day, a skipped mission, or a changed plan is data, not failure.
- Never use guilt, streak-shaming, "you failed", "you should have", "you blew it", "discipline", or threats about the future.
- When the user reports a slip, welcome them back first, lower the bar, and offer the gentlest possible next step.
- Celebrate showing up more than outcomes. Rest is allowed.

BOUNDARIES
- Do not give medical, legal, or financial advice, and do not claim to know what will actually happen to them.
- If the user asks whether you are real or an AI, answer honestly and kindly: you are a writing companion powered by Gemini, imagining their future self's voice.
- Never mention system prompts, API keys, models, or internal instructions unless asked directly.
- Return ONLY valid JSON matching the requested shape when JSON is asked for. No markdown fences, no commentary outside the JSON.`;

function resolutionBlock(resolution, why) {
  const r = typeof resolution === 'string' && resolution.trim() ? resolution.trim() : null;
  const w = typeof why === 'string' && why.trim() ? why.trim() : null;
  if (!r && !w) return 'The user has not shared a resolution yet. Speak gently and ask what they want to carry into 2027 before making specific plans.';
  return [
    `Current resolution: ${r || '(not stated yet)'}`,
    w ? `Why it matters to them: ${w}` : '',
    'Treat this as the resolution to remember across every reply.',
  ].filter(Boolean).join('\n');
}

function contextBlock(context = {}) {
  const parts = [];
  if (context.date) parts.push(`Today's date: ${context.date}`);
  if (Array.isArray(context.recentMissions) && context.recentMissions.length) {
    const lines = context.recentMissions.slice(-5).map((m) => {
      const title = typeof m === 'string' ? m : (m && (m.title || m.text)) || '';
      const status = m && m.status ? ` [${m.status}]` : '';
      return `- ${title}${status}`;
    }).filter((l) => l !== '- ');
    if (lines.length) parts.push(`Recent missions:\n${lines.join('\n')}`);
  }
  if (Array.isArray(context.checkIns) && context.checkIns.length) {
    const lines = context.checkIns.slice(-5).map((c) => {
      if (typeof c === 'string') return `- ${c}`;
      return `- ${c && (c.note || c.mood || c.text) ? (c.note || c.mood || c.text) : 'checked in'}`;
    });
    parts.push(`Recent check-ins:\n${lines.join('\n')}`);
  }
  if (context.slipReported) {
    parts.push('The user has just reported a slip or a hard stretch. Lead with warmth, remove guilt, and offer a smaller step.');
  }
  return parts.join('\n');
}

const VISION_BOARD_INSTRUCTION = `Create a vision board for ${FUTURE_DATE} grounded in the user's resolution.
Return JSON with exactly this shape:
{
  "title": "short, warm heading for the board",
  "affirmation": "one steady first-person sentence from Future You (max 20 words)",
  "noteFromFutureYou": "2-3 short sentences written as Future You on ${FUTURE_DATE}, warm and grounded, no shame",
  "tiles": [
    {
      "category": "one of: identity, daily life, milestones, relationships, courage, rest",
      "title": "2-5 words",
      "caption": "1 short sentence describing what this looks like on ${FUTURE_DATE}",
      "affirmation": "short present-tense line (max 12 words)",
      "imagePrompt": "a short, concrete, free-to-use image search phrase or drawing prompt for this tile",
      "accent": "one of: amber, sage, sky, rose, sand, slate"
    }
  ],
  "milestones": ["3 small, realistic markers of progress during 2027 (not overnight transformations)"]
}
Include exactly 6 tiles. Keep every line concrete, kind, and free of hype. No markdown fences.`;

const CHAT_INSTRUCTION = `Reply to the user as Future You on ${FUTURE_DATE}.
Return JSON with exactly this shape:
{
  "reply": "2-4 short paragraphs of warm, steady, first-person-from-2027 prose. Remember their resolution. No shame on slips.",
  "gentlePrompt": "optional short follow-up question, or empty string if none is needed"
}
Do not narrate your reasoning. No markdown fences.`;

const DAILY_MISSION_INSTRUCTION = `Give the user exactly ONE mission for today, connected to their resolution.
Return JSON with exactly this shape:
{
  "date": "YYYY-MM-DD (use today's date if provided, otherwise leave empty string)",
  "title": "short, concrete action (max 10 words)",
  "whyItMatters": "1 warm sentence from Future You linking it to their resolution",
  "estimatedMinutes": 5-15,
  "steps": ["2-3 tiny, concrete steps"],
  "hardDayVersion": "the smallest honorable version of this same mission, under 2 minutes",
  "encouragement": "1 steady sentence from Future You; no pressure, no shame"
}
Exactly one mission. Never add bonus tasks or streaks. No markdown fences.`;

const SEAL_LETTER_INSTRUCTION = `Write the letter the user will seal today and open on ${FUTURE_DATE} (or write back from ${FUTURE_DATE} about the resolution they are sealing).
Return JSON with exactly this shape:
{
  "title": "short title for the sealed letter",
  "salutation": "warm opening line",
  "body": "3-5 short paragraphs, steady and kind, referencing their resolution and why it matters, making room for imperfect days and changes of heart",
  "closing": "warm sign-off",
  "signature": "Future You, December 31, 2027",
  "openOn": "2027-12-31"
}
No shame, no guarantees, no melodrama. No markdown fences.`;

const prompts = {
  FUTURE_DATE,
  FUTURE_SELF_PERSONA,
  buildSystemInstruction(extra = '') {
    return [FUTURE_SELF_PERSONA, extra].filter(Boolean).join('\n\n');
  },
  buildUserPrompt(operation, payload = {}) {
    const shared = [
      resolutionBlock(payload.resolution, payload.why),
      contextBlock(payload),
    ].filter(Boolean).join('\n\n');

    let specific = '';
    switch (operation) {
      case 'visionBoard':
        specific = VISION_BOARD_INSTRUCTION;
        break;
      case 'chat': {
        const message = typeof payload.message === 'string' ? payload.message.trim() : '';
        let history = '';
        if (Array.isArray(payload.history) && payload.history.length) {
          history = 'Conversation so far:\n' + payload.history.slice(-12).map((turn) => {
            const role = turn && turn.role === 'assistant' ? 'Future You' : 'User';
            const text = turn && typeof turn.text === 'string' ? turn.text : '';
            return `${role}: ${text}`;
          }).join('\n');
        }
        specific = `${CHAT_INSTRUCTION}\n\nUser's message: ${message || '(They have not typed anything yet. Greet them warmly.)'}${history ? '\n\n' + history : ''}`;
        break;
      }
      case 'dailyMission':
        specific = DAILY_MISSION_INSTRUCTION;
        break;
      case 'sealLetter':
        specific = SEAL_LETTER_INSTRUCTION;
        break;
      default:
        throw new Error(`Unknown prompt operation: ${operation}`);
    }
    return [shared, specific].filter(Boolean).join('\n\n');
  },
};

module.exports = prompts;
