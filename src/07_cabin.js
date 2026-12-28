// ---- Cabin: pantry, kitchen and market. The cabin is where every day starts and ends. ----
// The room itself is in 11_room.js, running costs, fridge, drying and the photo album in 10_home.js.
let cabinMode='morning',cabinTab='pantry',cabinSky={w:'sunny',tt:.05};

// ---------- Items ----------
const isRaw=k=>!!RAW[k];
function itemName(k){return isRaw(k)?SPI[k].name:RECI[k].name;}
function itemBase(k){return isRaw(k)?RAW[k].price:RECI[k].val;}
function shelfOf(k){return isRaw(k)?RAW[k].shelf:PRESERVE.has(RECI[k].kind)?Infinity:DISH_SHELF;}
function shelfIt(it){return shelfOf(it.k)+(isRaw(it.k)?(it.sb||0):0);}
function freshOf(it){const sh=shelfIt(it);return sh===Infinity?1:Math.max(.4,1-it.age/sh*.6);}
function daysLeft(it){const d=shelfIt(it)-it.age;return d===Infinity?d:Math.ceil(d/ageRate(it)-1e-6);}
// one item sells better on each day: a village restaurant or a trader is asking for it
function featured(){let keys=[...Object.keys(RAW).filter(k=>S.known[k]),...RECIPES.filter(recipeUnlocked).map(r=>r.id)];if(!keys.length)keys=Object.keys(RAW);return keys[Math.floor(rng(S.day*31+7)()*keys.length)];}
const BUYER=['The village restaurant','A trader from the city','The innkeeper','A chef from the coast'];
function buyerToday(){return BUYER[Math.floor(rng(S.day*53+3)()*BUYER.length)];}
function priceOf(it){const p=S.mkt[it.k]||0;return Math.max(1,Math.round(itemBase(it.k)*freshOf(it)*(it.q||1)*Math.pow(.88,p)*(featured()===it.k?1.5:1)));}
// pantry rows: same item and same age stack together
function pantryGroups(){assignFloor();const m=new Map();for(const it of S.pantry){const key=[it.k,it.age,it.q||1,it.sb||0,it.fr?1:it.fl?2:0].join('|');if(!m.has(key))m.set(key,{key,fr:!!it.fr,fl:!!it.fl,k:it.k,age:it.age,q:it.q||1,items:[]});m.get(key).items.push(it);}
  return[...m.values()].sort((a,b)=>(isRaw(b.k)-isRaw(a.k))||itemName(a.k).localeCompare(itemName(b.k))||a.age-b.age);}

// A new morning: everything ages a day, spoiled food goes on the compost, market prices recover.
function agePantry(){
  const bad=[];
  while(S.agedDay<S.day){S.agedDay++;
    assignFloor();for(const it of S.pantry)it.age=Math.round((it.age+ageRate(it))*100)/100;
    S.pantry=S.pantry.filter(it=>{if(it.age>=shelfIt(it)){bad.push(it.k);return false;}return true;});
    for(const k in S.mkt){S.mkt[k]*=.45;if(S.mkt[k]<.05)delete S.mkt[k];}
    homeNight(S.agedDay);}
  save();return bad;
}

// ---------- Cooking ----------
function recipeUnlocked(r){
  for(const k in r.ing){if(k==='any'){if(!Object.keys(RAW).some(id=>S.known[id]))return false;}
    else if(isRaw(k)){if(!S.known[k])return false;}else if(!S.cooked[k])return false;}
  return true;
}
function lockHint(r){
  for(const k in r.ing){if(k!=='any'&&isRaw(k)&&!S.known[k])return`Learn a ${SPI[k].seasons.map(x=>SEASON_LABEL[x].toLowerCase()).join(' or ')} mushroom to unlock`;
    if(!isRaw(k)&&k!=='any'&&!S.cooked[k])return`Make ${RECI[k].name.toLowerCase()} first`;}
  return'Learn an edible mushroom to unlock';
}
// which pantry items a recipe would use: oldest first, and the cheapest mushrooms for "any"
function recipePicks(r){
  const used=new Set(),picks=[];
  const take=(pred,n,sort)=>{const c=S.pantry.filter(it=>!used.has(it)&&pred(it)).sort(sort);if(c.length<n)return false;for(let i=0;i<n;i++){used.add(c[i]);picks.push(c[i]);}return true;};
  for(const k in r.ing){if(k==='any')continue;if(!take(it=>it.k===k,r.ing[k],(a,b)=>b.age-a.age))return null;}
  if(r.ing.any&&!take(it=>isRaw(it.k),r.ing.any,(a,b)=>(RAW[a.k].price-RAW[b.k].price)||(b.age-a.age)))return null;
  return picks;
}
function haveCount(r,k){if(k==='any')return S.pantry.filter(it=>isRaw(it.k)).length;return S.pantry.filter(it=>it.k===k).length;}
function cook(id){
  const r=RECI[id],picks=recipePicks(r);if(!picks||r.kind==='dried')return;
  if(needsFire(r)){if(!canFire()){toast('The stove is cold. Buy firewood first.');return;}if(S.ember>0)S.ember--;else{S.wood--;S.ember=homeL('stove').perLog-1;}}
  S.pantry=S.pantry.filter(it=>!picks.includes(it));
  const q=Math.round(picks.reduce((a,it)=>a+freshOf(it)*(it.q||1),0)/picks.length*(needsFire(r)?1+homeL('stove').bonus:1)*100)/100;
  S.pantry.push({k:id,age:0,q});
  const first=learnDish(id);
  save();sfx('cook');if(needsFire(r))puffSteam();
  toast(first?`New recipe: ${r.name}. +${FIRST_COOK_KNOW} knowledge.`:`You made ${r.name.toLowerCase()}.`);
  renderCabin();
}

// returns true the first time a dish or preserve is made
function learnDish(id){const first=!S.cooked[id];S.cooked[id]=(S.cooked[id]||0)+1;if(first){S.total+=FIRST_COOK_KNOW;S.best=Math.max(S.best,S.total);}return first;}
function needsFire(r){return r.kind==='plate'||r.kind==='bowl';}

// ---------- Market ----------
function sell(key,all){
  const g=pantryGroups().find(g=>g.key===key);if(!g)return;
  let got=0;const n=all?g.items.length:1;
  for(let i=0;i<n;i++){const it=g.items[i];got+=priceOf(it);S.pantry.splice(S.pantry.indexOf(it),1);S.mkt[it.k]=(S.mkt[it.k]||0)+1;if(isRaw(it.k))S.st.rawSold=(S.st.rawSold||0)+1;}
  S.coins+=got;S.earned=(S.earned||0)+got;save();sfx('coin');
  renderCabin();floatCoins(got);
}
function floatCoins(n){const el=document.createElement('div');el.className='coinfly';el.textContent='+'+n;$('cabin').appendChild(el);setTimeout(()=>el.remove(),1100);}

// ---------- Icons: dishes drawn from the mushroom models ----------
const iconCache={},iconWait={};
function loadIconImg(src){return new Promise(res=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>res(null);i.src=src;});}
function iconFor(k){
  if(isRaw(k))return Promise.resolve(thumb(k));
  if(iconCache[k])return Promise.resolve(iconCache[k]);
  if(iconWait[k])return iconWait[k];
  return iconWait[k]=(async()=>{
    const r=RECI[k];let ids=Object.keys(r.ing).filter(i=>i!=='any');ids=ids.flatMap(i=>isRaw(i)?[i]:Object.keys(RECI[i].ing));
    if(r.ing.any)ids.push('field','chanterelle');if(!ids.length)ids=['porcini'];
    const imgs=(await Promise.all(ids.slice(0,3).map(id=>loadIconImg(thumb(id))))).filter(Boolean);
    const c=document.createElement('canvas');c.width=c.height=192;const g=c.getContext('2d');drawDish(g,r,imgs);
    return iconCache[k]=c.toDataURL('image/png');})();
}
function blob(g,cx,cy,R,seed,n=9){const rr=rng(seed);g.beginPath();for(let i=0;i<=n;i++){const a=i/n*Math.PI*2,q=R*(.8+rr()*.35);const x=cx+Math.cos(a)*q,y=cy+Math.sin(a)*q*.62;i?g.lineTo(x,y):g.moveTo(x,y);}g.closePath();}
function herbs(g,cx,cy,R,seed,col='#4f8a2e'){const rr=rng(seed);g.fillStyle=col;for(let i=0;i<14;i++){const a=rr()*6.28,d=rr()*R;g.beginPath();g.ellipse(cx+Math.cos(a)*d,cy+Math.sin(a)*d*.6,3+rr()*2,1.6,rr()*3,0,7);g.fill();}}
function drawDish(g,r,imgs){
  const W=192,cx=96;g.clearRect(0,0,W,W);
  const shadow=(y,rx,ry)=>{const gr=g.createRadialGradient(cx,y,4,cx,y,rx);gr.addColorStop(0,'rgba(40,30,20,.35)');gr.addColorStop(1,'rgba(40,30,20,0)');g.fillStyle=gr;g.beginPath();g.ellipse(cx,y,rx,ry,0,0,7);g.fill();};
  const mush=(im,x,y,s,rot=0,f='')=>{if(!im)return;g.save();g.translate(x,y);g.rotate(rot);if(f)g.filter=f;g.drawImage(im,-s/2,-s/2,s,s);g.restore();};
  if(r.kind==='plate'){
    shadow(124,92,40);
    let gr=g.createRadialGradient(cx-18,96,10,cx,112,86);gr.addColorStop(0,'#ffffff');gr.addColorStop(.8,'#ece8de');gr.addColorStop(1,'#cfc8b8');
    g.fillStyle=gr;g.beginPath();g.ellipse(cx,110,84,50,0,0,7);g.fill();
    g.strokeStyle='rgba(120,110,90,.35)';g.lineWidth=2;g.beginPath();g.ellipse(cx,110,62,36,0,0,7);g.stroke();
    g.fillStyle=r.sauce;blob(g,cx,110,54,r.id.length*7);g.fill();
    imgs.forEach((im,i)=>mush(im,cx-30+i*30+(i%2)*6,96-(i%2)*8,74,(i-1)*.35));
    if(imgs.length===1)mush(imgs[0],cx+24,104,64,.6);
    herbs(g,cx,112,46,r.id.length);
  }else if(r.kind==='bowl'){
    shadow(140,80,30);
    let gr=g.createLinearGradient(0,96,0,160);gr.addColorStop(0,'#8a5a3a');gr.addColorStop(1,'#5a3a24');g.fillStyle=gr;
    g.beginPath();g.moveTo(cx-76,96);g.quadraticCurveTo(cx-70,160,cx,162);g.quadraticCurveTo(cx+70,160,cx+76,96);g.closePath();g.fill();
    g.fillStyle='#c7a07a';g.beginPath();g.ellipse(cx,96,76,30,0,0,7);g.fill();
    g.save();g.beginPath();g.ellipse(cx,97,68,25,0,0,7);g.clip();
    gr=g.createRadialGradient(cx-20,90,4,cx,98,70);gr.addColorStop(0,'#fff8e8');gr.addColorStop(.25,r.sauce);gr.addColorStop(1,r.sauce);g.fillStyle=gr;g.fillRect(0,60,W,80);
    imgs.forEach((im,i)=>mush(im,cx-34+i*34,96+(i%2)*6,52,(i-1)*.8));
    herbs(g,cx,97,52,r.id.length,'#5c9a34');g.restore();
  }else if(r.kind==='jar'||r.kind==='powder'){
    shadow(170,62,16);
    const jw=r.kind==='jar'?96:80,jh=r.kind==='jar'?118:96,x0=cx-jw/2,y0=170-jh;
    g.save();g.beginPath();g.roundRect(x0,y0,jw,jh,16);g.clip();
    g.fillStyle='rgba(225,235,230,.55)';g.fillRect(x0,y0,jw,jh);
    if(r.kind==='jar'){g.fillStyle=r.sauce;g.globalAlpha=.55;g.fillRect(x0,y0+18,jw,jh);g.globalAlpha=1;imgs.forEach((im,i)=>{for(let j=0;j<2;j++)mush(im,x0+24+((i+j)%2)*46,y0+44+j*44+i*6,52,i+j,'saturate(1.1)');});}
    else{const gr=g.createLinearGradient(0,y0+30,0,170);gr.addColorStop(0,r.sauce);gr.addColorStop(1,'#6a4a2c');g.fillStyle=gr;g.beginPath();g.moveTo(x0,y0+40);g.quadraticCurveTo(cx,y0+28,x0+jw,y0+40);g.lineTo(x0+jw,170);g.lineTo(x0,170);g.fill();}
    g.fillStyle='rgba(255,255,255,.45)';g.fillRect(x0+10,y0+12,8,jh-26);g.restore();
    g.strokeStyle='rgba(90,110,100,.5)';g.lineWidth=2;g.beginPath();g.roundRect(x0,y0,jw,jh,16);g.stroke();
    g.fillStyle='#8a2e22';g.fillRect(x0-4,y0-14,jw+8,20);g.fillStyle='rgba(255,255,255,.2)';g.fillRect(x0-4,y0-14,jw+8,5);
    g.fillStyle='#f3e6c4';g.fillRect(x0+12,y0+jh*.5,jw-24,24);g.fillStyle='#3a2a1c';g.font='700 13px Nunito Sans, sans-serif';g.textAlign='center';g.fillText(r.kind==='jar'?'SALTED':'POWDER',cx,y0+jh*.5+17);
  }else{ // dried: slices on linen
    shadow(132,88,36);
    g.fillStyle='#e8dcc0';g.beginPath();g.roundRect(18,70,156,96,10);g.fill();
    g.strokeStyle='rgba(160,140,110,.35)';g.lineWidth=1;for(let y=74;y<166;y+=5){g.beginPath();g.moveTo(20,y);g.lineTo(172,y);g.stroke();}
    const im=imgs[0];for(let i=0;i<6;i++)mush(im,44+(i%3)*52,98+Math.floor(i/3)*40,58,i*1.1,'sepia(.55) brightness(.78) saturate(.9)');
  }
}
function fillIcons(root){root.querySelectorAll('img[data-icon]').forEach(el=>{iconFor(el.dataset.icon).then(u=>{if(u)el.src=u;});});}

// ---------- Panels: each station in the room opens one ----------
const PANELS={
  pantry:{t:'Pantry shelves',body:()=>renderPantry()},fridge:{t:'Fridge',body:()=>renderFridge()},
  kitchen:{t:'Wood stove',body:()=>renderKitchen()},dry:{t:'Drying corner',body:()=>renderDry()},
  market:{t:'Village market',body:()=>renderMarket()+renderPhotos()},gear:{t:'Workbench',body:()=>renderGear()},
  album:{t:'Photo album',body:()=>renderAlbum()},power:{t:'Electricity meter',body:()=>renderPower()},
};
function cabinSeason(){return cabinMode==='morning'?seasonFor(S.day):(day?day.season:seasonFor(S.day));}
function cabinWhen(){return cabinMode==='morning'?`Morning, day ${S.day}`:`Evening, day ${S.day-1}`;}
function fade(mid){const f=$('fade');f.classList.add('on');setTimeout(()=>{mid();setTimeout(()=>f.classList.remove('on'),120);},450);}
function openPanel(id){cabinTab=id;state='cabin';$('hud').classList.add('busy');$('cabin').classList.remove('hidden');renderCabin();$('cabBody').scrollTop=0;}
function closePanel(){if(state!=='cabin')return;$('cabin').classList.add('hidden');$('hud').classList.remove('busy');state='room';}
// redraw the open panel, and the things standing in the room
function renderCabin(){
  const P=PANELS[cabinTab],B=$('cabBody');
  $('cabTitle').textContent=P.t;$('cabSub').textContent=`${cabinWhen()} · ${SEASON_LABEL[cabinSeason()]}`;
  $('cabCoins').textContent=S.coins;$('cabKnow').textContent=S.total;
  B.innerHTML=P.body();fillIcons(B);$('cabVesna').innerHTML=vesnaLine();
  refreshRoom();
}
function freshTag(it){const d=daysLeft(it);if(d===Infinity)return'<span class="fr ok">keeps for good</span>';
  return d<=1?'<span class="fr bad">goes bad tomorrow</span>':`<span class="fr ${d<=2?'mid':'ok'}">keeps ${d} more days</span>`;}
function freshBar(it){const f=freshOf(it);return`<div class="fbar"><i style="width:${Math.round(f*100)}%;background:${f>.8?'#5f9a35':f>.6?'#d9a23a':'#c0562d'}"></i></div>`;}
function itemCard(g,act){return`<div class="ccard"><img data-icon="${g.k}" alt=""><div class="cc"><b>${esc(itemName(g.k))}</b><small>${isRaw(g.k)?'fresh mushroom':PRESERVE.has(RECI[g.k].kind)?'preserve':'cooked dish'} · ×${g.items.length}</small>${freshBar(g.items[0])}${freshTag(g.items[0])}${g.fl?'<small class="fr bad">in the crate on the floor</small>':''}<small>worth about ${priceOf(g.items[0])} coins each</small>${act||''}</div></div>`;}
const canChill=g=>shelfOf(g.k)!==Infinity;
function renderPantry(){
  const G=pantryGroups().filter(g=>!g.fr),inF=S.pantry.filter(it=>it.fr).length,cap=homeL('shelf').slots,n=S.pantry.length-inF;
  const head=`<div class="khead">Fresh mushrooms and dishes lose value every day on the shelf. The fridge slows that down, and dried or salted mushrooms keep for good.${inF?` <b>${inF} more in the fridge.</b>`:''}</div><div class="owe ${n>cap?'warn':''}"><div><b>Shelf space: ${Math.min(n,cap)} of ${cap}</b><small>${n>cap?`${n-cap} did not fit and stand${n-cap===1?'s':''} in a crate on the floor. Fresh food there goes bad twice as fast.`:'What does not fit goes into a crate on the floor and goes bad faster.'}</small></div></div>`+upCard('shelf');
  if(!G.length)return head+`<div class="empty"><b>The shelves are empty.</b><br>Edible mushrooms you sort into the Edible basket, and that Vesna approves, come home with you.</div>`;
  return head+`<div class="cgrid">`+G.map(g=>itemCard(g,canChill(g)?`<button class="sec sm" data-chill="${g.key}" ${inF>=homeL('fridge').slots?'disabled':''}>Put in the fridge</button>`:'')).join('')+`</div>`;
}
function ingChips(r){return Object.entries(r.ing).map(([k,n])=>{const have=haveCount(r,k),ok=have>=n;
  const label=k==='any'?'any edible mushroom':isRaw(k)?(S.known[k]?SPI[k].name:'unknown species'):RECI[k].name;
  const img=k==='any'?'':`<img data-icon="${k}" alt="">`;
  return`<span class="ing ${ok?'ok':''}">${img}${n}× ${esc(label)} <em>${Math.min(have,n)}/${n}</em></span>`;}).join('');}
function renderKitchen(){
  const L=RECIPES.filter(r=>r.kind!=='dried'),R=L.map(r=>({r,un:recipeUnlocked(r),pk:recipeUnlocked(r)?recipePicks(r):null}));
  R.sort((a,b)=>(!!b.pk-!!a.pk)||(b.un-a.un)||(b.r.val-a.r.val));
  const done=L.filter(r=>S.cooked[r.id]).length;
  return renderWood()+upCard('stove')+`<div class="khead">Recipe book: <b>${done} of ${L.length}</b> mastered. The first time you make a dish you gain ${FIRST_COOK_KNOW} knowledge. Fresher mushrooms make dishes worth more.</div><div class="rlist">`+
  R.map(({r,un,pk})=>{
    if(!un)return`<div class="rcard locked"><div class="ricon lockic">?</div><div class="cc"><b>Unknown recipe</b><small>${esc(r.origin)}</small><small>${esc(lockHint(r))}</small></div></div>`;
    const est=pk?Math.round(r.val*(needsFire(r)?1+homeL('stove').bonus:1)*pk.reduce((a,it)=>a+freshOf(it)*(it.q||1),0)/pk.length):r.val;
    return`<div class="rcard ${pk?'can':''}"><img class="ricon" data-icon="${r.id}" alt=""><div class="cc"><b>${esc(r.name)}${S.cooked[r.id]?' <span class="star" title="Mastered">★</span>':''}</b><small>${esc(r.origin)}${r.local?` · <i>${esc(r.local)}</i>`:''}${PRESERVE.has(r.kind)?' · keeps for good':needsFire(r)?(S.ember>0?' · the fire is still hot':' · burns 1 log'):''}</small>${r.note?`<small>${esc(r.note)}</small>`:''}<div class="ings">${ingChips(r)}</div></div>
      <div class="ract"><span class="val">${est}<small> coins</small></span><button class="prim sm" data-cook="${r.id}" ${pk&&(!needsFire(r)||canFire())?'':'disabled'}>${PRESERVE.has(r.kind)?'Preserve':'Cook'}</button></div></div>`;}).join('')+`</div>`;
}
function renderMarket(){
  const G=pantryGroups(),f=featured();
  const feat=`<div class="feat"><b>${esc(buyerToday())}</b> pays 50% more today for <b>${esc(itemName(f))}</b>.</div>`;
  const earned=S.earned?`<div class="khead">Sold today: <b>${S.earned} coins</b>. Prices drop when you sell a lot of the same thing, and recover over the next days.</div>`:`<div class="khead">Prices drop when you sell a lot of the same thing, and recover over the next days.</div>`;
  if(!G.length)return feat+earned+`<div class="empty">Nothing to sell yet. Bring edible mushrooms home, or cook them first: dishes sell for more.</div>`;
  return feat+earned+`<div class="mlist">`+G.map(g=>{const it=g.items[0],p=priceOf(it),base=itemBase(g.k),pr=S.mkt[g.k]||0;
    const trend=f===g.k?'<span class="tr up">demand +50%</span>':pr>.5?'<span class="tr dn">price falling</span>':'';
    const key=g.key;
    return`<div class="mrow"><img data-icon="${g.k}" alt=""><div class="cc"><b>${esc(itemName(g.k))} <small>×${g.items.length}${g.fr?' · in the fridge':''}</small></b>${freshTag(it)} ${trend}</div><div class="mp">${p}<small> each</small></div>
      <button class="sec sm" data-sell="${key}">Sell 1</button>${g.items.length>1?`<button class="prim sm" data-sellall="${key}">Sell all</button>`:''}</div>`;}).join('')+`</div>`;
}
function vesnaLine(){
  if(cabinMode==='morning'&&isMerchantDay())return'<b>Vesna:</b> The travelling merchant has parked his cart by the cabin. Look at the workbench before he leaves tonight.';
  if(cabinMode==='evening'&&isMerchantDay())return'<b>Vesna:</b> The travelling merchant comes tomorrow morning. Save your coins if you have earned his premium gear.';
  if(S.knifeUses>=gS('knife').life)return'<b>Vesna:</b> Your knife is dull. It tears the stems and damages mushrooms. Sharpen it at the workbench.';
  if(S.power.off)return'<b>Vesna:</b> They cut the power. Pay the bill at the meter by the door, or the fridge is just a cupboard.';
  const bad=S.pantry.filter(it=>daysLeft(it)<=1).length;
  if(!S.known||!Object.keys(S.known).length)return'<b>Vesna:</b> Welcome to the cabin. Go into the forest, bring back what you find, and I will check every mushroom with you tonight.';
  if(cabinMode==='morning'&&bad)return`<b>Vesna:</b> ${bad} item${bad>1?'s':''} in the pantry will not last another night. Cook, dry or sell ${bad>1?'them':'it'} today.`;
  if(cabinMode==='evening'&&S.pantry.some(it=>isRaw(it.k)))return'<b>Vesna:</b> Fresh mushrooms do not keep. Cook what you can, dry the porcini, and sell the rest while it is good.';
  return'<b>Vesna:</b> A good forager knows a few mushrooms very well. Learn one look-alike pair at a time.';
}
$('cabBody').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;const d=b.dataset;
  if(d.cook)cook(d.cook);else if(d.sell)sell(d.sell,false);else if(d.sellall)sell(d.sellall,true);
  else if(d.buy)buyGear(d.buy);else if(d.sharpen)sharpen();else if(d.photo)sellPhoto(+d.photo);else homeAction(d);});
$('cabGo').onclick=closePanel;
$('cabJournal').onclick=()=>openJournal(true);
