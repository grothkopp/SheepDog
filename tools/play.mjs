// Scripted play-through for screenshots. Steps are JS snippets run in the page, or shot:<file>.
// node tools/play.mjs '<query>' <w> <h> <dpr> step step ...
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const [query, w, h, dpr, ...steps] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr, hasTouch: true, isMobile: true, locale: 'de-DE' });
const p = await ctx.newPage();
p.on('console', (m) => { if (!['log', 'debug'].includes(m.type()) && !m.text().includes('GPU stall')) console.log(m.type(), m.text().slice(0, 1200)); });
p.on('pageerror', (e) => console.log('ERR', e.stack.slice(0, 900)));
await p.goto(`${process.env.URL || 'http://localhost:5199/'}?debug&${query}`);
await p.waitForFunction('window.game && game.world && !game.busy', null, { timeout: 60000 });
await p.evaluate(() => {
  game.manual = true; // stop the live loop, step deterministic frames instead
  window.run = (sec, pilot = false, until = null) => {
    const dt = 1 / 30;
    for (let t = 0; t < sec; t += dt) {
      if (pilot) { window.mem ||= {}; window.ap(game.dog, game.flock, game.land, window.mem); }
      game.step(dt);
      if (until && until()) break;
    }
    game.frame(0.016);
  };
});
await p.evaluate(async () => { window.ap = (await import('/src/sim/autopilot.js')).autopilot; }).catch(() => {});
for (const s of steps) {
  if (s.startsWith('shot:')) await p.screenshot({ path: s.slice(5), type: 'jpeg', quality: 90 });
  else if (s.startsWith('wait:')) await p.waitForTimeout(+s.slice(5));
  else { const r = await p.evaluate(s).catch((e) => `ERR ${e.message.slice(0, 500)}`); if (r !== undefined) console.log(typeof r === 'string' ? r : JSON.stringify(r)); }
}
await b.close();
