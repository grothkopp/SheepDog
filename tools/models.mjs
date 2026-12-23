import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1400, height: 700 } });
p.on('console', (m) => { if (!['log', 'debug'].includes(m.type()) && !m.text().includes('GPU stall')) console.log(m.type(), m.text().slice(0, 1500)); });
p.on('pageerror', (e) => console.log('ERR', e.stack.slice(0, 800)));
await p.goto('http://localhost:5199/tools/models.html');
await p.waitForFunction('window.ready', null, { timeout: 40000 });
for (const a of process.argv.slice(2)) {
  const v = a.split(',');
  console.log(await p.evaluate((q) => window.shot(...q), v.slice(0, 6).map(Number)));
  await p.locator('#c').screenshot({ path: v[6], type: 'jpeg', quality: 90 });
}
await b.close();
