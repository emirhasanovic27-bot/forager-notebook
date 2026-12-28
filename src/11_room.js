// ---- The cabin interior: a room you walk around in. Each thing in it is a station that opens a panel (07, 08, 10). ----
const ROOM={x:3.6,z:2.9,h:2.4,ridge:3.75,eye:1.6};
let rHost=null;// group that rAdd puts things into while a piece of furniture is built
let inRoom=false,station=null,stationKey='',bobR=0,roomFocus=null;
const roomScene=new THREE.Scene(),R3={};// R3: parts that change with the time of day and the save
// x,z,y: where it is; prompt: what E does. panel ids live in PANELS (07_cabin.js).
const STATIONS=[
  {id:'door',x:0,z:-2.85,y:1.2,prompt:()=>cabinMode==='morning'?'Head into the forest':'Look outside',use:useDoor},
  {id:'power',x:-.98,z:-2.85,y:1.5,prompt:()=>S.power.off?'Pay the bill: power is cut':'Read the electricity meter'},
  {id:'market',x:-2.25,z:-2.5,y:.7,prompt:()=>'Sell at the market'},
  {id:'kitchen',x:-3.15,z:-.6,y:.95,prompt:()=>'Cook on the stove'},
  {id:'dry',x:-3.15,z:.95,y:1.35,prompt:()=>'Dry mushrooms'},
  {id:'fridge',x:-3.2,z:2.35,y:.95,prompt:()=>'Open the fridge'},
  {id:'pantry',x:-1.75,z:2.6,y:1.1,prompt:()=>'Look at the pantry shelves'},
  {id:'bed',x:2.3,z:2.4,y:.5,prompt:()=>cabinMode==='evening'?'Sleep until morning':'Make the bed',use:useBed},
  {id:'album',x:3.1,z:.2,y:.85,prompt:()=>'Open the photo album'},
  {id:'gear',x:2.1,z:-2.55,y:.95,prompt:()=>'Use the workbench'},
];
// what you cannot walk through: x0,x1,z0,z1
const SOLID=[[-2.85,-1.65,-2.9,-2.2],[-3.6,-2.85,-1.95,-1.2],[-3.6,-2.7,-1.1,-.1],[-3.6,-2.95,.3,1.6],[-3.6,-2.85,2,2.75],[-2.5,-1,2.3,2.9],[1.25,3.35,1.95,2.9],[2.88,3.6,-.42,.82],[2.35,2.9,-.05,.45],[1.42,2.78,-2.9,-2.28],[.88,1.22,1.58,1.92]];

const SOLID0=SOLID.length;// upgrades add more

// ---------- Building ----------
// box with texture coordinates in metres, so planks keep their size on every piece
function mBox(w,h,d,x,y,z){const g=new THREE.BoxGeometry(w,h,d);g.translate(x,y,z);return mUV(g);}
function mUV(g){const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv;
  for(let i=0;i<p.count;i++){const ax=Math.abs(n.getX(i)),ay=Math.abs(n.getY(i));const X=p.getX(i),Y=p.getY(i),Z=p.getZ(i);
    if(ax>.7)uv.setXY(i,Z,Y);else if(ay>.6)uv.setXY(i,X,Z);else uv.setXY(i,X,Y);}return g;}
function roomMat(name,size,o={}){const T=ASSET.tex,f=k=>{const t=T[`${name}_${k}`].clone();t.repeat.set(1/size,1/size);t.needsUpdate=true;return t;};
  const arm=f('arm');return new THREE.MeshStandardMaterial({map:f('diff'),normalMap:f('nor'),roughnessMap:arm,roughness:1,metalness:0,...o});}
function rAdd(geo,mat,x=0,y=0,z=0,ry=0,shadow=true){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.y=ry;m.castShadow=shadow;m.receiveShadow=true;(rHost||roomScene).add(m);return m;}
function rGroup(fn,x=0,y=0,z=0){const g=new THREE.Group(),old=rHost;g.position.set(x,y,z);rHost=g;fn();rHost=old;(old||roomScene).add(g);return g;}
function rModel(id,x,y,z,ry=0,s=1){const g=ASSET.models[id];g.position.set(x,y,z);g.rotation.y=ry;g.scale.setScalar(s);g.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;}});roomScene.add(g);return g;}
function rCanvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return{c,g:c.getContext('2d'),t};}
// wall pieces around one opening [u0,u1,v0,v1]; axis x or z, at position p
function wallParts(axis,p,L,H,hole){const out=[],T=.2,put=(u0,u1,v0,v1)=>{if(u1-u0<.001||v1-v0<.001)return;const w=u1-u0,h=v1-v0,cu=(u0+u1)/2,cv=(v0+v1)/2;
    out.push(axis==='x'?mBox(w,h,T,cu,cv,p):mBox(T,h,w,p,cv,cu));};
  if(!hole)put(-L,L,0,H);else{const[a,b,c,d]=hole;put(-L,a,0,H);put(b,L,0,H);put(a,b,0,c);put(a,b,d,H);}return out;}

function buildRoom(){
  const X=ROOM.x,Z=ROOM.z,H=ROOM.h,wall=roomMat('room_wall',2.1,{color:0xd8c4ac}),floor=roomMat('room_floor',2,{color:0xc9b39a}),ceil=roomMat('room_ceil',1.6,{color:0xf0dcc6}),stone=roomMat('room_stone',1.7,{color:0xd6ccc2});
  ceil.color.setRGB(1.9,1.55,1.25);const beam=roomMat('room_ceil',1.6),iron=new THREE.MeshStandardMaterial({color:0x1d1c1b,roughness:.55,metalness:.6}),steel=new THREE.MeshStandardMaterial({color:0xb9bcc0,roughness:.3,metalness:.9});
  beam.color.setRGB(2.1,1.35,.85);Object.assign(R3,{beam,iron,steel});
  // shell
  rAdd(mBox(X*2+.4,.1,Z*2+.4,0,-.05,0),floor);
  const F=[1.55,2.65,1.2,2.02],S1=[-.4,.8,1.12,2];// window openings: front wall, right wall
  const walls=[...wallParts('x',-Z-.1,X+.2,H,F),...wallParts('x',Z+.1,X+.2,H),...wallParts('z',-X-.1,Z,H),...wallParts('z',X+.1,Z,H,S1)];
  rAdd(BGU.mergeGeometries(walls),wall);
  const tri=new THREE.Shape([new THREE.Vector2(-X-.2,0),new THREE.Vector2(X+.2,0),new THREE.Vector2(0,ROOM.ridge-H+.05)]);
  for(const s of[-1,1]){const g=new THREE.ExtrudeGeometry(tri,{depth:.2,bevelEnabled:false});g.translate(0,H,s<0?-Z-.2:Z);rAdd(mUV(g),wall);}
  {const rise=ROOM.ridge-H,run=X+.2,RL=Math.hypot(run,rise)+.1,a=Math.atan2(rise,run);
   for(const s of[-1,1]){const g=new THREE.BoxGeometry(RL,.12,Z*2+.5);const uv=g.attributes.uv,p=g.attributes.position;for(let i=0;i<p.count;i++)uv.setXY(i,p.getZ(i),p.getX(i));
     const m=rAdd(g,ceil,s*run/2,H+rise/2+.05,0);m.rotation.z=-s*a;}}
  // tie beams, ridge beam, skirting and corner posts
  const bp=[mBox(.16,.2,Z*2,0,ROOM.ridge-.18,0)];for(const z of[-1.6,0,1.6])bp.push(mBox(X*2,.17,.15,0,H-.02,z));
  for(const[x,z]of[[-X,-Z],[X,-Z],[-X,Z],[X,Z]])bp.push(mBox(.16,H,.16,x*.985,H/2,z*.98));
  bp.push(mBox(X*2,.1,.03,0,.05,Z-.01),mBox(.03,.1,Z*2,X-.01,.05,0),mBox(X-.6,.1,.03,-(X+.6)/2,.05,-Z+.01),mBox(X-.6,.1,.03,(X+.6)/2,.05,-Z+.01));
  rAdd(BGU.mergeGeometries(bp),beam);
  // windows: the forest view hangs a little behind the opening, so it shifts as you walk
  const mkView=()=>new THREE.WebGLRenderTarget(960,720,{type:THREE.HalfFloatType,samples:4});
  R3.viewF=mkView();R3.viewS=mkView();
  const win=(axis,p,h,rt)=>{const[u0,u1,v0,v1]=h,cu=(u0+u1)/2,cv=(v0+v1)/2,w=u1-u0,hh=v1-v0,fr=[];
    const q=(u,v,a,b,d=.07,o=0)=>fr.push(axis==='x'?mBox(a,b,d,u,v,p+o):mBox(d,b,a,p-o,v,u));
    q(cu,v1+.04,w+.2,.09,.26);q(cu,v0-.03,w+.26,.06,.36,.05);q(u0-.04,cv,.09,hh+.1,.26);q(u1+.04,cv,.09,hh+.1,.26);q(cu,cv,.035,hh,.05,-.02);q(cu,cv,w,.035,.05,-.02);
    rAdd(BGU.mergeGeometries(fr),beam);
    const v=new THREE.Mesh(new THREE.PlaneGeometry(2.8,2.1),new THREE.MeshBasicMaterial({map:rt.texture,color:new THREE.Color(1.7,1.7,1.7)}));(R3.viewM=R3.viewM||[]).push(v.material);v.position.set(axis==='x'?cu:p+.75,cv,axis==='x'?p-.75:cu);v.rotation.y=axis==='x'?0:-Math.PI/2;roomScene.add(v);
    const gl=new THREE.Mesh(new THREE.PlaneGeometry(w,hh),new THREE.MeshStandardMaterial({color:0xffffff,transparent:true,opacity:.07,roughness:.05,metalness:0,envMapIntensity:2}));gl.position.set(axis==='x'?cu:p+.02,cv,axis==='x'?p-.02:cu);gl.rotation.y=v.rotation.y;roomScene.add(gl);};
  win('x',-Z-.1,F,R3.viewF);win('z',X+.1,S1,R3.viewS);
  // curtains on both windows
  const linen=new THREE.MeshStandardMaterial({color:0xb5473a,roughness:.95,side:THREE.DoubleSide});
  const curtain=(w,h)=>{const g=new THREE.PlaneGeometry(w,h,24,6),p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i);p.setZ(i,Math.sin(x/w*22)*.022*(1.1-y/h*.5));}g.computeVertexNormals();return g;};
  for(const s of[-1,1]){rAdd(curtain(.3,1.05),linen,2.1+s*.66,1.63,-Z+.07);rAdd(curtain(.3,1.1),linen,X-.07,1.58,.2+s*.72,-Math.PI/2);}
  for(const[x,z,r]of[[2.1,-Z+.08,0],[X-.08,.2,1]]){const rod=rAdd(new THREE.CylinderGeometry(.012,.012,1.85,8),iron,x,2.17,z);rod.rotation.set(r?Math.PI/2:0,0,r?0:Math.PI/2);}

  // front door
  {const g=[mBox(1.02,2.04,.07,0,1.02,-Z+.02)];const d=rAdd(BGU.mergeGeometries(g),roomMat('room_wall',1.5,{color:0x9c7455}));d.material.map.rotation=d.material.normalMap.rotation=d.material.roughnessMap.rotation=Math.PI/2;
   rAdd(BGU.mergeGeometries([mBox(.1,2.14,.14,-.56,1.07,-Z+.03),mBox(.1,2.14,.14,.56,1.07,-Z+.03),mBox(1.22,.12,.15,0,2.1,-Z+.03),mBox(.9,.12,.03,0,.45,-Z+.07),mBox(.9,.12,.03,0,1.6,-Z+.07)]),beam);
   rAdd(new THREE.BoxGeometry(.035,.2,.02),iron,.4,1.05,-Z+.075);const h=rAdd(new THREE.CylinderGeometry(.011,.011,.13,10),steel,.36,1.08,-Z+.12);h.rotation.z=Math.PI/2;
   for(const y of[.45,1.6])rAdd(new THREE.BoxGeometry(.5,.04,.012),iron,-.25,y,-Z+.092);
   const mat=canvasTex('doormat',256,160,(g,w,h)=>{const r=rng(3);g.fillStyle='#6d5437';g.fillRect(0,0,w,h);for(let i=0;i<5000;i++){g.fillStyle=r()<.5?'rgba(40,26,12,.35)':'rgba(190,150,100,.3)';g.fillRect(r()*w,r()*h,1.5,5);}g.strokeStyle='#33241a';g.lineWidth=8;g.strokeRect(10,10,w-20,h-20);});
   rAdd(new THREE.BoxGeometry(.9,.02,.55),new THREE.MeshStandardMaterial({map:mat,roughness:1}),0,.01,-2.35);}
  // rug
  {const t=canvasTex('rug',768,512,(g,w,h)=>{const r=rng(8);g.fillStyle='#7c2a22';g.fillRect(0,0,w,h);const band=(m,c,l)=>{g.strokeStyle=c;g.lineWidth=l;g.strokeRect(m,m,w-2*m,h-2*m);};band(14,'#e2cfa2',10);band(40,'#23364a',26);band(66,'#e2cfa2',6);
     const dia=(x,y,s,c)=>{g.fillStyle=c;g.beginPath();g.moveTo(x,y-s);g.lineTo(x+s*.8,y);g.lineTo(x,y+s);g.lineTo(x-s*.8,y);g.fill();};
     for(let x=0;x<3;x++){dia(w/2+(x-1)*185,h/2,125,'#23364a');dia(w/2+(x-1)*185,h/2,95,'#e2cfa2');dia(w/2+(x-1)*185,h/2,72,'#a8482e');dia(w/2+(x-1)*185,h/2,34,'#e0a94a');}
     for(let x=70;x<w-40;x+=36){dia(x,40,9,'#e0a94a');dia(x,h-40,9,'#e0a94a');}
     for(let y=0;y<h;y+=3){g.fillStyle=`rgba(0,0,0,${.05+r()*.12})`;g.fillRect(0,y,w,1);}for(let i=0;i<9000;i++){g.fillStyle=r()<.5?'rgba(255,240,210,.07)':'rgba(0,0,0,.1)';g.fillRect(r()*w,r()*h,3,1);}});
   rAdd(new THREE.BoxGeometry(2.7,.018,1.8),new THREE.MeshStandardMaterial({map:t,roughness:1}),.1,.009,.15);}

  // furniture
  {const a=rModel('wooden_bookshelf_worn',-1.75,0,Z-.3,Math.PI);R3.case2=a.clone();R3.case2.position.x=-.33;roomScene.add(R3.case2);}
  buildLarder();
  rModel('vintage_day_bed',2.35,0,Z-.42,Math.PI);
  rModel('wooden_table_02',X-.38,0,.2,-Math.PI/2);
  rModel('painted_wooden_chair_01',2.62,0,.2,Math.PI/2-.25);
  rModel('WoodenTable_03',2.1,0,-Z+.31,0);
  rModel('painted_wooden_cabinet',-X+.33,0,.95,Math.PI/2);
  rModel('wooden_crate_02',-2.25,0,-Z+.4,Math.PI/2);
  rModel('wicker_basket_01',-2.1,.455,-Z+.4,.2);
  rModel('wooden_stool_01',1.05,0,1.75,.4);
  // bench tools: vice, axe and saw on the wall
  rModel('bench_vice_01',2.55,.92,-Z+.42,0);
  {const a=rModel('wooden_axe',1.22,1.75,-Z+.05,0);a.rotation.set(0,Math.PI/2,Math.PI);}
  {const a=rModel('handsaw_wood',3.0,1.62,-Z+.05,0);a.rotation.set(-Math.PI/2,0,0);}
  // clock: hands show morning or evening
  {const c=rModel('wall_clock',0,2.32,-Z+.02,0,.9);for(const n of['wall_clock_hours_hand','wall_clock_minute_hand','wall_clock_second_hand']){const o=c.getObjectByName(n);if(o)o.visible=false;}
   const black=new THREE.MeshBasicMaterial({color:0x15120f});[R3.hourHand,R3.minHand]=[[.062,.011],[.095,.007]].map(([l,w],i)=>rAdd(new THREE.BoxGeometry(w,l,.003).translate(0,l*.42,0),black,0,2.32,-Z+.05+i*.004,0,false));}
  buildStove(stone);R3.fridgeG=rGroup(buildFridge,-ROOM.x+.38,0,2.35);buildDryer();buildMeter();buildDesk();buildBoard();
  // lamps
  R3.lampModel=rModel('hanging_industrial_lamp',.1,ROOM.ridge-.25,.15,0,1);
  R3.bulb=rAdd(new THREE.SphereGeometry(.05,16,12),new THREE.MeshStandardMaterial({color:0x000000,emissive:0xffcf90,emissiveIntensity:0}),.1,ROOM.ridge-1.47,.15,0,false);
  R3.oil=rModel('vintage_oil_lamp',X-.25,.8,.62,0,.62);
  R3.oilFlame=rAdd(new THREE.SphereGeometry(.018,10,10),new THREE.MeshStandardMaterial({color:0,emissive:0xffa040,emissiveIntensity:0}),X-.25,1.1,.62,0,false);R3.oilFlame.scale.y=2;

  // light
  R3.sun=new THREE.DirectionalLight(0xffe2b8,0);R3.sun.position.set(9,5.2,-2.2);R3.sun.target.position.set(0,0,.6);R3.sun.castShadow=true;R3.sun.shadow.mapSize.set(2048,2048);Object.assign(R3.sun.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:1,far:18});R3.sun.shadow.bias=-.0006;R3.sun.shadow.normalBias=.02;
  R3.hemi=new THREE.HemisphereLight(0xdfe8f0,0x6a4a30,.5);
  R3.lamp=new THREE.PointLight(0xffb765,0,12,1.7);R3.lamp.position.set(.1,ROOM.ridge-1.6,.15);R3.lamp.castShadow=true;R3.lamp.shadow.mapSize.set(1024,1024);R3.lamp.shadow.bias=-.002;R3.lamp.shadow.normalBias=.03;R3.lamp.shadow.radius=4;
  R3.fire=new THREE.PointLight(0xff7a30,0,5,1.8);R3.fire.position.set(-2.35,.5,-.6);
  R3.oilL=new THREE.PointLight(0xff9a48,0,7,1.6);R3.oilL.position.set(X-.45,1.2,.62);
  R3.wF=new THREE.PointLight(0xcfe0f0,0,7,1.5);R3.wF.position.set(2.1,1.9,-Z-.8);R3.wS=R3.wF.clone();R3.wS.position.set(X+.8,1.9,.2);
  roomScene.add(R3.sun,R3.sun.target,R3.hemi,R3.lamp,R3.fire,R3.oilL,R3.wF,R3.wS);
  R3.items=new THREE.Group();roomScene.add(R3.items);
  // steam over the pot, dust in the light
  const st=canvasTex('smoke',64,64,()=>{});R3.steam=[...Array(10)].map((_,i)=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:st,transparent:true,depthWrite:false,opacity:0}));s.userData.t=i/10;roomScene.add(s);return s;});
  {const n=160,p=new Float32Array(n*3);for(let i=0;i<n;i++)p.set([(Math.random()-.5)*6,.3+Math.random()*2.2,(Math.random()-.5)*5],i*3);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));
   R3.dust=new THREE.Points(g,new THREE.PointsMaterial({map:texCache.mote,size:.014,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,color:0xffe6bb,opacity:.4}));roomScene.add(R3.dust);}
  // a soft marker over each station
  for(const s of STATIONS){const m=new THREE.Sprite(sparkMat.clone());m.material.depthTest=false;m.scale.setScalar(.13);m.position.set(s.x,s.y+.35,s.z);s.mark=m;roomScene.add(m);}
}

function buildStove(stone){
  const X=-ROOM.x,z=-.6,{iron,steel}=R3;
  rAdd(BGU.mergeGeometries([mBox(.09,2.2,1.5,X+.045,1.1,z)]),stone);rAdd(mBox(1.15,.06,1.35,X+.6,.03,z),stone);
  const cast=new THREE.MeshStandardMaterial({color:0x24211f,roughness:.62,metalness:.45}),body=cast.clone(),x=X+.45;R3.stoveBody=body;
  const b=[new THREE.BoxGeometry(.62,.62,.92).translate(x,.47,z),new THREE.BoxGeometry(.7,.045,1).translate(x,.8,z)];
  for(const[dx,dz]of[[-.25,-.4],[.25,-.4],[-.25,.4],[.25,.4]])b.push(new THREE.CylinderGeometry(.03,.022,.12,10).toNonIndexed().translate(x+dx,.11,z+dz));
  rAdd(BGU.mergeGeometries(b.map(g=>g.index?g.toNonIndexed():g)),body);
  const fx=x+.315;// front face
  for(const[dz,dy,h,w]of[[-.21,.52,.36,.36],[.23,.47,.46,.4]]){rAdd(new THREE.BoxGeometry(.025,h,w),new THREE.MeshStandardMaterial({color:0x2f2b28,roughness:.5,metalness:.5}),fx,dy,z+dz);
    const hd=rAdd(new THREE.CylinderGeometry(.009,.009,.13,8),steel,fx+.045,dy+h*.3,z+dz);hd.rotation.x=Math.PI/2;}
  // glowing slots in the firebox door
  R3.glow=new THREE.MeshStandardMaterial({color:0x050200,emissive:0xff5a14,emissiveIntensity:0});
  for(let i=0;i<4;i++)rAdd(new THREE.BoxGeometry(.006,.024,.22),R3.glow,fx+.015,.43+i*.05,z-.21,0,false);
  for(const[dx,dz]of[[.02,-.24],[.02,.24]]){const r=rAdd(new THREE.CylinderGeometry(.15,.15,.012,28),iron,x+dx,.828,z+dz);r.receiveShadow=true;}
  const brass=new THREE.MeshStandardMaterial({color:0xc9a050,roughness:.28,metalness:.9});
  // level 1: brass rail and a warming shelf with bowls
  R3.stove1=rGroup(()=>{const rail=rAdd(new THREE.CylinderGeometry(.012,.012,.98,12),brass,fx+.1,.8,z);rail.rotation.x=Math.PI/2;for(const s of[-.42,.42])rAdd(new THREE.BoxGeometry(.09,.02,.02),brass,fx+.055,.8,z+s);
    rAdd(new THREE.BoxGeometry(.27,.03,1.02),body,X+.24,1.42,z);for(const s of[-.49,.49]){rAdd(new THREE.BoxGeometry(.025,.62,.025),brass,X+.13,1.12,z+s);const e=rAdd(new THREE.CylinderGeometry(.008,.008,1.0,8),brass,X+.36,1.47,z);e.rotation.x=Math.PI/2;}
    for(const[dz,c]of[[-.36,0xe9e1cc],[.2,0x9c4a32],[.36,0x3f6a72]])rAdd(new THREE.CylinderGeometry(.075,.045,.07,24),new THREE.MeshStandardMaterial({color:c,roughness:.3}),X+.24,1.47,z+dz);});
  // level 2: tiled masonry around the range
  R3.stove2=rGroup(()=>{const t=canvasTex('stovetile',512,512,(g,w)=>{const r=rng(12),n=4,s=w/n;g.fillStyle='#b9ae98';g.fillRect(0,0,w,w);for(let i=0;i<n;i++)for(let j=0;j<n;j++){const x0=i*s+4,y0=j*s+4,q=s-8,v=r()*14|0;g.fillStyle=`rgb(${236-v},${230-v},${212-v})`;g.fillRect(x0,y0,q,q);
      g.save();g.translate(x0+q/2,y0+q/2);g.strokeStyle=g.fillStyle='#2f5a86';g.lineWidth=4;for(let k=0;k<4;k++){g.rotate(Math.PI/2);g.beginPath();g.ellipse(0,-24,9,20,0,0,7);g.fill();g.beginPath();g.arc(q/2-4,q/2-4,20,Math.PI,Math.PI*1.5);g.stroke();}g.fillStyle='#c98a34';g.beginPath();g.arc(0,0,9,0,7);g.fill();g.restore();
      const hl=g.createLinearGradient(x0,y0,x0+q,y0+q);hl.addColorStop(0,'rgba(255,255,255,.28)');hl.addColorStop(.4,'rgba(255,255,255,0)');hl.addColorStop(1,'rgba(0,0,0,.1)');g.fillStyle=hl;g.fillRect(x0,y0,q,q);}});
    const tile=new THREE.MeshStandardMaterial({map:t.clone(),roughness:.22});tile.map.repeat.set(1.6,1.6);tile.map.needsUpdate=true;
    rAdd(BGU.mergeGeometries([mBox(.66,.94,.14,X+.42,.47,z-.58),mBox(.66,.94,.14,X+.42,.47,z+.58),mBox(.07,.72,1.3,X+.125,1.1,z)]),tile);
    rAdd(BGU.mergeGeometries([mBox(.72,.05,.19,X+.43,.965,z-.585),mBox(.72,.05,.19,X+.43,.965,z+.585),mBox(.2,.06,1.42,X+.18,1.75,z)]),R3.beam);});
  // flue: up and out through the roof
  rAdd(new THREE.CylinderGeometry(.075,.075,2.4,18),cast,x-.17,2,z);rAdd(new THREE.CylinderGeometry(.095,.095,.05,18),steel,x-.17,1.35,z);
  rModel('brass_pot_02',x+.02,.834,z-.24,.5);rModel('brass_pan_01',x+.02,.834,z+.24,Math.PI/2+.7);
  // broth in the pot
  const br=rAdd(new THREE.CircleGeometry(.125,24),new THREE.MeshStandardMaterial({color:0x9a6a34,roughness:.25}),x+.02,.905,z-.24);br.rotation.x=-Math.PI/2;
  // log basket: the logs you own
  const rack=[];for(const s of[-1,1])rack.push(mBox(.5,.05,.05,X+.4,.05,-1.55+s*.33),mBox(.04,.5,.04,X+.2,.28,-1.55+s*.33),mBox(.04,.5,.04,X+.6,.28,-1.55+s*.33));rAdd(BGU.mergeGeometries(rack),R3.beam);
  const bark=new THREE.MeshStandardMaterial({map:ASSET.tex.bark_oak_diff,normalMap:ASSET.tex.bark_oak_nor,color:0xc0a080,roughness:1}),cut=canvasTex('logend',64,64,(g)=>{g.fillStyle='#d8b482';g.fillRect(0,0,64,64);g.strokeStyle='rgba(120,75,35,.5)';for(let i=4;i<32;i+=4){g.beginPath();g.arc(32,32,i,0,7);g.stroke();}});
  const lg=new THREE.CylinderGeometry(.052,.056,.46,10);lg.rotateZ(Math.PI/2);R3.logs=[];
  const endM=new THREE.MeshStandardMaterial({map:cut,roughness:.9});
  let n=0;for(let row=0;row<4;row++)for(let i=0;i<5&&n<WOOD.max;i++,n++){const m=rAdd(lg,[bark,endM,endM],X+.4+(n*7%5-2)*.008,.125+row*.1,-1.55+(i-2)*.115+(row%2)*.02);m.rotation.x=n*1.7;R3.logs.push(m);}
}
function buildFridge(){
  const X=0,z=0,cream=new THREE.MeshStandardMaterial({color:0xcfe0d2,roughness:.28,metalness:.05}),inner=new THREE.MeshStandardMaterial({color:0xf2f4f2,roughness:.5});
  const slab=(w,h,d,r)=>{const s=new THREE.Shape(),a=w/2-r,b=h/2-r;s.absarc(a,b,r,0,Math.PI/2);s.absarc(-a,b,r,Math.PI/2,Math.PI);s.absarc(-a,-b,r,Math.PI,Math.PI*1.5);s.absarc(a,-b,r,Math.PI*1.5,Math.PI*2);
    const g=new THREE.ExtrudeGeometry(s,{depth:d-.03,bevelEnabled:true,bevelSize:.015,bevelThickness:.015,bevelSegments:3,curveSegments:8});g.translate(0,0,-(d-.03)/2);g.rotateY(Math.PI/2);return g;};
  // body is an open box: back, sides, top, bottom
  const P=[[.04,1.42,.6,-.27,.8,0],[.52,1.42,.05,0,.8,-.3],[.52,1.42,.05,0,.8,.3],[.52,.05,.6,0,1.49,0],[.52,.16,.6,0,.16,0]].map(([w,h,d,x,y,zz])=>new THREE.BoxGeometry(w,h,d).translate(X+x,y,z+zz));rAdd(BGU.mergeGeometries(P),cream);
  R3.fridgeIn=inner;rAdd(BGU.mergeGeometries([.5,.82,1.14].map(y=>new THREE.BoxGeometry(.46,.012,.55).translate(X,y,z))),new THREE.MeshStandardMaterial({color:0xd6e6ea,roughness:.2,transparent:true,opacity:.75}));
  rAdd(new THREE.BoxGeometry(.01,1.3,.54).translate(X-.24,.82,z),inner);
  for(const dz of[-.24,.24])rAdd(new THREE.CylinderGeometry(.025,.02,.09,10),R3.iron,X+.2,.045,z+dz);
  const door=new THREE.Group();door.position.set(X+.29,.8,z+.3);const d=new THREE.Mesh(slab(.62,1.42,.07,.06),cream);d.position.set(0,0,-.3);d.castShadow=d.receiveShadow=true;
  const hd=new THREE.Mesh(new THREE.CapsuleGeometry(.013,.26,4,10),R3.steel);hd.position.set(.06,.12,-.53);const badge=new THREE.Mesh(new THREE.BoxGeometry(.008,.03,.16),R3.steel);badge.position.set(.038,.52,-.3);door.add(d,hd,badge);rHost.add(door);R3.fridgeSkin=cream;R3.fridgeDoor=door;
  R3.fridgeL=new THREE.PointLight(0xe8f4ff,0,1.6,1.5);R3.fridgeL.position.set(X+.15,1.35,z);rHost.add(R3.fridgeL);
}
function buildLarder(){// level 2 of the pantry: two long wall shelves over the bed with stone crocks
  const z=ROOM.z;R3.larder=rGroup(()=>{const g=[];for(const y of[1.46,1.86]){g.push(mBox(2.05,.035,.27,2.35,y,z-.14));for(const x of[1.5,2.35,3.2])g.push(mBox(.04,.16,.2,x,y-.095,z-.11),mBox(.04,.03,.24,x,y-.03,z-.13));}rAdd(BGU.mergeGeometries(g),R3.beam);
    const crock=new THREE.MeshStandardMaterial({color:0xb9a88c,roughness:.45}),band=new THREE.MeshStandardMaterial({color:0x3f5f80,roughness:.45});
    for(const[x,s]of[[1.5,1],[1.74,.8]]){rAdd(new THREE.CylinderGeometry(.09*s,.08*s,.2*s,24),crock,x,1.88+.1*s,z-.14);rAdd(new THREE.CylinderGeometry(.0905*s,.089*s,.025*s,24),band,x,1.88+.14*s,z-.14);rAdd(new THREE.CylinderGeometry(.095*s,.095*s,.02*s,24),crock,x,1.88+.21*s,z-.14);}});
  // the crate for what does not fit
  R3.crate=rGroup(()=>{const g=[mBox(.56,.02,.4,0,.03,0)];for(let i=0;i<3;i++){const y=.07+i*.085;g.push(mBox(.56,.065,.018,0,y,-.2),mBox(.56,.065,.018,0,y,.2),mBox(.018,.065,.4,-.28,y,0),mBox(.018,.065,.4,.28,y,0));}rAdd(BGU.mergeGeometries(g),roomMat('room_wall',1.2,{color:0xd8b890}));},.8,0,z-.3);
}
// show the furniture that matches the levels you own
function fitRoom(){const h=S.home,f=h.fridge||0,s=h.stove||0,p=h.shelf||0,over=S.pantry.filter(it=>it.fl).length;
  R3.case2.visible=p>=1;R3.larder.visible=p>=2;R3.crate.visible=over>0;R3.stove1.visible=s>=1;R3.stove2.visible=s>=2;
  R3.stoveBody.color.set([0x24211f,0x2b4a3c,0x2b4a3c][s]);R3.stoveBody.metalness=s?.15:.45;R3.stoveBody.roughness=s?.25:.62;
  R3.fridgeG.scale.set(1,[1,1.2,1.25][f],[1,1,1.24][f]);R3.fridgeSkin.color.set([0xcfe0d2,0xb8443a,0x35566e][f]);
  SOLID.length=SOLID0;if(p>=1)SOLID.push([-1.08,.42,2.3,2.9]);if(over)SOLID.push([.5,1.1,2.38,2.9]);if(f===2)SOLID.push([-3.6,-2.85,1.94,2.76]);}
function buildDryer(){// a stack of round trays with a fan base, on the kitchen cabinet, and the string above it
  const x=-ROOM.x+.35,z=.6,y=1.18,cream=new THREE.MeshStandardMaterial({color:0xe9e2d0,roughness:.45}),tray=new THREE.MeshStandardMaterial({color:0xd8cfb8,roughness:.4,transparent:true,opacity:.82});
  rAdd(new THREE.CylinderGeometry(.17,.18,.09,32),cream,x,y+.045,z);for(let i=0;i<4;i++){rAdd(new THREE.CylinderGeometry(.165,.165,.04,32),tray,x,y+.115+i*.047,z);rAdd(new THREE.TorusGeometry(.166,.005,6,36).rotateX(Math.PI/2),cream,x,y+.137+i*.047,z,0,false);}
  rAdd(new THREE.CylinderGeometry(.16,.168,.03,32),cream,x,y+.31,z);rAdd(new THREE.CylinderGeometry(.03,.03,.02,16),R3.iron,x,y+.335,z);
  R3.led=new THREE.MeshStandardMaterial({color:0x111111,emissive:0x40ff70,emissiveIntensity:0});rAdd(new THREE.SphereGeometry(.009,8,8),R3.led,x+.178,y+.05,z,0,false);
  // cutting board and a jar of salt next to it
  rAdd(mBox(.24,.022,.36,x+.02,y+.011,1.12),R3.beam);
  const rope=new THREE.MeshStandardMaterial({color:0xc9b48a,roughness:1});R3.ropeY=2.02;
  const pts=[];for(let i=0;i<=16;i++){const t=i/16;pts.push(new THREE.Vector3(-ROOM.x+.42,ROOM.h-.2-Math.sin(t*Math.PI)*.13,.1+t*1.65));}
  R3.rope=new THREE.CatmullRomCurve3(pts);rAdd(new THREE.TubeGeometry(R3.rope,40,.006,6),rope,0,0,0);
  for(const p of[pts[0],pts[16]]){const m=rAdd(new THREE.CylinderGeometry(.008,.008,.44,6),R3.iron,-ROOM.x+.2,p.y,p.z);m.rotation.z=Math.PI/2;}
}
function buildMeter(){const x=-.98,z=-ROOM.z,box=new THREE.MeshStandardMaterial({color:0x6d757a,roughness:.5,metalness:.5});
  rAdd(new THREE.BoxGeometry(.34,.46,.12),box,x,1.5,z+.06);const c=rCanvas(256,352);R3.meter=c;rAdd(new THREE.PlaneGeometry(.29,.4),new THREE.MeshStandardMaterial({map:c.t,roughness:.35}),x,1.5,z+.122,0,false);
  R3.meterLed=new THREE.MeshStandardMaterial({color:0x100000,emissive:0x40ff70,emissiveIntensity:2});rAdd(new THREE.SphereGeometry(.012,10,10),R3.meterLed,x+.11,1.66,z+.125,0,false);
  const p=rAdd(new THREE.CylinderGeometry(.014,.014,.68,8),box,x,2.06,z+.04);p.castShadow=false;}
function buildDesk(){const x=ROOM.x-.42,z=.12,y=.8;
  // open album: a leather cover and two slightly curved page blocks with a canvas spread
  const leather=new THREE.MeshStandardMaterial({color:0x4a2416,roughness:.6}),pg=rCanvas(1024,512);R3.spread=pg;
  const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=-Math.PI/2+.06;const cov=new THREE.Mesh(new THREE.BoxGeometry(.62,.012,.36),leather);cov.position.y=.006;g.add(cov);
  const pgG=new THREE.PlaneGeometry(.58,.33,24,1);pgG.rotateX(-Math.PI/2);const p=pgG.attributes.position;for(let i=0;i<p.count;i++){const u=Math.abs(p.getX(i))/.29;p.setY(i,.014+.022*Math.sin(Math.min(1,u*1.15)*Math.PI*.75)*(u>.02?1:0));}pgG.computeVertexNormals();
  g.add(new THREE.Mesh(pgG,new THREE.MeshStandardMaterial({map:pg.t,roughness:.85})));g.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true;});roomScene.add(g);
  // the field journal and a pencil
  rAdd(new THREE.BoxGeometry(.17,.03,.23),new THREE.MeshStandardMaterial({color:0x2f5a38,roughness:.7}),x-.06,y+.016,z-.4,.3);rAdd(new THREE.BoxGeometry(.162,.024,.224),new THREE.MeshStandardMaterial({color:0xf0e6cc,roughness:.9}),x-.055,y+.016,z-.4,.3);
  {const m=rAdd(new THREE.CylinderGeometry(.004,.004,.16,6),new THREE.MeshStandardMaterial({color:0xe0a030}),x-.2,y+.005,z+.32);m.rotation.set(Math.PI/2,0,.5);}
  // three frames for your best photos on the wall above
  R3.frames=[[-1.05,1.72,.52,.4],[-1.72,1.5,.42,.33],[1.42,1.6,.44,.34]].map(([fz,fy,w,h])=>{const c=rCanvas(400,300);const X=ROOM.x;
    rAdd(BGU.mergeGeometries([mBox(.03,.035,w+.07,X-.015,fy+h/2+.017,fz),mBox(.03,.035,w+.07,X-.015,fy-h/2-.017,fz),mBox(.03,h,.035,X-.015,fy,fz-w/2-.017),mBox(.03,h,.035,X-.015,fy,fz+w/2+.017)]),R3.beam);
    const pl=rAdd(new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({map:c.t,roughness:.4}),X-.008,fy,fz,-Math.PI/2,false);return c;});
}
function buildBoard(){const c=rCanvas(512,384);R3.board=c;const x=-2.25,z=-ROOM.z;
  rAdd(new THREE.PlaneGeometry(.84,.62),new THREE.MeshStandardMaterial({map:c.t,roughness:.9}),x,1.5,z+.03,0,false);
  rAdd(BGU.mergeGeometries([mBox(.94,.05,.04,x,1.835,z+.03),mBox(.94,.05,.06,x,1.165,z+.035),mBox(.05,.7,.04,x-.445,1.5,z+.03),mBox(.05,.7,.04,x+.445,1.5,z+.03)]),R3.beam);}

// ---------- Contents: redrawn whenever the save changes ----------
const jarCache={};
function dishMesh(k){// a small 3D stand-in for a dish or preserve
  if(jarCache[k])return jarCache[k].clone();const r=RECI[k],g=new THREE.Group(),M=(c,o)=>new THREE.MeshStandardMaterial({color:c,roughness:.6,...o}),add=(geo,m,y)=>{const o=new THREE.Mesh(geo,m);o.position.y=y;o.castShadow=o.receiveShadow=true;g.add(o);return o;};
  if(r.kind==='plate'){add(new THREE.CylinderGeometry(.095,.055,.018,28),M(0xf2efe6,{roughness:.25}),.009);const s=add(new THREE.SphereGeometry(.07,20,8,0,7,0,1.5),M(r.sauce),.014);s.scale.y=.3;}
  else if(r.kind==='bowl'){add(new THREE.CylinderGeometry(.08,.045,.06,28,1,true),M(0x8a5a3a,{side:THREE.DoubleSide,roughness:.35}),.03);add(new THREE.CircleGeometry(.074,24).rotateX(-Math.PI/2),M(r.sauce,{roughness:.3}),.05);add(new THREE.CircleGeometry(.045,20).rotateX(-Math.PI/2),M(0x8a5a3a),.002);}
  else{const h=r.kind==='jar'?.15:.12,R=r.kind==='jar'?.052:.045;add(new THREE.CylinderGeometry(R*.9,R*.9,h*.8,20),M(r.sauce,{roughness:.8}),h*.42);
    add(new THREE.CylinderGeometry(R,R,h,24),new THREE.MeshPhysicalMaterial({color:0xffffff,transparent:true,opacity:.22,roughness:.05}),h/2).castShadow=false;add(new THREE.CylinderGeometry(R*1.03,R*1.03,.02,24),M(r.kind==='dried'?0xc9a868:0x9a2e22,{metalness:.2,roughness:.4}),h+.008);
    add(new THREE.CylinderGeometry(R*1.01,R*1.01,h*.38,20,1,true,-.8,1.6),M(0xf3e6c4),h*.45);}
  return(jarCache[k]=g).clone();
}
function itemMesh(k,i,size){if(!isRaw(k))return dishMesh(k);const m=buildMushroom(SPI[k],300+i*17,{single:true});m.scale.setScalar(size/(m.userData.size||.1));return m;}
let roomSig='';
function refreshRoom(){
  if(!inRoom)return;
  assignFloor();const sig=JSON.stringify([S.home,S.pantry.map(i=>[i.k,!!i.fr,!!i.fl]),S.rack,S.dryer,S.wood,S.power,S.day,cabinMode,S.known,S.mkt,albumList().map(a=>[a[0],a[1].st,a[1].day])]);if(sig===roomSig)return;roomSig=sig;
  fitRoom();const G=R3.items;G.clear();const r=rng(S.day*3+5);
  // pantry shelves, bottom boards hold preserves: 4 boards x 8 places
  const Y=[1.277,.96,1.663,.672,.392],shelf=S.pantry.filter(it=>!it.fr&&!it.fl).sort((a,b)=>isRaw(b.k)-isRaw(a.k)||(a.k<b.k?-1:1));
  // fill both bookcases evenly, then the wall shelves; with a full larder preserves go on the wall
  const lv=S.home.shelf||0,spots=[];for(const y of Y)for(const x0 of lv?[-2.32,-.9]:[-2.32])for(let i=0;i<8;i++)spots.push([x0+i*.163,y,ROOM.z-.36+(i%2)*.1]);
  const wall=[];if(lv>1)for(const y of[1.478,1.878])for(let i=0;i<11;i++){const x=1.5+i*.17;if(y>1.6&&i<3)continue;wall.push([x,y,ROOM.z-.15]);}
  shelf.forEach((it,i)=>{const p=(wall.length&&!isRaw(it.k)?wall.shift():spots.shift())||wall.shift();if(!p)return;const m=itemMesh(it.k,i,.13);m.position.set(...p);m.rotation.y=r()*6;G.add(m);});
  // fridge
  {const F=R3.fridgeG,g=F.position,s=F.scale;S.pantry.filter(it=>it.fr).slice(0,30).forEach((it,i)=>{const m=itemMesh(it.k,i+50,.1);m.position.set(g.x+.1-(i%10>4?.17:0),[1.146,.826,.506][Math.floor(i/10)]*s.y,g.z+(-.21+(i%5)*.105)*s.z);G.add(m);});}
  S.pantry.filter(it=>it.fl).slice(0,12).forEach((it,i)=>{const m=itemMesh(it.k,i+160,.12);m.position.set(.8-.19+(i%4)*.125,.05+(i>7?.07:0),ROOM.z-.43+(Math.floor(i/4)%2)*.2);m.rotation.set((i%3-1)*.4,i*2.1,(i%2-.5)*.5);G.add(m);});
  // string: mushrooms hang cap down, and shrink and darken as they dry
  S.rack.forEach((it,i)=>{const p=R3.rope.getPoint((i+1)/(RACK_SLOTS+1)),m=itemMesh(it.k,i+80,.13+.07*it.left/RACK_NIGHTS),s=new THREE.Mesh(new THREE.CylinderGeometry(.002,.002,.1,4),R3.beam);s.position.set(p.x,p.y-.05,p.z);m.rotation.set(Math.PI,i*1.4,0);m.position.set(p.x,p.y-.08,p.z);G.add(s,m);});
  // something of today's catch in the market basket and on the cutting board
  S.pantry.filter(it=>isRaw(it.k)).slice(0,5).forEach((it,i)=>{const m=itemMesh(it.k,i+120,.11);m.position.set(-2.22+(i%3)*.1,.475,-ROOM.z+.36+(i%2)*.09);m.rotation.set(.5,i*2,.3);G.add(m);});
  R3.logs.forEach((m,i)=>m.visible=i<S.wood);
  drawMeter();drawBoard();drawAlbum();applyRoomLight();
}
function drawMeter(){const{g,t}=R3.meter,p=S.power,due=p.bill+p.open;g.fillStyle='#e9e6da';g.fillRect(0,0,256,352);g.fillStyle='#222';g.fillRect(28,70,200,70);g.textAlign='center';g.fillStyle='#ffd88a';g.font='700 50px monospace';g.fillText(String(due).padStart(4,'0'),128,123);
  g.fillStyle='#333';g.font='700 21px Nunito Sans, sans-serif';g.fillText('ELECTRICITY',116,46);g.font='600 20px Nunito Sans, sans-serif';g.fillText('coins used',128,170);
  g.fillStyle='#cfcabb';g.beginPath();g.arc(128,250,58,0,7);g.fill();g.fillStyle='#8a867a';g.fillRect(70,246,116,8);g.fillStyle='#b0352a';g.fillRect(118,243,20,14);
  if(p.off||p.bill){g.save();g.translate(128,262);g.rotate(-.13);g.fillStyle=p.off?'#b0261e':'#fffbe8';g.fillRect(-104,-34,208,68);g.fillStyle=p.off?'#fff':'#a02018';g.font='800 30px Nunito Sans, sans-serif';g.fillText(p.off?'CUT OFF':'BILL DUE',0,11);g.restore();}
  t.needsUpdate=true;R3.meterLed.emissive.set(p.off?0xff2010:0x40ff70);}
function drawBoard(){const{g,t}=R3.board,f=featured();g.fillStyle='#27302b';g.fillRect(0,0,512,384);const r=rng(6);for(let i=0;i<90;i++){g.fillStyle=`rgba(255,255,255,${r()*.03})`;g.beginPath();g.ellipse(r()*512,r()*384,30+r()*70,8+r()*14,r()*3,0,7);g.fill();}
  g.textAlign='center';g.fillStyle='#f2ecd8';g.font='46px "Young Serif", Georgia, serif';g.fillText('Market today',256,74);g.fillStyle='#f0c060';g.font='32px "Young Serif", Georgia, serif';
  const nm=isRaw(f)&&!S.known[f]?'Something new':itemName(f).replace(/\s*\(.*\)/,'');let lines=[''];for(const w of nm.split(' ')){if(g.measureText(lines.at(-1)+w).width>420)lines.push('');lines[lines.length-1]+=w+' ';}lines.slice(0,2).forEach((l,i)=>g.fillText(l.trim(),256,150+i*42));
  g.fillStyle='#9fd08a';g.font='40px "Young Serif", Georgia, serif';g.fillText('pays +50%',256,258);g.fillStyle='#cfd4c4';g.font='24px "Nunito Sans", sans-serif';g.fillText(buyerToday()+' is buying',256,322);t.needsUpdate=true;}
const photoImg={};
function drawAlbum(){const L=albumList(),{g,t}=R3.spread;g.fillStyle='#efe4c8';g.fillRect(0,0,1024,512);g.fillStyle='rgba(90,60,30,.18)';g.fillRect(500,0,24,512);
  const draw=(ctx,tex,id,x,y,w,h,cover)=>{const p=ALBUM[id],src=p.img||thumb(id),im=photoImg[src]||(photoImg[src]=loadIconImg(src));im.then(i=>{if(!i)return;ctx.fillStyle='#dfe7d4';ctx.fillRect(x,y,w,h);if(p.img)ctx.drawImage(i,x,y,w,h);else ctx.drawImage(i,x+(w-h)/2,y,h,h);tex.needsUpdate=true;});};
  [[46,40],[270,130],[560,60],[786,190]].forEach(([x,y],i)=>{g.fillStyle='#fffdf4';g.fillRect(x-10,y-10,200,180);g.strokeStyle='rgba(80,50,20,.3)';g.strokeRect(x-10,y-10,200,180);if(L[i])draw(g,t,L[i][0],x,y,180,135);else{g.fillStyle='#ddd2b4';g.fillRect(x,y,180,135);}});
  g.fillStyle='rgba(60,40,20,.35)';for(const x of[60,570])for(let i=0;i<4;i++)g.fillRect(x,380+i*24,300-(i%3)*60,3);t.needsUpdate=true;
  R3.frames.forEach((c,i)=>{c.g.fillStyle='#d9cfb4';c.g.fillRect(0,0,400,300);if(L[i])draw(c.g,c.t,L[i][0],0,0,400,300);else{c.g.fillStyle='rgba(80,60,40,.45)';c.g.font='26px "Young Serif", Georgia, serif';c.g.textAlign='center';c.g.fillText('room for a photo',200,158);}c.t.needsUpdate=true;});}

// ---------- Light and the view outside ----------
function applyRoomLight(){
  const eve=cabinMode==='evening',w=cabinSky.w,on=powerOn(),lamp=on&&(eve||w!=='sunny');
  R3.lampOn=lamp?(eve?11:5):0;R3.oilOn=!on&&(eve||w!=='sunny')?(eve?7:3.5):0;R3.fireOn=S.wood>0?(eve?3.2:1.8):0;
  R3.sun.intensity=eve?0:w==='sunny'?2.1:0;R3.sun.castShadow=!eve&&w==='sunny';R3.lamp.castShadow=lamp&&QK!=='low';
  R3.hemi.intensity=eve?.16:w==='sunny'?1.8:1.35;R3.hemi.color.set(eve?0xffc890:0xfff0dc);
  const c=eve?0xff9a68:0xd4e4f2,k=eve?1.6:w==='sunny'?4.5:5;R3.wF.color.set(c);R3.wS.color.set(c);R3.wF.intensity=R3.wS.intensity=k;
  roomScene.environment=envMaps.sunny||null;roomScene.environmentIntensity=eve?.07:.22;
  R3.bulb.material.emissiveIntensity=lamp?14:0;R3.oilFlame.material.emissiveIntensity=R3.oilOn?9:0;R3.oilFlame.visible=!!R3.oilOn;R3.glow.emissiveIntensity=R3.fireOn?3:0;
  for(const m of R3.viewM)m.color.setRGB(...(eve?[.62,.4,.34]:[1.7,1.7,1.7]));
  R3.led.emissiveIntensity=on&&S.dryer.length?4:0;R3.dust.visible=!eve&&w==='sunny';
}
// Photograph the real forest from both windows, with today's weather and season.
function shootWindows(){
  const pos=camera.position.clone(),q=camera.quaternion.clone(),fov=camera.fov,asp=camera.aspect,fog=scene.fog;
  camera.fov=58;camera.aspect=4/3;camera.updateProjectionMatrix();findGroup.visible=false;rain.visible=leaves.visible=motes.visible=flies.visible=false;hands.visible=false;
  const mist=cabinSky.w==='fog'?.05:cabinSky.w==='rain'?.022:.0035;
  for(const[x,z,yaw,rt]of[[2.1,8,-.35,R3.viewF],[6.6,11.4,-1.35,R3.viewS]]){
    setSky(cabinSky.w,cabinSky.tt,x,z);updateFields(x,z,yaw,true);camera.position.set(x,heightAt(x,z)+1.7,z);camera.rotation.set(-.02,yaw,0,'YXZ');camera.updateMatrixWorld(true);sky.position.copy(camera.position);
    scene.fog=new THREE.FogExp2(ATM.fogCol.getHex(),mist);scene.fog.color.copy(ATM.fogCol);renderer.setRenderTarget(rt);renderer.render(scene,camera);}
  renderer.setRenderTarget(null);scene.fog=fog;findGroup.visible=true;camera.fov=fov;camera.aspect=asp;camera.updateProjectionMatrix();camera.position.copy(pos);camera.quaternion.copy(q);
}

// ---------- Coming and going ----------
function enterCabin(mode){
  cabinMode=mode;homeNotes=[];const notes=[];
  if(mode==='morning'){const bad=agePantry();cabinSky={w:rollWeather(S.day),tt:.12};
    if(bad.length)notes.push(`${bad.length===1?'One item':bad.length+' items'} went bad and went on the compost.`);
    notes.push(...homeNotes);}
  else cabinSky={w:day?day.weather:'sunny',tt:.985};
  const season=cabinSeason();paintGround(season);paintPlants(season);setTreeSeason(season);setEnv(cabinSky.w==='sunny'?'sunny':'overcast');
  inRoom=true;state='room';station=null;stationKey=null;showCart();
  Object.assign(player,mode==='morning'?{x:1.0,z:1.1,yaw:.95,pitch:-.08}:{x:0,z:-1.9,yaw:Math.PI+.35,pitch:-.08});
  $('hud').classList.remove('hidden','busy');$('hud').classList.add('room');$('cabin').classList.add('hidden');
  {const hr=mode==='morning'?7.5:19.25;R3.hourHand.rotation.z=-hr/12*Math.PI*2;R3.minHand.rotation.z=-(hr%1)*Math.PI*2;}
  shootWindows();roomSig='';refreshRoom();
  const n=$('rnote');n.innerHTML=`${notes.length?`<b>Overnight</b><ul>${notes.map(x=>`<li>${x}</li>`).join('')}</ul><hr style="border:0;border-top:1px solid #e0d8c2;margin:8px 0">`:''}${vesnaLine()}`;n.classList.remove('hidden');clearTimeout(noteT);noteT=setTimeout(()=>n.classList.add('hidden'),14000);
}
let noteT=0;$('rnote').onclick=()=>$('rnote').classList.add('hidden');
function useDoor(){
  if(cabinMode==='evening'){toast('It is getting dark out there. Sleep first and go in the morning.');return;}
  state='leaving';sfx('tool');fade(()=>{inRoom=false;$('hud').classList.remove('room','busy');$('rnote').classList.add('hidden');startDay();});
}
function useBed(){
  if(cabinMode==='morning'){toast('You just got up. The forest is waiting.');return;}
  state='leaving';fade(()=>enterCabin('morning'));
}
function useStation(){if(state!=='room'||!station)return;audioInit();const s=station;if(s.use)s.use();else{sfx('tool');$('rnote').classList.add('hidden');roomFocus=s;openPanel(s.id);}}
function roomKey(e){
  if(!$('journal').classList.contains('hidden')){if(e.code==='Escape'||e.code==='KeyJ')$('jClose').click();return;}
  if(state==='cabin'){if(e.code==='Escape'||e.code==='KeyE')closePanel();return;}
  if(state!=='room')return;if(e.code==='KeyE'&&!e.repeat)useStation();if(e.code==='KeyJ')openJournal();
}
let steamT=0;function puffSteam(){steamT=6;}

// ---------- Per frame ----------
function moveInRoom(dt){
  let mx=0,mz=0;if(keys.KeyW||keys.ArrowUp)mz+=1;if(keys.KeyS||keys.ArrowDown)mz-=1;if(keys.KeyA)mx-=1;if(keys.KeyD)mx+=1;
  if(keys.ArrowLeft)player.yaw+=dt*1.8;if(keys.ArrowRight)player.yaw-=dt*1.8;mx+=joy.x;mz-=joy.y;const ml=Math.hypot(mx,mz);if(ml>1){mx/=ml;mz/=ml;}
  const sx=-Math.sin(player.yaw),sz=-Math.cos(player.yaw),sp=2.3;player.x+=(sx*mz-sz*mx)*sp*dt;player.z+=(sz*mz+sx*mx)*sp*dt;
  const r=.24;player.x=Math.max(-ROOM.x+r,Math.min(ROOM.x-r,player.x));player.z=Math.max(-ROOM.z+r,Math.min(ROOM.z-r,player.z));
  for(const[x0,x1,z0,z1]of SOLID){const cx=Math.max(x0,Math.min(x1,player.x)),cz=Math.max(z0,Math.min(z1,player.z));let dx=player.x-cx,dz=player.z-cz,d=Math.hypot(dx,dz);
    if(d>1e-5){if(d<r){player.x=cx+dx/d*r;player.z=cz+dz/d*r;}}
    else{const o=[[player.x-x0+r,-1,0],[x1-player.x+r,1,0],[player.z-z0+r,0,-1],[z1-player.z+r,0,1]].sort((a,b)=>a[0]-b[0])[0];player.x+=o[0]*o[1];player.z+=o[0]*o[2];}}
  bobR+=ml>.1?dt*7.5:0;return ml>.1;
}
function pickStation(){
  station=null;let best=-1e9;const fx=-Math.sin(player.yaw),fz=-Math.cos(player.yaw);
  for(const s of STATIONS){const dx=s.x-player.x,dz=s.z-player.z,d=Math.hypot(dx,dz),dot=(dx*fx+dz*fz)/(d||1);s.near=d<1.75&&dot>.55;if(s.near&&dot-d*.22>best){best=dot-d*.22;station=s;}}
  const k=station?station.id+cabinMode+S.power.off:'';if(k!==stationKey){stationKey=k;const p=$('prompt');p.classList.toggle('hidden',!station);if(station)p.textContent=station.prompt()+(isTouch?'':' (E)');}
}
function roomTick(dt){
  const T=performance.now()/1000;let bob=0;
  if(state==='room'){if(moveInRoom(dt))bob=Math.sin(bobR)*.022;pickStation();
    $('dayl').textContent=cabinWhen();$('zonel').textContent=`${SEASON_LABEL[cabinSeason()]}, ${WLABEL[cabinSky.w].toLowerCase()} outside`;$('timel').textContent=S.power.off?'Power is cut':`Electricity: ${S.power.bill+S.power.open} coins due`;$('score').textContent=S.total;$('coinsl').textContent=S.coins;}
  else if(state==='cabin'&&roomFocus){// turn towards the open station, leaving it beside the panel
    const wide=innerWidth>720,want=Math.atan2(-(roomFocus.x-player.x),-(roomFocus.z-player.z))-(wide?.42*Math.min(1,560/innerWidth*2.2):0),d=Math.hypot(roomFocus.x-player.x,roomFocus.z-player.z);
    let a=want-player.yaw;a=Math.atan2(Math.sin(a),Math.cos(a));const k=Math.min(1,dt*5);player.yaw+=a*k;player.pitch+=(Math.atan2(roomFocus.y-ROOM.eye,d)*.8-(wide?0:.52)-player.pitch)*k;}
  camera.position.set(player.x,ROOM.eye+bob,player.z);camera.rotation.set(player.pitch,player.yaw,0,'YXZ');camera.updateMatrixWorld(true);
  const fl=.8+.2*Math.sin(T*9.1)*Math.sin(T*5.3+1)+.08*Math.sin(T*23);R3.fire.intensity=R3.fireOn*fl;R3.glow.emissiveIntensity=R3.fireOn?2.2+fl:0;R3.oilL.intensity=R3.oilOn*(.94+.06*Math.sin(T*7)*Math.sin(T*3.1));R3.lamp.intensity=R3.lampOn;
  const open=state==='cabin'&&cabinTab==='fridge',D=R3.fridgeDoor;D.rotation.y+=((open?-1.75:0)-D.rotation.y)*Math.min(1,dt*6);R3.fridgeL.intensity=D.rotation.y<-.1&&fridgeCold()?.14:0;
  for(const s of STATIONS){const o=s===station||state!=='room'?0:.75;s.mark.material.opacity+=(o-s.mark.material.opacity)*Math.min(1,dt*6);s.mark.position.y=s.y+.35+Math.sin(T*2+s.x)*.02;}
  steamT=Math.max(0,steamT-dt);const amt=(R3.fireOn?.12:0)+Math.min(1,steamT)*.4;for(const s of R3.steam){let t=s.userData.t+dt*.22;if(t>1)t-=1;s.userData.t=t;s.position.set(-3.13+Math.sin(T+t*6)*.03,.95+t*.75,-.84+Math.cos(T*.8+t*5)*.03);s.scale.setScalar(.1+t*.28);s.material.opacity=Math.sin(Math.PI*t)*amt;}
  if(R3.dust.visible)R3.dust.rotation.y=Math.sin(T*.03)*.25;
  if(rainG)rainG.gain.value=cabinSky.w==='rain'?.05:0;if(windG)windG.gain.value=.08;
  const bl=post?.bloom,bs=bl?.strength;if(bl)bl.strength=.16;renderFrame(T,roomScene);if(bl)bl.strength=bs;
}
buildRoom();renderer.compileAsync?.(roomScene,camera).catch(()=>{});
Object.assign(window.__game,{enterCabin,useStation,openPanel(id){roomFocus=STATIONS.find(s=>s.id===id);openPanel(id);},closePanel,homeAction,agePantry,STATIONS,roomScene,R3,renderCabin,keepPhoto,cur:()=>station,album:()=>ALBUM});
