// ---- Gear: what you own, what it does, the Gear tab, the merchant, gear in hand, map, photos ----
function gT(id){return S.gear[id]??-1;}
function gS(id){const t=gT(id);return t<0?null:GEARI[id].tiers[t];}
function knifeSharp(){const k=gS('knife');return S.knifeUses<k.life;}
function basketMax(){return gS('basket').slots+(gS('raincoat').slots||0);}
function isMerchantDay(){return S.day%MERCHANT_EVERY===0;}
function knownCount(){return Object.keys(S.known).length;}
// value multiplier for a mushroom picked now: knife bonus while sharp, brush bonus
function pickQuality(seed){
  const k=gS('knife'),sharp=knifeSharp(),r=rng(seed*13+S.knifeUses)();
  let q=1+(sharp?k.bonus:0)+(gS('brush')?.bonus||0);
  const dmg=sharp?k.dmg:.1;const hurt=r<dmg;if(hurt)q*=.8;
  return{q:Math.round(q*100)/100,hurt};
}
function useKnife(){S.knifeUses=(S.knifeUses||0)+1;if(S.knifeUses===gS('knife').life)setTimeout(()=>toast('Your knife has gone dull. Sharpen it at the cabin.'),1600);}
function tierLock(id,t){// null if it can be bought now, else the reason
  if(t>3)return'Top tier';
  if(t===3){const c=PREMIUM_CHAL[id];if(c.get()<c.need)return`${c.label} (${Math.min(c.get(),c.need)} of ${c.need})`;
    if(!isMerchantDay())return`Only the travelling merchant sells it. Next visit: day ${Math.ceil(S.day/MERCHANT_EVERY)*MERCHANT_EVERY}`;return null;}
  const r=TIER_REQ[t];if(!r)return null;
  if(S.total<r.know)return`Needs ${r.know} knowledge (you have ${S.total})`;
  if(r.species&&knownCount()<r.species)return`Needs ${r.species} species in the journal (you have ${knownCount()})`;
  return null;
}
function buyGear(id){const t=gT(id)+1,tier=GEARI[id].tiers[t];if(!tier||tierLock(id,t)||S.coins<tier.price)return;
  S.coins-=tier.price;S.gear[id]=t;if(id==='knife')S.knifeUses=0;save();sfx('buy');buildHands();
  toast(`New ${GEARI[id].name.toLowerCase()}: ${tier.name}.`);renderCabin();}
function sharpen(){const k=gS('knife');if(S.coins<k.sharpen||S.knifeUses===0)return;S.coins-=k.sharpen;S.knifeUses=0;save();sfx('tool');toast('Your knife is sharp again.');renderCabin();}

// ---------- Gear tab ----------
const GICON={
 knife:'<path d="M6 42 L30 18 L38 10 Q42 8 40 14 L26 32 Z" fill="#c9d2d8" stroke="#555" stroke-width="2"/><path d="M6 42 L14 34 L18 38 L10 46 Z" fill="#7a5030"/>',
 basket:'<path d="M8 22 H40 L36 42 H12 Z" fill="#c48a48" stroke="#6a4020" stroke-width="2"/><path d="M12 22 Q24 2 36 22" fill="none" stroke="#6a4020" stroke-width="3"/><path d="M10 30 H38 M11 36 H37" stroke="#8a5a28" stroke-width="2"/>',
 loupe:'<circle cx="20" cy="20" r="12" fill="#dff0ff" stroke="#444" stroke-width="3"/><path d="M29 29 L42 42" stroke="#6a4020" stroke-width="6" stroke-linecap="round"/>',
 brush:'<rect x="20" y="4" width="8" height="22" rx="3" fill="#a06a3a"/><path d="M16 26 H32 L34 44 H14 Z" fill="#e8d8b0" stroke="#8a7a5a" stroke-width="2"/>',
 compass:'<circle cx="24" cy="24" r="18" fill="#f2ead2" stroke="#6a5030" stroke-width="3"/><path d="M24 8 L29 24 L24 22 L19 24 Z" fill="#c0392b"/><path d="M24 40 L19 24 L24 26 L29 24 Z" fill="#444"/>',
 boots:'<path d="M14 6 H28 V30 L42 34 Q44 42 38 42 H10 Z" fill="#4a5a3a" stroke="#2a3220" stroke-width="2"/><path d="M10 38 H42" stroke="#2a2a1a" stroke-width="4"/>',
 raincoat:'<path d="M16 6 L24 12 L32 6 L42 16 L36 22 V44 H12 V22 L6 16 Z" fill="#e0b030" stroke="#8a6a10" stroke-width="2"/><path d="M24 12 V44" stroke="#8a6a10" stroke-width="2"/>',
 camera:'<rect x="6" y="14" width="36" height="26" rx="5" fill="#3a3a3a"/><rect x="16" y="9" width="12" height="7" rx="2" fill="#3a3a3a"/><circle cx="24" cy="27" r="9" fill="#9ab8d0" stroke="#111" stroke-width="3"/>',
};
function renderGear(){
  const merch=isMerchantDay();
  let h=merch?`<div class="feat merch"><b>The travelling merchant is here today.</b> Premium gear is for sale until evening, for foragers who have earned it.</div>`:
    `<div class="khead">Medium gear needs ${TIER_REQ[1].know} knowledge, High needs ${TIER_REQ[2].know} knowledge and ${TIER_REQ[2].species} species. Premium gear comes with the travelling merchant every ${MERCHANT_EVERY} days (next: day ${Math.ceil(S.day/MERCHANT_EVERY)*MERCHANT_EVERY}), once you complete its challenge.</div>`;
  h+='<div class="glist">';
  for(const g of GEAR){const t=gT(g.id),cur=g.tiers[t],nx=g.tiers[t+1];
    const pips=g.tiers.map((x,i)=>`<i class="${i<=t?'on':''} ${i===3?'pr':''}" title="${TIER_NAMES[i]}"></i>`).join('');
    let next='';
    if(nx){const lock=tierLock(g.id,t+1),cant=!lock&&S.coins<nx.price;
      next=`<div class="gnext"><div><small class="tn">Next: ${TIER_NAMES[t+1]}</small><b>${esc(nx.name)}</b><small>${esc(nx.desc)}</small>${lock?`<small class="lock">${esc(lock)}</small>`:''}</div>
        <button class="${lock||cant?'sec':'prim'} sm" data-buy="${g.id}" ${lock||cant?'disabled':''}>${nx.price} <span class="ic coin"></span></button></div>`;}
    else next=`<div class="gnext done"><small>Top tier. Nothing left to buy.</small></div>`;
    let extra='';
    if(g.id==='knife'){const k=cur,left=Math.max(0,k.life-S.knifeUses);extra=`<div class="sharp"><small>Sharpness: ${left} of ${k.life} cuts left</small><div class="fbar"><i style="width:${left/k.life*100}%;background:${left>k.life*.3?'#5f9a35':left>0?'#d9a23a':'#c0562d'}"></i></div>
      <button class="sec sm" data-sharpen="1" ${S.knifeUses===0||S.coins<k.sharpen?'disabled':''}>Sharpen, ${k.sharpen} coins</button></div>`;}
    h+=`<div class="gcard"><svg viewBox="0 0 48 48" class="gico">${GICON[g.id]}</svg><div class="cc"><div class="gtop"><b>${g.name}</b><span class="pips">${pips}</span></div>
      <small>${cur?`<b>${TIER_NAMES[t]}:</b> ${esc(cur.name)}. ${esc(cur.desc)}`:'Not owned yet.'}</small>${extra}${next}</div></div>`;}
  return h+'</div>';
}

// ---------- Travelling merchant's cart by the cabin ----------
let cart=null;
function buildCart(){
  cart=new THREE.Group();const wood=new THREE.MeshStandardMaterial({color:0x7a5534,roughness:.9,map:ASSET.tex.bark_oak_diff});
  const cloth=new THREE.MeshStandardMaterial({color:0xb03a2e,roughness:.85,side:THREE.DoubleSide});
  const bed=new THREE.Mesh(new THREE.BoxGeometry(1.4,.35,2.4),wood);bed.position.y=.75;cart.add(bed);
  const cover=new THREE.Mesh(new THREE.CylinderGeometry(.75,.75,2.3,16,1,true,-Math.PI/2,Math.PI),cloth);cover.rotation.z=Math.PI/2;cover.rotation.y=Math.PI/2;cover.position.y=.95;cart.add(cover);
  for(const[x,z]of[[-.75,-.8],[.75,-.8],[-.75,.8],[.75,.8]]){const w=new THREE.Mesh(new THREE.TorusGeometry(.38,.05,6,18),wood);w.rotation.y=Math.PI/2;w.position.set(x,.42,z);cart.add(w);
    const hub=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,.12,8),wood);hub.rotation.z=Math.PI/2;hub.position.set(x,.42,z);cart.add(hub);}
  const pole=new THREE.Mesh(new THREE.BoxGeometry(.08,.08,1.6),wood);pole.position.set(0,.55,-1.9);pole.rotation.x=.25;cart.add(pole);
  const crate=new THREE.Mesh(new THREE.BoxGeometry(.5,.4,.5),wood);crate.position.set(1.05,.2,-.6);cart.add(crate);
  cart.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true;});
  cart.position.set(4.9,heightAt(4.9,8.2),8.2);cart.rotation.y=-1.1;scene.add(cart);cart.visible=false;
}
function showCart(){if(cart)cart.visible=isMerchantDay()&&inRoom&&cabinMode==='morning';}

// ---------- Gear in hand (first person) ----------
const hands=new THREE.Group();let handBasket=null,handKnife=null,basketFill=null;
const BASKET_COL=[0xb08048,0xc89050,0x9a6a3a,0x7a4a2a],HANDLE_COL=[0x3a3632,0x8a5a32,0xa06a3a,0x4a2c1a];
const SLEEVE_COL=[0x5a5446,0x3f6a3a,0x2f4f72,0x6a5232];
// Rigged hands (WebXR generic-hand, MIT), curled once into a grip. Every joint is a sibling bone,
// so a curl rotates the joints after a knuckle around that knuckle. side: 1 right, -1 left (mirrored).
// Skin: mottled colour, fine pore bumps, and a warm sheen at grazing angles that reads like light under the skin.
const SKIN=(()=>{const r=rng(5150);
  const map=canvasTex('skin',256,256,(g,w,h)=>{g.fillStyle='#d6a07e';g.fillRect(0,0,w,h);
    for(let i=0;i<900;i++){const x=r()*w,y=r()*h,rr=2+r()*14;const c=r()<.5?'rgba(196,120,96,.07)':r()<.5?'rgba(240,196,160,.08)':'rgba(150,96,70,.05)';g.fillStyle=c;g.beginPath();g.arc(x,y,rr,0,7);g.fill();}
    for(let i=0;i<2500;i++){g.fillStyle='rgba(120,70,50,.06)';g.fillRect(r()*w,r()*h,1,1);}},{rep:[2,2]});
  const nor=normalTex('skinN',256,256,(g,w,h)=>{for(let i=0;i<6000;i++){const v=110+r()*40|0;g.fillStyle=`rgb(${v},${v},${v})`;g.fillRect(r()*w,r()*h,1+r()*1.5,1+r()*1.5);}
    for(let i=0;i<40;i++){g.strokeStyle='rgba(100,100,100,.25)';g.lineWidth=.6;g.beginPath();const y=r()*h;g.moveTo(0,y);g.bezierCurveTo(w*.3,y+r()*8-4,w*.6,y+r()*8-4,w,y+r()*6-3);g.stroke();}},1.2,[3,3]);
  return new THREE.MeshPhysicalMaterial({color:0xffffff,map,normalMap:nor,normalScale:new THREE.Vector2(.35,.35),roughness:.5,sheen:.55,sheenColor:new THREE.Color(0xff7a5c),sheenRoughness:.55,clearcoat:.08,clearcoatRoughness:.6});})();
function gripHand(root,side){
  const B={};root.traverse(o=>{if(o.isBone)B[o.name]=o;if(o.isSkinnedMesh){o.material=SKIN;o.frustumCulled=false;o.castShadow=o.receiveShadow=false;}});
  const d=Math.PI/180,q=new THREE.Quaternion();
  const curl=(names,angles,axis)=>{const js=names.map(n=>B[n]);for(let i=0;i<angles.length;i++){const piv=js[i].position.clone();q.setFromAxisAngle(axis,angles[i]);
    for(let j=i;j<js.length;j++){if(j>i)js[j].position.sub(piv).applyQuaternion(q).add(piv);js[j].quaternion.premultiply(q);}}};
  const fz=new THREE.Vector3(0,0,side);
  for(const f of['index','middle','ring','pinky'])curl([`${f}-finger-phalanx-proximal`,`${f}-finger-phalanx-intermediate`,`${f}-finger-phalanx-distal`,`${f}-finger-tip`],[65*d,85*d,50*d],fz);
  curl(['thumb-metacarpal','thumb-phalanx-proximal','thumb-phalanx-distal','thumb-tip'],[30*d,35*d,25*d],new THREE.Vector3(-.6,.2*side,side).normalize());
  return root;
}
let handR=null,handL=null;
// the hand plus a forearm in a sleeve; the grip hole sits at the group's origin
function handRig(side,sleeveCol){
  const src=side>0?ASSET.models.hand_right:ASSET.models.hand_left;if(!src)return null;
  if(side>0){if(!handR)handR=gripHand(src,1);}else if(!handL)handL=gripHand(src,-1);
  const h=side>0?handR:handL,g=new THREE.Group();h.position.set(-.055*side,.038,-.015);g.add(h);
  // forearm starts inside the wrist (open ended, so no flat cap shows) and disappears into the sleeve
  const wx=.039*side-.055*side,wz=-.006;
  const cloth=new THREE.MeshStandardMaterial({color:sleeveCol,roughness:.95,map:ASSET.tex.ground_mud_diff});
  const fore=new THREE.Mesh(new THREE.CylinderGeometry(.027,.034,.2,18,1,true),SKIN);fore.position.set(wx,.17,wz);g.add(fore);
  const sl=new THREE.Mesh(new THREE.CylinderGeometry(.048,.062,.6,20,1,true),cloth);sl.position.set(wx,.5,wz);sl.material.side=THREE.DoubleSide;g.add(sl);
  const cuff=new THREE.Mesh(new THREE.TorusGeometry(.046,.012,8,20),cloth);cuff.rotation.x=Math.PI/2;cuff.position.set(wx,.2,wz);g.add(cuff);
  return g;
}
function buildHands(){
  hands.clear();const bt=gT('basket'),kt=gT('knife');
  // basket on the left arm
  const bm=new THREE.MeshStandardMaterial({color:BASKET_COL[bt],roughness:.95,map:ASSET.tex.bark_pine_diff});
  handBasket=new THREE.Group();
  const R=.16+bt*.02;
  const body=new THREE.Mesh(new THREE.CylinderGeometry(R,R*.78,.15,18,1,true),bm);bm.side=THREE.DoubleSide;handBasket.add(body);
  const bottom=new THREE.Mesh(new THREE.CircleGeometry(R*.78,18),bm);bottom.rotation.x=-Math.PI/2;bottom.position.y=-.075;handBasket.add(bottom);
  for(let i=0;i<3;i++){const band=new THREE.Mesh(new THREE.TorusGeometry(R*(.84+i*.08),.006,4,24),new THREE.MeshStandardMaterial({color:0x5a3818,roughness:1}));band.rotation.x=Math.PI/2;band.position.y=-.05+i*.05;handBasket.add(band);}
  const handle=new THREE.Mesh(new THREE.TorusGeometry(R*.95,.012,6,20,Math.PI),bm);handle.position.y=.075;handBasket.add(handle);
  if(bt>=3){const lid=new THREE.Mesh(new THREE.CircleGeometry(R*.5,16,0,Math.PI),bm);lid.rotation.x=-Math.PI/2;lid.position.y=.078;handBasket.add(lid);}
  basketFill=new THREE.Group();handBasket.add(basketFill);
  const sleeve=SLEEVE_COL[gT('raincoat')];
  // left hand grips the top of the handle (the handle runs along x there), arm hanging down toward the camera
  {const a=handRig(-1,sleeve);if(a){a.position.set(0,.075+R*.95,0);a.rotation.set(-1.2,Math.PI/2,Math.PI);handBasket.add(a);}}
  handBasket.position.set(-.48,-.48,-.86);handBasket.rotation.set(.38,.35,.1);handBasket.scale.setScalar(.66);hands.add(handBasket);
  // knife in the right hand
  handKnife=new THREE.Group();
  // a short curved forager's blade: straight spine, edge sweeping up to the tip
  {const L=.11+kt*.006,H=.024,sh=new THREE.Shape();sh.moveTo(0,0);sh.lineTo(L*.8,0);sh.quadraticCurveTo(L,0,L,H*.15);sh.quadraticCurveTo(L*.75,-H*.9,L*.12,-H);sh.lineTo(0,-H*.85);sh.closePath();
   const bg=new THREE.ExtrudeGeometry(sh,{depth:.0025,bevelEnabled:true,bevelThickness:.0012,bevelSize:.0012,bevelSegments:2,curveSegments:16});bg.translate(0,H*.5,-.00125);bg.rotateY(Math.PI/2);
   const blade=new THREE.Mesh(bg,new THREE.MeshStandardMaterial({color:kt===3?0x7a7e84:0xc8ced4,metalness:.95,roughness:kt===3?.38:.22,envMapIntensity:1.2}));blade.position.z=-.055;handKnife.add(blade);}
  const wood=new THREE.MeshStandardMaterial({color:HANDLE_COL[kt],roughness:.6,map:ASSET.tex.bark_oak_diff});
  const hdl=new THREE.Mesh(new THREE.CapsuleGeometry(.015,.085,6,12),wood);hdl.rotation.x=Math.PI/2;hdl.scale.set(1,1,1.15);handKnife.add(hdl);
  const bol=new THREE.Mesh(new THREE.CylinderGeometry(.016,.016,.008,14),new THREE.MeshStandardMaterial({color:0xb8a070,metalness:.8,roughness:.35}));bol.rotation.x=Math.PI/2;bol.position.z=-.052;handKnife.add(bol);
  {const a=handRig(1,sleeve);if(a){a.rotation.set(0,0,Math.PI);a.position.z=.005;handKnife.add(a);}}
  if(kt>=2){const br=new THREE.Mesh(new THREE.CylinderGeometry(.016,.012,.03,10),new THREE.MeshStandardMaterial({color:0xe8d8b0,roughness:1}));br.rotation.x=Math.PI/2;br.position.z=.065;handKnife.add(br);}
  handKnife.position.set(.26,-.25,-.5);handKnife.rotation.set(-.6,1.25,.35);hands.add(handKnife);
  KNIFE_REST.copy(handKnife.position);BASKET_REST.copy(handBasket.position);
  hands.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;o.frustumCulled=false;}});
  fillBasket();
}
const fillMats={};
function fillBasket(){if(!basketFill)return;basketFill.clear();if(!day)return;
  const R=.13+gT('basket')*.02,max=basketMax();
  day.basket.forEach((it,i)=>{const sp=SPI[it.id],col=sp.m?.ccol||sp.m?.col||'#b08050';
    const m=fillMats[col]||(fillMats[col]=new THREE.MeshStandardMaterial({color:col,roughness:.8}));
    const a=i*2.4,d=R*.55*Math.sqrt((i%7+1)/7),cap=new THREE.Mesh(new THREE.SphereGeometry(.035,10,6,0,Math.PI*2,0,Math.PI/2),m);
    cap.scale.y=.6;cap.position.set(Math.cos(a)*d,-.05+Math.min(.06,i/max*.12),Math.sin(a)*d);cap.rotation.set((i%3-1)*.5,0,(i%2-.5)*.6);basketFill.add(cap);});
}
let handT=0;
// walk sway in a figure eight, slow breathing when still, and the hands trail a little behind fast turns
const KNIFE_REST=new THREE.Vector3(),BASKET_REST=new THREE.Vector3();let lastYawH=0,lagX=0,lagY=0,lastPitchH=0,walkW=0;
function updateHands(dt,moving){hands.visible=false;if(state!=='play')return;
  walkW+=((moving?1:0)-walkW)*Math.min(1,dt*4);handT+=dt*(1.3+walkW*6.2);
  const dy=player.yaw-lastYawH,dp=player.pitch-lastPitchH;lastYawH=player.yaw;lastPitchH=player.pitch;
  lagX+=(Math.max(-.06,Math.min(.06,dy*1.5))-lagX)*Math.min(1,dt*8);lagY+=(Math.max(-.05,Math.min(.05,dp*1.2))-lagY)*Math.min(1,dt*8);
  const br=Math.sin(handT*.9)*.004*(1-walkW),sx=Math.sin(handT)*.012*walkW,sy=Math.abs(Math.cos(handT))*.014*walkW;
  handKnife.position.set(KNIFE_REST.x+sx+lagX*.5,KNIFE_REST.y-sy+br-lagY*.4,KNIFE_REST.z);
  handBasket.position.set(BASKET_REST.x-sx*.8+lagX*.5,BASKET_REST.y-sy*.8+br*.7-lagY*.4,BASKET_REST.z);
  handBasket.rotation.z=.1+Math.sin(handT)*.04*walkW;handKnife.rotation.z=.35+Math.sin(handT+1)*.03*walkW;}

// ---------- Compass and map ----------
const mapC=document.getElementById('minimap'),mapG=mapC.getContext('2d');
function drawCompass(){
  const t=gT('compass'),strip=$('cstrip');strip.classList.toggle('hidden',t<0||state!=='play');mapC.classList.toggle('hidden',t<1||state!=='play');
  if(t<0||state!=='play')return;
  // strip: heading in degrees, 0 = north (-z)
  const head=((-player.yaw*180/Math.PI)%360+360)%360;
  const marks=[['N',0],['NE',45],['E',90],['SE',135],['S',180],['SW',225],['W',270],['NW',315]];
  strip.innerHTML=marks.map(([l,d])=>{let o=((d-head+540)%360)-180;return Math.abs(o)<70?`<span style="left:${50+o/70*50}%" class="${l.length===1?'big':''}">${l}</span>`:'';}).join('')+'<i></i>';
  if(t<1)return;
  const W=mapC.width,H=mapC.height,sc=W/2/70,cx=W/2,cy=H/2;mapG.clearRect(0,0,W,H);
  mapG.save();mapG.beginPath();mapG.arc(cx,cy,W/2-2,0,7);mapG.clip();
  mapG.fillStyle='rgba(234,226,200,.92)';mapG.fillRect(0,0,W,H);
  const P=(x,z)=>[cx+(x-player.x)*sc,cy+(z-player.z)*sc];
  mapG.strokeStyle='rgba(140,100,60,.8)';mapG.lineWidth=2.5;for(const L of TRAIL){mapG.beginPath();L.forEach(([x,z],i)=>{const[a,b]=P(x,z);i?mapG.lineTo(a,b):mapG.moveTo(a,b);});mapG.stroke();}
  if(t>=2)for(const s of S.spots){if(!S.known[s.id])continue;const[a,b]=P(s.x,s.z);mapG.fillStyle=CAT[SPI[s.id].cat].col;mapG.beginPath();mapG.arc(a,b,2.6,0,7);mapG.fill();}
  if(t>=3&&day){const f=finds.find(f=>f.sp.rar==='rare');if(f){const r=rng(S.day*17)(),[a,b]=P(f.x+(r-.5)*14,f.z+(rng(S.day*23)()-.5)*14);mapG.strokeStyle='rgba(180,40,160,.85)';mapG.setLineDash([4,3]);mapG.lineWidth=2;mapG.beginPath();mapG.arc(a,b,12*sc,0,7);mapG.stroke();mapG.setLineDash([]);}}
  const[ca,cb]=P(0,12);mapG.fillStyle='#6a3a1a';mapG.fillRect(ca-5,cb-5,10,10);
  mapG.restore();
  mapG.save();mapG.translate(cx,cy);mapG.rotate(-player.yaw);mapG.fillStyle='#c0392b';mapG.beginPath();mapG.moveTo(0,-9);mapG.lineTo(6,6);mapG.lineTo(0,3);mapG.lineTo(-6,6);mapG.closePath();mapG.fill();mapG.restore();
  mapG.strokeStyle='#6a5030';mapG.lineWidth=3;mapG.beginPath();mapG.arc(cx,cy,W/2-2,0,7);mapG.stroke();
}
function rememberSpot(f){S.spots.push({x:Math.round(f.x),z:Math.round(f.z),id:f.sp.id});if(S.spots.length>120)S.spots.shift();}

// ---------- Camera and photos ----------
function photoGrade(f){
  const c=gS('camera');const d=Math.hypot(f.x-player.x,f.z-player.z);
  let s=d<1.2?3:d<2?2:1;
  // looking down at it shows the cap; a low angle shows gills: both are fine, looking away is not
  camera.getWorldDirection(fwd);const dot=((f.x-player.x)*fwd.x+(f.z-player.z)*fwd.z)/(d||1);if(dot<.6)s--;
  const tt=(day.time-DAY_START)/(DAY_END-DAY_START);if(gT('camera')<3&&(day.weather==='fog'||tt>.85))s--;
  return Math.max(1,Math.min(c.cap,s));
}
function takePhoto(){
  if(state!=='play'||gT('camera')<0)return;
  if(!nearest){toast('Get close to a mushroom to photograph it.');return;}
  const f=nearest;if(f.photo){toast('You already photographed this one.');return;}
  const st=photoGrade(f);f.photo=true;day.time=Math.min(DAY_END,day.time+1);
  S.photos.push({id:f.sp.id,st,t:gT('camera'),day:S.day});save();keepPhoto(f,st);
  const fl=$('flash');fl.classList.remove('go');void fl.offsetWidth;fl.classList.add('go');sfx('shutter');
  toast(`Photo taken: ${'★'.repeat(st)}${'☆'.repeat(3-st)}. ${st<3?'Closer, and facing it, gives a better photo.':'A fine shot.'}`);
}
function photoPrice(p){const sp=SPI[p.id];const pr=S.mkt['photo:'+p.id]||0;return Math.max(1,Math.round(RAR[sp.rar]*.6*p.st*GEARI.camera.tiers[p.t].mult*Math.pow(.85,pr)));}
function sellPhoto(i){const p=S.photos[i];if(!p||(S.photoSold||0)>=PHOTOS_PER_DAY)return;
  const got=photoPrice(p);S.coins+=got;S.earned=(S.earned||0)+got;S.mkt['photo:'+p.id]=(S.mkt['photo:'+p.id]||0)+1;S.photos.splice(i,1);
  S.photoSold=(S.photoSold||0)+1;S.st.photosSold=(S.st.photosSold||0)+1;save();sfx('coin');renderCabin();floatCoins(got);}
function renderPhotos(){
  if(gT('camera')<0)return'';
  const left=PHOTOS_PER_DAY-(S.photoSold||0);
  let h=`<h3 class="msub">Nature magazine</h3><div class="khead">The magazine buys up to ${PHOTOS_PER_DAY} photos a day (${left} left today). Rare species and sharp photos pay best; the same species again pays less.</div>`;
  if(!S.photos.length)return h+`<div class="empty">No photos yet. In the forest, get close to a mushroom and press Photo (P).</div>`;
  return h+'<div class="mlist">'+S.photos.map((p,i)=>`<div class="mrow"><img src="${thumb(p.id)}" alt=""><div class="cc"><b>${S.known[p.id]?esc(SPI[p.id].name):'Unidentified mushroom'}</b><small class="stars">${'★'.repeat(p.st)}${'☆'.repeat(3-p.st)} · ${esc(GEARI.camera.tiers[p.t].name)} · day ${p.day}</small></div><div class="mp">${photoPrice(p)}<small> coins</small></div><button class="prim sm" data-photo="${i}" ${left<=0?'disabled':''}>Sell</button></div>`).join('')+'</div>';
}
$('bPhoto').onclick=()=>takePhoto();
addEventListener('keydown',e=>{if(e.code==='KeyP'&&state==='play')takePhoto();});

// gear runs after the game file: attach hands to the camera and park the cart now
scene.add(camera);camera.add(hands);buildHands();buildCart();

// Action menu near a mushroom, and the basket in the corner
const EYE_SVG='<path d="M4 24 Q24 6 44 24 Q24 42 4 24 Z" fill="#f2ead2" stroke="#444" stroke-width="3"/><circle cx="24" cy="24" r="8" fill="#5a7a3a" stroke="#333" stroke-width="2"/><circle cx="24" cy="24" r="3" fill="#111"/>';
const ACTS=[
  {k:'knife',label:'Knife',key:'1',icon:()=>GICON.knife,ok:()=>true,run:f=>{openInspect(f);useTool('cut');}},
  {k:'camera',label:'Camera',key:'2',icon:()=>GICON.camera,ok:()=>gT('camera')>=0,run:()=>takePhoto()},
  {k:'loupe',label:'Loupe',key:'3',icon:()=>GICON.loupe,ok:()=>gT('loupe')>=0,run:f=>{openInspect(f);useTool('lens');}},
  {k:'inspect',label:'Inspect',key:'E',icon:()=>EYE_SVG,ok:()=>true,run:f=>openInspect(f),main:true},
];
let actKey='';
function updateActMenu(){
  const m=$('actmenu'),show=state==='play'&&!!nearest;m.classList.toggle('hidden',!show);if(!show){actKey='';return;}
  const key=nearest.uid+'|'+gT('camera')+'|'+gT('loupe')+'|'+(nearest.photo?1:0);if(key===actKey)return;actKey=key;
  m.innerHTML=ACTS.map((a,i)=>{const ok=a.ok()&&!(a.k==='camera'&&nearest.photo);const why=!a.ok()?' title="Buy one at the cabin"':'';
    return `<button data-a="${i}" class="${a.main?'main':''}"${ok?'':' disabled'}${why}><svg viewBox="0 0 48 48">${a.icon()}</svg>${a.label}${isTouch?'':`<kbd>${a.key}</kbd>`}</button>`;}).join('');
}
$('actmenu').addEventListener('click',e=>{const b=e.target.closest('button[data-a]');if(!b||b.disabled||state!=='play'||!nearest)return;ACTS[+b.dataset.a].run(nearest);actKey='';});
addEventListener('keydown',e=>{if(state!=='play'||!nearest)return;const i={Digit1:0,Digit2:1,Digit3:2}[e.code];if(i===undefined)return;const a=ACTS[i];if(!a.ok()||(i===1&&nearest.photo))return;a.run(nearest);actKey='';});
let cbKey='';
function renderCornerBasket(){
  const el=$('cbasket');el.style.display=state==='play'?'':'none';if(!day)return;
  const n=day.basket.length,mx=basketMax(),key=n+'/'+mx;if(key===cbKey)return;
  const old=cbKey?+cbKey.split('/')[0]:0;cbKey=key;$('ccnt').textContent=`${n} / ${mx}`;
  const pile=$('cpile');if(n<old||n===0){pile.innerHTML='';}
  for(let i=pile.children.length;i<n;i++){const it=day.basket[i],row=Math.floor(i/5),col=i%5;
    const img=document.createElement('img');img.src=thumb(it.id);
    img.style.left=(36+col*29+(row%2?14:0)+((it.seed||i)*7%9-4))+'px';img.style.bottom=Math.min(90,44+row*11)+'px';img.style.zIndex=String(100-row);
    if(i<old)img.style.animation='none';pile.appendChild(img);}
}
