// usage: node tools/shots.mjs steps.json  (steps: {w,h,q,steps:[{js,wait,out}]})
import { chromium } from 'playwright-core';import fs from 'node:fs';
const cfg=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:cfg.w||1280,height:cfg.h||720},isMobile:!!cfg.mobile,hasTouch:!!cfg.mobile,deviceScaleFactor:cfg.dpr||1});
const logs=[];p.on('console',m=>{if(!/GPU stall|favicon|404/.test(m.text()))logs.push(m.type()+': '+m.text())});p.on('pageerror',e=>logs.push('PAGEERROR: '+e.message));
await p.addInitScript(q=>{try{localStorage.setItem('forager_quality',q)}catch(e){}},cfg.q||'high');
const t0=Date.now();
await p.goto('http://127.0.0.1:8765/game/index.html');
await p.waitForFunction(()=>window.__game,null,{timeout:240000});logs.push('loaded '+(Date.now()-t0)+'ms');
for(const s of cfg.steps){if(s.js){try{const r=await p.evaluate(s.js);if(r!==undefined)logs.push('eval: '+JSON.stringify(r));}catch(e){logs.push('EVALERR '+e.message);}}
  await p.waitForTimeout(s.wait||3000);if(s.out)await p.screenshot({path:s.out});}
console.log(logs.slice(0,60).join('\n'));await b.close();
