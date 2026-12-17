// Render every species from above and below into one contact sheet
import { chromium } from 'playwright-core';import fs from 'node:fs';
const out=process.argv[2]||'/tmp/sheet.html';
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:1200,height:800}});p.on('pageerror',e=>console.log('PAGEERROR',e.message));
await p.goto('http://127.0.0.1:8765/game/index.html');await p.waitForFunction(()=>window.__game,null,{timeout:240000});
const ids=process.argv[3]?process.argv[3].split(','):await p.evaluate(()=>__game.SP.map(s=>s.id));
const imgs=[];for(const id of ids){const a=await p.evaluate(([id])=>__dbg.shot(id,.32,.6,300,true),[id]);const u=await p.evaluate(([id])=>__dbg.shot(id,-2.3,.6,300,false),[id]);imgs.push([id,a,u]);process.stdout.write('.');}
fs.writeFileSync(out,'<body style="margin:0;background:#888;font:12px sans-serif;display:grid;grid-template-columns:repeat(6,200px);gap:2px">'+imgs.map(([id,a,u])=>`<div><img src="${a}" width=200><img src="${u}" width=200><div>${id}</div></div>`).join('')+'</body>');
const q=await b.newPage({viewport:{width:1220,height:1600}});await q.goto('file://'+out);await q.screenshot({path:out.replace('.html','.png'),fullPage:true});await b.close();
