import { initGlobals, installChunks } from './gfx/globals.js';
import { Game } from './game.js';
import { byId } from './levels/index.js';

installChunks();
initGlobals();

// first let the loading picture appear, the landscape keeps the device busy for a while
await document.querySelector('#splash img')?.decode?.().catch(() => {});
await new Promise((r) => { requestAnimationFrame(() => setTimeout(r)); setTimeout(r, 300); });

const game = new Game(document.getElementById('view'));
const start = new URLSearchParams(location.search).get('l');
if (game.debug) window.game = game; // used by the screenshot tools

let last = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = last ? (now - last) / 1000 : 0.016;
  last = now;
  if (!game.manual) game.frame(dt);
}

game.ui.setVeil(true);
if (byId(start)) game.play(start); else game.toTitle();
requestAnimationFrame(loop);
