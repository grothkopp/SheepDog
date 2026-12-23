// Dev screenshots of the bare landscape: node tools/peek.mjs level x z dist pitch mood out
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1120, height: 518 } });
p.on("console", (m) => { if (!["log","debug"].includes(m.type()) && !m.text().includes("GPU stall")) console.log(m.type(), m.text().slice(0, 1500)); });
p.on('pageerror', (e) => console.log('ERR', e.stack.slice(0, 800)));
const jobs = process.argv.slice(2).map((s) => s.split(','));
let cur;
for (const [l, x, z, d, pi, m, out, yaw = 0] of jobs) {
  if (cur !== l) { await p.goto(`http://localhost:5199/?l=${l}`); await p.waitForFunction('window.ready', null, { timeout: 60000 }).catch(() => console.log('not ready')); cur = l; }
  console.log(l, await p.evaluate((a) => window.shot(...a), [x, z, d, pi, m, yaw].map(Number)));
  await p.locator('#view').screenshot({ path: out, type: 'jpeg', quality: 88 }).catch((e) => console.log(e.message.slice(0, 200)));
}
await b.close();
