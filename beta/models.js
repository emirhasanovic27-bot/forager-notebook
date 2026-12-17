// ---- Procedural mushroom models ----
function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return((s>>>0)%100000)/100000;};}
const texCache={};
function canvasTex(key,w,h,draw,rep){
  if(texCache[key])return texCache[key];
  const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');draw(g,w,h);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;if(rep)t.repeat.set(rep[0],rep[1]);t.anisotropy=4;
  texCache[key]=t;return t;
}
function lerpCol(a,b,t){return new THREE.Color(a).lerp(new THREE.Color(b),t);}

// Cap top texture: u = around, v = centre(0) -> rim(1)
function capTopTex(m){
  const key='top_'+m.tex+m.col+m.col2+(m.edge||'');
  return canvasTex(key,256,128,(g,w,h)=>{
    const grd=g.createLinearGradient(0,0,0,h);
    grd.addColorStop(0,m.col2);grd.addColorStop(.35,m.col);grd.addColorStop(1,m.edge||m.col);
    g.fillStyle=grd;g.fillRect(0,0,w,h);
    const r=rng(w+m.col.length*77+(m.tex||'').length);
    if(m.tex==='warts'){g.fillStyle='#fbf6ea';for(let i=0;i<70;i++){const x=r()*w,y=8+r()*(h-20);g.beginPath();g.ellipse(x,y,2.5+r()*3,2+r()*2.5,0,0,7);g.fill();}}
    if(m.tex==='scales'){for(let i=0;i<260;i++){const y=Math.pow(r(),1.6)*h,x=r()*w;g.fillStyle=m.col2;g.globalAlpha=.85-y/h*.5;g.beginPath();g.ellipse(x,y,2+r()*3,1.5+r()*2,0,0,7);g.fill();}g.globalAlpha=1;}
    if(m.tex==='fibres'){g.strokeStyle='rgba(60,40,20,.25)';g.lineWidth=1;for(let i=0;i<120;i++){const x=r()*w;g.beginPath();g.moveTo(x,h*.15);g.lineTo(x+r()*4-2,h);g.stroke();}}
    if(m.tex==='zones'){for(let i=1;i<6;i++){g.fillStyle='rgba(170,70,20,.35)';g.fillRect(0,h*(i/6)-3,w,5);}}
    if(m.tex==='woolly'){for(let i=1;i<5;i++){g.fillStyle='rgba(190,90,80,.3)';g.fillRect(0,h*(i/6)-3,w,5);}g.strokeStyle='rgba(255,240,230,.85)';for(let i=0;i<160;i++){const x=r()*w;g.beginPath();g.moveTo(x,h*.82);g.lineTo(x+r()*4-2,h);g.stroke();}}
    if(m.tex==='smooth'){g.fillStyle='rgba(255,255,255,.06)';for(let i=0;i<40;i++){g.fillRect(r()*w,r()*h,3,8);}}
  });
}
// Underside texture: u = around, v = stem(0) -> rim(1)
function underTex(m){
  const key='u_'+m.under+m.ucol;
  return canvasTex(key,512,64,(g,w,h)=>{
    g.fillStyle=m.ucol;g.fillRect(0,0,w,h);
    const dark=lerpCol(m.ucol,'#000',.35).getStyle(), lite=lerpCol(m.ucol,'#fff',.25).getStyle();
    if(m.under==='gills'){for(let i=0;i<w;i+=4){g.fillStyle=dark;g.fillRect(i,0,1.4,h);if(i%8==0){g.fillStyle=lite;g.fillRect(i+2,h*.4,1,h);}}}
    if(m.under==='ridges'){g.strokeStyle=dark;g.lineWidth=2.5;for(let i=0;i<w;i+=16){g.beginPath();g.moveTo(i,0);g.bezierCurveTo(i+4,h*.3,i-4,h*.6,i+2,h);g.stroke();g.beginPath();g.moveTo(i+1,h*.5);g.lineTo(i+8,h);g.stroke();}}
    if(m.under==='pores'){g.fillStyle=dark;for(let y=2;y<h;y+=4)for(let x=(y%8?2:0);x<w;x+=4){g.beginPath();g.arc(x,y,1.1,0,7);g.fill();}}
    if(m.under==='spines'){g.fillStyle=dark;for(let y=3;y<h;y+=6)for(let x=(y%12?3:0);x<w;x+=6){g.fillRect(x,y,2,2);}}
  });
}
function stemTex(m){
  const key='s_'+m.stemTex+m.scol+(m.netCol||'')+(m.bandCol||'')+(m.stemTop||'');
  return canvasTex(key,128,256,(g,w,h)=>{
    // v: 0 bottom -> 1 top in lathe; canvas y=0 is top of texture (v=1 maps to top with flipY)
    const grd=g.createLinearGradient(0,0,0,h);grd.addColorStop(0,m.stemTop||m.scol);grd.addColorStop(.4,m.scol);grd.addColorStop(1,lerpCol(m.scol,'#5a4a3a',.15).getStyle());
    g.fillStyle=grd;g.fillRect(0,0,w,h);
    const r=rng(h+w+(m.stemTex||'').length*13);
    if(m.stemTex==='net'){g.strokeStyle=m.netCol;g.lineWidth=1.3;const top=m.netCol==='#ffffff'?h*.45:h;for(let y=0;y<top;y+=7)for(let x=0;x<w;x+=7){g.strokeRect(x+(y%14?3:0),y,7,7);}}
    if(m.stemTex==='snake'){g.fillStyle='#7a5a3e';for(let y=h*.25;y<h;y+=10){for(let x=0;x<w;x+=10){g.beginPath();g.moveTo(x,y);g.lineTo(x+5,y+4);g.lineTo(x+10,y);g.lineTo(x+5,y+2);g.fill();}}}
    if(m.stemTex==='bands'){g.fillStyle=m.bandCol;for(let y=h*.3;y<h;y+=18){g.beginPath();for(let x=0;x<=w;x+=8)g.lineTo(x,y+(x%16?5:0));g.lineTo(w,y+4);for(let x=w;x>=0;x-=8)g.lineTo(x,y+4+(x%16?5:0));g.fill();}}
    if(m.stemTex==='scaly'){g.fillStyle=m.bandCol;for(let i=0;i<220;i++){const y=h*.3+r()*h*.7,x=r()*w;g.beginPath();g.moveTo(x,y);g.lineTo(x+3,y+5);g.lineTo(x-3,y+5);g.fill();}}
    if(m.stemTex==='fibrils'){g.strokeStyle=m.bandCol;g.globalAlpha=.7;for(let i=0;i<90;i++){const x=r()*w;g.beginPath();g.moveTo(x,h*.3+r()*30);g.lineTo(x+r()*3,h);g.stroke();}g.globalAlpha=1;}
  });
}
function honeycombTex(m,brain){
  return canvasTex('hc'+brain+m.col,256,256,(g,w,h)=>{
    g.fillStyle=brain?m.col2:m.col;g.fillRect(0,0,w,h);const r=rng(brain?99:42);
    if(!brain){g.fillStyle=m.col2;for(let y=0;y<h;y+=22)for(let x=0;x<w;x+=18){g.beginPath();g.ellipse(x+(y%44?9:0)+r()*4,y+r()*4,6+r()*3,8+r()*3,0,0,7);g.fill();}
      // ridges are col2 (paler) — invert for morel look: pits dark
    } else {g.strokeStyle=m.col;g.lineWidth=7;for(let i=0;i<40;i++){g.beginPath();let x=r()*w,y=r()*h;g.moveTo(x,y);for(let k=0;k<6;k++){x+=r()*40-20;y+=r()*40-20;g.quadraticCurveTo(x+r()*20-10,y+r()*20-10,x,y);}g.stroke();}}
  });
}

function capProfile(m){
  const R=m.R,H=m.H,pts=[],N=14;
  if(m.cap==='funnel'){
    for(let i=0;i<=N;i++){const t=i/N;pts.push([R*t,H*(.35+.65*Math.pow(t,1.3))-(t>.92?(t-.92)*H*3:0)]);}
    return {top:pts,under:[[R*.98,H*.72],[R*.6,H*.3],[m.sR*1.1,-H*.15]]};
  }
  for(let i=0;i<=N;i++){const t=i/N;let r=R*Math.sin(t*Math.PI/2),y;
    if(m.cap==='convex')y=H*Math.cos(t*Math.PI/2);
    else if(m.cap==='flat')y=H*(1-Math.pow(t,2.5));
    else if(m.cap==='umbo')y=H*(.55*(1-Math.pow(t,2))+.45*Math.exp(-t*t*30))*1.2;
    else if(m.cap==='bell'){r=R*t;y=H*(1-Math.pow(t,1.5));}
    pts.push([r,y]);}
  // rim curl
  pts.push([R*.97,-H*.06]);
  return {top:pts,under:[[R*.95,-H*.05],[R*.5,-H*.02],[m.sR*1.05,-H*.0]]};
}
function lathe(pts,seg){return new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(Math.max(p[0],0.0001),p[1])),seg||40);}

function buildCap(m,seed){
  const grp=new THREE.Group();
  if(m.cap==='morel'||m.cap==='brain'){
    const brain=m.cap==='brain';
    let g;
    if(!brain){const pts=[];for(let i=0;i<=16;i++){const t=i/16;pts.push([m.R*Math.sin(t*Math.PI)*(1-.25*t)+ (t>0.9? m.sR*.9:0),m.H*(1-t)]);}pts[pts.length-1]=[m.sR*.95,0];g=lathe(pts.reverse(),32);}
    else{g=new THREE.SphereGeometry(m.R,40,28);const p=g.attributes.position,v=new THREE.Vector3(),r=rng(seed+5);const ph=[r()*6,r()*6,r()*6];
      for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const n=Math.sin(v.x*160+ph[0])*Math.cos(v.y*150+ph[1])+Math.sin(v.z*170+ph[2]);v.multiplyScalar(1+.08*n);v.y=v.y*.9+m.R*.4; if(v.y<m.R*.15)v.y=m.R*.15+ (v.y-m.R*.15)*.3;p.setXYZ(i,v.x*1.05,v.y,v.z);}g.computeVertexNormals();}
    const mat=new THREE.MeshStandardMaterial({map:honeycombTex(m,brain),roughness:.9,color:0xffffff,side:THREE.DoubleSide});
    if(!brain)mat.map.repeat.set(3,2);
    const mesh=new THREE.Mesh(g,mat);mesh.castShadow=true;grp.add(mesh);grp.userData.capBottom=0;
    return grp;
  }
  const pr=capProfile(m);
  const top=lathe(pr.top,48),under=lathe(pr.under,48);
  const tm=new THREE.MeshStandardMaterial({map:capTopTex(m),roughness:m.tex==='smooth'?.55:.8,side:THREE.DoubleSide});
  const um=new THREE.MeshStandardMaterial({map:underTex(m),roughness:.9,side:THREE.DoubleSide});
  const a=new THREE.Mesh(top,tm),b=new THREE.Mesh(under,um);a.castShadow=true;
  // wavy edge for funnel caps
  if(m.cap==='funnel'||m.tex==='woolly'){for(const geo of [top,under]){const p=geo.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),r=Math.hypot(x,z);if(r>m.R*.6){const ang=Math.atan2(z,x);p.setY(i,p.getY(i)+Math.sin(ang*5+seed)*m.H*.18*(r/m.R));}}geo.computeVertexNormals();}}
  grp.add(a,b);
  if(m.under==='spines'){const cg=new THREE.ConeGeometry(.0016,.008,4);cg.rotateX(Math.PI);const cm=new THREE.MeshStandardMaterial({color:m.ucol,roughness:.9});const n=110;const im=new THREE.InstancedMesh(cg,cm,n);const d=new THREE.Object3D(),r=rng(seed);for(let i=0;i<n;i++){const rr=m.sR*1.2+Math.sqrt(r())*(m.R*.9-m.sR*1.2),an=r()*6.283;d.position.set(Math.cos(an)*rr,-m.H*.04-.004,Math.sin(an)*rr);d.updateMatrix();im.setMatrixAt(i,d.matrix);}grp.add(im);}
  if(m.tex==='warts'){/* raised warts */const wg=new THREE.SphereGeometry(.004,6,4);const wm=new THREE.MeshStandardMaterial({color:'#fbf6ea',roughness:.9});const n=40,im=new THREE.InstancedMesh(wg,wm,n),d=new THREE.Object3D(),r=rng(seed+9);for(let i=0;i<n;i++){const t=Math.sqrt(r())*.92,an=r()*6.283;const rr=m.R*Math.sin(t*Math.PI/2),y=m.H*Math.cos(t*Math.PI/2);d.position.set(Math.cos(an)*rr,y+.001,Math.sin(an)*rr);d.scale.set(1+r(),.5,1+r());d.updateMatrix();im.setMatrixAt(i,d.matrix);}grp.add(im);}
  return grp;
}

function buildStem(m,seed){
  const grp=new THREE.Group(),H=m.sH,R=m.sR,bulb=m.bulb||0,taper=m.taper||1,pts=[];
  for(let i=0;i<=12;i++){const t=i/12;let r=R*(taper+(1-taper)*t);if(bulb)r+=bulb*Math.exp(-t*t*25)*(1-t);if(m.cap==='brain'||m.cap==='morel')r=R*(1.15-.2*t);pts.push([r,H*t]);}
  pts.unshift([0.0001,0]);pts.push([0.0001,H]);
  const g=lathe(pts,28),mat=new THREE.MeshStandardMaterial({map:stemTex(m),roughness:.85});
  const s=new THREE.Mesh(g,mat);s.castShadow=true;grp.add(s);
  if(m.ring){const rh=H*(m.ringSmall?.7:.78);const rg=new THREE.CylinderGeometry(R*1.3,R*(m.ringSmall?1.7:2.4),H*(m.ringSmall?.05:.08),28,1,true);const rm=new THREE.MeshStandardMaterial({color:m.ring,roughness:.8,side:THREE.DoubleSide});const ring=new THREE.Mesh(rg,rm);ring.position.y=rh;grp.add(ring);}
  if(m.volva){const vr=(bulb||R)*1.3+R;const vp=[[0.0001,-.002],[vr*.9,0],[vr*1.15,H*.12],[vr*1.05,H*.22],[vr*.95,H*.2]];const vg=lathe(vp,24);const p=vg.attributes.position;for(let i=0;i<p.count;i++){const ang=Math.atan2(p.getZ(i),p.getX(i));if(p.getY(i)>H*.15)p.setY(i,p.getY(i)+Math.sin(ang*4)*H*.04);}vg.computeVertexNormals();const vm=new THREE.MeshStandardMaterial({color:'#f2efe4',roughness:.95,side:THREE.DoubleSide});grp.add(new THREE.Mesh(vg,vm));}
  if(m.wartBulb){const wm=new THREE.MeshStandardMaterial({color:'#fbf6ea',roughness:.9});for(let k=0;k<3;k++){const tg=new THREE.TorusGeometry(R+bulb*(1-k*.3)*.9,.0025,5,20);const t=new THREE.Mesh(tg,wm);t.rotation.x=Math.PI/2;t.position.y=H*(.03+k*.05);grp.add(t);}}
  return grp;
}

function buildMushroom(sp,seed,opts){
  opts=opts||{};const m=sp.m;const root=new THREE.Group();
  const count=sp.cluster&&!opts.single?sp.cluster:1;const r=rng(seed+1);
  for(let k=0;k<count;k++){
    const one=new THREE.Group(),sc=k===0?1:.65+r()*.35;
    const stem=buildStem(m,seed+k),cap=buildCap(m,seed+k);
    cap.position.y=m.sH;if(m.offset)cap.position.x=m.R*.25;
    one.add(stem,cap);one.scale.setScalar(sc);
    if(count>1&&k>0){const an=k/count*6.283+r(),d=m.R*(1.2+r()*.6);one.position.set(Math.cos(an)*d,0,Math.sin(an)*d);one.rotation.z=(r()-.5)*.5;one.rotation.x=(r()-.5)*.5;}
    else{one.rotation.z=(r()-.5)*.15;}
    one.rotation.y=r()*6.28;root.add(one);
  }
  root.userData.height=(m.sH+m.H)*1.0;root.userData.size=Math.max(m.R*2,m.sH+m.H);
  return root;
}
