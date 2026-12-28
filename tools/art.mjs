// The app icon and the loading picture, photographed in the game itself. Needs the dev server.
// node tools/art.mjs <folder>   writes icon.png (2048 square) and splash.png (2868 x 1320)
// PLAYWRIGHT: folder with a node_modules that has playwright, CHANNEL=chrome takes the installed Chrome.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const at = createRequire(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/');
const { chromium } = (() => { try { return at('playwright'); } catch { return at('playwright-core'); } })();
const out = process.argv[2] || '.', channel = process.env.CHANNEL;
const b = await chromium.launch({ channel, args: channel ? ['--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function photo(level, file, pose) {
  const p = await b.newPage({ viewport: { width: 932, height: 430 } });
  await p.goto(`${process.env.URL || 'http://localhost:5199/'}?debug&q=2&l=${level}`);
  await p.waitForFunction('window.game && game.world && !game.busy', null, { timeout: 50000 });
  await p.evaluate(() => {
    game.manual = true; // from here on nobody moves unless told to
    window.home = { x: game.dog.x, z: game.dog.z };
    game.state = 'title';
    for (let i = 0; i < 240; i++) game.step(1 / 30); // until boat and birds are on their way
    /** Dog and sheep in place, then a photo. eye, aim: [x, y, z]; dog and sheep: { x, z, heading }. */
    window.take = ({ eye, aim, fov, W, H, dog, sheep, focus, gaze = null, jaw = 0, sky }) => {
      const { land, G } = game, cam = game.rig.cam.clone(), d = game.dog;
      Object.assign(d, { speed: 0, swim: 0, hop: 0, air: 0, turn: 0, petted: 0, wag: 0.3, run: null, gaze, ...dog });
      d.y = land.ground(d.x, d.z);
      game.flock.sheep.forEach((s, i) => {
        Object.assign(s, { speed: 0, graze: 0, hop: 0, lieWish: false }, sheep[i] || { x: d.x + 900, z: d.z });
        s.y = land.ground(s.x, s.z);
      });
      game.pip.past = 'idle'; // no howling, no scratching
      for (let i = 0; i < 130; i++) { d.barkT = 9; game.pip.pastT = 0; game.pip.update(1 / 30, land); game.herd.update(undefined, 1 / 30); }
      if (jaw) { d.barkT = jaw; game.pip.update(1 / 300, land); }
      cam.position.set(...eye); cam.lookAt(...aim); cam.fov = fov; cam.aspect = W / H;
      cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      G.uFocus.value.set(d.x, 0, d.z, focus);
      G.uHero.value.y = -999; G.uSpot.value.set(0, 0, 0, 0);
      game.beam.mesh.visible = game.ring.visible = false;
      game.world.sky.follow(d.x, d.y, d.z, sky);
      game.shades.update(cam, 1 / 30, game.world.sky.now);
      game.renderer.shadowMap.needsUpdate = true;
      return game.screen.photo(game.world.scene, cam, W, H).toDataURL('image/png');
    };
  });
  writeFileSync(`${out}/${file}`, Buffer.from((await p.evaluate(pose)).split(',')[1], 'base64'));
  await p.close();
}

await Promise.all([
  // Pip looks at you, two sheep over his shoulders
  photo('meadow-afternoon', 'icon.png', () => {
    const { land } = game, { x, z } = window.home, sun = game.G.uSunDir.value, an = Math.atan2(sun.z, sun.x) + 0.45, c = Math.cos(an), n = Math.sin(an);
    const from = (back, side) => ({ x: x - c * back - n * side, z: z - n * back + c * side }), y = land.ground(x, z), eye = from(-3.1, 0);
    game.life.group.visible = false;
    return window.take({
      W: 2048, H: 2048, fov: 15.6, eye: [eye.x, y + 1.12, eye.z], aim: [from(0, 0.15).x, y + 1.06, from(0, 0.15).z], focus: 3.1, sky: 24,
      dog: { x, z, pose: 'sit', heading: an + 0.3 }, gaze: { x: eye.x + n * 0.3, z: eye.z - c * 0.3, up: 0 }, jaw: 0.022,
      sheep: [{ ...from(4.4, 0.86), heading: an - 0.3 }, { ...from(4.9, -0.92), heading: an + 0.35 }],
    });
  }),
  // the flock above the strand, Pip turns round to see whether you are coming
  photo('strand-noon', 'splash.png', () => {
    const { land } = game, x = 22, z = 71, an = -1.7, c = Math.cos(an), n = Math.sin(an);
    const y = land.ground(x, z) + 2.7, from = (ahead, side) => ({ x: x + c * ahead - n * side, z: z + n * ahead + c * side });
    const herd = [[13, 2.2], [16, 4.8], [15, -1.3], [19, 1.2], [20, 7.7], [23, 4.2], [24, -2.8], [27, 6.7], [28, 0.2], [31, 10.2], [33, 3.2], [35, -4.8], [22, 12.2], [38, 8.2]];
    return window.take({
      W: 2868, H: 1320, fov: 36, eye: [x, y, z], aim: [from(10, 0).x, y - 1.55, from(10, 0).z], focus: 9, sky: 40, gaze: { x, z },
      dog: { ...from(8.6, 2.9), pose: 'stand', heading: an - 2.6 },
      sheep: herd.map((q, i) => ({ ...from(...q), heading: i * 2.1, graze: i % 3 ? 1 : 0 })),
    });
  }),
]);
await b.close();
