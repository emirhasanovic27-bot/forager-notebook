// ---- World: terrain, trails, trees, props, plants, grass, cabin, weather ----
const WORLD=120;
function zoneAt(x,z){
  const d=Math.hypot(x,z+4);
  if(d<26+fbm(x*.08,z*.08)*8)return'meadow';
  if(d<33+fbm(x*.08,z*.08)*8)return'edge';
  const wx=x+(fbm(x*.03+7,z*.03)-.5)*30;
  if(wx<-28)return'conifer';
  if(wx>28)return'broadleaf';
  return z<0?'birch':'mixed';
}
// Forest trail: a loop through every zone plus a spur to the cabin
const TRAIL=(()=>{const pts=[];for(let i=0;i<=40;i++){const a=i/40*Math.PI*2,R=52+(fbm(Math.cos(a)*2+5,Math.sin(a)*2)-.5)*26;pts.push([Math.cos(a)*R,Math.sin(a)*R-4]);}
  const spur=[[0,9],[2,0],[-3,-12],[1,-24],[4,-36],[pts[30][0],pts[30][1]]];return[pts,spur];})();
function trailDist(x,z){let m=1e9;for(const L of TRAIL)for(let i=0;i<L.length-1;i++){const[ax,az]=L[i],[bx,bz]=L[i+1],dx=bx-ax,dz=bz-az;const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));m=Math.min(m,Math.hypot(x-ax-dx*t,z-az-dz*t));}return m;}
function heightAt(x,z){
  const d=Math.hypot(x,z+4);let h=(fbm(x*.025,z*.025)-.5)*9+(fbm(x*.1,z*.1)-.5)*1.2;
  const flat=Math.max(0,1-d/34);h=h*(1-flat*.8);
  const e=Math.max(Math.abs(x),Math.abs(z));if(e>WORLD-14)h+=(e-(WORLD-14))*.6;
  return h;
}
const trees=[],stumps=[],worldParts=[];
// ---------- Terrain with 4 photo-scanned layers blended per vertex ----------
const SPLAT={meadow:[1,0,0,0],edge:[.55,.35,0,.1],broadleaf:[0,.85,0,.15],conifer:[0,0,.9,.1],birch:[.15,.35,0,.5],mixed:[0,.45,.4,.15]};
const groundU={wet:{value:0},tint0:{value:new THREE.Color(1,1,1)},tint1:{value:new THREE.Color(1,1,1)},tint2:{value:new THREE.Color(1,1,1)},tint3:{value:new THREE.Color(1,1,1)}};
let ground,groundGeo;
function buildTerrain(){
  const N=isTouch?180:240;groundGeo=new THREE.PlaneGeometry(WORLD*2,WORLD*2,N,N);groundGeo.rotateX(-Math.PI/2);
  const p=groundGeo.attributes.position,sp=new Float32Array(p.count*4),col=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);
    // blend neighbouring zones by sampling a small disc
    const w=[0,0,0,0];for(const[ox,oz]of[[0,0],[2.5,0],[-2.5,0],[0,2.5],[0,-2.5]]){const s=SPLAT[zoneAt(x+ox,z+oz)];for(let k=0;k<4;k++)w[k]+=s[k]/5;}
    const n=fbm(x*.15+3,z*.15);w[3]+=Math.max(0,n-.6)*1.2;w[1]+=Math.max(0,.4-n)*.5;// patches of mud and leaf litter
    const td=trailDist(x,z),tr=1-THREE.MathUtils.smoothstep(td,.6,1.8);for(let k=0;k<3;k++)w[k]*=1-tr*.9;w[3]+=tr*1.5;
    const sum=w[0]+w[1]+w[2]+w[3];for(let k=0;k<4;k++)sp[i*4+k]=w[k]/sum;
    p.setY(i,heightAt(x,z)-tr*.08);
    const m=.85+fbm(x*.04,z*.04)*.3;col[i*3]=col[i*3+1]=col[i*3+2]=m;}
  groundGeo.setAttribute('splat',new THREE.BufferAttribute(sp,4));groundGeo.setAttribute('color',new THREE.BufferAttribute(col,3));groundGeo.computeVertexNormals();
  const T=ASSET.tex;
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:0,envMapIntensity:.7});
  mat.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,groundU);GROUNDS.forEach((g,i)=>{sh.uniforms['tD'+i]={value:T[g+'_diff']};sh.uniforms['tN'+i]={value:T[g+'_nor']};sh.uniforms['tA'+i]={value:T[g+'_arm']};});
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 splat;varying vec4 vSplat;varying vec2 vXZ;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvSplat=splat;vXZ=(modelMatrix*vec4(position,1.)).xz;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
      uniform sampler2D tD0,tD1,tD2,tD3,tN0,tN1,tN2,tN3,tA0,tA1,tA2,tA3;uniform float wet;uniform vec3 tint0,tint1,tint2,tint3;varying vec4 vSplat;varying vec2 vXZ;
      vec4 hb(vec4 w,vec4 h){w=w*(h*.5+.75);w=pow(w,vec4(4.));return w/(w.x+w.y+w.z+w.w+1e-4);}`)
      .replace('#include <map_fragment>',`
      vec2 uvA=vXZ*.33,uvB=vXZ*.083+vec2(.37,.11);
      vec4 a0=texture2D(tA0,uvA),a1=texture2D(tA1,uvA),a2=texture2D(tA2,uvA),a3=texture2D(tA3,uvA);
      vec4 W=hb(vSplat,vec4(a0.r,a1.r,a2.r,a3.r));
      vec3 c=texture2D(tD0,uvA).rgb*tint0*W.x+texture2D(tD1,uvA).rgb*tint1*W.y+texture2D(tD2,uvA).rgb*tint2*W.z+texture2D(tD3,uvA).rgb*tint3*W.w;
      vec3 cB=texture2D(tD0,uvB).rgb*tint0*W.x+texture2D(tD1,uvB).rgb*tint1*W.y+texture2D(tD2,uvB).rgb*tint2*W.z+texture2D(tD3,uvB).rgb*tint3*W.w;
      c=mix(c,c*(cB/(dot(cB,vec3(.333))+.05))*dot(c,vec3(.333)),.5);
      float ao=a0.r*W.x+a1.r*W.y+a2.r*W.z+a3.r*W.w;float rgh=a0.g*W.x+a1.g*W.y+a2.g*W.z+a3.g*W.w;
      diffuseColor.rgb*=c*(1.-wet*.35)*mix(1.,ao,.6);`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(rgh,rgh*.45,wet);')
      .replace('#include <normal_fragment_maps>',`{vec3 n=(texture2D(tN0,uvA).xyz*W.x+texture2D(tN1,uvA).xyz*W.y+texture2D(tN2,uvA).xyz*W.z+texture2D(tN3,uvA).xyz*W.w)*2.-1.;
        vec3 Tn=normalize((viewMatrix*vec4(1.,0.,0.,0.)).xyz),Bn=normalize((viewMatrix*vec4(0.,0.,-1.,0.)).xyz);
        Tn=normalize(Tn-normal*dot(normal,Tn));Bn=normalize(cross(normal,Tn));normal=normalize(Tn*n.x*1.2+Bn*n.y*1.2+normal*n.z);}`);
  };
  ground=new THREE.Mesh(groundGeo,mat);ground.receiveShadow=true;scene.add(ground);
}
function paintGround(season){
  const S={autumn:[[1,1,1],[1.05,.95,.85],[1,1,1],[1,1,1]],spring:[[1.05,1.12,.9],[.85,1,.85],[1,1.05,1],[.95,1.05,.9]],summer:[[1,1.05,.92],[.9,1,.85],[1,1,1],[1,1,.95]]}[season];
  for(let i=0;i<4;i++)groundU['tint'+i].value.setRGB(...S[i]);
}
// ---------- Instanced fields with distance culling and LOD ----------
// A field holds instance records; each "level" is a list of {geo,mat} drawn for records in its distance band.
class Field{
  constructor({levels,max,shadow=true,shadowLevels=1}){this.rec=[];this.levels=levels.map((parts,li)=>parts.map(({geo,mat})=>{
      const m=new THREE.InstancedMesh(geo,mat,max);m.count=0;m.frustumCulled=false;m.castShadow=shadow&&li<shadowLevels;m.receiveShadow=true;scene.add(m);return m;}));
    this.max=max;this.colors=false;}
  add(x,y,z,ry,s,sy,color){const o=new THREE.Object3D();o.position.set(x,y,z);o.rotation.set(0,ry,0);o.scale.set(s,sy||s,s);o.updateMatrix();
    this.rec.push({x,z,e:o.matrix.elements.slice(),c:color||null});if(color)this.colors=true;return this.rec.length-1;}
  // dists: upper bound distance for each level
  update(px,pz,fx,fz,dists){
    const L=this.levels,cnt=L.map(()=>0);
    for(const r of this.rec){const dx=r.x-px,dz=r.z-pz,d2=dx*dx+dz*dz;let li=-1;
      for(let k=0;k<dists.length;k++)if(d2<dists[k]*dists[k]){li=k;break;}
      if(li<0)continue;
      if(d2>64&&(dx*fx+dz*fz)<-Math.sqrt(d2)*.55)continue;// behind the camera
      const i=cnt[li]++;if(i>=this.max){cnt[li]--;continue;}
      for(const m of L[li]){m.instanceMatrix.array.set(r.e,i*16);if(r.c)m.setColorAt(i,r.c);}}
    L.forEach((ms,k)=>{for(const m of ms){m.count=cnt[k];m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}});
  }
}
// Split a Poly Haven GLB into variants (one per top-level node), centred on the origin and resting on the ground.
function glbVariants(sceneRoot,{sink=0,alpha=false,wind=0}={}){
  const out=[];sceneRoot.updateMatrixWorld(true);
  for(const node of sceneRoot.children){
    const inv=new THREE.Matrix4().makeTranslation(-node.position.x,0,-node.position.z);const parts=[];const box=new THREE.Box3();
    node.traverse(o=>{if(!o.isMesh)return;const g=o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld));g.computeBoundingBox();box.union(g.boundingBox);
      let mat=o.material;if(!mat.__prep){mat.__prep=true;mat.envMapIntensity=.8;if(alpha){mat.alphaTest=.45;mat.transparent=false;mat.side=THREE.DoubleSide;}if(wind)addWind(mat,wind,{trans:.5});}
      parts.push({geo:g,mat});});
    const c=box.getCenter(new THREE.Vector3()),sz=box.getSize(new THREE.Vector3());
    for(const p of parts)p.geo.translate(-c.x,-box.min.y-sz.y*sink,-c.z);
    out.push({parts,size:sz,name:node.name});
  }
  return out;
}
const fields=[];
function fieldFrom(variants,opts){return variants.map(v=>{const f=new Field({levels:[v.parts],max:opts.max||400,shadow:opts.shadow!==false});f.dist=opts.dist;f.v=v;fields.push(f);return f;});}
let treeFields=[];
function buildForest(){
  makeTreeKinds();
  const r=rng(1234);const N=Math.round(1300*Q.trees);
  for(const k in TREE_KINDS){const K=TREE_KINDS[k];K.fields=K.v.map(v=>{const f=new Field({levels:[[{geo:v.lod[0].bark,mat:K.bark},{geo:v.lod[0].leaf,mat:K.leaf}],[{geo:v.lod[1].bark,mat:K.bark},{geo:v.lod[1].leaf,mat:K.leaf}]],max:1400,shadowLevels:1});f.tree=true;treeFields.push(f);return f;});}
  let placed=0;
  for(let i=0;i<6000&&placed<N;i++){
    const x=(r()*2-1)*(WORLD-3),z=(r()*2-1)*(WORLD-3),zn=zoneAt(x,z);
    if(zn==='meadow')continue;if(zn==='edge'&&r()<.75)continue;if(Math.hypot(x,z-12)<9||Math.hypot(x,z-6)<6)continue;if(trailDist(x,z)<2.2)continue;
    let kind=zn==='conifer'?(r()<.6?'spruce':'pine'):zn==='broadleaf'?'oak':zn==='birch'?(r()<.8?'birch':'pine'):(r()<.35?'spruce':r()<.5?'oak':'birch');
    if(zn==='edge')kind=r()<.5?'oak':'birch';
    if(trees.some(t=>Math.abs(t.x-x)<2.2&&Math.abs(t.z-z)<2.2))continue;
    const K=TREE_KINDS[kind],vi=(r()*K.variants)|0,s=.8+r()*.45,y=heightAt(x,z)-.1;
    const tint=new THREE.Color().setHSL(0,0,.85+r()*.3);
    K.fields[vi].add(x,y,z,r()*6.28,s,s*(.9+r()*.2),tint);trees.push({x,z,r:K.r*s,kind});placed++;
  }
}
let plantFields=[],grassField=null;
function buildProps(){
  const r=rng(4321),M=ASSET.models;
  // stumps (mushrooms grow on these) from Poly Haven scans
  const stumpV=[...glbVariants(M.tree_stump_01),...glbVariants(M.tree_stump_02)];
  const stumpF=stumpV.map(v=>{const f=new Field({levels:[v.parts],max:80});f.v=v;fields.push(f);f.dist=[70];return f;});
  for(let i=0;i<900&&stumps.length<60;i++){const x=(r()*2-1)*(WORLD-10),z=(r()*2-1)*(WORLD-10),zn=zoneAt(x,z);
    if(zn!=='conifer'&&zn!=='broadleaf')continue;if(stumps.filter(s=>s.type===zn).length>=30)continue;if(trees.some(t=>Math.hypot(t.x-x,t.z-z)<1.6))continue;
    const vi=(r()*stumpF.length)|0,v=stumpF[vi].v,s=.6/Math.max(v.size.y,.01)*(.9+r()*.3),y=heightAt(x,z)-.05;
    stumpF[vi].add(x,y,z,r()*6.28,Math.min(s,1.1/Math.max(v.size.x,v.size.z)),s);
    stumps.push({x,z,y:y+v.size.y*s*.92,type:zn,top:Math.min(v.size.x,v.size.z)*s*.25});trees.push({x,z,r:.45,kind:'stump'});}
  // rocks
  const rockV=[...glbVariants(M.rock_moss_set_01,{sink:.18}),...glbVariants(M.rock_moss_set_02,{sink:.18})];
  const rockF=fieldFrom(rockV,{dist:[110],max:60});
  for(let i=0;i<150;i++){const x=(r()*2-1)*(WORLD-6),z=(r()*2-1)*(WORLD-6);if(Math.hypot(x,z-12)<8||trailDist(x,z)<1.5)continue;const zn=zoneAt(x,z);if(zn==='meadow'&&r()<.8)continue;
    const vi=(r()*rockF.length)|0,v=rockF[vi].v,want=.4+Math.pow(r(),3)*2.4,s=want/Math.max(v.size.x,v.size.z);
    rockF[vi].add(x,heightAt(x,z),z,r()*6.28,s,s*(.8+r()*.4));if(want>1)trees.push({x,z,r:want*.45,kind:'rock'});}
  // fallen dead trunks and dry branches
  const logV=glbVariants(M.dead_tree_trunk,{sink:.05}),logF=fieldFrom(logV,{dist:[90],max:40});
  for(let i=0;i<60&&logF[0].rec.length<22;i++){const x=(r()*2-1)*(WORLD-10),z=(r()*2-1)*(WORLD-10),zn=zoneAt(x,z);if(zn==='meadow'||zn==='edge'||trailDist(x,z)<3)continue;
    logF[0].add(x,heightAt(x,z),z,r()*6.28,.9+r()*.3);trees.push({x,z,r:.5,kind:'log'});}
  const brV=glbVariants(M.dry_branches_medium_01),brF=fieldFrom(brV,{dist:[Q.plantDist*1.3],max:300,shadow:false});
  for(let i=0;i<500;i++){const x=(r()*2-1)*(WORLD-4),z=(r()*2-1)*(WORLD-4),zn=zoneAt(x,z);if(zn==='meadow')continue;const f=brF[(r()*brF.length)|0];f.add(x,heightAt(x,z)-.02,z,r()*6.28,.8+r()*.6);}
  // ferns, nettles, shrubs, dandelions
  const fernF=fieldFrom(glbVariants(M.fern_02,{alpha:true,wind:.06}),{dist:[Q.plantDist],max:900,shadow:!isTouch});
  const nettleF=fieldFrom(glbVariants(M.nettle_plant,{alpha:true,wind:.08}),{dist:[Q.plantDist*.8],max:300,shadow:false});
  const shrubF=fieldFrom(glbVariants(M.shrub_03,{alpha:true,wind:.05}),{dist:[Q.plantDist*1.4],max:200});
  const dandF=fieldFrom(glbVariants(M.dandelion_01,{alpha:true,wind:.12}),{dist:[Q.plantDist*.7],max:700,shadow:false});
  plantFields=[...fernF,...nettleF,...shrubF,...dandF];
  const dens=Q.grass*.6+.4;
  for(let i=0;i<Math.round(5200*dens);i++){const x=(r()*2-1)*(WORLD-3),z=(r()*2-1)*(WORLD-3),zn=zoneAt(x,z),td=trailDist(x,z);if(td<1.3)continue;const y=heightAt(x,z);
    const n=fbm(x*.12,z*.12);
    if((zn==='conifer'||zn==='mixed'||zn==='broadleaf')&&n>.45){const f=fernF[(r()*fernF.length)|0];f.add(x,y,z,r()*6.28,(.8+r()*.7)*(zn==='broadleaf'?1.1:.9));}
    else if(zn==='edge'&&r()<.5){const L=r()<.5?nettleF:shrubF;L[(r()*L.length)|0].add(x,y,z,r()*6.28,.8+r()*.5);}
    else if(zn==='birch'&&r()<.3){shrubF[(r()*shrubF.length)|0].add(x,y,z,r()*6.28,.7+r()*.4);}
    else if(zn==='meadow'&&r()<.5){dandF[(r()*dandF.length)|0].add(x,y,z,r()*6.28,.8+r()*.4);}
  }
  buildGrass(r);
}
// ---------- Grass: curved blades, coloured base to tip, swaying ----------
function grassClump(){
  const G=new GeoBuf(),r=rng(99);
  for(let b=0;b<16;b++){const a=r()*6.28,rad=Math.sqrt(r())*.32,x0=Math.cos(a)*rad,z0=Math.sin(a)*rad,h=.22+r()*.34,w=.011+r()*.008,lean=(r()-.3)*.45,fa=r()*6.28;
    const dx=Math.cos(fa),dz=Math.sin(fa),base=G.vcount(),la=r()*6.28;
    for(let s=0;s<=4;s++){const t=s/4,ww=w*(1-t*.92),off=lean*t*t*h;const cx=x0+Math.cos(la)*off,cz=z0+Math.sin(la)*off,y=h*t*(1-lean*lean*t*.3);
      for(const side of[-1,1]){G.p.push(cx-dz*ww*side,y,cz+dx*ww*side);G.n.push(Math.cos(la)*.25,1,Math.sin(la)*.25);G.u.push(side<0?0:1,t);
        const c=new THREE.Color(.05,.08,.025).lerp(new THREE.Color(.42,.52,.2),Math.pow(t,.8));G.c.push(c.r,c.g,c.b);}}
    for(let s=0;s<4;s++){const a0=base+s*2;G.i.push(a0,a0+1,a0+2,a0+1,a0+3,a0+2);}}
  return G.build();
}
function buildGrass(r){
  const mat=addWind(new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.8,envMapIntensity:.7}),.35,{trans:.6,grass:Q.plantDist*.85});
  grassField=new Field({levels:[[{geo:grassClump(),mat}]],max:isTouch?10000:26000,shadow:false});grassField.mat=mat;
  const n=Math.round(170000*Q.grass);
  for(let i=0;i<n;i++){const x=(r()*2-1)*(WORLD-3),z=(r()*2-1)*(WORLD-3),zn=zoneAt(x,z);
    const keep=zn==='meadow'?1:zn==='edge'?.6:zn==='birch'?.1:zn==='mixed'?.04:.015;if(r()>keep)continue;if(trailDist(x,z)<.9)continue;if(Math.hypot(x,z-12)<4)continue;
    grassField.add(x,heightAt(x,z)-.02,z,r()*6.28,.85+r()*.5,.7+r()*.7,new THREE.Color().setHSL(.2+r()*.07,.45+r()*.2,.45+r()*.2));}
}
function paintPlants(season){
  const g=season==='autumn'?[.62,.58,.32]:season==='spring'?[.75,1,.55]:[.85,1,.7];
  if(grassField){grassField.mat.color.setRGB(...g);}
  for(const f of plantFields){for(const ms of f.levels)for(const m of ms){const mat=m.material;if(!mat.__base)mat.__base=mat.color.clone();
    mat.color.copy(mat.__base).multiply(new THREE.Color(...(season==='autumn'?[1,.82,.6]:season==='spring'?[.95,1.05,.9]:[1,1,1])));}}
}
// ---------- Log cabin ----------
function buildCabin(){
  const cab=new THREE.Group(),T=ASSET.tex;
  const logMat=new THREE.MeshStandardMaterial({map:T.bark_oak_diff,normalMap:T.bark_oak_nor,roughness:.95,color:0xb89a80});
  const logG=new THREE.CylinderGeometry(.17,.17,1,12);logG.rotateZ(Math.PI/2);
  const W=5.2,D=4.2,parts=[];
  for(let i=0;i<9;i++){const y=.17+i*.31;
    for(const[sx,sz,len,rot]of[[0,-D/2,W+.6,0],[0,D/2,W+.6,0],[-W/2,0,D+.6,1],[W/2,0,D+.6,1]]){
      if(rot===0&&sz<0&&i<7&&true){/* front wall has a door gap */const g1=logG.clone();g1.scale(1,1,1);
        for(const[x0,x1]of[[-W/2-.3,-.55],[.55,W/2+.3]]){const g=logG.clone();g.scale((x1-x0),1,1);g.translate((x0+x1)/2,y,sz);parts.push(g);}continue;}
      const g=logG.clone();g.scale(len,1,1);if(rot)g.rotateY(Math.PI/2);g.translate(sx,y+(rot?.15:0),sz);parts.push(g);}}
  const walls=new THREE.Mesh(BGU.mergeGeometries(parts),logMat);walls.castShadow=walls.receiveShadow=true;
  const plank=canvasTex('planks',256,256,(g,w,h)=>{g.fillStyle='#4a3a2e';g.fillRect(0,0,w,h);const r=rng(4);for(let y=0;y<h;y+=32){g.fillStyle=`rgb(${70+r()*25|0},${55+r()*20|0},${42+r()*15|0})`;g.fillRect(0,y+1,w,30);g.fillStyle='rgba(0,0,0,.35)';g.fillRect(0,y,w,2);
    for(let k=0;k<30;k++){g.fillStyle='rgba(30,20,12,.25)';g.fillRect(r()*w,y+r()*30,20+r()*60,1);}}});
  const roofMat=new THREE.MeshStandardMaterial({map:plank,roughness:.9});
  {const ang=Math.atan2(1.85,W/2),run=W/2+.65,RL=run/Math.cos(ang);
   for(const s of[-1,1]){const m=new THREE.Mesh(new THREE.BoxGeometry(RL,.14,D+1.2),roofMat);m.rotation.z=-s*ang;m.position.set(s*run/2,2.95+1.85-run/2*Math.tan(ang)+.09,0);m.castShadow=m.receiveShadow=true;cab.add(m);}}
  const gable=new THREE.Shape([new THREE.Vector2(-W/2,0),new THREE.Vector2(W/2,0),new THREE.Vector2(0,1.85)]);
  const gableMat=new THREE.MeshStandardMaterial({map:plank,roughness:.9,side:THREE.DoubleSide,color:0xa08870});
  for(const s of[-1,1]){const m=new THREE.Mesh(new THREE.ShapeGeometry(gable),gableMat);m.position.set(0,2.95,s*D/2);if(s<0)m.rotation.y=Math.PI;cab.add(m);}
  const door=new THREE.Mesh(new THREE.BoxGeometry(1.05,2.05,.08),new THREE.MeshStandardMaterial({map:plank,color:0x8a6a50}));door.position.set(0,1.03,-D/2);cab.add(door);
  // window: warm glow behind a cross of mullions in a plank frame
  {const glow=canvasTex('cabinwin',128,128,(g,w,h)=>{const gr=g.createRadialGradient(w*.45,h*.55,4,w/2,h/2,w*.75);gr.addColorStop(0,'#ffd890');gr.addColorStop(.5,'#e8913a');gr.addColorStop(1,'#5a2a10');g.fillStyle=gr;g.fillRect(0,0,w,h);
     g.fillStyle='rgba(40,20,8,.55)';g.fillRect(w*.08,h*.62,w*.35,h*.3);g.fillRect(w*.6,h*.2,w*.08,h*.5);});
   const win=new THREE.Mesh(new THREE.PlaneGeometry(.9,.7),new THREE.MeshStandardMaterial({color:0x000000,emissive:0xffffff,emissiveMap:glow,emissiveIntensity:1.6}));win.position.set(1.6,1.5,-D/2-.2);win.rotation.y=Math.PI;cab.add(win);
   const fm=new THREE.MeshStandardMaterial({map:plank,color:0x6a4a34,roughness:.9});
   for(const[w2,h2,x,y]of[[1.06,.09,0,.39],[1.06,.09,0,-.39],[.09,.86,.49,0],[.09,.86,-.49,0],[.04,.7,0,0],[.9,.04,0,0]]){const b=new THREE.Mesh(new THREE.BoxGeometry(w2,h2,.06),fm);b.position.set(1.6+x,1.5+y,-D/2-.22);cab.add(b);}
   const sill=new THREE.Mesh(new THREE.BoxGeometry(1.15,.06,.2),fm);sill.position.set(1.6,1.07,-D/2-.28);cab.add(sill);}
  const lamp=new THREE.PointLight(0xffa050,6,7,2);lamp.position.set(1.6,1.6,-D/2-.6);cab.add(lamp);cabinLamp=lamp;
  const chim=new THREE.Mesh(new THREE.BoxGeometry(.7,2.2,.7),new THREE.MeshStandardMaterial({map:ASSET.tex.ground_mud_diff,color:0x9a9088,roughness:1}));chim.position.set(-1.4,3.9,.8);chim.castShadow=true;cab.add(chim);
  cab.add(walls);buildCabinYard(cab,W,D,logMat,plank);cab.position.set(0,heightAt(0,12)-.1,12);scene.add(cab);trees.push({x:0,z:12,r:3,kind:'cabin'});
  cabinGroup=cab;
}
// Porch, bench, woodpile, drying rack with mushrooms, sign, basket and chimney smoke: the cabin is home.
let cabinGroup=null,smoke=[];
function buildCabinYard(cab,W,D,logMat,plank){
  const T=ASSET.tex,F=-D/2;// front wall plane (local z)
  const wood=new THREE.MeshStandardMaterial({map:plank,roughness:.92,color:0xc8a888});
  const dark=new THREE.MeshStandardMaterial({map:plank,roughness:.95,color:0x7a6050});
  const add=(geo,mat,x,y,z,ry=0,rz=0)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.set(0,ry,rz);m.castShadow=m.receiveShadow=true;cab.add(m);return m;};
  // porch deck and two posts holding a small roof over the door
  add(new THREE.BoxGeometry(W+.4,.12,1.6),wood,0,.06,F-.8);
  for(const s of[-1,1]){add(new THREE.CylinderGeometry(.08,.09,2.5,8),logMat,s*1.15,1.3,F-1.5);}
  {const pr=add(new THREE.BoxGeometry(2.8,.1,1.9),dark,0,2.62,F-.75);pr.rotation.x=.18;}
  // bench left of the door
  add(new THREE.BoxGeometry(1.4,.07,.38),wood,-1.75,.5,F-.32);
  for(const s of[-1,1])add(new THREE.BoxGeometry(.07,.42,.34),dark,-1.75+s*.6,.28,F-.32);
  // woodpile against the right wall
  {const lg=new THREE.CylinderGeometry(.11,.11,.7,9);lg.rotateX(Math.PI/2);const parts=[];const r=rng(77);
   for(let row=0;row<5;row++)for(let i=0;i<9-row;i++){const g=lg.clone();g.translate(0,.12+row*.2,(i-(8-row)/2)*.23+(r()-.5)*.03);parts.push(g);}
   const pile=new THREE.Mesh(BGU.mergeGeometries(parts),new THREE.MeshStandardMaterial({map:T.bark_oak_diff,normalMap:T.bark_oak_nor,color:0xa08060,roughness:1}));
   pile.position.set(W/2+.55,0,.2);pile.castShadow=pile.receiveShadow=true;cab.add(pile);
   const ends=new THREE.MeshStandardMaterial({color:0xd9b98a,roughness:.9});
   for(let row=0;row<5;row++)for(let i=0;i<9-row;i++){const c=new THREE.Mesh(new THREE.CircleGeometry(.1,9),ends);c.position.set(W/2+.55,.12+row*.2,.2+(i-(8-row)/2)*.23);c.rotation.y=Math.PI/2;c.position.x+=.351;cab.add(c);}}
  // drying rack on the porch: a pole between two posts, mushrooms hung on strings
  {const x0=W/2+.45,z0=F-.3,z1=F-1.7;add(new THREE.CylinderGeometry(.04,.04,1.6,6),dark,x0,.8,z0);add(new THREE.CylinderGeometry(.04,.04,1.6,6),dark,x0,.8,z1);
   const pole=add(new THREE.CylinderGeometry(.03,.03,1.45,6),dark,x0,1.55,(z0+z1)/2);pole.rotation.x=Math.PI/2;
   const str=new THREE.MeshBasicMaterial({color:0x3a3024});
   ['porcini','morel','chanterelle','porcini','parasol'].forEach((id,i)=>{const z=z0-.15-i*.27;const m=buildMushroom(SPI[id],900+i*13,{single:true});
     const sz=m.userData.size||.1;m.scale.setScalar(.22/sz);m.rotation.set(Math.PI,i*1.3,0);m.position.set(x0,1.3-i%2*.08,z);cab.add(m);
     const s=new THREE.Mesh(new THREE.CylinderGeometry(.004,.004,.2,3),str);s.position.set(x0,1.45,z);cab.add(s);});}
  // sign over the porch roof
  {const tex=canvasTex('cabinsign',512,128,(g,w,h)=>{g.fillStyle='#5a4030';g.fillRect(0,0,w,h);g.fillStyle='rgba(0,0,0,.25)';for(let y=0;y<h;y+=9)g.fillRect(0,y,w,1);
     g.strokeStyle='#3a281c';g.lineWidth=8;g.strokeRect(4,4,w-8,h-8);g.fillStyle='#f3e6c4';g.font='600 54px Georgia, serif';g.textAlign='center';g.textBaseline='middle';g.fillText("Forager's Cabin",w/2,h/2+3);});
   const sign=add(new THREE.BoxGeometry(1.7,.42,.05),[dark,dark,dark,dark,new THREE.MeshStandardMaterial({map:tex,roughness:.8}),new THREE.MeshStandardMaterial({map:tex,roughness:.8})],0,2.95,F-1.6);sign.rotation.y=Math.PI;}
  // a wicker basket by the door
  {const bm=new THREE.MeshStandardMaterial({color:0xa07a48,roughness:.9,map:T.bark_pine_diff});
   const b=add(new THREE.CylinderGeometry(.26,.19,.26,16,1,true),bm,.95,.25,F-.45);b.material.side=THREE.DoubleSide;
   const h=add(new THREE.TorusGeometry(.22,.018,6,18,Math.PI),bm,.95,.38,F-.45);h.rotation.y=.4;}
  // lantern on the right porch post
  {const frame=new THREE.MeshStandardMaterial({color:0x1c1610,roughness:.6,metalness:.5});
   add(new THREE.BoxGeometry(.03,.03,.22),frame,1.15,2.25,F-1.62);
   const l=add(new THREE.CylinderGeometry(.05,.06,.14,8),new THREE.MeshStandardMaterial({color:0x000000,emissive:0xff9a40,emissiveIntensity:2.2}),1.15,2.1,F-1.75);cabinLantern=l;
   add(new THREE.ConeGeometry(.08,.07,8),frame,1.15,2.21,F-1.75);add(new THREE.CylinderGeometry(.07,.07,.02,8),frame,1.15,2.02,F-1.75);}
  // chimney smoke: soft sprites rising and fading
  const st=canvasTex('smoke',64,64,(g,w,h)=>{const gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(235,235,232,.55)');gr.addColorStop(.6,'rgba(220,220,218,.18)');gr.addColorStop(1,'rgba(220,220,218,0)');g.fillStyle=gr;g.fillRect(0,0,w,h);});
  for(let i=0;i<16;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:st,transparent:true,depthWrite:false,opacity:0}));s.userData.t=i/16;cab.add(s);smoke.push(s);}
}
let cabinLantern=null;
function updateCabinFx(dt,T){for(const s of smoke){let t=s.userData.t+dt*.07;if(t>1)t-=1;s.userData.t=t;
  s.position.set(-1.4+Math.sin(T*.3+t*5)*.25+t*1.6,5.0+t*4.5,.8+t*.6);s.scale.setScalar(.6+t*2.4);s.material.opacity=Math.sin(Math.PI*Math.min(1,t*1.4))*.5;}}
let cabinLamp=null;
// ---------- Collision grid ----------
const GRID=4,grid=new Map();
function buildGrid(){for(const t of trees){const k=Math.floor(t.x/GRID)+','+Math.floor(t.z/GRID);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(t);}}
function collide(p){const gx=Math.floor(p.x/GRID),gz=Math.floor(p.z/GRID);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const L=grid.get((gx+i)+','+(gz+j));if(!L)continue;
    for(const t of L){const dx=p.x-t.x,dz=p.z-t.z,d=Math.hypot(dx,dz),min=t.r+.35;if(d<min&&d>1e-4){p.x=t.x+dx/d*min;p.z=t.z+dz/d*min;}}}
  p.x=Math.max(-WORLD+4,Math.min(WORLD-4,p.x));p.z=Math.max(-WORLD+4,Math.min(WORLD-4,p.z));}
// ---------- Field refresh (every few frames) ----------
let fieldT=0,lastFX=1e9,lastFZ=1e9,lastYaw=1e9;
function updateFields(px,pz,yaw,force){
  if(!force&&Math.hypot(px-lastFX,pz-lastFZ)<1.5&&Math.abs(yaw-lastYaw)<.25)return;lastFX=px;lastFZ=pz;lastYaw=yaw;
  const fx=-Math.sin(yaw),fz=-Math.cos(yaw);
  for(const f of treeFields)f.update(px,pz,fx,fz,[Q.lod,400]);
  for(const f of fields)f.update(px,pz,fx,fz,f.dist||[60]);
  if(grassField)grassField.update(px,pz,fx,fz,[Q.plantDist*.85]);
}
// ---------- Weather particles: rain streaks, falling leaves, light motes, fireflies ----------
const rainN=isTouch?1400:3200;let rain;
function buildWeather(){
  const pos=new Float32Array(rainN*6);for(let i=0;i<rainN;i++){const x=(Math.random()-.5)*36,y=Math.random()*18,z=(Math.random()-.5)*36;pos.set([x,y,z,x+.03,y+.45,z+.02],i*6);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  rain=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0xaec4d8,transparent:true,opacity:.35,depthWrite:false}));rain.frustumCulled=false;rain.visible=false;scene.add(rain);
  // falling leaves (autumn): small cards from the autumn leaf atlas
  const L=ASSET.atlas.leaf_oak_autumn[0];const lg=new THREE.PlaneGeometry(.09,.12);const uv=lg.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,L[0]+(L[2]-L[0])*uv.getX(i),1-(L[3]-(L[3]-L[1])*uv.getY(i)));
  const lt=new THREE.CanvasTexture((()=>{const c=document.createElement('canvas'),im=ASSET.img.leaf_oak_autumn;c.width=im.width/2;c.height=im.height/2;c.getContext('2d').drawImage(im,0,0,c.width,c.height);return c;})());lt.colorSpace=THREE.SRGBColorSpace;
  leaves=new THREE.InstancedMesh(lg,new THREE.MeshStandardMaterial({map:lt,alphaTest:.5,side:THREE.DoubleSide,roughness:.8}),120);leaves.frustumCulled=false;leaves.visible=false;scene.add(leaves);
  leafS=[...Array(120)].map(()=>({x:(Math.random()-.5)*30,y:Math.random()*10,z:(Math.random()-.5)*30,a:Math.random()*6,s:.5+Math.random()}));
  // motes catch the light in sun shafts; fireflies glow on summer evenings
  const mt=canvasTex('mote',64,64,(g)=>{const gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.4,'rgba(255,250,230,.35)');gr.addColorStop(1,'rgba(255,250,230,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);});
  const mp=new Float32Array(400*3);for(let i=0;i<400;i++)mp.set([(Math.random()-.5)*24,Math.random()*5,(Math.random()-.5)*24],i*3);
  const mg=new THREE.BufferGeometry();mg.setAttribute('position',new THREE.BufferAttribute(mp,3));
  motes=new THREE.Points(mg,new THREE.PointsMaterial({map:mt,size:.05,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,color:0xfff2cc,opacity:.6}));motes.frustumCulled=false;scene.add(motes);
  const fp=new Float32Array(60*3);const fg=new THREE.BufferGeometry();fg.setAttribute('position',new THREE.BufferAttribute(fp,3));
  flies=new THREE.Points(fg,new THREE.PointsMaterial({map:mt,size:.18,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,color:new THREE.Color(4,5,1.2)}));flies.frustumCulled=false;flies.visible=false;scene.add(flies);
  flyS=[...Array(60)].map(()=>({x:(Math.random()-.5)*40,y:.4+Math.random()*1.6,z:(Math.random()-.5)*40,p:Math.random()*6}));
}
let leaves,leafS,motes,flies,flyS;const _o=new THREE.Object3D();
function updateWeather(dt,t,w,season,late,px,py,pz){
  rain.visible=w==='rain';
  if(rain.visible){const p=rain.geometry.attributes.position.array;for(let i=0;i<rainN;i++){let y=p[i*6+1]-dt*16;if(y<-1)y+=19;p[i*6+1]=y;p[i*6+4]=y+.45;}
    rain.geometry.attributes.position.needsUpdate=true;rain.position.set(px,py-2,pz);}
  leaves.visible=season==='autumn'&&w!=='rain';
  if(leaves.visible){for(let i=0;i<leafS.length;i++){const s=leafS[i];s.y-=dt*.45*s.s;s.x+=Math.sin(t*.9+i)*dt*.5;s.a+=dt*2*s.s;if(s.y<0){s.y=8+Math.random()*4;s.x=(Math.random()-.5)*30;s.z=(Math.random()-.5)*30;}
    _o.position.set(px+s.x,heightAt(px+s.x,pz+s.z)+s.y,pz+s.z);_o.rotation.set(s.a,s.a*.7,s.a*.3);_o.updateMatrix();leaves.setMatrixAt(i,_o.matrix);}leaves.instanceMatrix.needsUpdate=true;}
  motes.visible=w!=='rain';motes.position.set(px,py-1.2,pz);motes.rotation.y=t*.01;motes.material.opacity=w==='sunny'?.55:.25;
  flies.visible=season==='summer'&&late>.55&&w!=='rain';
  if(flies.visible){const p=flies.geometry.attributes.position.array;for(let i=0;i<flyS.length;i++){const f=flyS[i];const x=px+f.x+Math.sin(t*.3+f.p)*1.5,z=pz+f.z+Math.cos(t*.27+f.p)*1.5;
    p[i*3]=x;p[i*3+1]=heightAt(x,z)+f.y+Math.sin(t*.8+f.p)*.3;p[i*3+2]=z;}flies.geometry.attributes.position.needsUpdate=true;
    flies.material.opacity=(late-.55)/.45*(.5+.5*Math.sin(t*3));}
}
// ---------- Sun, sky and fog for time of day and weather ----------
const SKY={sunny:{top:[.24,.45,.78],hor:[.72,.82,.9],cloud:.25,sun:3.4,env:.45,fog:.0075,rays:.6},rain:{top:[.32,.36,.4],hor:[.55,.58,.6],cloud:.92,sun:.35,env:.85,fog:.022,rays:.05},fog:{top:[.5,.55,.55],hor:[.62,.66,.62],cloud:.7,sun:.9,env:.7,fog:.032,rays:.7}};
const _c1=new THREE.Color(),_c2=new THREE.Color();
function setSky(weather,t,px,pz){
  const k=SKY[weather];
  const el=Math.sin(Math.PI*(.1+.88*t))*.8+.01;const az=-1.1+t*2.4;// sun rises in the east, sets in the west
  sunDir.set(Math.cos(az)*Math.cos(Math.asin(Math.min(el,1))),el,Math.sin(az)*Math.cos(Math.asin(Math.min(el,1)))).normalize();
  const low=1-THREE.MathUtils.smoothstep(sunDir.y,.05,.45);
  _c1.setRGB(1,.96,.88).lerp(_c2.setRGB(1,.55,.25),low*.9);
  sun.color.copy(_c1);sun.intensity=k.sun*(1-low*.45);placeSun(px,pz);
  scene.environmentIntensity=k.env*(1-low*.35);
  skyU.top.value.setRGB(...k.top).multiplyScalar(1-low*.3);skyU.horizon.value.setRGB(...k.hor).lerp(_c2.setRGB(1,.62,.4),low*.6*(weather==='sunny'?1:.3));
  skyU.sunCol.value.copy(_c1).multiplyScalar(weather==='sunny'?1.2:.35);skyU.cloud.value=k.cloud;skyU.cloudCol.value.setRGB(1,1,1).lerp(_c2.setRGB(.55,.58,.62),weather==='rain'?.7:0).lerp(_c2.setRGB(1,.7,.55),low*.5);
  ATM.fogCol.copy(skyU.horizon.value).multiplyScalar(weather==='fog'?.95:.8).lerp(_c2.setRGB(.42,.5,.42),weather==='fog'?.1:.25);
  skyU.haze.value.copy(ATM.fogCol);
  ATM.sunCol.copy(_c1).multiplyScalar(k.sun*.06);WIND.uSun.value=sunDir;WIND.uSunCol.value.copy(_c1).multiplyScalar(sun.intensity*.35);ATM.density=k.fog;ATM.falloff=weather==='fog'?.045:.06;ATM.rays=k.rays;
  if(cabinLamp)cabinLamp.intensity=4+late01(t)*12;
  groundU.wet.value=weather==='rain'?1:weather==='fog'?.35:0;
}
function late01(t){return Math.max(0,(t-.7)/.3);}
