'use strict';

// Local smoke test with no API key required. Verifies routing, JSON shapes,
// and that no secret is exposed. Does NOT verify live Gemini responses.

delete process.env.GEMINI_API_KEY;

const assert = require('assert');
const app = require('../server');

const server = app.listen(0, '127.0.0.1', async () => {
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  const payload = { resolution: 'Write for 10 minutes each morning', why: 'to finish my book' };

  try {
    const health = await (await fetch(`${base}/api/health`)).json();
    assert.strictEqual(health.ok, true);
    assert.strictEqual(health.geminiKeyConfigured, false);
    assert.strictEqual(health.mode, 'offline-fallback');

    const checks = [
      ['/api/vision-board', (d) => Array.isArray(d.tiles) && d.tiles.length === 6],
      ['/api/generateVisionBoard', (d) => typeof d.affirmation === 'string'],
      ['/api/chat', (d) => typeof d.reply === 'string' && d.reply.length > 0],
      ['/api/futureSelfChat', (d) => typeof d.reply === 'string'],
      ['/api/daily-mission', (d) => typeof d.title === 'string' && typeof d.hardDayVersion === 'string'],
      ['/api/dailyMission', (d) => typeof d.encouragement === 'string'],
      ['/api/seal-letter', (d) => typeof d.body === 'string' && d.openOn === '2027-12-31'],
      ['/api/sealLetter', (d) => typeof d.salutation === 'string'],
    ];

    for (const [route, validate] of checks) {
      const res = await fetch(`${base}${route}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      assert.strictEqual(res.status, 200, `${route} status`);
      const data = await res.json();
      assert.strictEqual(data.mode, 'offline-fallback', `${route} mode`);
      assert.ok(validate(data), `${route} shape`);
    }

    const slash = await fetch(`${base}/engine.js`);
    assert.strictEqual(slash.status, 200);
    assert.ok((await slash.text()).includes('generateVisionBoard'));

    console.log('Smoke test passed (offline fallback mode, no live Gemini call).');
    server.close();
  } catch (err) {
    console.error('Smoke test FAILED:', err.message);
    server.close();
    process.exitCode = 1;
  }
});
