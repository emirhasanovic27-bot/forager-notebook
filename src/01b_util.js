// ---- Shared helpers ----
function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return((s>>>0)%100000)/100000;};}
const texCache={};
function canvasTex(key,w,h,draw,{rep,srgb=true}={}){
  if(texCache[key])return texCache[key];
  const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');draw(g,w,h,c);
  const t=new THREE.CanvasTexture(c);t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;if(rep)t.repeat.set(rep[0],rep[1]);t.anisotropy=8;
  texCache[key]=t;return t;
}
// Height canvas -> tangent-space normal map canvas (for procedural detail textures)
function heightToNormal(src,strength){
  const w=src.width,h=src.height,sd=src.getContext('2d').getImageData(0,0,w,h).data;
  const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');const out=g.createImageData(w,h),o=out.data;
  const H=(x,y)=>sd[(((y+h)%h)*w+((x+w)%w))*4]/255;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const dx=(H(x+1,y)-H(x-1,y))*strength,dy=(H(x,y+1)-H(x,y-1))*strength;
    const l=Math.hypot(dx,dy,1),i=(y*w+x)*4;o[i]=(-dx/l*.5+.5)*255;o[i+1]=(dy/l*.5+.5)*255;o[i+2]=(1/l*.5+.5)*255;o[i+3]=255;}
  g.putImageData(out,0,0);return c;
}
function normalTex(key,w,h,drawHeight,strength,rep){
  if(texCache[key])return texCache[key];
  const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.fillStyle='#808080';g.fillRect(0,0,w,h);drawHeight(g,w,h);
  const t=new THREE.CanvasTexture(heightToNormal(c,strength||2));t.colorSpace=THREE.NoColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;if(rep)t.repeat.set(rep[0],rep[1]);
  texCache[key]=t;return t;
}
function lerpCol(a,b,t){return new THREE.Color(a).lerp(new THREE.Color(b),t);}
// value noise / fbm used by terrain and shapes
function hash(x,z){const s=Math.sin(x*127.1+z*311.7)*43758.5453;return s-Math.floor(s);}
function vnoise(x,z){const xi=Math.floor(x),zi=Math.floor(z),xf=x-xi,zf=z-zi,u=xf*xf*(3-2*xf),v=zf*zf*(3-2*zf);
  return (hash(xi,zi)*(1-u)+hash(xi+1,zi)*u)*(1-v)+(hash(xi,zi+1)*(1-u)+hash(xi+1,zi+1)*u)*v;}
function fbm(x,z){return vnoise(x,z)*.5+vnoise(x*2.1,z*2.1)*.3+vnoise(x*4.3,z*4.3)*.2;}
function hash3(x,y,z){const s=Math.sin(x*127.1+y*269.5+z*311.7)*43758.5453;return s-Math.floor(s);}
function noise3(x,y,z){const xi=Math.floor(x),yi=Math.floor(y),zi=Math.floor(z),xf=x-xi,yf=y-yi,zf=z-zi;const u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf),w=zf*zf*(3-2*zf);
  const L=(a,b,t)=>a+(b-a)*t,H=(i,j,k)=>hash3(xi+i,yi+j,zi+k);
  return L(L(L(H(0,0,0),H(1,0,0),u),L(H(0,1,0),H(1,1,0),u),v),L(L(H(0,0,1),H(1,0,1),u),L(H(0,1,1),H(1,1,1),u),v),w);}
// Global wind clock for foliage shaders
const WIND={uTime:{value:0},uWind:{value:1},uSun:{value:null},uSunCol:{value:new THREE.Color()}};
function addWind(mat,amp,{leaf=false,trans=0,grass=0}={}){
  mat.onBeforeCompile=sh=>{sh.uniforms.uTime=WIND.uTime;sh.uniforms.uWind=WIND.uWind;sh.uniforms.uSun=WIND.uSun;sh.uniforms.uSunCol=WIND.uSunCol;
    if(trans){// foliage: keep the authored normals on both faces, and let sunlight glow through
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform vec3 uSun,uSunCol;')
        .replace('#include <normal_fragment_begin>',THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0','1.0'))
        .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
          {vec3 vd=normalize(vViewPosition);vec3 sv=normalize((viewMatrix*vec4(uSun,0.)).xyz);float bl=pow(max(dot(vd,sv),0.),3.);
           totalEmissiveRadiance+=diffuseColor.rgb*uSunCol*(${trans.toFixed(3)}*bl+${(trans*.12).toFixed(3)});}`);}
    if(grass)sh.vertexShader=sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      {vec4 g4=vec4(0.,0.,0.,1.);
#ifdef USE_INSTANCING
      g4=instanceMatrix*g4;
#endif
      float gd=length((modelMatrix*g4).xz-cameraPosition.xz);transformed.y*=smoothstep(${grass.toFixed(1)},${(grass*.7).toFixed(1)},gd);}`);
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform float uTime,uWind;').replace('#include <begin_vertex>',`#include <begin_vertex>
      {vec4 wp4=vec4(transformed,1.);
#ifdef USE_INSTANCING
      wp4=instanceMatrix*wp4;
#endif
      vec3 wp=(modelMatrix*wp4).xyz;
       float hgt=max(transformed.y,0.);float ph=wp.x*.35+wp.z*.27;
       float s=sin(uTime*1.3+ph)*.6+sin(uTime*2.7+ph*1.7)*.3;
       transformed.x+=s*${amp.toFixed(4)}*hgt*uWind;transformed.z+=cos(uTime*1.1+ph)*${(amp*.6).toFixed(4)}*hgt*uWind;
       ${leaf?`transformed+=normal*sin(uTime*6.+wp.x*3.+wp.y*2.)*.03*uWind;`:''}}`);};
  mat.customProgramCacheKey=()=>'wind'+amp+leaf+trans+grass;return mat;
}
