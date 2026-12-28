// ---- Home: electricity, firewood, fridge, drying and the photo album ----
let homeNotes=[];// what happened overnight, shown when you wake up
function powerOn(){return !S.power.off;}
function homeL(id){return HOME_UP[id].levels[S.home[id]||0];}
function homeLock(l){const r=TIER_REQ[l];if(S.total<r.know)return`Needs ${r.know} knowledge (you have ${S.total})`;
  if(r.species&&knownCount()<r.species)return`Needs ${r.species} species in the journal (you have ${knownCount()})`;return null;}
function buyHome(id){const l=(S.home[id]||0)+1,u=HOME_UP[id].levels[l];if(!u||homeLock(l)||S.coins<u.price)return;
  S.coins-=u.price;S.home[id]=l;save();sfx('buy');toast(`New in the cabin: ${u.name.toLowerCase()}.`);renderCabin();}
function upCard(id){const l=S.home[id]||0,U=HOME_UP[id].levels,nx=U[l+1],pips=U.map((_,i)=>`<i class="${i<=l?'on':''}"></i>`).join('');
  if(!nx)return`<div class="gnext done upc"><div><small class="tn">Fully upgraded</small><b>${esc(U[l].name)}</b><small>${esc(U[l].desc)}</small></div><span class="pips">${pips}</span></div>`;
  const lock=homeLock(l+1),no=lock||S.coins<nx.price;
  return`<div class="gnext upc"><div><small class="tn">Upgrade</small><b>${esc(nx.name)}</b><small>${esc(nx.desc)}</small>${lock?`<small class="lock">${esc(lock)}</small>`:''}</div><div style="justify-items:end"><span class="pips">${pips}</span><button class="${no?'sec':'prim'} sm" data-up="${id}" ${no?'disabled':''}>${nx.price} <span class="ic coin"></span></button></div></div>`;}
// Preserves take shelf space first; the newest fresh food that does not fit goes into the floor crate.
function assignFloor(){const cap=homeL('shelf').slots,P=S.pantry.filter(it=>!it.fr),keep=it=>shelfOf(it.k)===Infinity;
  for(const it of S.pantry)delete it.fl;[...P.filter(keep),...P.filter(it=>!keep(it))].slice(cap).forEach(it=>it.fl=true);}
function ageRate(it){return it.fr?(fridgeCold()?homeL('fridge').rate:1):it.fl?FLOOR_RATE:homeL('shelf').rate;}
function canFire(){return S.ember>0||S.wood>0;}
function fridgeCold(){return S.power.fridge&&powerOn();}
function nightCost(){return POWER.light+(S.power.fridge?homeL('fridge').power:0)+(S.dryer.length?POWER.dryer:0);}
function nextBillDay(){return S.day+(POWER.billEvery-(S.day-1)%POWER.billEvery);}
const DRY_OF={};for(const r of RECIPES)if(r.kind==='dried')DRY_OF[Object.keys(r.ing)[0]]=r.id;

// One night passes; d is the new morning. Called once per night from agePantry().
function homeNight(d){
  S.ember=0;const damp=rollWeather(d-1)!=='sunny'&&!homeL('stove').warm,done=[],finish=it=>{const id=DRY_OF[it.k];S.pantry.push({k:id,age:0,q:it.q});learnDish(id);done.push(id);};
  if(powerOn()){
    S.power.open+=nightCost();
    S.dryer.forEach(finish);S.dryer=[];}
  // on the string: sunny days dry a full step, rain and fog only half
  for(const it of S.rack)it.left-=damp?.5:1;
  S.rack=S.rack.filter(it=>{if(it.left>0)return true;finish(it);return false;});
  if(done.length)homeNotes.push(`${done.length} dried mushroom${done.length>1?'s are':' is'} ready and on the shelf.`);
  if((d-1)%POWER.billEvery===0&&powerOn()){
    if(S.power.bill>0){S.power.off=true;homeNotes.push(`<b>The power is cut.</b> The last bill was not paid. You owe ${S.power.bill+S.power.open} coins and ${POWER.reconnect} for reconnection.`);}
    else if(S.power.open>0)homeNotes.push(`The electricity bill came: <b>${S.power.open} coins</b>. Pay it at the meter before day ${d+POWER.billEvery}.`);
    S.power.bill+=S.power.open;S.power.open=0;}
}
function payBill(){const p=S.power,due=p.bill+p.open+(p.off?POWER.reconnect:0);if(!due||S.coins<due)return;
  const was=p.off;S.coins-=due;p.bill=p.open=0;p.off=false;save();sfx('coin');toast(was?'The light is back on.':'Electricity paid.');renderCabin();}
function buyWood(){if(S.coins<WOOD.price||S.wood+WOOD.bundle>WOOD.max)return;S.coins-=WOOD.price;S.wood+=WOOD.bundle;save();sfx('basket');toast(`${WOOD.bundle} logs stacked by the stove.`);renderCabin();}
function toggleFridge(){S.power.fridge=!S.power.fridge;save();sfx('tool');renderCabin();}
function moveItems(key,into){const g=pantryGroups().find(g=>g.key===key);if(!g)return;
  let room=into?homeL('fridge').slots-S.pantry.filter(it=>it.fr).length:99;for(const it of g.items){if(room--<=0)break;if(into)it.fr=true;else delete it.fr;}
  save();sfx('basket');if(into&&!fridgeCold())toast(S.power.off?'The power is off, so the fridge is not cold.':'The fridge is switched off. Turn it on to keep food fresh.');renderCabin();}
function hang(k,where){
  const list=where==='dryer'?S.dryer:S.rack,max=where==='dryer'?DRYER_SLOTS:RACK_SLOTS;if(list.length>=max||(where==='dryer'&&!powerOn()))return;
  const it=S.pantry.filter(i=>i.k===k).sort((a,b)=>b.age-a.age)[0];if(!it)return;
  S.pantry.splice(S.pantry.indexOf(it),1);const e={k,q:Math.round(freshOf(it)*(it.q||1)*100)/100};if(where!=='dryer')e.left=RACK_NIGHTS;
  list.push(e);save();sfx('pick');renderCabin();}
function homeAction(d){
  if(d.up)buyHome(d.up);else if(d.chill)moveItems(d.chill,true);else if(d.warm)moveItems(d.warm,false);else if(d.pay)payBill();else if(d.wood)buyWood();
  else if(d.fridge)toggleFridge();else if(d.hang)hang(d.hang,'rack');else if(d.dryer)hang(d.dryer,'dryer');else if(d.journal)openJournal(true);
}

// ---------- Panels ----------
function renderWood(){
  const full=S.wood+WOOD.bundle>WOOD.max;
  return`<div class="owe ${canFire()?'':'warn'}"><div><b>Firewood: ${S.wood} log${S.wood===1?'':'s'}</b><small>${S.ember>0?'The fire is still hot: the next dish needs no log.':S.wood?(homeL('stove').perLog>1?'One log cooks two dishes on the same day.':'Each cooked dish burns one.')+' Salting and grinding need no fire.':'The stove is cold. You need a log to cook.'}</small><div class="logs">${Array.from({length:Math.min(WOOD.max,Math.max(S.wood,5))},(_,i)=>`<i class="${i<S.wood?'':'no'}"></i>`).join('')}</div></div>
    <button class="sec sm" data-wood="1" ${full||S.coins<WOOD.price?'disabled':''}>${full?'Pile is full':`${WOOD.bundle} logs for ${WOOD.price} coins`}</button></div>`;
}
function renderFridge(){
  const G=pantryGroups().filter(g=>g.fr),n=S.pantry.filter(it=>it.fr).length,on=S.power.fridge;
  return`<div class="owe ${S.power.off?'warn':''}"><div><b>${S.power.off?'No power':on?'Cooling':'Switched off'}</b><small>${S.power.off?'Pay the bill at the meter by the door.':`Food ages ${homeL('fridge').rate<.5?'four times slower':'half as fast'} in here. It uses ${homeL('fridge').power} coins of electricity a night.`}</small></div><button class="${on?'sec':'prim'} sm" data-fridge="1">${on?'Switch off':'Switch on'}</button></div>
  ${upCard('fridge')}<div class="khead">Space: <b>${n} of ${homeL('fridge').slots}</b>. Put things in from the pantry shelves.</div>`+
  (G.length?`<div class="cgrid">`+G.map(g=>itemCard(g,`<button class="sec sm" data-warm="${g.key}">Take out</button>`)).join('')+`</div>`:`<div class="empty">The fridge is empty.</div>`);
}
function slotRow(list,max,foot){return`<div class="slots">`+Array.from({length:max},(_,i)=>{const it=list[i];return`<div class="slot">${it?`<img data-icon="${it.k}" alt="${esc(itemName(it.k))}">${foot?`<em>${foot(it)}</em>`:''}`:''}</div>`;}).join('')+`</div>`;}
function renderDry(){
  const nights=it=>(Math.floor(it.left)||'')+(it.left%1?'½':'');
  let h=`<div class="khead">Only some mushrooms dry well. Dried ones never go bad and sell for more. The number on a slot is the dry nights left.</div>
  <div class="ccard" style="display:block"><b>The string</b> <small>free · ${RACK_NIGHTS} nights in ${homeL('stove').warm?'any weather, thanks to the masonry stove':'dry weather, twice as long in rain or fog'}</small>${slotRow(S.rack,RACK_SLOTS,nights)}</div>
  <div class="ccard" style="display:block;margin-top:10px"><b>Electric dryer</b> <small>${powerOn()?`ready next morning · ${POWER.dryer} coins of electricity a batch`:'no power: pay the bill at the meter'}</small>${slotRow(S.dryer,DRYER_SLOTS)}</div><h3 class="msub">Ready to dry</h3>`;
  const ks=Object.keys(DRY_OF).filter(k=>S.pantry.some(it=>it.k===k));
  if(!ks.length){const kn=Object.keys(DRY_OF).filter(k=>S.known[k]).map(k=>SPI[k].name);
    return h+`<div class="empty">Nothing in the pantry to dry.${kn.length?` These dry well: ${esc(kn.join(', '))}.`:' Learn more edible species to find out which ones dry well.'}</div>`;}
  return h+`<div class="mlist">`+ks.map(k=>{const n=S.pantry.filter(it=>it.k===k).length,r=RECI[DRY_OF[k]];
    return`<div class="mrow"><img data-icon="${k}" alt=""><div class="cc"><b>${esc(itemName(k))} <small>×${n}</small></b><small>becomes ${esc(r.name.toLowerCase())}, worth up to ${r.val} coins</small></div>
      <button class="sec sm" data-hang="${k}" ${S.rack.length>=RACK_SLOTS?'disabled':''}>Hang</button><button class="prim sm" data-dryer="${k}" ${S.dryer.length>=DRYER_SLOTS||!powerOn()?'disabled':''}>Dryer</button></div>`;}).join('')+`</div>`;
}
function renderPower(){
  const p=S.power,due=p.bill+p.open+(p.off?POWER.reconnect:0);
  return`<div class="owe ${p.off||p.bill?'warn':''}"><div><small>${p.off?'Power is cut. To reconnect:':p.bill?`Bill to pay before day ${nextBillDay()}${p.open?`, with ${p.open} used since`:''}`:`Used so far. The bill comes on day ${nextBillDay()}`}</small><b class="big">${due} coins</b></div>
    <button class="prim sm" data-pay="1" ${!due||S.coins<due?'disabled':''}>${p.off?'Pay and reconnect':p.bill?'Pay the bill':'Pay early'}</button></div>
  <table class="usage"><tr><td>Light and meter</td><td>${POWER.light} a night</td></tr><tr><td>Fridge ${p.fridge?'(on)':'(off)'}</td><td>${p.fridge?homeL('fridge').power:0} a night</td></tr><tr><td>Electric dryer ${S.dryer.length?'(loaded)':'(empty)'}</td><td>${S.dryer.length?POWER.dryer:0} tonight</td></tr>${p.off?`<tr><td>Reconnection</td><td>${POWER.reconnect} once</td></tr>`:''}<tr><td><b>Tonight</b></td><td>${p.off?0:nightCost()} coins</td></tr></table>
  <div class="khead" style="margin-top:12px">Bills come every ${POWER.billEvery} days. If one is still unpaid when the next arrives, the power is cut: the fridge gets warm, the dryer stops and you live by the oil lamp.</div>`;
}

// ---------- Photo album: the best photo you took of each species. Selling a photo to the magazine does not remove it. ----------
const ALBUM_KEY='forager_album';
let ALBUM=(()=>{try{return JSON.parse(localStorage.getItem(ALBUM_KEY))||{};}catch(e){return{};}})();
// photos taken before the album existed
for(const p of S.photos||[])if(!ALBUM[p.id]||ALBUM[p.id].st<p.st)ALBUM[p.id]={st:p.st,day:p.day};
function saveAlbum(){try{localStorage.setItem(ALBUM_KEY,JSON.stringify(ALBUM));}catch(e){}}
function clearAlbum(){ALBUM={};saveAlbum();}
function keepPhoto(f,st){const old=ALBUM[f.sp.id];if(old&&old.img&&old.st>st)return;ALBUM[f.sp.id]={st,day:S.day,img:snapForest(f)};saveAlbum();}
// Zoom the camera on the mushroom for one frame and copy the picture.
function snapForest(f){
  const fov=camera.fov,q=camera.quaternion.clone(),sp=f.spk.visible;f.spk.visible=false;
  const h=(f.obj.userData.height||.1)*SCALE,w=(f.obj.userData.size||.1)*SCALE,d=Math.max(.5,camera.position.distanceTo(f.obj.position));
  camera.fov=Math.max(12,Math.min(60,2*Math.atan(Math.max(h,w)*.95/d)*180/Math.PI));camera.updateProjectionMatrix();
  camera.lookAt(f.x,f.y+h*.48,f.z);camera.updateMatrixWorld(true);let url='';
  try{renderFrame(performance.now()/1000);const c=document.createElement('canvas');c.width=400;c.height=300;const W=canvas.width,H=canvas.height,s=Math.min(W/4,H/3);
    const g=c.getContext('2d');g.filter='brightness(1.3) saturate(1.12)';g.drawImage(canvas,(W-s*4)/2,(H-s*3)/2,s*4,s*3,0,0,400,300);url=c.toDataURL('image/jpeg',.82);}catch(e){}
  camera.fov=fov;camera.updateProjectionMatrix();camera.quaternion.copy(q);f.spk.visible=sp;return url;
}
function albumList(){return Object.entries(ALBUM).filter(([id])=>SPI[id]).sort((a,b)=>b[1].st-a[1].st||b[1].day-a[1].day);}
function renderAlbum(){
  const L=albumList(),named=L.filter(([id])=>S.known[id]).length;
  const head=`<div class="khead"><b>${L.length} of ${SP.length}</b> species photographed. The album keeps your best photo of each one, even after you sell a copy to the magazine.${L.length>named?' Species you have not identified yet stay unnamed.':''}</div>`;
  if(!L.length)return head+`<div class="empty"><b>No photos yet.</b><br>${gT('camera')<0?'Buy a camera at the workbench first.':'In the forest, get close to a mushroom and press Camera.'}</div>`;
  return head+`<div class="agrid">`+L.map(([id,p])=>`<div class="pola"><img class="${p.img?'':'th'}" src="${p.img||thumb(id)}" alt=""><b>${S.known[id]?esc(SPI[id].name):'Unidentified mushroom'}</b><small>${S.known[id]?`<i>${esc(SPI[id].latin)}</i> · `:''}<span class="stars">${'★'.repeat(p.st)}${'☆'.repeat(3-p.st)}</span> · day ${p.day}</small></div>`).join('')+`</div>`;
}
