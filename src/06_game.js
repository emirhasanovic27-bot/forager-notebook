// ---- Game ----
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SEASONS=['autumn','spring','summer'];
const SEASON_LABEL={autumn:'Autumn',spring:'Spring',summer:'Summer'};
const DAY_START=480,DAY_END=1080,REAL_DAY=360; // game minutes, seconds
const SCALE=3; // mushroom display scale
const ZONE_LABEL={conifer:'pine and spruce wood',broadleaf:'oak and beech wood',birch:'birch grove',meadow:'open meadow',edge:'meadow edge',mixed:'mixed woodland'};

// ---------- Save ----------
const SAVE_KEY='forager_v1';
let S;
// total = knowledge (never spent); coins = money for the market and, later, gear
function freshSave(){return{total:0,best:0,streak:0,day:1,known:{},history:[],coins:START_COINS,pantry:[],mkt:{},cooked:{},agedDay:1,earned:0,gear:{...GEAR_START},knifeUses:0,st:{},spots:[],photos:[],photoSold:0};}
function load(){try{const j=JSON.parse(localStorage.getItem(SAVE_KEY));if(j&&typeof j.total==='number')return Object.assign(freshSave(),j);}catch(e){}return null;}
function save(){if(typeof checkStars==='function')checkStars();try{localStorage.setItem(SAVE_KEY,JSON.stringify(S));}catch(e){}}
S=load()||freshSave();

// ---------- Player ----------
const player={x:0,z:5,yaw:0,pitch:-.12,vx:0,vz:0};
const keys={};let joy={x:0,y:0};
addEventListener('keydown',e=>{keys[e.code]=true;
  if(state!=='play')return;
  if(e.code==='KeyE'&&nearest)openInspect(nearest);else if(e.code==='KeyE'&&nearDoor)goHome();
  if(e.code==='KeyJ')openJournal();
  if(e.code==='KeyH')goHome();});
addEventListener('keyup',e=>{keys[e.code]=false;});
addEventListener('blur',()=>{for(const k in keys)keys[k]=false;});
// look by dragging
let looks=new Map();
canvas.addEventListener('pointerdown',e=>{if(state!=='play')return;canvas.setPointerCapture(e.pointerId);looks.set(e.pointerId,{x:e.clientX,y:e.clientY});audioInit();});
canvas.addEventListener('pointermove',e=>{const l=looks.get(e.pointerId);if(!l)return;const s=isTouch?.006:.004;player.yaw-=(e.clientX-l.x)*s;player.pitch=Math.max(-1.3,Math.min(1.1,player.pitch-(e.clientY-l.y)*s));l.x=e.clientX;l.y=e.clientY;});
const endLook=e=>looks.delete(e.pointerId);canvas.addEventListener('pointerup',endLook);canvas.addEventListener('pointercancel',endLook);
// joystick
{const J=$('joy'),K=$('knob');let id=null,cx=0,cy=0;
 J.addEventListener('pointerdown',e=>{id=e.pointerId;J.setPointerCapture(id);const r=J.getBoundingClientRect();cx=r.left+r.width/2;cy=r.top+r.height/2;move(e);audioInit();});
 function move(e){if(e.pointerId!==id)return;let dx=e.clientX-cx,dy=e.clientY-cy;const m=Math.hypot(dx,dy),R=55;if(m>R){dx=dx/m*R;dy=dy/m*R;}K.style.transform=`translate(${dx}px,${dy}px)`;joy.x=dx/R;joy.y=dy/R;}
 J.addEventListener('pointermove',move);
 const end=e=>{if(e.pointerId!==id)return;id=null;joy.x=joy.y=0;K.style.transform='';};J.addEventListener('pointerup',end);J.addEventListener('pointercancel',end);}
if(isTouch)$('joy').classList.remove('hidden');

// ---------- Day state ----------
let state='title',day=null,finds=[],nearest=null,nearDoor=false;
function seasonFor(d){return SEASONS[Math.floor((d-1)/3)%3];}
function rollWeather(d){const r=rng(d*7919+13)();return r<.45?'sunny':r<.8?'rain':'fog';}
const findGroup=new THREE.Group();scene.add(findGroup);
const sparkMat=new THREE.SpriteMaterial({map:canvasTex('spark',64,64,(g,w,h)=>{const gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(255,250,220,1)');gr.addColorStop(.3,'rgba(255,240,180,.5)');gr.addColorStop(1,'rgba(255,240,180,0)');g.fillStyle=gr;g.fillRect(0,0,w,h);}),transparent:true,depthWrite:false});

function startDay(){
  const spoiled=agePantry();S.earned=0;S.photoSold=0;save();
  const season=seasonFor(S.day),weather=rollWeather(S.day);
  day={season,weather,time:DAY_START,basket:[]};fillBasket();if(cart)cart.visible=false;
  paintGround(season);paintPlants(season);setTreeSeason(season);setEnv(weather==='sunny'?'sunny':'overcast');
  // clear previous finds
  for(const f of finds){findGroup.remove(f.obj);}finds=[];
  const r=rng(S.day*104729+1);
  const pool=SP.filter(s=>s.seasons.includes(season));
  const rareBoost=weather==='rain'?2:1;
  const wt=s=>(s.rar==='common'?1:s.rar==='uncommon'?.5:.18*rareBoost)*(s.rar==='uncommon'?rareBoost*.8:1);
  let n={autumn:48,summer:38,spring:26}[season];if(weather==='rain')n=Math.round(n*1.35);
  // guarantee one of each pool species when possible, then weighted random
  const picks=pool.filter(s=>s.rar!=='rare'||r()<.6*rareBoost).map(s=>s);
  const tot=pool.reduce((a,s)=>a+wt(s),0);
  while(picks.length<n){let x=r()*tot;for(const s of pool){x-=wt(s);if(x<=0){picks.push(s);break;}}}
  let uid=0;
  for(const sp of picks){
    let x,z,ok=false,stump=null;
    if(sp.grow.startsWith('stump')){const type=sp.grow.split('-')[1];const cands=stumps.filter(s=>s.type===type&&!finds.some(f=>f.stump===s));if(!cands.length)continue;stump=cands[(r()*cands.length)|0];const ao=r()*6.28,ar=stump.top*r();x=stump.x+Math.cos(ao)*ar;z=stump.z+Math.sin(ao)*ar;ok=true;}
    else for(let k=0;k<80&&!ok;k++){x=(r()*2-1)*(WORLD-12);z=(r()*2-1)*(WORLD-12);if(sp.zones.includes(zoneAt(x,z))&&!finds.some(f=>Math.hypot(f.x-x,f.z-z)<3))ok=true;}
    if(!ok)continue;
    const seed=(S.day*1000+uid*37)|0;const obj=buildMushroom(sp,seed);obj.scale.setScalar(SCALE);
    const y=stump?stump.y:heightAt(x,z)-.01;obj.position.set(x,y,z);
    const spk=new THREE.Sprite(sparkMat);spk.scale.setScalar(.3);spk.position.set(x,y+.6,z);obj.userData.spark=spk;findGroup.add(spk);
    findGroup.add(obj);
    finds.push({uid:uid++,sp,x,z,y,obj,seed,stump,zone:stump?(stump.type):zoneAt(x,z),used:{},spk});
  }
  player.x=0;player.z=5;player.yaw=0;player.pitch=-.15;
  renderer.compileAsync?.(scene,camera).catch(()=>{});
  if(spoiled.length)setTimeout(()=>toast(`${spoiled.length} item${spoiled.length>1?'s':''} in the pantry went bad overnight.`),3400);
  if(weather==='rain'&&gS('raincoat').rainCut)setTimeout(()=>toast(`It is raining and your ${gS('raincoat').name.toLowerCase()} lets it through: you will head home earlier today.`),3400);
  updateHUD();toast(`Day ${S.day}: ${SEASON_LABEL[season]}, ${weather==='sunny'?'sunny':weather==='rain'?'rain overnight. More mushrooms are up':'thick fog'}.`);
  state='play';
}

// ---------- HUD ----------
function fmtTime(t){const h=Math.floor(t/60),m=Math.floor(t%60);return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0');}
const WLABEL={sunny:'Sunny',rain:'Rain',fog:'Fog'};
function updateHUD(){
  if(!day)return;$('dayl').textContent=`Day ${S.day} · ${SEASON_LABEL[day.season]} · ${WLABEL[day.weather]}`;$('zonel').textContent='In the '+ZONE_LABEL[zoneAt(player.x,player.z)];
  $('timel').textContent=fmtTime(day.time);$('clockfill').style.width=((day.time-DAY_START)/(DAY_END-DAY_START)*100)+'%';
  $('score').textContent=S.total;$('coinsl').textContent=S.coins;$('streakl').textContent='Streak '+S.streak+(S.streak>0?` (×${mult().toFixed(1)})`:'');$('bestl').textContent='Best '+S.best;
  $('basketl').textContent=`Basket ${day.basket.length} / ${basketMax()}`;$('bPhoto').classList.add('hidden');if(typeof renderCornerBasket==='function')renderCornerBasket();
}
let toastT=0;function toast(m){const t=$('toast');t.textContent=m;t.style.opacity=1;clearTimeout(toastT);toastT=setTimeout(()=>t.style.opacity=0,3200);}
function mult(){return Math.min(2,1+.1*S.streak);}

// ---------- Inspect ----------
const vCanvas=$('view');
const vr=new THREE.WebGLRenderer({canvas:vCanvas,antialias:true,preserveDrawingBuffer:true,alpha:true});
vr.setPixelRatio(Math.min(devicePixelRatio,2));vr.toneMapping=THREE.ACESFilmicToneMapping;vr.toneMappingExposure=1.05;vr.shadowMap.enabled=true;vr.shadowMap.type=THREE.PCFShadowMap;
const vScene=new THREE.Scene(),vCam=new THREE.PerspectiveCamera(32,1,.001,10);
{const pm=new THREE.PMREMGenerator(vr);vScene.environment=pm.fromEquirectangular(ASSET.env.sunny).texture;vScene.environmentIntensity=.75;pm.dispose();}
// studio-in-the-forest lighting: warm key with soft shadow, cool rim from behind
const vl=new THREE.DirectionalLight(0xfff0dc,2.6);vl.position.set(.25,.5,.35);vl.castShadow=true;vl.shadow.mapSize.set(1024,1024);Object.assign(vl.shadow.camera,{left:-.15,right:.15,top:.15,bottom:-.15,near:.05,far:2});vl.shadow.bias=-.0003;vl.shadow.radius=4;vScene.add(vl);
const vrim=new THREE.DirectionalLight(0xc8dcff,1.4);vrim.position.set(-.3,.25,-.4);vScene.add(vrim);
const vPivot=new THREE.Group();vScene.add(vPivot);
const soilMat=new THREE.MeshStandardMaterial({map:ASSET.tex.ground_leaves_diff,normalMap:ASSET.tex.ground_leaves_nor,roughness:1,color:0xd8d0c0});
let cur=null,vModel=null,vSoil=null,vRot={y:0,x:.25,tx:.25},vDrag=null;
vCanvas.addEventListener('pointerdown',e=>{vDrag={x:e.clientX,y:e.clientY};vCanvas.setPointerCapture(e.pointerId);});
vCanvas.addEventListener('pointermove',e=>{if(!vDrag)return;vRot.y+=(e.clientX-vDrag.x)*.01;vRot.tx=Math.max(-3.1,Math.min(1.2,vRot.tx+(e.clientY-vDrag.y)*.01));vDrag={x:e.clientX,y:e.clientY};});
vCanvas.addEventListener('pointerup',()=>vDrag=null);vCanvas.addEventListener('pointercancel',()=>vDrag=null);

function setView(sp,seed,{soil=true,single=false}={}){
  if(vModel)vPivot.remove(vModel);if(vSoil)vPivot.remove(vSoil);
  vModel=buildMushroom(sp,seed,{single,close:true});const sz=vModel.userData.size;const s=.14/sz;vModel.scale.setScalar(s);
  const h=vModel.userData.height*s;vModel.position.y=-h/2;vPivot.add(vModel);
  vSoil=null;if(soil){const sh=ASSET.species[sp.id]?.025:sp.m.sH*s;/* image models bring their own soil clump: keep the mound low */const R=.075,g=new THREE.SphereGeometry(R,48,12,0,Math.PI*2,0,Math.PI/2);g.scale(1,Math.max(.006,sh*.32)/R,1);
    const p=g.attributes.position,uv=g.attributes.uv;for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);p.setY(i,p.getY(i)+(noise3(x*70,0,z*70)-.5)*.005);uv.setXY(i,x*6,z*6);}g.computeVertexNormals();
    vSoil=new THREE.Mesh(g,soilMat);vSoil.receiveShadow=true;vSoil.position.y=-h/2-.001;vPivot.add(vSoil);}
  vModel.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true;});
  vCam.position.set(0,.035,.42);vCam.lookAt(0,0,0);
}
function sizeView(){const w=vCanvas.clientWidth,h=vCanvas.clientHeight;if(!w||!h)return;vr.setSize(w,h,false);vCam.aspect=w/h;vCam.updateProjectionMatrix();}
function snapshot(sp,seed){
  const ow=vCanvas.width,oh=vCanvas.height,oa=vCam.aspect;
  vr.setSize(160,160,false);vCam.aspect=1;vCam.updateProjectionMatrix();
  setView(sp,seed,{soil:false,single:true});vPivot.rotation.set(.3,.6,0);vr.render(vScene,vCam);const url=vCanvas.toDataURL('image/png');
  vr.setSize(ow,oh,false);vCam.aspect=oa;vCam.updateProjectionMatrix();return url;
}
const thumbCache={};function thumb(id){return thumbCache[id]||(thumbCache[id]=snapshot(SPI[id],7));}

// inspection tools; their time cost depends on the gear you own
function tools(){
  const lt=gT('loupe'),k=gS('knife'),cut=k.cut+(knifeSharp()?0:2),fast=lt>=2?1:2,sp=lt>=3?10:45;
  const T=[{k:'under',label:'Flip it',sub:`underside · ${fast} min`,cost:fast},{k:'base',label:'Dig up base',sub:'stem & base · 5 min',cost:5},
   {k:'cut',label:knifeSharp()?'Knife':'Knife (dull)',sub:`cut it open · ${cut} min`,cost:cut},{k:'smell',label:'Sniff',sub:`smell · ${fast} min`,cost:fast}];
  if(lt>=0){const c=GEARI.loupe.tiers[lt].lens;T.push({k:'lens',label:'Loupe',sub:`close-up · ${c?c+' min':'instant'}`,cost:c});}
  T.push({k:'spore',label:'Spore print',sub:`${sp} min`,cost:sp});return T;
}
function openInspect(f){
  cur=f;state='inspect';$('insp').classList.remove('hidden');$('cutc').classList.add('hidden');
  sizeView();setView(f.sp,f.seed,{soil:!f.used.base});vRot={y:.4,x:.25,tx:.25};
  $('iname').textContent='Unknown mushroom';
  $('nameSel').value=f.guess?SPI[f.guess].name:'';nameHint();
  renderClues();renderTools();
  $('baskets').innerHTML=['edible','inedible','poisonous','deadly','unsure'].map(c=>`<button data-c="${c}" style="background:${CAT[c].col}">${CAT[c].label}</button>`).join('');
  sfx('pick');
}
function renderTools(){
  $('tools').innerHTML=tools().map(t=>`<button data-t="${t.k}" class="${cur.used[t.k]?'used':''}">${t.label}<small>${cur.used[t.k]?'done':t.sub}</small></button>`).join('');
}
function renderClues(){
  const f=cur,sp=f.sp,L=[];
  L.push(`<li><b>Where:</b> ${f.stump?'growing on a '+(f.stump.type==='conifer'?'conifer':'broadleaf')+' stump':'on the ground'} in ${ZONE_LABEL[f.zone]}. ${SEASON_LABEL[day.season]}.</li>`);
  L.push(`<li><b>Cap:</b> ${esc(sp.look)}</li>`);
  if(f.used.under)L.push(`<li><b>Underside:</b> ${esc(sp.under)}</li>`);
  if(f.used.base)L.push(`<li><b>Stem and base:</b> ${esc(sp.base)}</li>`);
  if(f.used.cut)L.push(`<li><b>Cut open:</b> ${esc(sp.cut)}</li>`);
  if(f.used.smell)L.push(`<li><b>Smell:</b> ${esc(sp.smell)}</li>`);
  if(f.used.lens)L.push(`<li><b>Close up:</b> ${esc(LENS[sp.id]||'Nothing more to see at this size.')}</li>`);
  if(f.used.spore)L.push(`<li><b>Spore print:</b> <span class="sw" style="background:${sp.spore[1]}"></span>${esc(sp.spore[0])}</li>`);
  $('clues').innerHTML=L.join('');
}
function useTool(k){
  const t=tools().find(t=>t.k===k);if(!t)return;
  if(!cur.used[k]){day.time=Math.min(DAY_END,day.time+t.cost);cur.used[k]=true;sfx('tool');}
  $('cutc').classList.add('hidden');
  if(k==='under'){vRot.tx=-2.5;}
  if(k==='base'){if(vSoil){vPivot.remove(vSoil);vSoil=null;}vRot.tx=.15;}
  if(k==='cut'||k==='spore'){drawCut(k);}
  renderClues();renderTools();updateHUD();
}
function drawCut(k){
  const c=$('cutc');c.classList.remove('hidden');const w=c.width=c.clientWidth*2,h=c.height=c.clientHeight*2,g=c.getContext('2d');const sp=cur.sp,m=sp.m;
  g.clearRect(0,0,w,h);g.fillStyle='#f6f2e6';g.fillRect(0,0,w,h);
  const fs=Math.round(Math.min(w,h)*.042);g.font=`${fs}px Nunito Sans, sans-serif`;g.fillStyle='#1d241b';g.textAlign='center';
  if(k==='spore'){
    g.fillStyle='#fff';g.fillRect(w*.1,h*.12,w*.4,h*.72);g.fillStyle='#1a1a1a';g.fillRect(w*.5,h*.12,w*.4,h*.72);
    const cx=w/2,cy=h*.48,R=Math.min(w,h)*.28;g.save();g.globalAlpha=.85;g.fillStyle=sp.spore[1];
    for(let a=0;a<Math.PI*2;a+=.045){g.beginPath();g.moveTo(cx+Math.cos(a)*R*.18,cy+Math.sin(a)*R*.18);g.lineTo(cx+Math.cos(a+.02)*R,cy+Math.sin(a+.02)*R);g.lineTo(cx+Math.cos(a+.035)*R,cy+Math.sin(a+.035)*R);g.fill();}
    if(m.under==='pores'||m.under==='spines'||m.under==='none'){g.beginPath();g.arc(cx,cy,R,0,7);g.fill();}
    g.restore();g.fillStyle='#1d241b';g.fillText(`Spore print: ${sp.spore[0]}`,w/2,h*.93);g.font=`${Math.round(fs*.8)}px Nunito Sans, sans-serif`;g.fillText('White and black paper show pale and dark prints',w/2,h*.07);
    return;
  }
  // cross-section
  const flesh=sp.id==='chanterelle'?'#f6e6b0':sp.id==='false_chanterelle'?'#f2b870':sp.id==='webcap'?'#f0dc9a':m.scol==='#d24a2e'?'#f2e6c0':'#fbf8ef';
  const cx=w/2,top=h*.12,capH=h*.2,R=w*.32,stH=h*.48,sR=w*.07;
  g.fillStyle=flesh;g.strokeStyle='#5a4a3a';g.lineWidth=3;
  if(m.cap==='morel'||m.cap==='brain'){
    g.beginPath();g.ellipse(cx,top+h*.22,w*.18,h*.24,0,0,7);g.fill();g.stroke();g.fillRect(cx-sR*1.3,top+h*.42,sR*2.6,h*.3);g.strokeRect(cx-sR*1.3,top+h*.42,sR*2.6,h*.3);
    if(m.cap==='morel'){g.fillStyle='#3a2a1a';g.beginPath();g.ellipse(cx,top+h*.24,w*.13,h*.2,0,0,7);g.fill();g.fillRect(cx-sR*.8,top+h*.4,sR*1.6,h*.3);}
    else{g.fillStyle='#fff';for(let i=0;i<7;i++){g.beginPath();g.ellipse(cx+(i%3-1)*w*.08,top+h*.12+Math.floor(i/3)*h*.1,w*.05,h*.04,i,0,7);g.fill();g.strokeStyle='#b89a7a';g.stroke();}}
  } else {
    g.beginPath();if(m.cap==='funnel'){g.moveTo(cx-R,top);g.quadraticCurveTo(cx,top+capH*.9,cx+R,top);g.lineTo(cx+sR,top+capH*1.1);}else{g.moveTo(cx-R,top+capH);g.quadraticCurveTo(cx,top-capH*.5,cx+R,top+capH);g.lineTo(cx+sR,top+capH*1.1);}g.lineTo(cx+sR*(1+(m.bulb?1:0)),top+capH+stH);g.lineTo(cx-sR*(1+(m.bulb?1:0)),top+capH+stH);g.lineTo(cx-sR,top+capH*1.1);g.closePath();g.fill();g.stroke();
    if(m.stain){const gr=g.createLinearGradient(0,top+capH+stH*.55,0,top+capH+stH);gr.addColorStop(0,'rgba(242,210,26,0)');gr.addColorStop(1,m.stain);g.fillStyle=gr;g.fillRect(cx-sR*2,top+capH+stH*.55,sR*4,stH*.45);}
    if(sp.id==='devils_bolete'){g.fillStyle='rgba(60,110,200,.55)';g.beginPath();g.ellipse(cx,top+capH*.7,R*.6,capH*.4,0,0,7);g.fill();}
    if(m.milk){g.fillStyle=m.milk;g.strokeStyle='#888';for(let i=0;i<6;i++){g.beginPath();g.arc(cx-R*.7+i*R*.28,top+capH+8+(i%2)*10,9,0,7);g.fill();g.stroke();}}
    if(sp.id==='fly_agaric'){g.fillStyle='#f2d24a';g.fillRect(cx-R*.8,top+capH*.15,R*1.6,6);}
    if(sp.id==='fibrecap'){g.strokeStyle='#d86a5a';g.lineWidth=4;g.beginPath();g.moveTo(cx-sR*.5,top+capH+stH*.2);g.lineTo(cx-sR*.4,top+capH+stH*.9);g.stroke();}
  }
  g.fillStyle='#1d241b';g.textAlign='center';
  const words=sp.cut.split(' ');let line='',y=h*.9,lines=[];for(const wd of words){if(g.measureText(line+wd).width>w*.9){lines.push(line);line='';}line+=wd+' ';}lines.push(line);
  lines.slice(0,3).forEach((l,i)=>g.fillText(l.trim(),w/2,y+i*fs*1.25-(lines.length-1)*fs*.6));
}
$('tools').addEventListener('click',e=>{const b=e.target.closest('button');if(b)useTool(b.dataset.t);});
$('baskets').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;sortInto(b.dataset.c);});
// Name it: type any name (common or Latin) and pick from the suggestions
const normName=t=>t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z ]/g,' ').replace(/\s+/g,' ').trim();
const NAME_INDEX=[];for(const s of SP){const par=s.name.match(/\(([^)]+)\)/),names=[s.name,s.latin,s.name.replace(/\s*\(.*\)/,''),...(par?[par[1]]:[])];for(const n of names)NAME_INDEX.push([normName(n),s.id]);}
function nameToId(t){const n=normName(t);if(!n)return'';const hit=NAME_INDEX.find(([k])=>k===n);return hit?hit[1]:null;}
$('spList').innerHTML=[...SP].sort((a,b)=>a.name.localeCompare(b.name)).map(s=>`<option value="${esc(s.name)}">${esc(s.latin)}</option>`).join('');
function nameHint(){const v=$('nameSel').value,id=nameToId(v),h=$('nameHint');
  if(cur)cur.guess=id||'';
  h.className='nhint '+(id?'ok':v.trim()?'bad':'');
  h.textContent=id?`Your guess: ${SPI[id].name} (${SPI[id].latin})`:v.trim()?'Not a name the game knows. Pick one from the list, or leave it empty.':'Leave it empty if you do not know.';}
$('nameSel').addEventListener('input',nameHint);
$('iLeave').addEventListener('click',closeInspect);
function closeInspect(){$('insp').classList.add('hidden');cur=null;state='play';}
function sortInto(c){
  const f=cur;const pq=pickQuality(f.seed);useKnife();rememberSpot(f);
  day.basket.push({id:f.sp.id,put:c,guess:nameToId($('nameSel').value)||'',seed:f.seed,used:Object.keys(f.used),q:pq.q});
  findGroup.remove(f.obj);findGroup.remove(f.spk);finds=finds.filter(x=>x!==f);
  closeInspect();sfx('basket');fillBasket();updateHUD();
  toast(`Put in the ${CAT[c].label} basket. ${basketMax()-day.basket.length} spaces left.${pq.hurt?' The cut was clumsy: this one is damaged.':''}`);
  if(day.basket.length>=basketMax()){toast('Your basket is full. Vesna is waiting at the cabin.');setTimeout(goHome,1400);}
}

// ---------- Review & scoring ----------
function scoreItem(it){
  const sp=SPI[it.id],base=RAR[sp.rar],truth=sp.cat,put=it.put;let pts=0,kind='',streak='keep';
  if(put==='unsure'){kind='unsure';}
  else if(put===truth){pts=Math.round(base*mult()*(it.guess===sp.id?1.5:1));kind='right';streak='inc';}
  else if(put==='edible'&&truth==='deadly'){kind='wipe';streak='reset';}
  else if(put==='edible'&&truth==='poisonous'){pts=-2*base;kind='sick';streak='reset';}
  else if(put==='edible'&&truth==='inedible'){pts=-Math.round(base/2);kind='ruined';streak='reset';}
  else if((put==='poisonous'&&truth==='deadly')||(put==='deadly'&&truth==='poisonous')){pts=Math.round(base*.5);kind='close';}
  else {kind='wrong';streak='reset';}
  return{pts,kind,streak};
}
const MENTOR={
 right:['Well spotted.','Good. That is exactly right.','Yes. You read it well.'],
 unsure:['Wise to hold back. Here is what it was.','No shame in “not sure”. That is how foragers live long.'],
 wipe:['Stop. This one would have killed you. The whole day is lost.'],
 sick:['That would have made you very ill.'],
 ruined:['Not dangerous, but it would have ruined the pan.'],
 close:['Not something to eat, true, but look more closely.'],
 wrong:['Not quite.'],
};
function goHome(){if(state!=='play'&&state!=='inspect')return;if(state==='inspect')closeInspect();state='review';showReview();}
function showReview(){
  const items=day.basket;let html='';const before=S.total;let wiped=false,bills=0;const keep=[];
  html+=`<div class="mentor"><div class="av">V</div><div><b>Vesna:</b> ${items.length?`Let us see what you found. ${items.length} finds.`:'An empty basket? Tomorrow, look more carefully.'}</div></div>`;
  for(const it of items){
    const sp=SPI[it.id],r=scoreItem(it);
    if(r.kind==='wipe'){wiped=true;bills+=HOSPITAL_BILL;}else{S.total=Math.max(0,S.total+r.pts);}
    if(r.kind==='sick')bills+=DOCTOR_BILL;
    if(it.put==='edible'&&sp.cat==='edible')keep.push(it);
    if(r.kind==='right'&&it.guess===sp.id)S.st.named=(S.st.named||0)+1;
    if(r.kind==='right'&&sp.rar==='rare')S.st.rare=(S.st.rare||0)+1;
    if(r.streak==='inc')S.streak++;else if(r.streak==='reset')S.streak=0;
    S.known[sp.id]=true;
    const m=MENTOR[r.kind];const say=m[(it.seed>>>0)%m.length];
    const named=it.guess?(it.guess===sp.id?' You named it correctly (+50%).':` You named it ${esc(SPI[it.guess]?.name||'?')}.`):'';
    const goes=it.put==='edible'&&sp.cat==='edible'?' <span class="badge" style="background:#5a7a3a">to the pantry</span>':'';
    html+=`<div class="ri ${r.kind==='wipe'?'wipe':''}"><img alt="" src="${thumb(sp.id)}"><div><b>${esc(sp.name)}</b> <i>${esc(sp.latin)}</i> <span class="badge" style="background:${CAT[sp.cat].col}">${CAT[sp.cat].label}</span>${goes}<br><small>You chose: ${CAT[it.put].label}.${named}</small><div style="margin-top:4px">${esc(say)} ${esc(sp.tip)}</div></div><div class="pts" style="color:${r.kind==='wipe'||r.pts<0?'#c0262d':r.pts>0?'#2f7a2a':'#6a6a6a'}">${r.kind==='wipe'?'Day lost':(r.pts>0?'+':'')+r.pts}</div></div>`;
  }
  // a deadly mushroom in the edible basket spoils everything it touched: the whole catch goes, and so does the day's knowledge
  if(wiped){S.total=Math.min(S.total,before);keep.length=0;}
  // without a divided basket, a deadly mushroom in the "Not sure" side touches the whole catch
  const touched=!wiped&&!gS('basket').sep&&items.some(it=>it.put==='unsure'&&SPI[it.id].cat==='deadly')&&keep.length>0;
  if(touched)keep.length=0;
  const clean=items.length>=basketMax()&&!items.some(it=>{const k=scoreItem(it).kind;return k!=='right'&&k!=='unsure';});S.st.cleanFull=clean?(S.st.cleanFull||0)+1:0;
  if(day.weather==='rain')S.st.rainDays=(S.st.rainDays||0)+1;
  const paid=Math.min(S.coins,bills);S.coins-=paid;
  for(const it of keep)S.pantry.push({k:it.id,age:0,q:it.q||1,sb:gS('basket').sb||0});
  S.best=Math.max(S.best,S.total);
  S.history.push({day:S.day,pts:S.total-before});
  S.day++;S.agedDay=Math.max(S.agedDay,S.day-1);save();
  const nextSeason=seasonFor(S.day);
  if(wiped)html+=`<div class="mentor bad"><div class="av">V</div><div><b>Vesna:</b> A deadly mushroom went into your edible basket. I am throwing the whole basket away: fragments and spores rub off on everything next to them. You learn nothing from a day like this except caution. <b>Hospital bill: ${paid} coins.</b> In real life this mistake can kill.</div></div>`;
  else if(touched)html+=`<div class="mentor bad"><div class="av">V</div><div><b>Vesna:</b> There was a deadly mushroom loose in your basket, right next to the good ones. I am throwing the catch away. A basket with a separate side for unsure finds would have saved it.</div></div>`;
  if(!wiped&&bills)html+=`<div class="mentor bad"><div class="av">V</div><div><b>Vesna:</b> Eating that would have made you ill. <b>Doctor: ${paid} coins.</b></div></div>`;
  html+=`<div class="mentor"><div class="av">V</div><div><b>Knowledge today:</b> ${S.total-before>=0?'+':''}${S.total-before}. <b>Total:</b> ${S.total}. <b>Coins:</b> ${S.coins}. <b>Journal:</b> ${Object.keys(S.known).length} of ${SP.length} species.<br>${keep.length?`<b>${keep.length} mushroom${keep.length>1?'s':''}</b> go home to the pantry.`:'Nothing for the pantry today.'}${items.some(it=>it.put==='unsure'&&SPI[it.id].cat==='edible')?' The edible ones you were not sure about stay here: if you are not sure, it does not go in the pan.':''}${nextSeason!==day.season?` <br>Tomorrow the season turns to <b>${SEASON_LABEL[nextSeason]}</b>. Different mushrooms will be up.`:''}</div></div>`;
  html+=`<div class="disc">Remember: this game is for learning only. Never eat a wild mushroom without having it checked in person by an expert.</div>`;
  html+=`<div class="row"><button class="prim" id="bNext">Back to the cabin</button><button class="sec" id="bRJ">Open journal</button></div>`;
  $('rbody').innerHTML=html;$('rtitle').textContent=`Evening review, day ${S.day-1}`;$('review').classList.remove('hidden');
  $('bNext').onclick=()=>{$('review').classList.add('hidden');fade(()=>enterCabin('evening'));};
  $('bRJ').onclick=()=>openJournal(true);
  sfx('review');updateHUD();
}

// ---------- Journal ----------
let journalFromReview=false;
function openJournal(fromReview){
  journalFromReview=!!fromReview;if(!fromReview){if(state!=='play')return;state='journal';}
  $('journal').classList.remove('hidden');renderJournalGrid();
}
function renderJournalGrid(){
  $('jBack').classList.add('hidden');$('jtitle').textContent=`Field journal · ${Object.keys(S.known).length} of ${SP.length}`;
  const groups=['edible','inedible','poisonous','deadly'];
  $('jbody').innerHTML=`<div style="padding:14px 14px 0" class="disc">Species unlock after Vesna reviews them with you. Real mushrooms vary with age, weather and place. These pages are simplified and are not a safe basis for eating anything.</div><div class="jgrid">`+
    SP.map(s=>S.known[s.id]?`<button class="jc" data-id="${s.id}"><img alt="" src="${thumb(s.id)}"><b>${esc(s.name)}</b><span class="badge" style="background:${CAT[s.cat].col};justify-self:start">${CAT[s.cat].label}</span></button>`
      :`<div class="jc"><div class="ph0">?</div><b>Not yet found</b><small>${s.seasons.map(x=>SEASON_LABEL[x]).join(', ')}</small></div>`).join('')+`</div>`;
}
function renderJournalPage(id){
  const s=SPI[id];$('jBack').classList.remove('hidden');$('jtitle').textContent=s.name;
  const alike=s.alike.map(a=>S.known[a]?`<a href="#" data-id="${a}">${esc(SPI[a].name)}</a>`:'an undiscovered species').join(', ')||'None in this beta';
  $('jbody').innerHTML=`<div class="jd"><div class="row" style="align-items:flex-start"><img alt="" src="${thumb(id)}" style="width:140px;height:140px;border-radius:12px;background:#dfe7d4"><div><h3 style="font-size:26px">${esc(s.name)}</h3><i>${esc(s.latin)}</i><div class="row" style="margin-top:6px;gap:6px"><span class="badge" style="background:${CAT[s.cat].col}">${CAT[s.cat].label}</span><span class="badge" style="background:#5a6a4a">${s.rar}</span></div></div></div>
  <div class="disc"><b>${esc(s.note)}</b></div>
  <dl><dt>Season</dt><dd>${s.seasons.map(x=>SEASON_LABEL[x]).join(', ')}</dd><dt>Habitat</dt><dd>${s.grow.startsWith('stump')?'Dead wood of '+(s.grow.endsWith('conifer')?'conifers':'broadleaf trees')+', in clusters':s.zones.map(z=>ZONE_LABEL[z]).join(', ')}</dd>
  <dt>Cap</dt><dd>${esc(s.look)}</dd><dt>Underside</dt><dd>${esc(s.under)}</dd><dt>Stem and base</dt><dd>${esc(s.base)}</dd><dt>Cut open</dt><dd>${esc(s.cut)}</dd><dt>Smell</dt><dd>${esc(s.smell)}</dd><dt>Spore print</dt><dd><span class="sw" style="background:${s.spore[1]}"></span>${esc(s.spore[0])}</dd>
  <dt>Key check</dt><dd>${esc(s.tip)}</dd><dt>Look-alikes</dt><dd>${alike}</dd><dt>Read more</dt><dd><a href="https://en.wikipedia.org/wiki/${s.wiki}" target="_blank" rel="noopener">${esc(s.latin)} on Wikipedia</a></dd></dl></div>`;
}
$('jbody').addEventListener('click',e=>{const el=e.target.closest('[data-id]');if(!el)return;e.preventDefault();renderJournalPage(el.dataset.id);$('journal').querySelector('.panel').scrollTop=0;});
$('jBack').onclick=renderJournalGrid;
$('jClose').onclick=()=>{$('journal').classList.add('hidden');if(!journalFromReview)state='play';};

// ---------- Buttons ----------
$('bJournal').onclick=()=>openJournal();
$('bHome').onclick=()=>{if(state==='play')goHome();};
$('prompt').onclick=()=>{if(state!=='play')return;if(nearest)openInspect(nearest);else if(nearDoor)goHome();};
$('bHow').onclick=()=>$('how').classList.toggle('hidden');
$('bStart').textContent=S.day>1?`Continue (day ${S.day})`:'Start foraging';
$('bNew').classList.toggle('hidden',S.day<=1&&S.total===0);
$('bStart').onclick=()=>{audioInit();$('title').classList.add('hidden');enterCabin('morning');};
$('bNew').onclick=()=>{S=freshSave();save();for(const k in thumbCache)delete thumbCache[k];$('bStart').click();};
$('bSound').onclick=()=>{audioInit();muted=!muted;if(master)master.gain.value=muted?0:.6;$('bSound').textContent=muted?'Sound off':'Sound on';};

// ---------- Audio ----------
let actx=null,master=null,muted=false,windG,rainG;
function audioInit(){
  if(actx){if(actx.state==='suspended')actx.resume();return;}
  try{actx=new (window.AudioContext||window.webkitAudioContext)();}catch(e){return;}
  master=actx.createGain();master.gain.value=muted?0:.6;master.connect(actx.destination);
  const len=actx.sampleRate*2,buf=actx.createBuffer(1,len,actx.sampleRate),d=buf.getChannelData(0);let last=0;
  for(let i=0;i<len;i++){const w=Math.random()*2-1;last=(last+.02*w)/1.02;d[i]=last*3.5;}
  const wn=actx.createBufferSource();wn.buffer=buf;wn.loop=true;windG=actx.createGain();windG.gain.value=.25;wn.connect(windG).connect(master);wn.start();
  const b2=actx.createBuffer(1,len,actx.sampleRate),d2=b2.getChannelData(0);for(let i=0;i<len;i++)d2[i]=Math.random()*2-1;
  const rn=actx.createBufferSource();rn.buffer=b2;rn.loop=true;const hp=actx.createBiquadFilter();hp.type='highpass';hp.frequency.value=1800;rainG=actx.createGain();rainG.gain.value=0;rn.connect(hp).connect(rainG).connect(master);rn.start();
}
function tone(f,t0,dur,type,vol,f2){if(!actx)return;const o=actx.createOscillator(),g=actx.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f,t0);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t0+dur);g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(vol||.15,t0+.01);g.gain.exponentialRampToValueAtTime(.0001,t0+dur);o.connect(g).connect(master);o.start(t0);o.stop(t0+dur+.05);}
function sfx(k){if(!actx)return;const t=actx.currentTime;
  if(k==='pick')tone(320,t,.12,'triangle',.2,180);
  if(k==='tool')tone(700,t,.08,'square',.05,500);
  if(k==='basket'){tone(520,t,.12,'triangle',.18);tone(780,t+.09,.16,'triangle',.15);}
  if(k==='review'){[523,659,784].forEach((f,i)=>tone(f,t+i*.12,.4,'sine',.12));}
  if(k==='buy'){[523,659,784,1047].forEach((f,i)=>tone(f,t+i*.08,.25,'triangle',.12));}
  if(k==='shutter'){tone(2400,t,.03,'square',.06,1200);tone(900,t+.05,.05,'square',.05,500);}
  if(k==='coin'){tone(1320,t,.09,'triangle',.12);tone(1760,t+.07,.18,'triangle',.1);}
  if(k==='cook'){for(let i=0;i<7;i++)tone(180+Math.random()*90,t+i*.035,.06,'sawtooth',.03,90);[392,523,659].forEach((f,i)=>tone(f,t+.3+i*.09,.3,'sine',.1));}
}
let birdT=0;function birds(dt){if(!actx||!day||day.weather==='rain'||state!=='play')return;birdT-=dt;if(birdT<0){birdT=2+Math.random()*5;const t=actx.currentTime,f=2200+Math.random()*1800;for(let i=0;i<2+Math.random()*4;i++)tone(f*(1+Math.random()*.2),t+i*.11,.09,'sine',.04,f*1.3);}}

// ---------- Loop ----------
const timer=new THREE.Timer();timer.connect(document);
const fwd=new THREE.Vector3();
function tick(){
  timer.update();const dt=Math.min(Math.max(timer.getDelta(),0),.1);
  if(state==='play'&&day){
    // movement
    let mx=0,mz=0;if(keys.KeyW||keys.ArrowUp)mz+=1;if(keys.KeyS||keys.ArrowDown)mz-=1;if(keys.KeyA)mx-=1;if(keys.KeyD)mx+=1;
    if(keys.ArrowLeft)player.yaw+=dt*1.8;if(keys.ArrowRight)player.yaw-=dt*1.8;
    mx+=joy.x;mz-=joy.y;const ml=Math.hypot(mx,mz);if(ml>1){mx/=ml;mz/=ml;}
    const bt=gS('boots'),sp=((keys.ShiftLeft||keys.ShiftRight||Math.hypot(joy.x,joy.y)>.95)?6:3.2)*bt.speed*(day.weather==='rain'?bt.rainSlow:1);
    const sx=-Math.sin(player.yaw),sz=-Math.cos(player.yaw);
    const ox=player.x,oz=player.z;player.x+=(sx*mz-sz*mx)*sp*dt;player.z+=(sz*mz+sx*mx)*sp*dt;
    collide(player);S.st.walked=(S.st.walked||0)+Math.hypot(player.x-ox,player.z-oz);
    day.time+=dt*(DAY_END-DAY_START)/REAL_DAY*REAL_DAY_SCALE/(day.weather==='rain'?1-gS('raincoat').rainCut:1);
    if(day.time>=DAY_END){day.time=DAY_END;toast('The sun is setting. Back to the cabin.');goHome();}
    // nearest find
    nearest=null;let best=2.8;camera.getWorldDirection(fwd);
    for(const f of finds){const dx=f.x-player.x,dz=f.z-player.z,d=Math.hypot(dx,dz);
      f.spk.visible=d<18&&d>2.6;f.obj.visible=d<34;if(f.spk.visible){f.spk.position.y=f.y+.6+Math.sin(performance.now()/400+f.uid)*.08;}
      if(d<best){const dot=(dx*fwd.x+dz*fwd.z)/(d||1);if(dot>.3||d<1.2){best=d;nearest=f;}}}
    nearDoor=!nearest&&Math.hypot(player.x-CABIN_DOOR.x,player.z-CABIN_DOOR.z)<2.2;
    $('prompt').classList.toggle('hidden',!!nearest||!nearDoor);updateActMenu();renderCornerBasket();
    if(nearest)$('prompt').textContent=isTouch?'Inspect':'Inspect (E)';else if(nearDoor)$('prompt').textContent=isTouch?'Go inside, end the day':'Go inside, end the day (E)';
    updateHUDLight();birds(dt);
  }
  if(state==='cabin'){const T=performance.now()/1000;player.yaw=CABIN_VIEW.yaw+Math.sin(T*.11)*.025;player.pitch=CABIN_VIEW.pitch+Math.sin(T*.07)*.01;}
  const gy=heightAt(player.x,player.z);
  // a little head bob while walking
  const moving=state==='play'&&(Math.abs(joy.x)+Math.abs(joy.y)>.1||keys.KeyW||keys.KeyS||keys.KeyA||keys.KeyD||keys.ArrowUp||keys.ArrowDown);
  bobT+=moving?dt*((keys.ShiftLeft||keys.ShiftRight)?11:7.5):0;const bob=moving?Math.sin(bobT)*.035:0;
  updateHands(dt,moving);if((++cmpT)%3===0)drawCompass();
  camera.position.set(player.x,gy+1.62+bob,player.z);camera.rotation.set(player.pitch,player.yaw,0,'YXZ');
  const T=performance.now()/1000;WIND.uTime.value=T;
  const inCab=state==='cabin'||(state==='journal'&&cabinOpen());
  const w=inCab?cabinSky.w:day?day.weather:'sunny',tt=inCab?cabinSky.tt:day?(day.time-DAY_START)/(DAY_END-DAY_START):.32;
  updateCabinFx(dt,T);
  WIND.uWind.value=w==='rain'?1.8:w==='fog'?.5:1;
  setSky(w,tt,player.x,player.z);
  updateWeather(dt,T,w,day?day.season:'autumn',tt,player.x,gy+1.6,player.z);
  if(rainG)rainG.gain.value=w==='rain'?.18:0;
  if(!day){player.yaw+=dt*.04;}
  updateFields(player.x,player.z,player.yaw);
  if(state!=='inspect'||!isTouch)renderFrame(T);
  dynRes(dt);
  if(state==='inspect'&&vModel){if(vSoil)vSoil.visible=vRot.x>-.9;if(!vDrag)vRot.y+=dt*.4;vRot.x+=(vRot.tx-vRot.x)*Math.min(1,dt*6);vPivot.rotation.set(vRot.x,vRot.y,0,'XYZ');sizeView();vr.render(vScene,vCam);}
}
let bobT=0,cmpT=0,REAL_DAY_SCALE=1;const CABIN_DOOR={x:0,z:8.9};
function cabinOpen(){return !$('cabin').classList.contains('hidden');}
let hudT=0;function updateHUDLight(){hudT++;if(hudT%10===0)updateHUD();}
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();applySize();});
paintGround('autumn');paintPlants('autumn');setTreeSeason('autumn');setEnv('sunny');
updateFields(player.x,player.z,player.yaw,true);
renderer.setAnimationLoop(tick);
window.__game={get nearest(){return nearest},takePhoto,buyGear,enterCabin,cook,sell,get cabinTab(){return cabinTab},setTab(t){cabinTab=t;renderCabin();},renderer,scene,camera,setQuality,get Q(){return QK},thumb,SP,get state(){return state},get day(){return day},get finds(){return finds},S:()=>S,player,openInspect,useTool,sortInto,goHome};
// ---------- Settings and credits ----------
$('quality').value=QK;$('quality').onchange=e=>setQuality(e.target.value);
$('bCred').onclick=async()=>{$('credits').classList.remove('hidden');
  try{const c=await (await fetch('assets/credits.json')).json();
    $('credlist').innerHTML=c.map(a=>`<li><a href="${esc(a.page)}" target="_blank" rel="noopener">${esc(a.name)}</a> by ${esc(a.authors.join(', '))}, ${esc(a.source)}, ${esc(a.licence)}</li>`).join('');}catch(e){$('credlist').textContent='Credits could not be loaded.';}};
$('cClose').onclick=()=>$('credits').classList.add('hidden');
// test hook: force weather, season and time of day
window.__dbg={trees:()=>Object.fromEntries(Object.entries(TREE_KINDS).map(([k,K])=>[k,{n:K.fields.map(f=>f.rec.length),t:K.v.map(v=>v.lod.map(l=>(l.bark.index.count+l.leaf.index.count)/3))}])),fields:()=>fields.map(f=>[f.v?.name,f.rec.length,f.levels[0].map(m=>m.geometry.index?m.geometry.index.count/3:0).reduce((a,b)=>a+b,0),f.levels[0][0].count]).concat([["grass",grassField.rec.length,0,grassField.levels[0][0].count]]),shot(id,rx,ry,size,soil){const ow=vCanvas.width,oh=vCanvas.height,oa=vCam.aspect;vr.setSize(size,size,false);vCam.aspect=1;vCam.updateProjectionMatrix();setView(SPI[id],11,{soil:!!soil,single:false});vPivot.rotation.set(rx,ry,0);vModel.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true;});vr.render(vScene,vCam);const u=vCanvas.toDataURL('image/jpeg',.9);vr.setSize(ow,oh,false);vCam.aspect=oa;vCam.updateProjectionMatrix();return u;},set(weather,season,t,x,z,yaw,pitch){if(state==='title'){$('title').classList.add('hidden');$('hud').classList.remove('hidden');startDay();}
  day.weather=weather;day.season=season;day.time=DAY_START+(DAY_END-DAY_START)*t;paintGround(season);paintPlants(season);setTreeSeason(season);setEnv(weather==='sunny'?'sunny':'overcast');
  Object.assign(player,{x,z,yaw,pitch:pitch||0});updateFields(x,z,yaw,true);REAL_DAY_SCALE=0;updateHUD();return 'ok';}};
