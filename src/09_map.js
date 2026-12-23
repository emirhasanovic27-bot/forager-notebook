// World map: where you are, and the regions still to open.
function regionIcons(r,locked){
  const rnd=mulberry(r.id.length*977+r.x),out=[];const n=r.kind==='primeval'?9:7;
  for(let i=0;i<n;i++){const a=rnd()*Math.PI*2,d=18+rnd()*34,x=r.x+Math.cos(a)*d*1.25,y=r.y+Math.sin(a)*d*.7,s=.8+rnd()*.5;
    const g=locked?'#9a9483':null;
    if(r.kind==='pine'||r.kind==='spruce'||(r.kind==='primeval'&&i%2)){const c=g||(r.kind==='pine'?'#4f6f3a':'#2f4f33');
      out.push(`<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${s.toFixed(2)})"><rect x="-2" y="0" width="4" height="8" fill="${g||'#5a3a20'}"/><path d="M0 -26 L11 -6 L6 -6 L13 4 L-13 4 L-6 -6 L-11 -6 Z" fill="${c}" stroke="rgba(0,0,0,.35)" stroke-width="1"/></g>`);}
    else if(r.kind==='marsh'){if(i%3===0)out.push(`<ellipse cx="${x.toFixed(0)}" cy="${(y+4).toFixed(0)}" rx="${(16*s).toFixed(0)}" ry="${(6*s).toFixed(0)}" fill="${g||'#7fa6b0'}" opacity=".8"/>`);
      else out.push(`<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${s.toFixed(2)})" stroke="${g||'#5d7a3a'}" stroke-width="2" fill="none"><path d="M0 4 Q-2 -10 -5 -18"/><path d="M2 4 Q3 -12 6 -20"/><path d="M-3 4 Q-6 -6 -10 -12"/><rect x="-1" y="-24" width="3" height="8" rx="1.5" fill="${g||'#6a4a2a'}" stroke="none"/></g>`);}
    else if(r.kind==='karst'&&i%2){out.push(`<path transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${s.toFixed(2)})" d="M-12 4 L-8 -6 L0 -9 L9 -5 L13 4 Z" fill="${g||'#c9c2ad'}" stroke="rgba(0,0,0,.35)"/>`);}
    else{const c=g||(r.kind==='karst'?'#7d8a3e':r.kind==='primeval'?'#3f6a32':'#5f8a35');
      out.push(`<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${s.toFixed(2)})"><rect x="-2" y="-2" width="4" height="10" fill="${g||'#5a3a20'}"/><circle cy="-12" r="12" fill="${c}" stroke="rgba(0,0,0,.35)"/><circle cx="-5" cy="-15" r="5" fill="rgba(255,255,255,.12)"/></g>`);}
  }
  return out.join('');
}
function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
let mapSel='hollowmere';
function regionOpen(r){return r.playable||(S.regions&&S.regions[r.id]);}
function renderMap(){
  const P=REGION_PATH.map(id=>REGIONS.find(r=>r.id===id));
  let path='M'+P.map(r=>`${r.x} ${r.y}`).join(' L');
  const svg=[`<defs><filter id="paper"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 .55  0 0 0 0 .45  0 0 0 0 .3  0 0 0 .18 0"/><feComposite in2="SourceGraphic" operator="in"/><feBlend in="SourceGraphic" mode="multiply"/></filter>
    <radialGradient id="vig" cx="50%" cy="50%" r="70%"><stop offset="60%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#5a3a14" stop-opacity=".45"/></radialGradient>
    <filter id="fogf"><feGaussianBlur stdDeviation="9"/></filter></defs>`,
   `<rect width="1000" height="620" fill="#ecdcb4" filter="url(#paper)"/>`,
   `<path d="M-10 560 C 150 520 260 590 380 520 S 520 300 640 330 S 820 520 1010 470" fill="none" stroke="#8fb3bd" stroke-width="16" stroke-linecap="round" opacity=".75"/>`,
   `<path d="M-10 560 C 150 520 260 590 380 520 S 520 300 640 330 S 820 520 1010 470" fill="none" stroke="#c4dde2" stroke-width="5" stroke-linecap="round" opacity=".7"/>`,
   `<path d="M520 40 l30 -26 l26 20 l22 -18 l34 28 M640 70 l24 -20 l22 16" fill="none" stroke="#9c8a66" stroke-width="3"/>`,
   `<path d="${path}" fill="none" stroke="#7a5a2e" stroke-width="3" stroke-dasharray="2 10" stroke-linecap="round"/>`];
  for(const r of P){const open=regionOpen(r),sel=r.id===mapSel,here=r.id===(S.region||'hollowmere');
    svg.push(`<g class="reg${sel?' sel':''}" data-r="${r.id}" tabindex="0" role="button" aria-label="${esc(r.name)}">`);
    svg.push(`<ellipse cx="${r.x}" cy="${r.y}" rx="${sel?96:88}" ry="${sel?62:56}" fill="${open?'rgba(95,138,53,.22)':'rgba(120,110,90,.18)'}" stroke="${sel?'#c0262d':'rgba(90,60,20,.45)'}" stroke-width="${sel?3:2}" stroke-dasharray="${open?'':'6 5'}"/>`);
    svg.push(regionIcons(r,!open));
    if(!open)svg.push(`<ellipse cx="${r.x}" cy="${r.y}" rx="80" ry="46" fill="#efe6cf" opacity=".55" filter="url(#fogf)"/><circle cx="${r.x}" cy="${r.y-4}" r="21" fill="#3a2a14" opacity=".88"/><text x="${r.x}" y="${r.y+6}" text-anchor="middle" font-size="30" font-weight="800" fill="#f2d48a">?</text>`);
    if(here)svg.push(`<g transform="translate(${r.x+8} ${r.y-44})"><path d="M0 0 C -14 -16 -14 -34 0 -34 C 14 -34 14 -16 0 0 Z" fill="#c0262d" stroke="#5a1010" stroke-width="2"/><circle cy="-23" r="5" fill="#fff"/></g>`);
    svg.push(`${STARS[r.id]?`<text x="${r.x}" y="${r.y+96}" text-anchor="middle" font-size="15" font-weight="800" fill="#b5651d">★ ${starCount(r.id)} / ${STARS[r.id].length}</text>`:''}<rect x="${r.x-82}" y="${r.y+50}" width="164" height="26" rx="13" fill="${open?'#2d5a2f':'#5a4a30'}" opacity=".92"/><text x="${r.x}" y="${r.y+68}" text-anchor="middle" font-size="15" font-weight="800" fill="#f6f2e6">${esc(r.name)}</text></g>`);
  }
  svg.push(`<rect width="1000" height="620" fill="url(#vig)" pointer-events="none"/>`);
  svg.push(`<g transform="translate(940 560)" opacity=".75"><circle r="30" fill="none" stroke="#7a5a2e" stroke-width="2"/><path d="M0 -36 L7 0 L0 36 L-7 0 Z" fill="#7a5a2e"/><text y="-40" text-anchor="middle" font-size="14" font-weight="800" fill="#7a5a2e">N</text></g>`);
  $('mapsvg').innerHTML=svg.join('');
  renderMapInfo();
}
function reqRow(label,have,need,unit){const ok=have>=need,p=Math.min(100,need?have/need*100:100);
  return `<div class="req${ok?' ok':''}"><div class="rl"><span>${label}</span><b>${have.toLocaleString()} / ${need.toLocaleString()} ${unit}</b></div><div class="bar"><i style="width:${p.toFixed(0)}%"></i></div></div>`;}
function renderMapInfo(){
  const r=REGIONS.find(x=>x.id===mapSel),open=regionOpen(r),here=r.id===(S.region||'hollowmere');
  const idx=REGION_PATH.indexOf(r.id),prev=idx>0?REGIONS.find(x=>x.id===REGION_PATH[idx-1]):null;
  let h=`<div class="mtype">${esc(r.type)}</div><h3>${open?esc(r.name):esc(r.name)+' <span class="lk">Locked</span>'}</h3>`;
  if(open){h+=`<p>${esc(r.blurb)}</p><p class="msp"><b>Finds:</b> ${esc(r.species)}</p>`;
    h+=here?`<div class="here">You are here</div>`:'';
    const L=STARS[r.id]||[];if(L.length){h+=`<div class="need">Mushroom Stars ${starCount(r.id)} / ${L.length}</div><ul class="stars">`+L.map(st=>{const got=S.stars&&S.stars[r.id+':'+st.id];return `<li class="${got?'got':''}"><span>★</span><div><b>${esc(st.name)}</b><small>${esc(st.desc)}</small></div></li>`;}).join('')+`</ul><p class="msoon">${STARS_NEED} stars here open the next forest.</p>`;}}
  else{h+=`<p>${esc(r.blurb)}</p><p class="msp"><b>Finds:</b> ${esc(r.species)}</p><div class="need">To open this forest</div>`;
    h+=reqRow('Knowledge',S.total||0,r.know,'')+(prev?reqRow(`Mushroom Stars in ${prev.name}`,starCount(prev.id),r.stars,'★'):'');
    if(prev&&!regionOpen(prev))h+=`<p class="msoon">Open ${esc(prev.name)} first.</p>`;
    h+=`<button class="prim" disabled>Unlock (coming soon)</button><p class="msoon">This forest is still being planted. You can work toward it now.</p>`;}
  $('mapinfo').innerHTML=h;
}
$('mapsvg').addEventListener('click',e=>{const g=e.target.closest('.reg');if(!g)return;mapSel=g.dataset.r;sfx&&sfx('tool');renderMap();});
$('mapsvg').addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const g=e.target.closest('.reg');if(g){mapSel=g.dataset.r;renderMap();}});
$('bMap').onclick=()=>{checkStars();save();mapSel=S.region||'hollowmere';renderMap();$('mapov').classList.remove('hidden');};
$('mapClose').onclick=()=>$('mapov').classList.add('hidden');

function starCount(rid){const L=STARS[rid]||[];return L.filter(st=>S.stars&&S.stars[rid+':'+st.id]).length;}
function checkStars(){if(!S||!S.st)return;S.stars=S.stars||{};const got=[];
  for(const rid in STARS)for(const st of STARS[rid]){const k=rid+':'+st.id;if(!S.stars[k]&&st.test(S)){S.stars[k]=S.day;got.push(st);}}
  if(got.length&&typeof toast==='function')setTimeout(()=>toast(`★ Mushroom Star: ${got.map(g=>g.name).join(', ')}!`),400);}
