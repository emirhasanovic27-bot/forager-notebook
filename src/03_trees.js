// ---- Procedural trees: bark tubes + leaf cards built from CC0 photo leaf atlases ----
class GeoBuf{constructor(){this.p=[];this.n=[];this.u=[];this.c=[];this.i=[];}
  vcount(){return this.p.length/3;}
  build(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.u,2));if(this.c.length)g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));g.setIndex(this.i);g.computeBoundingSphere();return g;}}
const _t=new THREE.Vector3(),_n=new THREE.Vector3(),_b=new THREE.Vector3(),_q=new THREE.Vector3();
// Sweep a ring along a polyline. pts: Vector3[], rad: number[]. Bark texture wraps a whole number of times.
function tube(G,pts,rad,seg,colFn){
  const base=G.vcount();let len=0;const wraps=Math.max(1,Math.round(rad[0]*2*Math.PI/1.1));
  let N=null;
  for(let i=0;i<pts.length;i++){
    if(i<pts.length-1)_t.subVectors(pts[i+1],pts[i]).normalize();else _t.subVectors(pts[i],pts[i-1]).normalize();
    if(!N){N=Math.abs(_t.y)<.9?new THREE.Vector3(0,1,0).cross(_t).normalize():new THREE.Vector3(1,0,0).cross(_t).normalize();}
    else{N.sub(_q.copy(_t).multiplyScalar(N.dot(_t))).normalize();}
    _b.crossVectors(_t,N);if(i>0)len+=pts[i].distanceTo(pts[i-1]);
    const c=colFn?colFn(i/(pts.length-1)):null;
    for(let s=0;s<=seg;s++){const a=s/seg*Math.PI*2,ca=Math.cos(a),sa=Math.sin(a);
      _n.copy(N).multiplyScalar(ca).addScaledVector(_b,sa);
      G.p.push(pts[i].x+_n.x*rad[i],pts[i].y+_n.y*rad[i],pts[i].z+_n.z*rad[i]);G.n.push(_n.x,_n.y,_n.z);G.u.push(s/seg*wraps,len/1.1);
      if(c)G.c.push(c.r,c.g,c.b);}
  }
  for(let i=0;i<pts.length-1;i++)for(let s=0;s<seg;s++){const a=base+i*(seg+1)+s,b=a+seg+1;G.i.push(a,b,a+1,b,b+1,a+1);}
}
// A leaf card: centre, right axis, up axis (both unit), width, height, uv rect, crown centre for soft spherical normals
const _r=new THREE.Vector3(),_u=new THREE.Vector3(),_cn=new THREE.Vector3();
function card(G,c,right,up,w,h,rect,crown,flip){
  const base=G.vcount();_cn.crossVectors(right,up).normalize();
  const sn=new THREE.Vector3().subVectors(c,crown).normalize().multiplyScalar(.75).add(_cn.clone().multiplyScalar(.25)).normalize();
  if(sn.y<-.2)sn.y=-.2;sn.normalize();
  for(const[a,b]of[[-.5,0],[.5,0],[.5,1],[-.5,1]]){const p=_q.copy(c).addScaledVector(right,a*w).addScaledVector(up,b*h);
    G.p.push(p.x,p.y,p.z);G.n.push(sn.x,sn.y,sn.z);
    const uu=flip?(a<0?rect[2]:rect[0]):(a<0?rect[0]:rect[2]);G.u.push(uu,1-(b?rect[1]:rect[3]));}
  G.i.push(base,base+1,base+2,base,base+2,base+3);
}
function curve(from,dir,len,n,bend,r,gravity){
  const pts=[from.clone()],d=dir.clone().normalize(),p=from.clone();
  for(let i=1;i<=n;i++){d.x+=(r()-.5)*bend;d.z+=(r()-.5)*bend;d.y+=(r()-.5)*bend*.6-(gravity||0);d.normalize();p.addScaledVector(d,len/n);pts.push(p.clone());}
  return pts;
}
// Leaf-cluster atlases painted at load from single-leaf photo atlases: 2x2 cells, each a twig with many leaves.
function clusterAtlas(key,atlasName,{count=46,scale=.22,tint=null,mix=null,twig='#4a3a28',spread=1}={}){
  return canvasTex('cl_'+key,1024,1024,(g,W)=>{
    const r=rng(key.length*977+count);const cell=W/2;
    const pick=(nm)=>{const L=ASSET.atlas[nm];return[ASSET.img[nm],L[(r()*L.length)|0]];};
    for(let cy=0;cy<2;cy++)for(let cx=0;cx<2;cx++){
      const ox=cx*cell,oy=cy*cell;g.save();g.beginPath();g.rect(ox,oy,cell,cell);g.clip();
      // twig: from bottom centre up, branching
      g.strokeStyle=twig;g.lineCap='round';
      const tw=[];for(let k=0;k<5;k++){const x0=ox+cell*.5,y0=oy+cell*.98;const ang=-Math.PI/2+(r()-.5)*1.4*spread;const L=cell*(.35+r()*.45);
        g.lineWidth=k?3:6;g.beginPath();g.moveTo(x0,y0);const x1=x0+Math.cos(ang)*L,y1=y0+Math.sin(ang)*L;g.quadraticCurveTo(x0+(r()-.5)*40,(y0+y1)/2,x1,y1);g.stroke();tw.push([x0,y0,x1,y1]);}
      for(let k=0;k<count;k++){
        const t=tw[(r()*tw.length)|0],f=.25+r()*.75;const x=t[0]+(t[2]-t[0])*f+(r()-.5)*cell*.12,y=t[1]+(t[3]-t[1])*f+(r()-.5)*cell*.12;
        const[img,rc]=pick(mix&&r()<mix.p?mix.name:atlasName);const sw=(rc[2]-rc[0])*img.width,sh=(rc[3]-rc[1])*img.height;
        const s=cell*scale*(.7+r()*.5)/Math.max(sw,sh);
        g.save();g.translate(x,y);g.rotate(Math.atan2(y-t[1],x-t[0])+Math.PI/2+(r()-.5)*1.6+(sh>sw?0:Math.PI/2));
        const shade=.62+r()*.38+(k/count)*.0;g.filter=`brightness(${shade.toFixed(2)})${tint?` ${tint}`:''}`;
        g.drawImage(img,rc[0]*img.width,rc[1]*img.height,sw,sh,-sw*s/2,-sh*s*.95,sw*s,sh*s);g.restore();}
      g.restore();}
  });
}
const CELL=[[0,0,.5,.5],[.5,0,1,.5],[0,.5,.5,1],[.5,.5,1,1]];
function atlasRects(nm){return ASSET.atlas[nm];}

// ---- species generators. lod 0 = near, 1 = far (fewer, bigger cards and thinner rings)
function genSpruce(seed,lod){
  const r=rng(seed),B=new GeoBuf(),L=new GeoBuf();const H=15+r()*8,R0=.26+r()*.1;
  const trunk=[],tr=[];for(let i=0;i<=10;i++){const t=i/10;trunk.push(new THREE.Vector3((r()-.5)*.1*t,H*t,(r()-.5)*.1*t));tr.push(R0*(1-t*.95)+.02);}
  tube(B,trunk,tr,lod?5:9);
  const crown=new THREE.Vector3(0,H*.5,0),rects=atlasRects('leaf_fir');
  const step=lod?.75:.42;
  for(let y=1.6;y<H-.4;y+=step*(.8+r()*.4)){
    const t=y/H,maxL=Math.pow(1-t,.85)*(3+r()*.6)+.25,nb=lod?4:5+((r()*2)|0),a0=r()*6.28;
    for(let k=0;k<nb;k++){
      const a=a0+k/nb*6.28+(r()-.5)*.5,dir=new THREE.Vector3(Math.cos(a),-.15+t*.4,Math.sin(a));
      const pts=curve(new THREE.Vector3(0,y,0),dir,maxL,3,.25,r,.05);
      if(!lod&&maxL>.8)tube(B,pts,[.045,.03,.02,.01],3);
      const cards=Math.max(1,Math.round(maxL/(lod?.9:.5)));
      for(let c=0;c<cards;c++){const f=(c+.5)/cards,i=Math.min(2,Math.floor(f*3)),p=pts[i].clone().lerp(pts[i+1],f*3-i);
        const along=new THREE.Vector3().subVectors(pts[i+1],pts[i]).normalize();
        const side=new THREE.Vector3().crossVectors(along,new THREE.Vector3(0,1,0)).normalize();
        const up=new THREE.Vector3().crossVectors(side,along).normalize().multiplyScalar(-1);
        // horizontal spray: width along branch, card plane tilted around the branch
        const tilt=(r()-.5)*.8;const n2=side.clone().applyAxisAngle(along,tilt);
        const w=(lod?1.5:1.0)*(.8+r()*.4)*Math.min(1,maxL*.8+.3),h=w*.55;
        card(L,p.clone().addScaledVector(n2,-h*.5),along,n2,w,h,rects[(r()*rects.length)|0],crown,r()<.5);
        if(!lod&&r()<.6){const n3=side.clone().applyAxisAngle(along,tilt+1.1);card(L,p.clone().addScaledVector(n3,-h*.4),along,n3,w*.85,h*.8,rects[(r()*rects.length)|0],crown,r()<.5);}}
    }}
  // top tuft
  for(let k=0;k<(lod?2:4);k++){const a=k*1.6;card(L,new THREE.Vector3(0,H-.9,0),new THREE.Vector3(Math.cos(a),0,Math.sin(a)),new THREE.Vector3(0,1,0),.8,1.3,rects[0],crown,false);}
  return{bark:B.build(),leaf:L.build(),h:H};
}
function genPine(seed,lod){
  const r=rng(seed),B=new GeoBuf(),L=new GeoBuf();const H=17+r()*7,R0=.28+r()*.1;
  const trunk=[],tr=[];let x=0,z=0;for(let i=0;i<=12;i++){const t=i/12;x+=(r()-.5)*.25*t;z+=(r()-.5)*.25*t;trunk.push(new THREE.Vector3(x,H*t,z));tr.push(R0*(1-t*.8)+.03);}
  const orange=new THREE.Color(1.35,.95,.75),brown=new THREE.Color(1,1,1);
  tube(B,trunk,tr,lod?5:10,t=>brown.clone().lerp(orange,THREE.MathUtils.smoothstep(t,.45,.75)));
  const crown=new THREE.Vector3(x,H*.85,z),rects=atlasRects('leaf_fir');
  const nb=lod?7:12;
  for(let k=0;k<nb;k++){
    const t=.62+r()*.33,base=trunk[0].clone().lerp(trunk[12],t),a=r()*6.28;
    const len=(1-t)*9+1.2,dir=new THREE.Vector3(Math.cos(a),.55+r()*.5,Math.sin(a));
    const pts=curve(base,dir,len,4,.5,r,.02);tube(B,pts,[.09,.07,.05,.035,.02].map(v=>v*(1-t)*2.6),lod?3:5,()=>orange);
    // needle tufts at the outer half
    for(let c=0;c<(lod?3:7);c++){const p=pts[2+((r()*3)|0)].clone().add(new THREE.Vector3((r()-.5)*.6,(r()-.2)*.5,(r()-.5)*.6));
      const a2=r()*6.28,right=new THREE.Vector3(Math.cos(a2),(r()-.5)*.3,Math.sin(a2)).normalize(),up=new THREE.Vector3(-right.z*.3,1,right.x*.3).normalize();
      const w=(lod?2.2:1.5)*(.8+r()*.5);card(L,p.addScaledVector(up,-w*.3),right,up.cross(right).normalize().cross(right).negate(),w,w*.6,rects[(r()*rects.length)|0],crown,r()<.5);}
  }
  return{bark:B.build(),leaf:L.build(),h:H};
}
function genOak(seed,lod){
  const r=rng(seed),B=new GeoBuf(),L=new GeoBuf();const H=5+r()*2.5,R0=.42+r()*.15;
  const trunk=curve(new THREE.Vector3(),new THREE.Vector3(0,1,0),H,6,.12,r,0);tube(B,trunk,trunk.map((_,i)=>R0*(1-i/6*.35)*(i?1:1.25)),lod?6:12);
  const top=trunk[6],crown=top.clone().add(new THREE.Vector3(0,3.5,0));
  const leaves=[];
  function limb(p,d,len,rad,depth){
    const pts=curve(p,d,len,4,.55,r,.04*depth);tube(B,pts,[rad,rad*.85,rad*.7,rad*.55,rad*.45],lod?3:Math.max(4,8-depth*2));
    if(lod&&depth>=1){for(let i=1;i<=4;i++)leaves.push(pts[i]);return;}
    if(depth>=2||len<1.6){for(let i=2;i<=4;i++)leaves.push(pts[i]);if(depth>=3)return;}
    const kids=depth===0?3:2;
    for(let k=0;k<kids;k++){const q=pts[2+((r()*3)|0)];const nd=d.clone().add(new THREE.Vector3((r()-.5)*1.6,.2+r()*.5,(r()-.5)*1.6)).normalize();
      limb(q,nd,len*(.55+r()*.2),rad*.55,depth+1);}
  }
  const nl=3+((r()*2)|0);for(let k=0;k<nl;k++){const a=k/nl*6.28+r(),d=new THREE.Vector3(Math.cos(a)*.75,.8+r()*.4,Math.sin(a)*.75);limb(top,d,4+r()*2.5,R0*.55,0);}
  for(const p of leaves){const n=lod?2:9;for(let k=0;k<n;k++){
    const c=p.clone().add(new THREE.Vector3((r()-.5)*2.2,(r()-.4)*1.6,(r()-.5)*2.2));const out=c.clone().sub(crown).normalize();
    const a=r()*6.28,right=new THREE.Vector3(Math.cos(a),(r()-.5)*.4,Math.sin(a)).normalize(),up=new THREE.Vector3().crossVectors(out,right).normalize();
    const s=(lod?3.4:1.6)*(.8+r()*.4);card(L,c.addScaledVector(up,-s*.45),right,up,s,s,CELL[(r()*4)|0],crown,r()<.5);}}
  return{bark:B.build(),leaf:L.build(),h:H+7};
}
function genBirch(seed,lod){
  const r=rng(seed),B=new GeoBuf(),L=new GeoBuf();const H=13+r()*6,R0=.14+r()*.05;
  const trunk=[],tr=[];let x=0,z=0;for(let i=0;i<=12;i++){const t=i/12;x+=(r()-.5)*.18;z+=(r()-.5)*.18;trunk.push(new THREE.Vector3(x,H*t,z));tr.push(R0*(1-t*.85)+.015);}
  tube(B,trunk,tr,lod?5:8);
  const crown=new THREE.Vector3(x,H*.7,z);
  const nb=lod?8:16;
  for(let k=0;k<nb;k++){const t=.35+r()*.6,base=trunk[0].clone().lerp(trunk[12],t),a=r()*6.28;
    const len=(1.1-t)*3+.8,pts=curve(base,new THREE.Vector3(Math.cos(a),.7,Math.sin(a)),len,4,.4,r,.16);
    tube(B,pts,[.05,.04,.03,.02,.01].map(v=>v*(1.2-t)),3);
    for(let c=0;c<(lod?3:8);c++){const p=pts[1+((r()*4)|0)].clone().add(new THREE.Vector3((r()-.5)*.8,(r()-.6)*.8,(r()-.5)*.8));const out=p.clone().sub(crown).normalize();
      const a2=r()*6.28,right=new THREE.Vector3(Math.cos(a2),0,Math.sin(a2)),up=new THREE.Vector3(0,-1,0).lerp(out,.35).normalize();// drooping twigs
      const s=(lod?2.6:1.7)*(.8+r()*.4);card(L,p,right,up.negate(),s,s*1.1,CELL[(r()*4)|0],crown,r()<.5);}}
  return{bark:B.build(),leaf:L.build(),h:H};
}
function birchBark(){
  const col=canvasTex('birchbark',256,512,(g,w,h)=>{g.fillStyle='#e9e5dc';g.fillRect(0,0,w,h);const r=rng(5);
    for(let i=0;i<500;i++){g.fillStyle=`rgba(${190+r()*30|0},${180+r()*30|0},${165+r()*30|0},.5)`;g.fillRect(r()*w,r()*h,r()*30,1+r()*2);}
    for(let i=0;i<70;i++){g.fillStyle=`rgba(30,26,22,${.6+r()*.4})`;const x=r()*w,y=r()*h,ww=8+r()*40;g.beginPath();g.ellipse(x,y,ww/2,1.2+r()*2.5,0,0,7);g.fill();}
    for(let i=0;i<14;i++){g.fillStyle='rgba(40,34,28,.85)';const x=r()*w,y=r()*h;g.beginPath();g.moveTo(x,y);g.lineTo(x+20+r()*40,y-6);g.lineTo(x+18+r()*30,y+4);g.lineTo(x+4,y+10+r()*12);g.fill();}});
  const nor=normalTex('birchbarknor',256,512,(g,w,h)=>{const r=rng(5);for(let i=0;i<70;i++){g.fillStyle='rgba(0,0,0,.8)';g.beginPath();g.ellipse(r()*w,r()*h,4+r()*20,1.5+r()*2,0,0,7);g.fill();}
    for(let i=0;i<300;i++){g.fillStyle=`rgba(255,255,255,${r()*.2})`;g.fillRect(r()*w,r()*h,r()*40,1);}},3);
  return{col,nor};
}
// Tree kinds -> materials and variants. Each variant has near and far LOD instanced meshes.
const TREE_KINDS={};
function leafMat(map,nor){const m=new THREE.MeshStandardMaterial({map,normalMap:nor||null,alphaTest:.45,side:THREE.DoubleSide,roughness:.75,metalness:0,envMapIntensity:.8});
  return addWind(m,.006,{leaf:true,trans:.9});}
function makeTreeKinds(){
  const bkPine={map:ASSET.tex.bark_pine_diff,normalMap:ASSET.tex.bark_pine_nor,roughnessMap:ASSET.tex.bark_pine_arm,aoMap:null};
  const pineBark=addWind(new THREE.MeshStandardMaterial({...bkPine,roughness:1,vertexColors:true}),.004);
  const spruceBark=addWind(new THREE.MeshStandardMaterial({...bkPine,roughness:1,color:0x9a8a80}),.004);
  const oakBark=addWind(new THREE.MeshStandardMaterial({map:ASSET.tex.bark_oak_diff,normalMap:ASSET.tex.bark_oak_nor,roughnessMap:ASSET.tex.bark_oak_arm,roughness:1,color:0xc8b8a0,envMapIntensity:.7}),.003);
  const bb=birchBark();const birchMat=addWind(new THREE.MeshStandardMaterial({map:bb.col,normalMap:bb.nor,roughness:.8}),.005);
  const fir=new THREE.TextureLoader();// fir sprays are used straight from the atlas
  const firTex=new THREE.CanvasTexture((()=>{const c=document.createElement('canvas'),im=ASSET.img.leaf_fir;c.width=im.width;c.height=im.height;c.getContext('2d').drawImage(im,0,0);return c;})());
  firTex.colorSpace=THREE.SRGBColorSpace;firTex.anisotropy=8;
  const spruceLeaf=leafMat(firTex);spruceLeaf.color.set(0x92aa80);
  const pineLeaf=leafMat(firTex);pineLeaf.color.set(0x9fb089);
  const oakCl={summer:clusterAtlas('oak_s','leaf_oak'),autumn:clusterAtlas('oak_a','leaf_oak_autumn',{mix:{p:.3,name:'leaf_birch_autumn'}}),spring:clusterAtlas('oak_p','leaf_spring',{count:34})};
  const birchCl={summer:clusterAtlas('bir_s','leaf_birch',{scale:.15,count:60,twig:'#3a2e24'}),autumn:clusterAtlas('bir_a','leaf_birch_autumn',{scale:.15,count:56,mix:{p:.2,name:'leaf_birch'},twig:'#3a2e24'}),spring:clusterAtlas('bir_p','leaf_birch',{scale:.12,count:40,tint:'saturate(1.3) brightness(1.15)',twig:'#3a2e24'})};
  const oakLeaf=leafMat(oakCl.summer),birchLeaf=leafMat(birchCl.summer);
  TREE_KINDS.spruce={gen:genSpruce,bark:spruceBark,leaf:spruceLeaf,variants:3,r:.35};
  TREE_KINDS.pine={gen:genPine,bark:pineBark,leaf:pineLeaf,variants:3,r:.35};
  TREE_KINDS.oak={gen:genOak,bark:oakBark,leaf:oakLeaf,variants:3,r:.5,seasons:oakCl};
  TREE_KINDS.birch={gen:genBirch,bark:birchMat,leaf:birchLeaf,variants:3,r:.25,seasons:birchCl};
  for(const k in TREE_KINDS){const K=TREE_KINDS[k];K.v=[];for(let i=0;i<K.variants;i++){const s=k.length*1000+i*77+3;K.v.push({lod:[K.gen(s,0),K.gen(s,1)],list:[]});}}
}
function setTreeSeason(season){
  for(const k of['oak','birch']){const K=TREE_KINDS[k];K.leaf.map=K.seasons[season];K.leaf.needsUpdate=true;}
}
