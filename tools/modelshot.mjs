// usage: node tools/modelshot.mjs out.png "m=sp_chanterelle&lod=0&yaw=0&tilt=23" [more views...]
// Renders each view of tools/modelview.html (serve the repo root on 127.0.0.1:8765) and joins them side by side.
// Run with NODE_PATH=pipeline/node_modules:$(npm root -g) so require() finds playwright and sharp.
import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);
const { chromium } = require('playwright'), sharp = require('sharp');
const [out, ...views] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 480, height: 540 } }); const imgs = [];
p.on('pageerror', e => console.log('PAGEERROR', e.message)); p.on('console', m => m.type() === 'error' && console.log(m.text()));
for (const v of views) { await p.goto('http://127.0.0.1:8765/tools/modelview.html?' + v); await p.waitForFunction(() => window.__ready, null, { timeout: 60000 }); imgs.push(await p.screenshot()); }
await b.close();
await sharp({ create: { width: 480 * imgs.length, height: 540, channels: 3, background: '#000' } }).composite(imgs.map((input, i) => ({ input, left: i * 480, top: 0 }))).png().toFile(out);
