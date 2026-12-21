// ---- Species-accurate procedural mushrooms ----
// Surfaces of revolution with real gill plates, pore layers, spines, rings, volvas, warts and scales.
// Canvas detail textures (colour + normal) are painted per species and cached.
const MSEG=56;
function revolve(prof,seg,disp){
  const P=prof.length,pos=[],uv=[],idx=[];
  for(let j=0;j<P;j++){const[r,y]=prof[j];for(let s=0;s<=seg;s++){const a=s/seg*Math.PI*2,c=Math.cos(a),si=Math.sin(a);let x=c*r,z=si*r,yy=y;
    if(disp){const d=disp(x,yy,z,a,j/(P-1),r);x+=d[0];yy+=d[1];z+=d[2];}pos.push(x,yy,z);uv.push(s/seg,j/(P-1));}}
  for(let j=0;j<P-1;j++)for(let s=0;s<seg;s++){const a=j*(seg+1)+s,b=a+seg+1;idx.push(a,b,a+1,b,b+1,a+1);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);
  g.computeVertexNormals();const n=g.attributes.normal;// close the seam
  for(let j=0;j<P;j++){const a=j*(seg+1),b=a+seg;const x=n.getX(a)+n.getX(b),y=n.getY(a)+n.getY(b),z=n.getZ(a)+n.getZ(b),l=Math.hypot(x,y,z)||1;n.setXYZ(a,x/l,y/l,z/l);n.setXYZ(b,x/l,y/l,z/l);}
  return g;
}
// ---------- textures ----------
// Cap canvas: x = around the cap, y = 0 at the rim, h at the centre.
function capTex(sp){const m=sp.m,key='cap_'+sp.id;
  if(texCache[key])return[texCache[key],texCache[key+'n']];
  const W=512,Hh=256,r=rng(sp.id.length*131+7);
  const col=canvasTex(key,W,Hh,(g,w,h)=>{
    const grd=g.createLinearGradient(0,h,0,0);grd.addColorStop(0,m.col2);grd.addColorStop(.3,m.col);grd.addColorStop(.85,m.col);grd.addColorStop(1,m.edge||m.col);g.fillStyle=grd;g.fillRect(0,0,w,h);
    for(let i=0;i<1400;i++){g.fillStyle=`rgba(${r()<.5?'255,255,255':'0,0,0'},${r()*.05})`;g.beginPath();g.ellipse(r()*w,r()*h,2+r()*10,1+r()*5,0,0,7);g.fill();}
    if(m.tex==='fibres'||sp.id==='death_cap'){g.strokeStyle=lerpCol(m.col,'#000',.35).getStyle();for(let i=0;i<420;i++){const x=r()*w;g.globalAlpha=.15+r()*.3;g.lineWidth=.6+r();g.beginPath();g.moveTo(x,h*r()*.5);g.lineTo(x+(r()-.5)*3,h);g.stroke();}g.globalAlpha=1;}
    if(m.tex==='scales'){// concentric scale patches, merging into a solid centre
      g.fillStyle=m.col2;g.fillRect(0,h*.88,w,h*.12);
      for(let i=0;i<900;i++){const y=h*(1-Math.pow(r(),1.4)*.95),x=r()*w,s=(y/h)*9+2;g.globalAlpha=.55+.45*(y/h);g.fillStyle=lerpCol(m.col2,m.col,r()*.3).getStyle();
        g.beginPath();g.moveTo(x-s,y);g.quadraticCurveTo(x,y-s*1.3,x+s,y);g.quadraticCurveTo(x,y+s*.5,x-s,y);g.fill();}g.globalAlpha=1;}
    if(m.tex==='warts'){for(let x=0;x<w;x+=3){g.fillStyle='rgba(255,200,120,.18)';g.fillRect(x,0,1,h*.1);}}// striate margin
    if(m.tex==='zones'||m.tex==='woolly'){for(let i=0;i<7;i++){const y=h*(.1+i*.12);g.fillStyle=m.tex==='zones'?'rgba(165,60,15,.32)':'rgba(190,90,80,.28)';g.beginPath();g.moveTo(0,y);for(let x=0;x<=w;x+=16)g.lineTo(x,y+Math.sin(x*.05+i)*3);g.lineTo(w,y+7);g.lineTo(0,y+7);g.fill();}
      if(sp.id==='saffron_milkcap'){for(let i=0;i<26;i++){g.fillStyle='rgba(70,110,70,.35)';g.beginPath();g.ellipse(r()*w,r()*h*.5,4+r()*14,3+r()*8,r()*3,0,7);g.fill();}}}
    if(sp.id==='porcini'){g.fillStyle='rgba(255,240,210,.5)';g.fillRect(0,0,w,h*.05);}
    if(m.tex==='smooth'&&(sp.id==='devils_bolete'||sp.id==='field'||sp.id==='st_georges')){for(let i=0;i<300;i++){g.fillStyle='rgba(120,110,90,.06)';g.beginPath();g.ellipse(r()*w,r()*h,8+r()*20,4+r()*10,0,0,7);g.fill();}}
  });
  const nor=normalTex(key+'n',256,128,(g,w,h)=>{const r2=rng(sp.id.length*7);
    for(let i=0;i<500;i++){g.fillStyle=`rgba(${r2()<.5?'255,255,255':'0,0,0'},${r2()*.08})`;g.beginPath();g.ellipse(r2()*w,r2()*h,2+r2()*6,1+r2()*3,0,0,7);g.fill();}
    if(m.tex==='fibres'){for(let i=0;i<260;i++){g.strokeStyle=`rgba(0,0,0,${.2+r2()*.3})`;const x=r2()*w;g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke();}}
    if(m.tex==='scales'){for(let i=0;i<500;i++){const y=h*(1-Math.pow(r2(),1.4)*.95),x=r2()*w,s=(y/h)*5+1.5;g.fillStyle='rgba(255,255,255,.7)';g.beginPath();g.ellipse(x,y,s,s*.6,0,0,7);g.fill();}}
    if(m.tex==='warts'){for(let x=0;x<w;x+=3){g.fillStyle='rgba(0,0,0,.4)';g.fillRect(x,0,1,h*.1);}}
    if(m.tex==='zones'||m.tex==='woolly'){for(let i=0;i<7;i++){g.fillStyle='rgba(0,0,0,.25)';g.fillRect(0,h*(.1+i*.12),w,2);}}
  },m.tex==='smooth'?1.2:2.5);
  return[col,nor];
}
function stemTex(sp){const m=sp.m,key='stem_'+sp.id;
  if(texCache[key])return[texCache[key],texCache[key+'n']];
  const r=rng(sp.id.length*53+3);
  // y = 0 at the stem top (canvas top), h at the base
  const net=(g,w,h,color,top,lw)=>{g.strokeStyle=color;g.lineWidth=lw;for(let y=0;y<h*top;y+=9)for(let x=-9;x<w+9;x+=11){const ox=(y/9)%2?5:0;g.beginPath();g.moveTo(x+ox,y);g.lineTo(x+ox+5.5+(r()-.5)*2,y+9+(r()-.5)*2);g.lineTo(x+ox+11,y);g.stroke();}};
  const col=canvasTex(key,128,512,(g,w,h)=>{
    const grd=g.createLinearGradient(0,0,0,h);grd.addColorStop(0,m.stemTop||m.scol);grd.addColorStop(.35,m.scol);grd.addColorStop(1,lerpCol(m.scol,'#4a3a2a',.25).getStyle());g.fillStyle=grd;g.fillRect(0,0,w,h);
    for(let i=0;i<260;i++){g.strokeStyle=`rgba(${r()<.5?'255,255,255':'60,40,20'},${r()*.12})`;const x=r()*w;g.beginPath();g.moveTo(x,r()*h);g.lineTo(x+(r()-.5)*2,r()*h);g.stroke();}
    if(m.stemTex==='net')net(g,w,h,m.netCol,m.netCol==='#ffffff'?.45:1,1.6);
    if(m.stemTex==='snake'){g.fillStyle='#6e4c32';for(let y=h*.28;y<h;y+=11+r()*5){for(let x=0;x<w;x+=8){g.globalAlpha=.6+r()*.4;g.beginPath();g.moveTo(x,y);g.lineTo(x+4,y+3+r()*2);g.lineTo(x+8,y);g.lineTo(x+4,y+1.5);g.fill();}}g.globalAlpha=1;}
    if(m.stemTex==='bands'){g.fillStyle=m.bandCol;for(let y=h*.25;y<h*.9;y+=18+r()*10){g.globalAlpha=.55+r()*.4;g.beginPath();for(let x=0;x<=w;x+=8)g.lineTo(x,y+(x%16?4:0));g.lineTo(w,y+5);for(let x=w;x>=0;x-=8)g.lineTo(x,y+5+(x%16?4:0));g.fill();}g.globalAlpha=1;}
    if(m.stemTex==='scaly'){g.fillStyle=m.bandCol;for(let i=0;i<300;i++){const y=h*.3+r()*h*.7,x=r()*w;g.globalAlpha=.5+r()*.5;g.beginPath();g.moveTo(x,y);g.lineTo(x+3,y+6);g.lineTo(x-3,y+6);g.fill();}g.globalAlpha=1;}
    if(m.stemTex==='fibrils'){g.strokeStyle=m.bandCol;for(let i=0;i<120;i++){g.globalAlpha=.3+r()*.5;const x=r()*w;g.beginPath();g.moveTo(x,h*.25+r()*30);g.lineTo(x+r()*3,h);g.stroke();}g.globalAlpha=1;}
  });
  const nor=normalTex(key+'n',128,512,(g,w,h)=>{for(let i=0;i<200;i++){g.strokeStyle=`rgba(${r()<.5?'255,255,255':'0,0,0'},${r()*.2})`;const x=r()*w;g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke();}
    if(m.stemTex==='net')net(g,w,h,'rgba(255,255,255,.95)',m.netCol==='#ffffff'?.45:1,2);
    if(m.stemTex==='snake'||m.stemTex==='scaly'){for(let i=0;i<260;i++){g.fillStyle='rgba(255,255,255,.6)';g.fillRect(r()*w,h*.3+r()*h*.7,5,2);}}},2.5);
  return[col,nor];
}
function poreTex(sp){const m=sp.m,key='pore_'+sp.id;if(texCache[key])return[texCache[key],texCache[key+'n']];
  const col=canvasTex(key,256,256,(g,w,h)=>{g.fillStyle=m.ucol;g.fillRect(0,0,w,h);const d=lerpCol(m.ucol,'#000',.3).getStyle();g.fillStyle=d;
    for(let y=2;y<h;y+=3.2)for(let x=(Math.round(y/3.2)%2)*1.6;x<w;x+=3.2){g.beginPath();g.arc(x,y,1.05,0,7);g.fill();}});
  const nor=normalTex(key+'n',256,256,(g,w,h)=>{g.fillStyle='#000';for(let y=2;y<h;y+=3.2)for(let x=(Math.round(y/3.2)%2)*1.6;x<w;x+=3.2){g.beginPath();g.arc(x,y,1.1,0,7);g.fill();}},3);
  return[col,nor];
}
const matCache={};
function M(key,make){return matCache[key]||(matCache[key]=make());}
const GILL_KINDS={gills:1,ridges:1};
// ---------- cap profile (r,y) from centre to rim, and the flesh underside from rim back to the stem ----------
function capProfile(m){
  const R=m.R,H=m.H,N=22,top=[];
  for(let i=0;i<=N;i++){const t=i/N;let r=R*t,y;
    if(m.cap==='funnel'){y=H*(.25+.75*Math.pow(t,1.6));if(t>.9)y-=(t-.9)*H*4;}
    else if(m.cap==='convex'){r=R*Math.sin(t*Math.PI/2);y=H*Math.cos(t*Math.PI/2)**.9;}
    else if(m.cap==='flat'){y=H*(1-Math.pow(t,2.6));}
    else if(m.cap==='umbo'){y=H*(.6*(1-t*t)+.55*Math.exp(-t*t*28));}
    else if(m.cap==='bell'){r=R*Math.pow(t,.85);y=H*(1-Math.pow(t,1.6));}
    top.push([r,y]);}
  // rounded margin curling under
  const last=top[N];const inroll=m.cap==='funnel'?.04:.1;
  top.push([last[0]+R*.01,last[1]-H*.06],[last[0]-R*inroll*.4,last[1]-H*.14]);
  const flesh=Math.max(H*.25,R*.12);
  const rimY=top[top.length-1][1];
  const under=[];// from rim inward to stem
  for(let i=0;i<=10;i++){const t=i/10,r=last[0]-R*inroll*.4-(last[0]-R*inroll*.4-m.sR*1.05)*t;
    let y=m.cap==='funnel'?rimY+(H*.05-rimY)*Math.pow(t,.7)-H*.55*t*t:rimY+(Math.min(H-flesh,H*.4)-rimY)*Math.sin(t*Math.PI/2);under.push([r,y]);}
  return{top,under};
}
function underY(prof,r){const U=prof.under;for(let i=0;i<U.length-1;i++){const[r0,y0]=U[i],[r1,y1]=U[i+1];if(r<=r0&&r>=r1){return y0+(y1-y0)*(r0-r)/(r0-r1);}}return U[U.length-1][1];}
// ---------- builders ----------
function capWobble(m,seed){const r=rng(seed),ph=[r()*6,r()*6,r()*6],lob=m.cap==='funnel'?.16:m.tex==='woolly'?.12:.05;
  return (x,y,z,a,v,rad)=>{const e=Math.min(1,rad/m.R),w=(Math.sin(a*3+ph[0])*.5+Math.sin(a*5+ph[1])*.3+Math.sin(a*8+ph[2])*.2)*lob*m.H*e*e;
    const tilt=(x*.08)*m.H/m.R;return[x*(Math.sin(a*4+ph[1])*.03*e),w+tilt,z*(Math.sin(a*4+ph[1])*.03*e)];};}
function buildCap(sp,seed){
  const m=sp.m,grp=new THREE.Group();
  if(m.cap==='morel'||m.cap==='brain')return buildMorel(sp,seed);
  const pr=capProfile(m),wob=capWobble(m,seed);
  const[ct,cn]=capTex(sp);
  const capMat=M('cap'+sp.id,()=>new THREE.MeshPhysicalMaterial({map:ct,normalMap:cn,roughness:m.tex==='smooth'?.5:.75,sheen:m.tex==='smooth'?.2:.5,sheenColor:new THREE.Color(m.col).lerp(new THREE.Color('#fff'),.6),sheenRoughness:.6,clearcoat:m.tex==='smooth'?.25:0,clearcoatRoughness:.4,side:THREE.DoubleSide}));
  const top=new THREE.Mesh(revolve(pr.top.map(([r,y])=>[r,y]),MSEG,wob),capMat);top.castShadow=true;grp.add(top);
  // flesh / hymenium ceiling
  const uMatKey=m.under==='pores'?'pore'+sp.id:'u'+sp.id;
  let uMat;
  if(m.under==='pores'){const[pt,pn]=poreTex(sp);uMat=M(uMatKey,()=>new THREE.MeshStandardMaterial({map:pt,normalMap:pn,roughness:.9,side:THREE.DoubleSide}));}
  else uMat=M(uMatKey,()=>new THREE.MeshStandardMaterial({color:lerpCol(m.ucol,'#000',m.under==='gills'?.25:0),roughness:.9,side:THREE.DoubleSide}));
  let underProf=pr.under;
  if(m.under==='pores'){// thick sponge layer bulging below the flesh
    const R=pr.under[0][0];underProf=pr.under.map(([r,y],i)=>{const t=i/(pr.under.length-1);return[r,y-Math.sin(t*Math.PI)*m.H*.32+(t>.85?(t-.85)*m.H*1.4:0)];});}
  const ug=revolve(underProf,MSEG,wob);
  if(m.under==='pores'){const p=ug.attributes.position,uv=ug.attributes.uv;for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/m.R*1.6,p.getZ(i)/m.R*1.6);}
  const und=new THREE.Mesh(ug,uMat);und.receiveShadow=true;grp.add(und);
  if(GILL_KINDS[m.under])grp.add(buildGills(sp,pr,wob,seed));
  if(m.under==='spines')grp.add(buildSpines(sp,pr,seed));
  if(m.tex==='warts')grp.add(buildWarts(sp,pr,seed));
  if(m.tex==='woolly')grp.add(buildFringe(sp,pr,seed));
  if(m.tex==='scales'&&m.R>.08)grp.add(buildScales(sp,pr,seed));
  return grp;
}
function buildGills(sp,pr,wob,seed){
  const m=sp.m,r=rng(seed+3),ridges=m.under==='ridges',decurrent=m.cap==='funnel';
  const full=ridges?30:Math.round(Math.min(110,Math.max(46,m.R*1100))),R0=m.sR*1.08,R1=pr.under[0][0]*.985;
  const G=new GeoBuf(),gc=new THREE.Color(m.ucol),edge=gc.clone().lerp(new THREE.Color('#fff'),ridges?.05:.18),deep=gc.clone().multiplyScalar(ridges?.85:.7);
  const depthMax=ridges?m.H*.12:Math.min(m.H*.55,(R1-R0)*.32);
  const plate=(a,rs,re,dm)=>{const S=10,base=G.vcount(),ca=Math.cos(a),sa=Math.sin(a),nx=-sa,nz=ca;
    for(let i=0;i<=S;i++){const t=i/S,rr=rs+(re-rs)*t,y0=underY(pr,rr)+.0005,prof=Math.pow(Math.sin(Math.PI*Math.min(1,t*1.05)),.55)*(decurrent?(.35+.65*t):1);
      let d=dm*prof;if(t<.05&&!decurrent)d*=.3;
      const x=ca*rr,z=sa*rr,w=wob(x,y0,z,a,0,rr);
      for(const k of[0,1]){const yy=y0-d*k;G.p.push(x+w[0],yy+w[1],z+w[2]);G.n.push(nx,0,nz);G.u.push(t,k);const c=k?edge:deep;G.c.push(c.r,c.g,c.b);}}
    for(let i=0;i<S;i++){const q=base+i*2;G.i.push(q,q+2,q+1,q+1,q+2,q+3);}};
  for(let i=0;i<full;i++){const a=i/full*Math.PI*2+(r()-.5)*.01;plate(a,R0,R1,depthMax);
    if(!ridges){const a2=a+Math.PI/full;plate(a2,R0+(R1-R0)*.45,R1,depthMax*.8);if(full<80){plate(a2-Math.PI/full*.5,R0+(R1-R0)*.72,R1,depthMax*.6);plate(a2+Math.PI/full*.5,R0+(R1-R0)*.72,R1,depthMax*.6);}}
    else if(r()<.6){const a2=a+Math.PI/full*(.6+r()*.6);plate(a2,R0+(R1-R0)*(.35+r()*.3),R1,depthMax*.9);}// forks
  }
  if(decurrent){// ridges/gills running down the stem
    for(let i=0;i<full;i++){const a=i/full*Math.PI*2,base=G.vcount(),ca=Math.cos(a),sa=Math.sin(a);
      for(let j=0;j<=4;j++){const t=j/4,y=underY(pr,R0)-m.sH*.35*t,rr=m.sR*(1-.1*t)*1.02;const d=(1-t)*depthMax*.4;
        for(const k of[0,1]){G.p.push(ca*(rr+d*k),y,sa*(rr+d*k));G.n.push(-sa,0,ca);G.u.push(t,k);G.c.push(gc.r,gc.g,gc.b);}}
      for(let j=0;j<4;j++){const q=base+j*2;G.i.push(q,q+2,q+1,q+1,q+2,q+3);}}}
  const mat=M('gill'+sp.id,()=>new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85,side:THREE.DoubleSide}));
  const mesh=new THREE.Mesh(G.build(),mat);mesh.receiveShadow=true;return mesh;
}
function buildSpines(sp,pr,seed){
  const m=sp.m,r=rng(seed),n=650,cg=new THREE.ConeGeometry(.0009,.0055,5);cg.translate(0,-.00325,0);
  const im=new THREE.InstancedMesh(cg,M('sp'+sp.id,()=>new THREE.MeshStandardMaterial({color:m.ucol,roughness:.85})),n),d=new THREE.Object3D();
  for(let i=0;i<n;i++){const rr=m.sR*1.3+Math.sqrt(r())*(pr.under[0][0]*.92-m.sR*1.3),an=r()*6.283;d.position.set(Math.cos(an)*rr,underY(pr,rr),Math.sin(an)*rr);d.rotation.set((r()-.5)*.3,0,(r()-.5)*.3);
    const s=.6+r()*.7,e=rr/(pr.under[0][0]);d.scale.set(s,s*(1.2-e*.8),s);d.updateMatrix();im.setMatrixAt(i,d.matrix);}
  return im;
}
function buildWarts(sp,pr,seed){
  const m=sp.m,r=rng(seed+9),n=110,wg=new THREE.IcosahedronGeometry(.0032,0);
  const im=new THREE.InstancedMesh(wg,M('wart',()=>new THREE.MeshStandardMaterial({color:'#f6f0e0',roughness:.95,flatShading:true})),n),d=new THREE.Object3D();
  const T=pr.top,N=T.length-3;
  for(let i=0;i<n;i++){const t=Math.pow(r(),.8)*.92,k=Math.min(N-1,Math.floor(t*N)),f=t*N-k;const rr=T[k][0]+(T[k+1][0]-T[k][0])*f,y=T[k][1]+(T[k+1][1]-T[k][1])*f,an=r()*6.283;
    d.position.set(Math.cos(an)*rr,y+.0008,Math.sin(an)*rr);const s=(1-t*.5)*(.7+r()*.8);d.scale.set(s*(1+r()*.5),s*.55,s*(1+r()*.5));d.rotation.set(0,r()*6,0);d.updateMatrix();im.setMatrixAt(i,d.matrix);}
  im.castShadow=true;return im;
}
function buildScales(sp,pr,seed){// raised brown scale flakes on a big parasol cap
  const m=sp.m,r=rng(seed+4),n=160,g=new THREE.CircleGeometry(.006,6);g.rotateX(-Math.PI/2);
  const im=new THREE.InstancedMesh(g,M('scl'+sp.id,()=>new THREE.MeshStandardMaterial({color:m.col2,roughness:.95,side:THREE.DoubleSide})),n),d=new THREE.Object3D();const T=pr.top,N=T.length-3;
  for(let i=0;i<n;i++){const t=.15+Math.pow(r(),1.2)*.75,k=Math.min(N-1,Math.floor(t*N)),f=t*N-k;const rr=T[k][0]+(T[k+1][0]-T[k][0])*f,y=T[k][1]+(T[k+1][1]-T[k][1])*f,an=r()*6.283;
    d.position.set(Math.cos(an)*rr,y+.0012,Math.sin(an)*rr);d.rotation.set((r()-.5)*.4,an,-.25);const s=(1.2-t)*(.6+r()*.6);d.scale.set(s,1,s*.7);d.updateMatrix();im.setMatrixAt(i,d.matrix);}
  return im;
}
function buildFringe(sp,pr,seed){// woolly milkcap: shaggy inrolled margin
  const m=sp.m,r=rng(seed+2),n=260,g=new THREE.CylinderGeometry(.0003,.0007,.008,3);g.translate(0,-.004,0);
  const im=new THREE.InstancedMesh(g,M('fr'+sp.id,()=>new THREE.MeshStandardMaterial({color:'#f6e4da',roughness:1})),n),d=new THREE.Object3D();const T=pr.top[pr.top.length-3];
  for(let i=0;i<n;i++){const an=r()*6.283,rr=T[0]*(.96+r()*.05);d.position.set(Math.cos(an)*rr,T[1]-.002,Math.sin(an)*rr);d.rotation.set(0,-an,0);d.rotateZ(-.9-r()*.6);d.updateMatrix();im.setMatrixAt(i,d.matrix);}
  return im;
}
// Morel honeycomb (cellular pits) and false morel brain folds, displaced on the CPU with vertex colours
function buildMorel(sp,seed){
  const m=sp.m,brain=m.cap==='brain',r=rng(seed+5),prof=[];const N=40;
  for(let i=0;i<=N;i++){const t=i/N;let rad,y;
    if(!brain){rad=m.R*Math.sin(Math.min(1,t*1.15)*Math.PI*.5+.15)*(1-.72*Math.pow(t,1.6));y=m.H*t;}// cone, broad base
    else{const a=t*Math.PI;rad=m.R*(Math.sin(a)*.95+.05)*(1+.15*Math.sin(a*2));y=m.R*.25+m.R*1.15*(1-Math.cos(a))*.5;}
    prof.push([Math.max(rad,.0006),y]);}
  if(!brain)prof[0][0]=m.sR*1.02;else prof[0][0]=m.sR*.95;
  const cells=[];const CN=brain?0:36;for(let i=0;i<CN;i++)cells.push([r()*6.283,r()]);
  const g=revolve(prof,brain?72:64,(x,y,z,a,v,rad)=>{
    let d=0;
    if(!brain){// vertical-ish ridges with cross ribs: distance to nearest two cells in (angle,height)
      let f1=9,f2=9;for(const c of cells)for(const off of[-6.283,0,6.283]){const da=(a-c[0]-off)*rad/m.R*1.1,dv=(v-c[1])*1.9;const dd=Math.hypot(da,dv);if(dd<f1){f2=f1;f1=dd;}else if(dd<f2)f2=dd;}
      const ridge=1-Math.min(1,(f2-f1)*7);d=-(1-ridge)*m.R*.18*Math.min(1,v*6)*Math.min(1,(1-v)*8);}
    else{const n=noise3(x*150,y*150,z*150),n2=noise3(x*60+3,y*60,z*60);d=-Math.pow(Math.abs(n-.5)*2,.6)*m.R*.22+(n2-.5)*m.R*.35;}
    const l=Math.hypot(x,z)||1;return[x/l*d,0,z/l*d];});
  // colour: ridges pale, pits dark
  const p=g.attributes.position,col=new Float32Array(p.count*3),c1=new THREE.Color(m.col),c2=new THREE.Color(m.col2);
  for(let j=0,k=0;j<p.count;j++){const x=p.getX(j),z=p.getZ(j),y=p.getY(j);const v=Math.min(1,Math.max(0,y/(brain?m.R*1.5:m.H)));
    let base=0;{const pi=Math.floor(j/((brain?72:64)+1));base=prof[pi][0];}
    const depth=Math.max(0,base-Math.hypot(x,z))/(m.R*(brain?.3:.18));const c=c1.clone().lerp(c2,Math.min(1,depth*1.3));col.set([c.r,c.g,c.b],j*3);}
  g.setAttribute('color',new THREE.BufferAttribute(col,3));
  const mat=M('mor'+sp.id,()=>new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85,side:THREE.DoubleSide,normalMap:normalTex('morn',128,128,(gg,w,h)=>{const r2=rng(3);for(let i=0;i<500;i++){gg.fillStyle=`rgba(${r2()<.5?255:0},${r2()<.5?255:0},${r2()<.5?255:0},.15)`;gg.fillRect(r2()*w,r2()*h,2,2);}},2)}));
  const mesh=new THREE.Mesh(g,mat);mesh.castShadow=true;const grp=new THREE.Group();grp.add(mesh);grp.userData.morel=true;return grp;
}
function buildStem(sp,seed){
  const m=sp.m,grp=new THREE.Group(),H=m.sH,R=m.sR,bulb=m.bulb||0,taper=m.taper||1,r=rng(seed+11),prof=[];
  const morel=m.cap==='brain'||m.cap==='morel';
  const b0=R*(taper)+(bulb||0);prof.push([.00005,-b0*.35],[b0*.55,-b0*.28],[b0*.85,-b0*.12]);
  for(let i=0;i<=16;i++){const t=i/16;let rr=R*(taper+(1-taper)*t);if(bulb)rr+=bulb*Math.exp(-t*t*22)*(1-t);if(morel)rr=R*(1.2-.25*t);if(m.cap==='funnel')rr=R*(taper+(1-taper)*Math.pow(t,1.5))*(1+.25*t*t);
    prof.push([rr,H*t]);}
  prof.push([.00005,H]);
  const ph=r()*6,bend=(r()-.5)*R*1.2;
  const g=revolve(prof,36,(x,y,z,a,v,rad)=>{const t=y/H;return[x*Math.sin(a*3+ph)*.05+bend*t*t,0,z*Math.sin(a*2+ph)*.05];});
  const[st,sn]=stemTex(sp);
  const mat=M('stem'+sp.id,()=>new THREE.MeshStandardMaterial({map:st,normalMap:sn,roughness:.8,side:THREE.DoubleSide}));
  // canvas y=0 is the stem top, revolve v=0 is the base: flip texture vertically
  st.repeat.set(1,-1);st.offset.set(0,1);sn.repeat.set(1,-1);sn.offset.set(0,1);
  const s=new THREE.Mesh(g,mat);s.castShadow=true;grp.add(s);
  grp.userData.bend=bend;
  if(m.ring)grp.add(buildRing(sp,seed,bend));
  if(m.volva)grp.add(buildVolva(sp,seed));
  if(m.wartBulb){const wg=new THREE.IcosahedronGeometry(.0025,0),n=60,im=new THREE.InstancedMesh(wg,M('wart',()=>new THREE.MeshStandardMaterial({color:'#f6f0e0',roughness:.95,flatShading:true})),n),d=new THREE.Object3D();
    for(let i=0;i<n;i++){const k=i%3,t=.02+k*.045,an=r()*6.283,rr=R+bulb*Math.exp(-t*t*22)*(1-t);d.position.set(Math.cos(an)*rr,H*t+(r()-.5)*.003,Math.sin(an)*rr);d.scale.set(1,.6,1);d.updateMatrix();im.setMatrixAt(i,d.matrix);}grp.add(im);}
  return grp;
}
function buildRing(sp,seed,bend){
  const m=sp.m,H=m.sH,R=m.sR,r=rng(seed+21),small=m.ringSmall,thick=sp.id==='parasol';
  const at=H*(small?.68:thick?.74:.8),drop=small?H*.06:thick?H*.05:H*.16,flare=small?R*.7:thick?R*1.1:R*1.25;
  const prof=[[R*1.02,at],[R*1.05+flare*.3,at-drop*.25],[R*1.05+flare*.7,at-drop*.65],[R*1.05+flare,at-drop]];
  if(thick)prof.push([R*1.05+flare*.95,at-drop*1.4],[R*1.03,at-drop*1.3]);
  const ph=[r()*6,r()*6];
  const g=revolve(prof,40,(x,y,z,a,v)=>[bend*Math.pow(at/H,2),Math.sin(a*6+ph[0])*drop*.18*v+Math.sin(a*11+ph[1])*drop*.08*v,0]);
  const mat=M('ring'+sp.id,()=>new THREE.MeshStandardMaterial({color:m.ring,roughness:.85,side:THREE.DoubleSide,transparent:!thick&&!small,opacity:!thick&&!small?.96:1}));
  const mesh=new THREE.Mesh(g,mat);mesh.castShadow=true;return mesh;
}
function buildVolva(sp,seed){
  const m=sp.m,R=m.sR,b=m.bulb||R,r=rng(seed+31),vr=b+R*1.05,H=m.sH*.2;
  const prof=[[.0002,-.002],[vr*.8,-.001],[vr*1.08,H*.3],[vr*1.1,H*.7],[vr*1.15,H]];
  const lob=[r()*6,r()*6,3+((r()*2)|0)];
  const g=revolve(prof,40,(x,y,z,a,v)=>{const cut=Math.max(0,Math.sin(a*lob[2]+lob[0])*.6+Math.sin(a*7+lob[1])*.4);return[x*.08*v*cut,-v*H*.55*(1-cut),z*.08*v*cut];});
  return new THREE.Mesh(g,M('volva',()=>new THREE.MeshStandardMaterial({color:'#efeadc',roughness:.95,side:THREE.DoubleSide})));
}
// A reference-image model: lod0 (about 20k triangles) for the close-up inspect view, lod1 (about 3k) in the world.
// Each find gets its own turn, size and slight squash so repeats do not look stamped.
function buildFromModel(sp,seed,opts){
  const src=ASSET.species[sp.id],r=rng(seed+17),root=new THREE.Group();
  const lod=src.getObjectByName(opts.close?'lod0':'lod1')||src.children[0];
  // keep the node's own transform: meshopt quantisation stores the mesh scale and offset there
  // stump species (woodtuft, funeral bell) grow in tufts: extra, smaller copies leaning outwards round the first
  const count=sp.cluster&&!opts.single?sp.cluster:1,capR=(sp.m&&sp.m.R)||.03;
  for(let k=0;k<count;k++){
    const one=new THREE.Group(),mesh=lod.clone();mesh.visible=true;one.add(mesh);
    const s=(k?.55+r()*.4:1)*(.82+r()*.36);one.scale.set(s*(.92+r()*.16),s*(.94+r()*.12),s*(.92+r()*.16));
    one.rotation.set((r()-.5)*.12,r()*6.283,(r()-.5)*.12);
    if(k){const an=k/count*6.283+r(),d=capR*(1.3+r()*.5),lean=.2+r()*.25;one.position.set(Math.cos(an)*d,0,Math.sin(an)*d);
      const tilt=new THREE.Group();tilt.rotation.set(Math.sin(an)*lean,0,-Math.cos(an)*lean);tilt.add(one);one.position.set(0,0,0);tilt.position.set(Math.cos(an)*d,0,Math.sin(an)*d);
      tilt.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});root.add(tilt);continue;}
    one.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    root.add(one);
  }
  const bb=new THREE.Box3().setFromObject(root);root.userData.height=bb.max.y;root.userData.size=Math.max(bb.max.x-bb.min.x,bb.max.z-bb.min.z,bb.max.y)*1.05;
  return root;
}
function buildMushroom(sp,seed,opts){
  opts=opts||{};if(ASSET.species[sp.id])return buildFromModel(sp,seed,opts);
  const m=sp.m;const root=new THREE.Group();
  const count=sp.cluster&&!opts.single?sp.cluster:1;const r=rng(seed+1);
  for(let k=0;k<count;k++){
    const one=new THREE.Group(),sc=k===0?1:.55+r()*.4;
    const stem=buildStem(sp,seed+k*13),cap=buildCap(sp,seed+k*13);
    cap.position.set(stem.userData.bend,m.sH-(cap.userData.morel?.002:m.H*.02),0);if(m.offset)cap.position.x+=m.R*.22;
    cap.rotation.z=(r()-.5)*.12;
    one.add(stem,cap);one.scale.setScalar(sc);
    if(count>1&&k>0){const an=k/count*6.283+r(),d=m.R*(1.45+r()*.5);one.position.set(Math.cos(an)*d,0,Math.sin(an)*d);one.rotation.z=Math.cos(an)*(.25+r()*.25);one.rotation.x=-Math.sin(an)*(.25+r()*.25);}
    else one.rotation.z=(r()-.5)*.1;
    one.rotation.y=r()*6.28;root.add(one);
  }
  root.traverse(o=>{if(o.isMesh)o.castShadow=true;});
  const bb=new THREE.Box3().setFromObject(root);root.userData.height=bb.max.y;root.userData.size=Math.max(bb.max.x-bb.min.x,bb.max.z-bb.min.z,bb.max.y)*1.05;
  return root;
}
