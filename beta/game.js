// ---- Game ----
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isTouch=matchMedia('(pointer:coarse)').matches||('ontouchstart' in window);
const SEASONS=['autumn','spring','summer'];
const SEASON_LABEL={autumn:'Autumn',spring:'Spring',summer:'Summer'};
const DAY_START=480,DAY_END=1080,REAL_DAY=360; // game minutes, seconds
const BASKET_MAX=12, WORLD=120, SCALE=5; // half-size m, mushroom display scale
const ZONE_LABEL={conifer:'pine and spruce wood',broadleaf:'oak and beech wood',birch:'birch grove',meadow:'open meadow',edge:'meadow edge',mixed:'mixed woodland'};

// ---------- Save ----------
const SAVE_KEY='forager_v1';
let S;
function freshSave(){return{total:0,best:0,streak:0,day:1,known:{},history:[]};}
function load(){try{const j=JSON.parse(localStorage.getItem(SAVE_KEY));if(j&&typeof j.total==='number')return Object.assign(freshSave(),j);}catch(e){}return null;}
function save(){try{localStorage.setItem(SAVE_KEY,JSON.stringify(S));}catch(e){}}
S=load()||freshSave();

// ---------- Renderer ----------
const canvas=$('c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:!isTouch,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,isTouch?1.25:1.5));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=!isTouch;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(70,innerWidth/innerHeight,.05,400);
scene.fog=new THREE.Fog(0xa8c0a0,20,110);
const hemi=new THREE.HemisphereLight(0xdfeeff,0x3a4a2a,1.1);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xfff2d8,2.0);sun.castShadow=!isTouch;sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-30,right:30,top:30,bottom:-30,near:1,far:120});scene.add(sun,sun.target);
Object.assign(window,{renderer,scene});

// ---------- Terrain ----------
function hash(x,z){const s=Math.sin(x*127.1+z*311.7)*43758.5453;return s-Math.floor(s);}
function vnoise(x,z){const xi=Math.floor(x),zi=Math.floor(z),xf=x-xi,zf=z-zi,u=xf*xf*(3-2*xf),v=zf*zf*(3-2*zf);
  return (hash(xi,zi)*(1-u)+hash(xi+1,zi)*u)*(1-v)+(hash(xi,zi+1)*(1-u)+hash(xi+1,zi+1)*u)*v;}
function fbm(x,z){return vnoise(x,z)*.5+vnoise(x*2.1,z*2.1)*.3+vnoise(x*4.3,z*4.3)*.2;}
function zoneAt(x,z){
  const d=Math.hypot(x,z+4);
  if(d<26+fbm(x*.08,z*.08)*8)return'meadow';
  if(d<33+fbm(x*.08,z*.08)*8)return'edge';
  const wx=x+(fbm(x*.03+7,z*.03)-.5)*30;
  if(wx<-28)return'conifer';
  if(wx>28)return'broadleaf';
  return z<0?'birch':'mixed';
}
function heightAt(x,z){
  const d=Math.hypot(x,z+4);let h=(fbm(x*.025,z*.025)-.5)*9+(fbm(x*.1,z*.1)-.5)*1.2;
  const flat=Math.max(0,1-d/34);h=h*(1-flat*.8);
  const e=Math.max(Math.abs(x),Math.abs(z));if(e>WORLD-14)h+=(e-(WORLD-14))*.6;
  return h;
}
const ZCOL={meadow:[0x7da046,0x8fb04e],edge:[0x6b8a3a,0x6b8a3a],conifer:[0x4a4228,0x3b4a26],broadleaf:[0x7a5a2e,0x4d6a2a],birch:[0x6a7a3a,0x5a7a32],mixed:[0x5e5a30,0x4a6a2c]};
const groundGeo=new THREE.PlaneGeometry(WORLD*2,WORLD*2,160,160);groundGeo.rotateX(-Math.PI/2);
{const p=groundGeo.attributes.position;for(let i=0;i<p.count;i++){p.setY(i,heightAt(p.getX(i),p.getZ(i)));}groundGeo.computeVertexNormals();
 groundGeo.setAttribute('color',new THREE.BufferAttribute(new Float32Array(p.count*3),3));}
const groundMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,map:canvasTex('ground',256,256,(g,w,h)=>{g.fillStyle='#c8c8c8';g.fillRect(0,0,w,h);const r=rng(3);for(let i=0;i<2600;i++){const v=150+r()*105|0;g.fillStyle=`rgb(${v},${v},${v})`;g.fillRect(r()*w,r()*h,2+r()*3,1+r()*2);}},[60,60])});
const ground=new THREE.Mesh(groundGeo,groundMat);ground.receiveShadow=true;scene.add(ground);
function paintGround(season){
  const p=groundGeo.attributes.position,c=groundGeo.attributes.color,col=new THREE.Color(),r=rng(11);
  for(let i=0;i<p.count;i++){const z=zoneAt(p.getX(i),p.getZ(i));const pair=ZCOL[z];col.set(season==='autumn'?pair[0]:pair[1]);
    if(season==='spring'&&z==='meadow')col.set(0x8cba4e);col.offsetHSL(0,0,(r()-.5)*.06);c.setXYZ(i,col.r,col.g,col.b);}
  c.needsUpdate=true;
}

// ---------- Trees, stumps, cover ----------
const trees=[];const stumps=[];
const TG={};// instanced meshes per kind
function makeInst(geo,mat,n){const m=new THREE.InstancedMesh(geo,mat,n);m.castShadow=!isTouch;m.receiveShadow=false;m.count=0;scene.add(m);return m;}
{
  const trunkG=new THREE.CylinderGeometry(.18,.3,1,7);trunkG.translate(0,.5,0);
  const coneG=new THREE.ConeGeometry(1,1,8);coneG.translate(0,.5,0);
  const ballG=new THREE.IcosahedronGeometry(1,1);
  const barkTex=canvasTex('bark',64,128,(g,w,h)=>{g.fillStyle='#5a4432';g.fillRect(0,0,w,h);const r=rng(7);g.strokeStyle='#3a2a1e';for(let i=0;i<40;i++){const x=r()*w;g.beginPath();g.moveTo(x,0);g.lineTo(x+r()*6-3,h);g.stroke();}});
  const birchTex=canvasTex('birch',64,128,(g,w,h)=>{g.fillStyle='#ece8de';g.fillRect(0,0,w,h);const r=rng(8);g.fillStyle='#2a2622';for(let i=0;i<30;i++){g.fillRect(r()*w,r()*h,6+r()*14,2+r()*3);}});
  TG.trunk=makeInst(trunkG,new THREE.MeshStandardMaterial({map:barkTex,roughness:1}),1600);
  TG.btrunk=makeInst(trunkG,new THREE.MeshStandardMaterial({map:birchTex,roughness:.9}),600);
  TG.cone=makeInst(coneG,new THREE.MeshStandardMaterial({color:0xffffff,roughness:.95,flatShading:true}),2600);
  TG.ball=makeInst(ballG,new THREE.MeshStandardMaterial({color:0xffffff,roughness:.95,flatShading:true}),2400);
  const stumpG=new THREE.CylinderGeometry(.35,.45,.45,9);stumpG.translate(0,.22,0);
  TG.stump=makeInst(stumpG,new THREE.MeshStandardMaterial({map:barkTex,roughness:1}),80);
  const fernG=new THREE.ConeGeometry(.35,.5,5);fernG.translate(0,.2,0);
  TG.fern=makeInst(fernG,new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,flatShading:true}),2600);TG.fern.castShadow=false;
  const rockG=new THREE.DodecahedronGeometry(.6,0);TG.rock=makeInst(rockG,new THREE.MeshStandardMaterial({color:0x8a8a80,roughness:1,flatShading:true}),120);
  const r=rng(1234),d=new THREE.Object3D();
  function put(im,x,y,z,sx,sy,sz,ry){d.position.set(x,y,z);d.scale.set(sx,sy,sz);d.rotation.set(0,ry||0,0);d.updateMatrix();im.setMatrixAt(im.count++,d.matrix);}
  for(let i=0;i<4200&&TG.trunk.count<1550;i++){
    const x=(r()*2-1)*(WORLD-4),z=(r()*2-1)*(WORLD-4),zn=zoneAt(x,z);
    if(zn==='meadow')continue;if(zn==='edge'&&r()<.75)continue;if(Math.hypot(x,z-6)<6)continue;
    let kind=zn==='conifer'?'pine':zn==='broadleaf'?'oak':zn==='birch'?(r()<.8?'birch':'pine'):(r()<.5?'pine':'oak');
    if(zn==='edge')kind=r()<.5?'oak':'birch';
    const y=heightAt(x,z),s=.8+r()*.6;
    if(kind==='birch'){if(TG.btrunk.count>=590)continue;put(TG.btrunk,x,y,z,.7*s,9*s,.7*s,r()*6);put(TG.ball,x,y+8*s,z,2*s,3*s,2*s,r()*6);trees.push({x,z,r:.3,kind,ci:TG.ball.count-1});}
    else if(kind==='pine'){put(TG.trunk,x,y,z,.9*s,4*s,.9*s,r()*6);const ci=TG.cone.count;put(TG.cone,x,y+2.5*s,z,2.6*s,5*s,2.6*s);put(TG.cone,x,y+5*s,z,1.9*s,4*s,1.9*s);put(TG.cone,x,y+7.4*s,z,1.2*s,3.2*s,1.2*s);trees.push({x,z,r:.35,kind,ci});}
    else{put(TG.trunk,x,y,z,1.3*s,6*s,1.3*s,r()*6);put(TG.ball,x,y+7.5*s,z,3.6*s,3*s,3.6*s,r()*6);put(TG.ball,x+1.4*s,y+6.4*s,z+.6*s,2.4*s,2.2*s,2.4*s,r()*6);trees.push({x,z,r:.45,kind,ci:TG.ball.count-2});}
  }
  // stumps
  for(let i=0;i<600&&stumps.length<60;i++){const x=(r()*2-1)*(WORLD-10),z=(r()*2-1)*(WORLD-10),zn=zoneAt(x,z);
    if(zn!=='conifer'&&zn!=='broadleaf')continue;if(stumps.filter(s=>s.type===zn).length>=30)continue;
    const y=heightAt(x,z);put(TG.stump,x,y-.05,z,1,1,1,r()*6);stumps.push({x,z,y,type:zn});trees.push({x,z,r:.45,kind:'stump'});}
  for(let i=0;i<2550;i++){const x=(r()*2-1)*(WORLD-3),z=(r()*2-1)*(WORLD-3),zn=zoneAt(x,z);if(zn==='meadow'&&r()<.6)continue;const s=.5+r()*.9;put(TG.fern,x,heightAt(x,z),z,s*(zn==='meadow'?.5:1.2),s*(zn==='meadow'?.6:1),s*(zn==='meadow'?.5:1.2),r()*6);}
  for(let i=0;i<110;i++){const x=(r()*2-1)*(WORLD-6),z=(r()*2-1)*(WORLD-6);const s=.4+r()*1.4;put(TG.rock,x,heightAt(x,z)+.1,z,s,s*.6,s,r()*6);if(s>1)trees.push({x,z,r:s*.55,kind:'rock'});}
  for(const k in TG){TG[k].instanceMatrix.needsUpdate=true;}
}
function paintTrees(season){
  const r=rng(77),c=new THREE.Color();
  const autumn=[0xc8642a,0xd89a2e,0xb8452a,0x9a7a2a,0xe0b040];
  for(let i=0;i<TG.cone.count;i++){c.set(0x2f5a2c).offsetHSL((r()-.5)*.03,0,(r()-.5)*.08);TG.cone.setColorAt(i,c);}
  for(let i=0;i<TG.ball.count;i++){
    if(season==='autumn')c.set(autumn[(r()*autumn.length)|0]);else if(season==='spring')c.set(0x8cc45a);else c.set(0x4a7f34);
    c.offsetHSL((r()-.5)*.03,0,(r()-.5)*.08);TG.ball.setColorAt(i,c);}
  for(let i=0;i<TG.fern.count;i++){c.set(season==='autumn'?(r()<.5?0x9a7a3a:0x6a7a34):0x4f8a34).offsetHSL(0,0,(r()-.5)*.1);TG.fern.setColorAt(i,c);}
  for(const k of['cone','ball','fern'])TG[k].instanceColor.needsUpdate=true;
}
// collision grid
const GRID=4,grid=new Map();
for(const t of trees){const k=Math.floor(t.x/GRID)+','+Math.floor(t.z/GRID);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(t);}
function collide(p){const gx=Math.floor(p.x/GRID),gz=Math.floor(p.z/GRID);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const L=grid.get((gx+i)+','+(gz+j));if(!L)continue;
    for(const t of L){const dx=p.x-t.x,dz=p.z-t.z,d=Math.hypot(dx,dz),min=t.r+.35;if(d<min&&d>1e-4){p.x=t.x+dx/d*min;p.z=t.z+dz/d*min;}}}
  p.x=Math.max(-WORLD+4,Math.min(WORLD-4,p.x));p.z=Math.max(-WORLD+4,Math.min(WORLD-4,p.z));}

// Home cabin (where the mentor waits)
{
  const cab=new THREE.Group();const wood=new THREE.MeshStandardMaterial({color:0x7a5236,roughness:1});
  const body=new THREE.Mesh(new THREE.BoxGeometry(5,3,4),wood);body.position.y=1.5;body.castShadow=true;
  const roof=new THREE.Mesh(new THREE.ConeGeometry(4.2,2.4,4),new THREE.MeshStandardMaterial({color:0x4a3a32,roughness:1}));roof.position.y=4.2;roof.rotation.y=Math.PI/4;
  const door=new THREE.Mesh(new THREE.PlaneGeometry(1,1.9),new THREE.MeshStandardMaterial({color:0x3a2418}));door.position.set(0,.95,-2.01);door.rotation.y=Math.PI;
  cab.add(body,roof,door);cab.position.set(0,heightAt(0,12),12);scene.add(cab);trees.push({x:0,z:12,r:3,kind:'cabin'});
  {const k=Math.floor(0/GRID)+','+Math.floor(12/GRID);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(trees[trees.length-1]);}
}

// ---------- Sky ----------
const skyCols={sunny:[0x9cc8ee,0xdff0ff],rain:[0x7a8a94,0xa8b4b8],fog:[0xc4ccc4,0xdce2dc]};
function setSky(weather,t){const c=skyCols[weather];const col=new THREE.Color(c[0]);
  const late=Math.max(0,(t-.75)/.25);col.lerp(new THREE.Color(0xf0a060),late*.55);
  scene.background=col;scene.fog.color.copy(col).lerp(new THREE.Color(0x6a7a6a),.25);
  if(weather==='fog'){scene.fog.near=4;scene.fog.far=38;}else if(weather==='rain'){scene.fog.near=12;scene.fog.far=75;}else{scene.fog.near=25;scene.fog.far=120;}
  const ang=Math.PI*(.1+.8*t);sun.position.set(Math.cos(ang)*60+player.x,Math.sin(ang)*60+20,player.z-30);sun.target.position.set(player.x,0,player.z);
  sun.intensity=(weather==='sunny'?2.2:.8)*(1-late*.5);sun.color.set(late>.2?0xffc890:0xfff2d8);hemi.intensity=weather==='sunny'?1.0:1.3;
}
// rain particles
const rainN=isTouch?900:1800,rainGeo=new THREE.BufferGeometry(),rainPos=new Float32Array(rainN*3);
for(let i=0;i<rainN;i++){rainPos[i*3]=(Math.random()-.5)*40;rainPos[i*3+1]=Math.random()*20;rainPos[i*3+2]=(Math.random()-.5)*40;}
rainGeo.setAttribute('position',new THREE.BufferAttribute(rainPos,3));
const rain=new THREE.Points(rainGeo,new THREE.PointsMaterial({color:0xcfe0f0,size:.06,transparent:true,opacity:.6}));rain.frustumCulled=false;scene.add(rain);

// ---------- Player ----------
const player={x:0,z:5,yaw:0,pitch:-.12,vx:0,vz:0};
const keys={};let joy={x:0,y:0};
addEventListener('keydown',e=>{keys[e.code]=true;
  if(state!=='play')return;
  if(e.code==='KeyE'&&nearest)openInspect(nearest);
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
let state='title',day=null,finds=[],nearest=null;
function seasonFor(d){return SEASONS[Math.floor((d-1)/3)%3];}
function rollWeather(d){const r=rng(d*7919+13)();return r<.45?'sunny':r<.8?'rain':'fog';}
const findGroup=new THREE.Group();scene.add(findGroup);
const sparkMat=new THREE.SpriteMaterial({map:canvasTex('spark',64,64,(g,w,h)=>{const gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(255,250,220,1)');gr.addColorStop(.3,'rgba(255,240,180,.5)');gr.addColorStop(1,'rgba(255,240,180,0)');g.fillStyle=gr;g.fillRect(0,0,w,h);}),transparent:true,depthWrite:false});

function startDay(){
  const season=seasonFor(S.day),weather=rollWeather(S.day);
  day={season,weather,time:DAY_START,basket:[]};
  paintGround(season);paintTrees(season);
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
    if(sp.grow.startsWith('stump')){const type=sp.grow.split('-')[1];const cands=stumps.filter(s=>s.type===type&&!finds.some(f=>f.stump===s));if(!cands.length)continue;stump=cands[(r()*cands.length)|0];x=stump.x+.25;z=stump.z+.25;ok=true;}
    else for(let k=0;k<80&&!ok;k++){x=(r()*2-1)*(WORLD-12);z=(r()*2-1)*(WORLD-12);if(sp.zones.includes(zoneAt(x,z))&&!finds.some(f=>Math.hypot(f.x-x,f.z-z)<3))ok=true;}
    if(!ok)continue;
    const seed=(S.day*1000+uid*37)|0;const obj=buildMushroom(sp,seed);obj.scale.setScalar(SCALE);
    const y=stump?stump.y+.42:heightAt(x,z)-.01;obj.position.set(x,y,z);
    const spk=new THREE.Sprite(sparkMat);spk.scale.setScalar(.35);spk.position.set(x,y+.7,z);obj.userData.spark=spk;findGroup.add(spk);
    findGroup.add(obj);
    finds.push({uid:uid++,sp,x,z,y,obj,seed,stump,zone:stump?(stump.type):zoneAt(x,z),used:{},spk});
  }
  player.x=0;player.z=5;player.yaw=0;player.pitch=-.15;
  updateHUD();toast(`Day ${S.day}: ${SEASON_LABEL[season]}, ${weather==='sunny'?'sunny':weather==='rain'?'rain overnight. More mushrooms are up':'thick fog'}.`);
  state='play';
}

// ---------- HUD ----------
function fmtTime(t){const h=Math.floor(t/60),m=Math.floor(t%60);return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0');}
const WLABEL={sunny:'Sunny',rain:'Rain',fog:'Fog'};
function updateHUD(){
  if(!day)return;$('dayl').textContent=`Day ${S.day} · ${SEASON_LABEL[day.season]} · ${WLABEL[day.weather]}`;$('zonel').textContent='In the '+ZONE_LABEL[zoneAt(player.x,player.z)];
  $('timel').textContent=fmtTime(day.time);$('clockfill').style.width=((day.time-DAY_START)/(DAY_END-DAY_START)*100)+'%';
  $('score').textContent=S.total;$('streakl').textContent='Streak '+S.streak+(S.streak>0?` (×${mult().toFixed(1)})`:'');$('bestl').textContent='Best '+S.best;
  $('basketl').textContent=`Basket ${day.basket.length} / ${BASKET_MAX}`;
}
let toastT=0;function toast(m){const t=$('toast');t.textContent=m;t.style.opacity=1;clearTimeout(toastT);toastT=setTimeout(()=>t.style.opacity=0,3200);}
function mult(){return Math.min(2,1+.1*S.streak);}

// ---------- Inspect ----------
const vCanvas=$('view');
const vr=new THREE.WebGLRenderer({canvas:vCanvas,antialias:true,preserveDrawingBuffer:true,alpha:true});
vr.setPixelRatio(Math.min(devicePixelRatio,2));
const vScene=new THREE.Scene(),vCam=new THREE.PerspectiveCamera(35,1,.001,10);
vScene.add(new THREE.HemisphereLight(0xffffff,0x6a5a40,1.6));const vl=new THREE.DirectionalLight(0xffffff,2);vl.position.set(1,2,1.5);vScene.add(vl);
const vPivot=new THREE.Group();vScene.add(vPivot);
const soilMat=new THREE.MeshStandardMaterial({color:0x4a3826,roughness:1});
let cur=null,vModel=null,vSoil=null,vRot={y:0,x:.25,tx:.25},vDrag=null;
vCanvas.addEventListener('pointerdown',e=>{vDrag={x:e.clientX,y:e.clientY};vCanvas.setPointerCapture(e.pointerId);});
vCanvas.addEventListener('pointermove',e=>{if(!vDrag)return;vRot.y+=(e.clientX-vDrag.x)*.01;vRot.tx=Math.max(-3.1,Math.min(1.2,vRot.tx+(e.clientY-vDrag.y)*.01));vDrag={x:e.clientX,y:e.clientY};});
vCanvas.addEventListener('pointerup',()=>vDrag=null);vCanvas.addEventListener('pointercancel',()=>vDrag=null);

function setView(sp,seed,{soil=true,single=false}={}){
  if(vModel)vPivot.remove(vModel);if(vSoil)vPivot.remove(vSoil);
  vModel=buildMushroom(sp,seed,{single});const sz=vModel.userData.size;const s=.14/sz;vModel.scale.setScalar(s);
  const h=vModel.userData.height*s;vModel.position.y=-h/2;vPivot.add(vModel);
  vSoil=null;if(soil){const sh=sp.m.sH*s;vSoil=new THREE.Mesh(new THREE.CylinderGeometry(.075,.09,sh*.5,32),soilMat);vSoil.position.y=-h/2+sh*.18;vPivot.add(vSoil);}
  vCam.position.set(0,.03,.38);vCam.lookAt(0,0,0);
}
function sizeView(){const w=vCanvas.clientWidth,h=vCanvas.clientHeight;if(!w||!h)return;vr.setSize(w,h,false);vCam.aspect=w/h;vCam.updateProjectionMatrix();}
function snapshot(sp,seed){
  const ow=vCanvas.width,oh=vCanvas.height,oa=vCam.aspect;
  vr.setSize(160,160,false);vCam.aspect=1;vCam.updateProjectionMatrix();
  setView(sp,seed,{soil:false,single:true});vPivot.rotation.set(.3,.6,0);vr.render(vScene,vCam);const url=vCanvas.toDataURL('image/png');
  vr.setSize(ow,oh,false);vCam.aspect=oa;vCam.updateProjectionMatrix();return url;
}
const thumbCache={};function thumb(id){return thumbCache[id]||(thumbCache[id]=snapshot(SPI[id],7));}

const TOOLS=[
 {k:'under',label:'Flip it',sub:'underside · 2 min',cost:2},
 {k:'base',label:'Dig up base',sub:'stem & base · 5 min',cost:5},
 {k:'cut',label:'Knife',sub:'cut it open · 5 min',cost:5},
 {k:'smell',label:'Sniff',sub:'smell · 2 min',cost:2},
 {k:'spore',label:'Spore print',sub:'45 min',cost:45},
];
function openInspect(f){
  cur=f;state='inspect';$('insp').classList.remove('hidden');$('cutc').classList.add('hidden');
  sizeView();setView(f.sp,f.seed,{soil:!f.used.base});vRot={y:.4,x:.25,tx:.25};
  $('iname').textContent='Unknown mushroom';
  const sel=$('nameSel');const known=SP.filter(s=>S.known[s.id]).sort((a,b)=>a.name.localeCompare(b.name));
  sel.innerHTML='<option value="">I don\'t know yet</option>'+known.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('');
  sel.value=f.guess||'';
  renderClues();renderTools();
  $('baskets').innerHTML=['edible','inedible','poisonous','deadly','unsure'].map(c=>`<button data-c="${c}" style="background:${CAT[c].col}">${CAT[c].label}</button>`).join('');
  sfx('pick');
}
function renderTools(){
  $('tools').innerHTML=TOOLS.map(t=>`<button data-t="${t.k}" class="${cur.used[t.k]?'used':''}">${t.label}<small>${cur.used[t.k]?'done':t.sub}</small></button>`).join('');
}
function renderClues(){
  const f=cur,sp=f.sp,L=[];
  L.push(`<li><b>Where:</b> ${f.stump?'growing on a '+(f.stump.type==='conifer'?'conifer':'broadleaf')+' stump':'on the ground'} in ${ZONE_LABEL[f.zone]}. ${SEASON_LABEL[day.season]}.</li>`);
  L.push(`<li><b>Cap:</b> ${esc(sp.look)}</li>`);
  if(f.used.under)L.push(`<li><b>Underside:</b> ${esc(sp.under)}</li>`);
  if(f.used.base)L.push(`<li><b>Stem and base:</b> ${esc(sp.base)}</li>`);
  if(f.used.cut)L.push(`<li><b>Cut open:</b> ${esc(sp.cut)}</li>`);
  if(f.used.smell)L.push(`<li><b>Smell:</b> ${esc(sp.smell)}</li>`);
  if(f.used.spore)L.push(`<li><b>Spore print:</b> <span class="sw" style="background:${sp.spore[1]}"></span>${esc(sp.spore[0])}</li>`);
  $('clues').innerHTML=L.join('');
}
function useTool(k){
  const t=TOOLS.find(t=>t.k===k);if(!t)return;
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
$('nameSel').addEventListener('change',e=>{if(cur)cur.guess=e.target.value;});
$('iLeave').addEventListener('click',closeInspect);
function closeInspect(){$('insp').classList.add('hidden');cur=null;state='play';}
function sortInto(c){
  const f=cur;day.basket.push({id:f.sp.id,put:c,guess:$('nameSel').value||'',seed:f.seed,used:Object.keys(f.used)});
  findGroup.remove(f.obj);findGroup.remove(f.spk);finds=finds.filter(x=>x!==f);
  closeInspect();sfx('basket');updateHUD();
  toast(`Put in the ${CAT[c].label} basket. ${BASKET_MAX-day.basket.length} spaces left.`);
  if(day.basket.length>=BASKET_MAX){toast('Your basket is full. Vesna is waiting at the cabin.');setTimeout(goHome,1400);}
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
 wipe:['Stop. This one would have killed you. Every point is gone.'],
 sick:['That would have made you very ill.'],
 ruined:['Not dangerous, but it would have ruined the pan.'],
 close:['Not something to eat, true, but look more closely.'],
 wrong:['Not quite.'],
};
function goHome(){if(state!=='play'&&state!=='inspect')return;if(state==='inspect')closeInspect();state='review';showReview();}
function showReview(){
  const items=day.basket;let html='';let dayPts=0;const before=S.total;
  html+=`<div class="mentor"><div class="av">V</div><div><b>Vesna:</b> ${items.length?`Let us see what you found. ${items.length} finds.`:'An empty basket? Tomorrow, look more carefully.'}</div></div>`;
  for(const it of items){
    const sp=SPI[it.id],r=scoreItem(it);
    if(r.kind==='wipe'){dayPts-=S.total+dayPts;S.total=0;}else{S.total=Math.max(0,S.total+r.pts);dayPts+=r.pts;}
    if(r.streak==='inc')S.streak++;else if(r.streak==='reset')S.streak=0;
    S.best=Math.max(S.best,S.total);S.known[sp.id]=true;
    const m=MENTOR[r.kind];const say=m[(it.seed>>>0)%m.length];
    const named=it.guess?(it.guess===sp.id?' You named it correctly (+50%).':` You named it ${esc(SPI[it.guess]?.name||'?')}.`):'';
    html+=`<div class="ri ${r.kind==='wipe'?'wipe':''}"><img alt="" src="${thumb(sp.id)}"><div><b>${esc(sp.name)}</b> <i>${esc(sp.latin)}</i> <span class="badge" style="background:${CAT[sp.cat].col}">${CAT[sp.cat].label}</span><br><small>You chose: ${CAT[it.put].label}.${named}</small><div style="margin-top:4px">${esc(say)} ${esc(sp.tip)}</div></div><div class="pts" style="color:${r.kind==='wipe'||r.pts<0?'#c0262d':r.pts>0?'#2f7a2a':'#6a6a6a'}">${r.kind==='wipe'?'All lost':(r.pts>0?'+':'')+r.pts}</div></div>`;
  }
  S.history.push({day:S.day,pts:S.total-before});
  S.day++;save();
  const nextSeason=seasonFor(S.day);
  html+=`<div class="mentor"><div class="av">V</div><div><b>Day total:</b> ${S.total-before>=0?'+':''}${S.total-before} points. <b>Score:</b> ${S.total}. <b>Best:</b> ${S.best}. <b>Journal:</b> ${Object.keys(S.known).length} of ${SP.length} species.${nextSeason!==day.season?` <br>Tomorrow the season turns to <b>${SEASON_LABEL[nextSeason]}</b>. Different mushrooms will be up.`:''}</div></div>`;
  html+=`<div class="disc">Remember: this game is for learning only. Never eat a wild mushroom without having it checked in person by an expert.</div>`;
  html+=`<div class="row"><button class="prim" id="bNext">Next day</button><button class="sec" id="bRJ">Open journal</button></div>`;
  $('rbody').innerHTML=html;$('rtitle').textContent=`Evening review, day ${S.day-1}`;$('review').classList.remove('hidden');
  $('bNext').onclick=()=>{$('review').classList.add('hidden');startDay();};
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
$('prompt').onclick=()=>{if(nearest&&state==='play')openInspect(nearest);};
$('bHow').onclick=()=>$('how').classList.toggle('hidden');
$('bStart').textContent=S.day>1?`Continue (day ${S.day})`:'Start foraging';
$('bNew').classList.toggle('hidden',S.day<=1&&S.total===0);
$('bStart').onclick=()=>{audioInit();$('title').classList.add('hidden');$('hud').classList.remove('hidden');startDay();};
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
    const sp=(keys.ShiftLeft||keys.ShiftRight||Math.hypot(joy.x,joy.y)>.95)?6:3.2;
    const sx=-Math.sin(player.yaw),sz=-Math.cos(player.yaw);
    player.x+=(sx*mz-sz*mx)*sp*dt;player.z+=(sz*mz+sx*mx)*sp*dt;
    collide(player);
    day.time+=dt*(DAY_END-DAY_START)/REAL_DAY;
    if(day.time>=DAY_END){day.time=DAY_END;toast('The sun is setting. Back to the cabin.');goHome();}
    // nearest find
    nearest=null;let best=2.8;camera.getWorldDirection(fwd);
    for(const f of finds){const dx=f.x-player.x,dz=f.z-player.z,d=Math.hypot(dx,dz);
      f.spk.visible=d<16&&d>2.6;if(f.spk.visible){f.spk.position.y=f.y+.75+Math.sin(performance.now()/400+f.uid)*.08;}
      if(d<best){const dot=(dx*fwd.x+dz*fwd.z)/(d||1);if(dot>.3||d<1.2){best=d;nearest=f;}}}
    $('prompt').classList.toggle('hidden',!nearest);
    if(nearest)$('prompt').textContent=isTouch?'Inspect':'Inspect (E)';
    updateHUDLight();birds(dt);
  }
  const gy=heightAt(player.x,player.z);
  camera.position.set(player.x,gy+1.6,player.z);camera.rotation.set(player.pitch,player.yaw,0,'YXZ');
  if(day){setSky(day.weather,(day.time-DAY_START)/(DAY_END-DAY_START));
    rain.visible=day.weather==='rain';if(rain.visible){const p=rainGeo.attributes.position;for(let i=0;i<rainN;i++){let y=p.getY(i)-dt*14;if(y<0)y+=20;p.setY(i,y);}p.needsUpdate=true;rain.position.set(player.x,gy,player.z);}
    if(rainG)rainG.gain.value=day.weather==='rain'?.18:0;}
  else{setSky('sunny',.3);player.yaw+=dt*.05;}
  renderer.render(scene,camera);
  if(state==='inspect'&&vModel){if(vSoil)vSoil.visible=vRot.x>-.9;if(!vDrag)vRot.y+=dt*.4;vRot.x+=(vRot.tx-vRot.x)*Math.min(1,dt*6);vPivot.rotation.set(vRot.x,vRot.y,0,'XYZ');sizeView();vr.render(vScene,vCam);}
}
let hudT=0;function updateHUDLight(){hudT++;if(hudT%10===0)updateHUD();}
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
paintGround('autumn');paintTrees('autumn');
renderer.setAnimationLoop(tick);
window.__game={thumb,SP,get state(){return state},get day(){return day},get finds(){return finds},S:()=>S,player,openInspect,useTool,sortInto,goHome};
